// App ka dimagh asal server ke khilaf: naya account, dosti, message, raseed, reaction, mitana, bina internet, dobara khulna, log out.
import 'dart:io';

import 'package:enclave/net/failure.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/state/format.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/kit.dart';

void main() {
  late TestServer server;
  late Directory box;
  final made = <Store>[];
  setUpAll(() async { server = await TestServer.start(); box = await Directory.systemTemp.createTemp('enclave-kept-'); });
  tearDownAll(() async { for (final s in made) { s.server.hangUp(); s.front(false); } await server.close(); await box.delete(recursive: true); });
  Store phone(String name, [Vault? vault]) { final s = Store(server: Server(server.place), vault: vault ?? MemoryVault(), home: Directory('${box.path}/$name')); made.add(s); return s; }
  Chat chat(Store s, String who) => s.chats[Store.directId(s.username, who)]!;
  const pass = 'kaafi lamba password';

  test('do phone: account se le kar log out tak', () async {
    final vault = MemoryVault();
    var ali = phone('ali', vault);
    final sara = phone('sara');
    await ali.open();
    expect(ali.phase, Phase.out);

    // Pehla account, phir us ke invite se doosra: dono foran dost.
    await ali.signUp(who: 'ali', fullName: 'Ali Raza', password: pass, invite: server.invite);
    expect(ali.phase, Phase.inside);
    final invite = (await ali.server.post('invite', {}))['code'] as String;
    await sara.signUp(who: 'sara', fullName: 'Sara Khan', password: pass, invite: invite);
    await until(() => ali.contacts.length == 1 && ali.server.isLive && sara.server.isLive, 'dosti ki khabar');
    expect(ali.titleOf(chat(ali, 'sara')), 'Sara Khan');

    // Message dono taraf, likhte hue ki khabar, aur teen darjay ki raseed.
    ali.sendText(chat(ali, 'sara'), '  Salam Sara 👋  ');
    await until(() => chat(sara, 'ali').unread == 1, 'message');
    final got = chat(sara, 'ali').last!;
    expect(got.content!.text, 'Salam Sara 👋');
    expect(shortWhen(got.ts), clock(got.ts));
    await until(() => chat(ali, 'sara').newest?.id != null, 'server ka number');
    await sara.enter(chat(sara, 'ali'));
    expect(chat(sara, 'ali').unread, 0);
    expect((chat(sara, 'ali').loaded, chat(sara, 'ali').more), (true, false), reason: 'poori chat aa gayi: upar "aur aa raha hai" nahi dikhta');
    await until(() => chat(ali, 'sara').members['sara']!.read == got.id, 'parh liya');

    sara.typing(chat(sara, 'ali'));
    await until(() => chat(ali, 'sara').typing.isNotEmpty, 'typing');
    chat(sara, 'ali').reply = got;
    sara.sendText(chat(sara, 'ali'), 'وعلیکم السلام');
    await until(() => chat(ali, 'sara').last?.content?.reply != null, 'jawab');
    final back = chat(ali, 'sara').last!;
    expect((back.content!.reply!.cid, back.content!.reply!.text), (got.cid, 'Salam Sara 👋'));

    // Reaction lagana aur wahi dobara daba kar hatana.
    await ali.react(chat(ali, 'sara'), back, '❤️');
    await until(() => chat(sara, 'ali').items[back.cid]!.reactions.length == 1, 'reaction');
    await ali.react(chat(ali, 'sara'), chat(ali, 'sara').items[back.cid]!, '❤️');
    await until(() => chat(sara, 'ali').items[back.cid]!.reactions.isEmpty, 'reaction hatna');

    // Sab ke liye mitana.
    await ali.deleteForAll(chat(ali, 'sara').items[got.cid]!);
    await until(() => chat(sara, 'ali').items[got.cid]!.content!.deleted, 'mitana');

    // App band, phir khuli: wohi login, wohi messages, server se bina password.
    ali.front(false); ali.server.hangUp();
    ali = phone('ali', vault);
    await ali.open();
    expect((ali.phase, ali.name, chat(ali, 'sara').last!.cid), (Phase.inside, 'Ali Raza', back.cid));
    for (final f in Directory('${box.path}/ali').listSync().whereType<File>()) {
      expect(String.fromCharCodes(f.readAsBytesSync()), isNot(contains('sara')), reason: 'phone par rakhi nakal khuli nahi hoti');
    }

    // Ghalat password, aur log out ke baad kuch baqi nahi.
    final other = phone('other');
    await expectLater(other.logIn('ali', 'ghalat password'), throwsA(isA<Failure>().having((e) => e.code, 'code', 'bad_login')));
    await other.logIn(' ALI ', pass);
    expect(chat(other, 'sara').last!.cid, back.cid);
    await other.signOut();
    expect((other.phase, other.chats.length), (Phase.out, 0));
    expect(await other.vault.read('login'), isNot(contains('secretKey')));
    expect(Directory('${box.path}/other').existsSync(), isFalse);
  });

  test('internet na ho to likha hua zaya nahi hota', () async {
    final vault = MemoryVault();
    var a = phone('net', vault);
    final sara = made.firstWhere((s) => s.username == 'sara');
    final invite = (await made.firstWhere((s) => s.username == 'ali' && s.server.isLive).server.post('invite', {}))['code'] as String;
    await a.signUp(who: 'omar', fullName: 'Omar', password: pass, invite: invite);
    await a.server.post('request', {'username': 'sara'});
    await until(() => sara.requests.length == 1, 'darkhwast');
    await sara.relate('accept', 'omar');
    await until(() => a.contacts.any((p) => p.username == 'sara'), 'dosti');

    await Future<void>.delayed(const Duration(milliseconds: 400)); // nakal likhi ja chuke
    // Server ka pata ghalat: jaise jahaz mode. App phir bhi khulti hai aur message rakh leti hai.
    a.front(false); a.server.hangUp();
    a = Store(server: Server('http://127.0.0.1:9'), vault: vault, home: Directory('${box.path}/net')); made.add(a);
    await a.open();
    expect((a.phase, a.offline), (Phase.inside, true));
    a.sendText(chat(a, 'sara'), 'raaste se');
    await Future<void>.delayed(const Duration(milliseconds: 300));
    a.front(false);
    a = phone('net', vault);
    await a.open();
    await until(() => chat(sara, 'omar').last?.content?.text == 'raaste se', 'der se sahi, pohanch gaya');
    await until(() => chat(a, 'sara').newest?.content?.text == 'raaste se', 'aur yahan bhi nishan');
    expect(chat(a, 'sara').items.length, 1, reason: 'double nahi');
  });

  test('badli hui chabi khud nahi maani jati', () async {
    final a = made.lastWhere((s) => s.username == 'omar');
    final pins = await a.vault.map('pins');
    // Jaise server ne sara ki jagah kisi aur ki chabi de di ho: hamari yaad mein alag hai.
    await a.vault.write('pins', jsonText({...pins, 'sara': (await a.vault.map('pins'))['ali'] ?? pins['sara']!.toString().split('').reversed.join()}));
    final again = phone('net', a.vault);
    a.front(false);
    await again.open();
    final c = chat(again, 'sara');
    expect(again.personOf(c)!.keyChanged, isTrue);
    expect(again.cannotWrite(c), isNotNull);
    again.sendText(c, 'yeh nahi jana chahiye');
    expect(c.items.values.where((i) => i.id == null), isEmpty);
    await again.acceptKey(again.personOf(c)!);
    expect(again.cannotWrite(c), isNull);
  });
}
