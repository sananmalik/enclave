// Mera hissa, asal server ke khilaf: profile, privacy, password, bhoola hua password, aur login ki fehrist.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:enclave/look/look.dart';
import 'package:enclave/net/failure.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/security.dart' show Safety;
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/kit.dart';

void main() {
  late TestServer server;
  late Directory box;
  late Store ali, sara;
  final made = <Store>[], vault = MemoryVault();
  const pass = 'kaafi lamba password';
  Store phone(String name, [Vault? v]) { final s = Store(server: Server(server.place), vault: v ?? MemoryVault(), home: Directory('${box.path}/$name')); made.add(s); return s; }
  Chat chat(Store s, String who) => s.chats[Store.directId(s.username, who)]!;
  Future<String> code(String email, int after) async { await until(() => server.mails.length > after && server.codeFor(email)!.length == 6, 'email'); return server.codeFor(email)!; }
  Future<void> join(Store s, String who, String invite) async {
    final n = server.mails.length, ticket = await s.signUpCode(who: who, email: '$who@mail.test', invite: invite);
    await s.signUp(who: who, fullName: who.toUpperCase(), password: pass, invite: invite, ticket: ticket, code: await code('$who@mail.test', n));
  }
  Matcher says(String text) => throwsA(isA<Failure>().having((e) => '$e', 'text', contains(text)));

  setUpAll(() async {
    server = await TestServer.start(null, true);
    box = await Directory.systemTemp.createTemp('enclave-account-');
    ali = phone('ali', vault); sara = phone('sara');
    // Server ka pehla account email ke baghair banta hai, is liye pehle malik.
    final boss = phone('boss');
    await boss.signUp(who: 'boss', fullName: 'Boss', password: pass, invite: server.invite);
    await join(ali, 'ali', (await boss.server.post('invite', {}))['code'] as String);
    await join(sara, 'sara', (await ali.server.post('invite', {}))['code'] as String);
    await until(() => ali.contacts.length == 2 && ali.server.isLive && sara.server.isLive, 'dosti');
  });
  tearDownAll(() async { for (final s in made) { s.server.hangUp(); s.front(false); } await server.close(); await box.delete(recursive: true); });

  test('profile doston ko dikhti hai, naye dost ko bhi', () async {
    final face = base64Encode(List.filled(300, 7));
    await ali.saveProfile({'about': 'Chai', 'look': const Look(eyes: 3, hat: 3, colour: 5).toJson()}, newName: 'Ali Raza');
    await until(() => sara.people['ali']!.name == 'Ali Raza' && sara.people['ali']!.about == 'Chai', 'naam');
    expect(sara.people['ali']!.look, const Look(eyes: 3, hat: 3, colour: 5));
    await ali.saveProfile({'photo': face});
    await until(() => sara.people['ali']!.photo?.length == 300, 'photo');
    expect((ali.about, ali.look!.hat), ('Chai', 3), reason: 'aik cheez badalne se doosri nahi mitti');

    final omar = phone('omar');
    await join(omar, 'omar', (await ali.server.post('invite', {}))['code'] as String);
    await until(() => omar.people['ali']?.about == 'Chai', 'naye dost ko bhi chabi mil gayi');
    await ali.saveProfile({'photo': null});
    await until(() => sara.people['ali']!.photo == null, 'photo hati');
  });

  test('privacy', () async {
    await ali.setPrivacy(noReceipts: true);
    await ali.setPrivacy(hideTyping: true);
    await ali.resync();
    expect(ali.privacy, (hidePresence: false, noReceipts: true, hideTyping: true));
    await ali.setPrivacy(noReceipts: false, hideTyping: false);
  });

  test('mood aur salgirah dost tak; mood waqt par khud khatam', () async {
    final soon = Store.now() + 60000;
    await ali.saveProfile({'mood': {'id': 'chai', 'until': soon}, 'birthday': {'month': DateTime.now().month, 'day': DateTime.now().day}});
    await until(() => sara.moodOf('ali') == 'chai' && sara.hasBirthday('ali'), 'mood');
    expect((ali.about, ali.moodOf('ali')), ('Chai', 'chai'), reason: 'baqi profile waisi hi');
    await ali.saveProfile({'mood': null, 'birthday': null});
    await until(() => sara.moodOf('ali') == null && !sara.hasBirthday('ali'), 'hat gaye');
  });

  test('file: jagah ki ginti, khud utarna, phone se saaf karna', () async {
    final c = chat(ali, 'sara'), bytes = Uint8List.fromList(List.generate(40000, (i) => i * 7 & 255));
    await ali.sendFile(c, kind: 'file', bytes: bytes, name: 'a.bin', mime: 'application/octet-stream');
    await until(() => chat(sara, 'ali').last?.content?.kind == 'file' && c.last?.id != null, 'file');
    await ali.loadUsage();
    expect((ali.usage!.used >= 40000, ali.usage!.chats.single.chat, ali.usage!.most > 0), (true, c.id, true));
    final f = chat(sara, 'ali').last!.content!.file!, was = await sara.files.keptSize();
    expect(sara.files.here(f.id), isFalse);
    unawaited(sara.files.ahead(f)); unawaited(sara.files.ahead(f));
    expect(await sara.files.open(f), bytes, reason: 'utarte waqt hi dabaya');
    expect(await sara.files.keptSize() - was, inInclusiveRange(40000, 41000), reason: 'aik hi nakal, band');
    await sara.files.clearKept();
    expect((await sara.files.keptSize(), sara.files.here(f.id)), (0, false));
    expect(await sara.files.open(f), bytes, reason: 'dobara server se');
    expect(await sara.keptSize(), greaterThan(0));
    await sara.clearKept();
    expect((await sara.keptSize()) < 60000, isTrue);
  });

  test('block aur unblock', () async {
    final hina = phone('hina');
    await join(hina, 'hina', (await sara.server.post('invite', {}))['code'] as String);
    await until(() => sara.people['hina']?.friend == true, 'dost');
    await sara.relate('block', 'hina');
    expect(sara.blocked.map((b) => b.username), ['hina']);
    await sara.relate('unlink', 'hina');
    expect(sara.blocked, isEmpty);
  });

  test('report bhejna, dekhna, mitana', () async {
    await sara.server.post('bug', {'place': 'calls', 'text': 'awaz nahi aati', 'device': {'version': '0.1.0 app', 'app': 'Android 16', 'screen': '393 × 852'}, 'picture': null});
    final mine = ((await sara.server.get('bugs'))['bugs'] as List).cast<Map<String, dynamic>>().single;
    expect((mine['text'], mine['place'], mine['state'], sara.bugNews), ('awaz nahi aati', 'calls', 'new', false));
    await sara.server.post('bug-delete', {'id': mine['id']});
    expect((await sara.server.get('bugs'))['bugs'], isEmpty);
  });

  test('email badalna: password dobara, phir naye pate ka code; account ki khabar log mein', () async {
    final omar = made.firstWhere((s) => s.username == 'omar');
    await expectLater(omar.emailCode('naya@mail.test', 'ghalat password'), throwsA(isA<Failure>()));
    final n = server.mails.length, step = await omar.emailCode('naya@mail.test', pass);
    await expectLater(omar.emailSet(step.ticket, '000000'), throwsA(isA<Failure>()));
    await omar.emailSet(step.ticket, await code('naya@mail.test', n));
    expect((omar.hasMail, omar.email), (true, 'naya@mail.test'));
    final log = await omar.myLog();
    expect((log.days > 0, log.rows.any((r) => r.what == 'email'), log.rows.any((r) => r.what == 'wrong-again')), (true, true, true));
  });

  test('hifazat ke qadam: naya device "kya yeh aap hain?" banta hai, haan kehne par yaad rehta hai', () async {
    final safe = Safety.of(ali), other = phone('tablet');
    await safe.load();
    expect((safe.news, safe.guards!.map((g) => g.id).join(' ')), (0, 'devices lock email'));
    await other.logIn('ali', pass);
    await safe.load();
    expect((safe.news, safe.guards!.first.ok), (1, false));
    await safe.allMine();
    await safe.load();
    expect((safe.news, safe.guards!.first.ok), (0, true));
    await other.signOut();
    var left = 9;
    for (var i = 0; i < 40 && left > 1; i++) { await Future<void>.delayed(const Duration(milliseconds: 50)); left = (await ali.devices()).length; }
    expect(left, 1, reason: 'log out ke baad server par bhi login band');
  });

  test('account delete: ghalat password par nahi, sahi par sab saaf', () async {
    final zain = phone('zain');
    await join(zain, 'zain', (await sara.server.post('invite', {}))['code'] as String);
    await expectLater(zain.deleteAccount('ghalat password'), throwsA(isA<Failure>()));
    expect(zain.phase, Phase.inside);
    await zain.deleteAccount(pass);
    expect(zain.phase, Phase.out);
    await expectLater(phone('zain2').logIn('zain', pass), throwsA(isA<Failure>()));
  });

  test('password badalna: baqi phone bahar, yeh andar', () async {
    final other = phone('other');
    await other.logIn('ali', pass);
    expect((await ali.devices()).length, 2);
    await expectLater(ali.changePassword('ghalat password', 'naya lamba password'), says('current password'));
    await expectLater(ali.changePassword(pass, 'chhota'), says('10'));
    expect(await ali.changePassword(pass, 'naya lamba password'), 1);
    await until(() => other.phase == Phase.out, 'doosra phone');
    expect((await ali.devices()).single.here, isTrue);
    await other.logIn('ali', 'naya lamba password');
    await ali.endDevice(null);
    await until(() => other.phase == Phase.out, 'dobara bahar');
  });

  test('password bhool gaya: isi phone par purane messages wapas, naye phone par nahi', () async {
    ali.sendText(chat(ali, 'sara'), 'purani baat');
    await until(() => chat(sara, 'ali').last?.content?.text == 'purani baat', 'message');
    await until(() => vault.data['mine'] != null, 'chabi');
    await ali.signOut();
    expect(await vault.read('mine'), isNot(contains('secretKey')));

    var n = server.mails.length;
    var ticket = await ali.forgot('ali@mail.test');
    await expectLater(ali.forgotCode(ticket, '000000'), throwsA(isA<Failure>()));
    var proof = await ali.forgotCode(ticket, await code('ali@mail.test', n));
    expect(proof.secret, isNotNull);
    await ali.resetPassword(proof, 'teesra lamba password');
    expect((ali.phase, chat(ali, 'sara').last?.content?.text), (Phase.inside, 'purani baat'));

    // Login ke andar se bhi: "purana yaad nahi".
    n = server.mails.length;
    ticket = await sara.forgot('sara');
    proof = await sara.forgotCode(ticket, await code('sara@mail.test', n));
    expect(proof.secret, isNotNull);
    await sara.resetPassword(proof, 'sara ka naya password');
    await until(() => sara.server.isLive, 'connection');
    await Future<void>.delayed(const Duration(milliseconds: 600));
    expect((sara.phase, chat(sara, 'ali').last?.content?.text), (Phase.inside, 'purani baat'));

    // Naya phone: chabi nahi, to khali chats magar wohi dost.
    final fresh = phone('fresh');
    n = server.mails.length;
    ticket = await fresh.forgot('ali');
    proof = await fresh.forgotCode(ticket, await code('ali@mail.test', n));
    expect(proof.secret, isNull);
    await fresh.resetPassword(proof, 'chautha lamba password');
    expect(fresh.phase, Phase.inside);
    expect(fresh.contacts.any((p) => p.username == 'sara'), isTrue);
    await until(() => ali.phase == Phase.out, 'purana phone bahar');
  });
}
