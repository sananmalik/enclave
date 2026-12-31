// Group aur chat ki settings, asal server ke khilaf.
import 'dart:io';

import 'package:enclave/net/failure.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/kit.dart';

void main() {
  late TestServer server;
  late Directory box;
  late Store ali, sara, omar, zain;
  late Chat group;
  Store phone(String name) => Store(server: Server(server.place), vault: MemoryVault(), home: Directory('${box.path}/$name'));
  Chat of(Store s) => s.chats[group.id]!;
  setUpAll(() async {
    server = await TestServer.start();
    box = await Directory.systemTemp.createTemp('enclave-group-');
    ali = phone('ali'); sara = phone('sara'); omar = phone('omar'); zain = phone('zain');
    await ali.signUp(who: 'ali', fullName: 'Ali', password: 'kaafi lamba password', invite: server.invite);
    Future<String> invite() async => (await ali.server.post('invite', {}))['code'] as String;
    await sara.signUp(who: 'sara', fullName: 'Sara', password: 'kaafi lamba password', invite: await invite());
    await omar.signUp(who: 'omar', fullName: 'Omar', password: 'kaafi lamba password', invite: await invite());
    await zain.signUp(who: 'zain', fullName: 'Zain', password: 'kaafi lamba password', invite: await invite());
    await until(() => ali.contacts.length == 3 && [ali, sara, omar, zain].every((s) => s.server.isLive), 'dosti');
  });
  tearDownAll(() async { Store.now = () => DateTime.now().millisecondsSinceEpoch; for (final s in [ali, sara, omar, zain]) { s.server.hangUp(); s.front(false); } await server.close(); await box.delete(recursive: true); });

  test('banana, likhna, admin, aur aik sath do tabdeeliyan', () async {
    await expectLater(ali.saveGroup(null, newName: 'Khali'), throwsA(isA<Failure>()));
    group = (await ali.saveGroup(null, newName: 'Dost', about: 'Chai', add: ['sara', 'omar']))!;
    await until(() => sara.chats[group.id]?.group?.name == 'Dost' && omar.chats[group.id]?.group != null, 'group');
    expect((of(sara).group!.about, sara.runs(of(sara)), ali.runs(group)), ('Chai', false, true));
    sara.sendText(of(sara), 'Salam sab ko');
    await until(() => of(ali).last?.content?.text == 'Salam sab ko' && of(omar).last?.content?.text == 'Salam sab ko', 'message');

    await expectLater(sara.saveGroup(of(sara), newName: 'Qabza'), throwsA(isA<Failure>()));
    // Do kaam foran aik ke baad aik: doosra pehle ko nahi mitata.
    await Future.wait([ali.setAdmin(group, 'sara', true), ali.saveGroup(group, newName: 'Purane dost')]);
    await until(() => of(sara).group!.name == 'Purane dost' && sara.runs(of(sara)), 'admin');
    await sara.saveGroup(of(sara), about: 'Sara ne likha');
    await until(() => of(omar).group!.about == 'Sara ne likha', 'admin ka badla hua sab maante hain');
  });

  test('link se darkhwast, andar aana, nikalna', () async {
    final code = (await ali.groupLink(group)).split('group=').last;
    expect(await zain.joinGroup(code), isFalse);
    await until(() => of(ali).asking.contains('zain'), 'darkhwast');
    await ali.saveGroup(group, add: ['zain']);
    await until(() => zain.chats[group.id]?.group?.name == 'Purane dost', 'andar');
    zain.sendText(of(zain), 'aa gaya');
    await until(() => of(sara).last?.content?.text == 'aa gaya', 'us ka message');
    await ali.saveGroup(group, remove: ['zain']);
    await until(() => !zain.chats.containsKey(group.id), 'bahar');
    await ali.stopGroupLink(group);
    await expectLater(zain.joinGroup(code), throwsA(isA<Failure>()));
  });

  test('sirf admin likhen, slow mode', () async {
    await ali.setRules(group, announce: true, slow: 10);
    await until(() => of(omar).announce && of(omar).slow == 10, 'qaida');
    expect((omar.cannotWrite(of(omar)) != null, sara.cannotWrite(of(sara))), (true, null));
    await ali.setRules(group, announce: false, slow: 0);
  });

  test('khud mitne wala message waqt par har jagah se jata hai', () async {
    final c = ali.chats[Store.directId('ali', 'sara')]!, d = sara.chats[c.id]!;
    ali.sendText(c, 'pehle wala');
    await until(() => d.last?.content?.text == 'pehle wala', 'message');
    await sara.enter(d);
    await ali.setTimer(c, 3600);
    await until(() => d.ttl == 3600, 'waqt');
    ali.sendText(c, 'aik ghanta');
    await until(() => d.last?.content?.text == 'aik ghanta' && d.last!.expires != null, 'message');
    sara.expireNow();
    expect(d.items.length, 2);
    Store.now = () => DateTime.now().millisecondsSinceEpoch + 3601000;
    sara.expireNow();
    expect(d.items.values.single.content!.text, 'pehle wala');
    expect(d.last!.content!.text, 'pehle wala');
    Store.now = () => DateTime.now().millisecondsSinceEpoch;
  });

  test('do phone aik hi account: naam aur folder dono par, list ke nishan sirf apne phone par', () async {
    final second = Store(server: Server(server.place), vault: MemoryVault());
    await second.open();
    await second.logIn('ali', 'kaafi lamba password');
    final direct = Store.directId('ali', 'sara');
    ali.keep..name('sara', 'Baji')..saveFolder(null, 'Family', [direct])..front(direct, true)..quiet(direct, true);
    expect((ali.nameOf('sara'), ali.titleOf(ali.chats[direct]!)), ('Baji', 'Baji'));
    await until(() => second.nameOf('sara') == 'Baji' && second.keep.folders.length == 1, 'doosra phone');
    expect((second.keep.isFront(direct), second.keep.isQuiet(direct)), (false, false));
    second.keep.flip(second.keep.folders.single.$1, Store.directId('ali', 'omar'));
    second.keep.name('sara', '');
    await until(() => ali.nameOf('sara') == 'Sara' && ali.keep.folders.single.$2.chats.length == 2, 'wapas pehle par');
    // Tijori se dobara khulne par wahi haal
    await ali.keep.begin();
    expect((ali.keep.isFront(direct), ali.keep.folders.single.$2.name), (true, 'Family'));
    second.server.hangUp(); second.front(false);
  });

  test('archive, na parha, aur mitayi hui chat', () async {
    final direct = Store.directId('ali', 'omar'), c = ali.chats[direct]!, o = omar.chats[direct]!;
    omar.sendText(o, 'pehla'); omar.sendText(o, 'doosra');
    await until(() => c.unread == 2, 'do naye');
    expect(ali.fresh(c), isTrue);
    await ali.readAll(c);
    expect((c.unread, ali.fresh(c)), (0, false));
    await until(() => o.members['ali']!.read >= o.last!.id!, 'omar ko pata chala');
    ali.keep.mark(direct, true);
    expect(ali.fresh(c), isTrue);
    ali.keep.store(direct, true);
    expect((ali.fresh(c), ali.listed('').contains(c), ali.listed('', stored: true).contains(c), ali.listed('omar').contains(c)), (false, false, true, true));
    ali.keep..store(direct, false)..mark(direct, false);
    await ali.dropChat(c);
    await until(() => !ali.listed('').contains(c), 'list se gayi');
    omar.sendText(o, 'phir se');
    await until(() => ali.listed('').contains(c) && c.last?.content?.text == 'phir se', 'naye message par wapas');
    expect(o.items.length, greaterThanOrEqualTo(3)); // omar ke paas sab hai
  });

  test('group mein @username jata hai, naam dikhta hai; rang sab ke alag', () async {
    final c = of(ali);
    ali.sendText(c, 'suno @sara');
    await until(() => of(omar).last?.content?.text == 'suno @sara', 'gaya');
    expect(omar.previewIn(of(omar), of(omar).last!), 'suno @Sara');
    final tints = ali.tintsIn(c);
    expect({...tints.values, ali.tintOf(c)}.length, tints.length + 1);
  });

  test('chat khali karna, contact hatana, group chhorna', () async {
    final d = sara.chats[Store.directId('ali', 'sara')]!;
    await sara.clearChat(d);
    expect((d.items.length, d.last), (0, null));
    await sara.relate('block', 'ali');
    expect(sara.blocked.single.username, 'ali');
    expect(sara.cannotWrite(d), isNotNull);
    await sara.relate('unlink', 'ali');
    expect(sara.blocked, isEmpty);

    await omar.leaveGroup(of(omar));
    expect(omar.chats.containsKey(group.id), isFalse);
    await until(() => group.members.length == 2, 'aik kam');
    await ali.leaveGroup(group);
    await until(() => !sara.chats.containsKey(group.id), 'group khatam');
  });
}
