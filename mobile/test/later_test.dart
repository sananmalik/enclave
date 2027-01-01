// Yaad dihani, baad mein jane wala message, khamosh message, akele mein jawab, parda, message ka link aur export: asal server ke khilaf. Phone (Kotlin) nakli hai.
import 'dart:convert';
import 'dart:io';

import 'package:enclave/look/times.dart';
import 'package:enclave/main.dart';
import 'package:enclave/net/failure.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/chat.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/state/export.dart';
import 'package:enclave/state/format.dart';
import 'package:enclave/state/links.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'tools/kit.dart';

/// Remind.kt ki tarah: waqt guzar chuka ho to dikhata hai aur yaad rakhta hai.
class FakePhone {
  var allowed = true, wiped = 0;
  Map<String, dynamic>? given;
  final told = <String>{}, saved = <(String, String)>[];
  Future<Object?> notices(MethodCall c) async {
    switch (c.method) {
      case 'health': return {'allowed': allowed, 'google': false, 'free': true, 'calls': true};
      case 'exact': return true;
      case 'remind':
        final all = (c.arguments as Map?)?['all'] as String?;
        if (all == null) { wiped++; given = null; told.clear(); return null; }
        given = jsonDecode(all) as Map<String, dynamic>;
        told.addAll([for (final r in given!['list'] as List) if ((r['at'] as int) <= Store.now()) '${r['cid']} ${r['at']}']);
        return told.toList();
    }
    return null;
  }
  List<Map<String, dynamic>> get list => ((given?['list'] ?? const []) as List).cast();
  Future<Object?> files(MethodCall c) async { if (c.method == 'save') { saved.add((c.arguments['name'] as String, await File(c.arguments['path'] as String).readAsString())); return true; } return null; }
}

void main() {
  late TestServer server;
  late Directory box;
  late Store ali, sara, omar;
  late Chat group;
  late int due;
  final phone = FakePhone(), vault = MemoryVault(), made = <Store>[];
  const pass = 'kaafi lamba password';
  Store device(String name, [Vault? v]) { final s = Store(server: Server(server.place), vault: v ?? MemoryVault(), home: Directory('${box.path}/$name/kept')); made.add(s); return s; }
  Chat chat(Store s, String who) => s.chats[Store.directId(s.username, who)]!;
  Future<void> reach(Store from, Chat c, Store to, String text) async { from.sendText(c, text); await until(() => to.chats[c.id]?.last?.content?.text == text && c.last?.id != null, text); }

  setUpAll(() async {
    server = await TestServer.start();
    final ways = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    ways.setMockMethodCallHandler(const MethodChannel('enclave/notices'), phone.notices);
    ways.setMockMethodCallHandler(const MethodChannel('enclave/phone'), phone.files);
    box = await Directory.systemTemp.createTemp('enclave-later-');
    ali = device('ali', vault); sara = device('sara'); omar = device('omar');
    await ali.signUp(who: 'ali', fullName: 'Ali Khan', password: pass, invite: server.invite);
    for (final (s, who) in [(sara, 'sara'), (omar, 'omar')]) { await s.signUp(who: who, fullName: '${who[0].toUpperCase()}${who.substring(1)} Khan', password: pass, invite: (await ali.server.post('invite', {}))['code'] as String); }
    await until(() => ali.contacts.length == 2 && made.every((s) => s.server.isLive), 'dosti');
    group = (await ali.saveGroup(null, newName: 'Dost', add: ['sara', 'omar']))!;
    await until(() => sara.chats[group.id]?.group != null && omar.chats[group.id]?.group != null, 'group');
    // Server 30 second se pehle ka waqt nahi leta: sab se pehle lagao, aakhir mein dekho.
    due = Store.now() + 31500;
    chat(ali, 'sara').hush = true;
    await ali.schedule(chat(ali, 'sara'), '  waqt par  ', due);
    chat(ali, 'sara').hush = false;
  });
  tearDownAll(() async { for (final s in made) { s.server.hangUp(); s.front(false); } await server.close(); await box.delete(recursive: true).then((_) {}, onError: (_) {}); });

  test('baad mein: fehrist, rokna, aur ghalat waqt', () async {
    final c = chat(ali, 'sara');
    await ali.schedule(c, 'kal wala', Store.now() + 86400000);
    final all = await ali.scheduled(c);
    expect([for (final m in all) m.content?.text], ['waqt par', 'kal wala']);
    expect(all.first.due, due);
    await ali.unschedule(all.last.id);
    expect([for (final m in await ali.scheduled(c)) m.content?.text], ['waqt par']);
    expect(await ali.scheduled(group), isEmpty);
    expect(await sara.scheduled(chat(sara, 'ali')), isEmpty, reason: 'sirf apne');
    await expectLater(ali.schedule(c, 'guzra', Store.now() - 5000), throwsA(isA<Failure>()));
  });

  test('yaad dihani: band rehti hai, phone ko likhai nahi jati, waqt par hat jati hai', () async {
    await reach(sara, chat(sara, 'ali'), ali, 'doodh lana hai');
    final c = chat(ali, 'sara'), i = c.last!, at = Store.now() + 3600000;
    ali.reminders.set(i, at, 'doodh lana hai');
    await until(() => phone.list.length == 1, 'phone ko mila');
    expect(phone.list.single, {'cid': i.cid, 'id': i.id, 'chat': c.id, 'at': at, 'name': 'Sara Khan'});
    expect(jsonEncode(phone.given), isNot(contains('doodh')));
    await until(() => Directory('${box.path}/ali/kept-stars').existsSync() && Directory('${box.path}/ali/kept-stars').listSync().isNotEmpty, 'file');
    await Future<void>.delayed(const Duration(milliseconds: 200));
    for (final f in Directory('${box.path}/ali/kept-stars').listSync().whereType<File>()) { final t = await f.readAsString(); expect(t, isNot(anyOf(contains('doodh'), contains(c.id)))); }
    // App dobara khuli: wahi yaad dihani.
    final again = device('ali', vault);
    await again.open();
    expect((again.reminders.open().single.text, again.reminders.open().single.at), ('doodh lana hai', at));
    again..server.hangUp()..front(false);
    // Waqt badla: waqt aate hi notification, fehrist khaali, app ke andar kuch nahi.
    ali.reminders.set(i, Store.now() + 600, 'doodh lana hai');
    await until(() => phone.told.any((t) => t.startsWith(i.cid)) && !ali.reminders.has(i.cid), 'waqt par');
    expect(ali.reminders.missed.value, isEmpty);
    await until(() => phone.list.isEmpty, 'phone se bhi gayi');
  });

  test('notifications band hon to app ke andar; app band rehte hue dikh chuki dobara nahi', () async {
    final i = chat(ali, 'sara').last!;
    phone.allowed = false;
    ali.reminders.set(i, Store.now() + 300, 'andar');
    await until(() => ali.reminders.missed.value.isNotEmpty, 'andar batao');
    expect(ali.reminders.missed.value.single.text, 'andar');
    ali.reminders.missed.value = const [];
    phone.allowed = true;
    expect(ali.reminders.count, 0);
  });

  test('sab ke liye mitaya hua message apni yaad dihani aur sitara le jata hai', () async {
    await reach(sara, chat(sara, 'ali'), ali, 'mitne wala');
    final i = chat(ali, 'sara').last!;
    ali.reminders.set(i, Store.now() + 3600000, 'mitne wala');
    ali.stars.toggle(i);
    await until(() => phone.list.length == 1, 'phone ko mila');
    await sara.deleteForAll(chat(sara, 'ali').last!);
    await until(() => !ali.reminders.has(i.cid) && !ali.stars.has(i.cid) && phone.list.isEmpty, 'gayi');
  });

  test('log out: phone ka alarm khatam, wapas login par yaad dihani wahin', () async {
    final v = MemoryVault(), s = device('sara2', v);
    await s.logIn('sara', pass);
    await until(() => s.chats.values.any((c) => c.last != null), 'list');
    final c = chat(s, 'ali');
    await s.load(c);
    s.reminders.set(c.sorted.firstWhere((i) => i.content?.text == 'doodh lana hai'), Store.now() + 7200000, 'x');
    await until(() => phone.list.length == 1, 'phone ko mila');
    final before = phone.wiped;
    await s.signOut();
    expect((phone.wiped > before, phone.given, s.reminders.count), (true, null, 0));
    await s.logIn('sara', pass);
    expect(s.reminders.open().single.text, 'x');
    await s.signOut();
  });

  test('khamosh bheja hua bhi pohanchta hai (ishara na jana: notices_test)', () async {
    final c = chat(ali, 'sara');
    c.hush = true;
    ali.sendText(c, 'chupke se');
    await until(() => chat(sara, 'ali').last?.content?.text == 'chupke se', 'pohancha');
    c.hush = false;
    ali.sendText(c, 'aik dafa', silent: true);
    await until(() => chat(sara, 'ali').last?.content?.text == 'aik dafa', 'pohancha');
  });

  test('group se akele mein jawab: sirf contact ko, aur jawab mein asal message', () async {
    await reach(omar, omar.chats[group.id]!, sara, 'kaun aa raha hai?');
    await until(() => group.last?.content?.text == 'kaun aa raha hai?', 'ali tak');
    expect(sara.replyAlone(sara.chats[group.id]!.last!), isNull, reason: 'sara aur omar contact nahi');
    final to = ali.replyAlone(group.last!)!;
    expect(to.id, 'ali:omar');
    ali.sendText(to, 'main');
    await until(() => chat(omar, 'ali').last?.content?.text == 'main', 'jawab');
    final q = chat(omar, 'ali').last!.content!.reply!;
    expect((q.from, q.text, q.cid), ('omar', 'kaun aa raha hai?', group.last!.cid));
  });

  test('parda: mere doosre device par bhi, anjaan naam khaali', () async {
    final c = chat(ali, 'sara'), other = device('ali2');
    await other.logIn('ali', pass);
    ali.keep.paper(c.id, 'waves');
    await until(() => other.keep.wallpaper(c.id) == 'waves', 'doosre device par');
    other.keep.paper(c.id, '');
    await until(() => ali.keep.wallpaper(c.id) == '', 'hat gaya');
    await other.signOut();
  });

  test('message ka link: website wali shakal, aur sirf apne server ka', () {
    const o = 'https://enclave.example', cid = 'abcdefghijklmnop_-12';
    expect(messageLink(o, 'ali:sara', cid), '$o/#open=ali%3Asara&message=$cid');
    expect(readMessageLink(messageLink(o, 'ali:sara', cid), o), (chat: 'ali:sara', cid: cid));
    for (final bad in ['https://enclave.example.evil.com/#open=ali%3Asara&message=$cid', 'http://enclave.example/#open=a&message=$cid', '$o/#open=ali%3Asara', '$o/#open=a%2Fb&message=$cid', '$o/#open=a&message=chhota', '$o/#open=%&message=$cid', 'kuch nahi']) { expect(readMessageLink(bad, o), isNull, reason: bad); }
  });

  test('waqt ke alfaz', () {
    final now = DateTime(2027, 1, 1, 15, 30); // jumma
    int at(int d, int h) => DateTime(2027, 1, d, h).millisecondsSinceEpoch;
    expect([whenText(at(1, 21), now), whenText(at(2, 9), now), whenText(at(4, 9), now), whenText(at(20, 9), now)], ['today at 21:00', 'tomorrow at 09:00', 'Monday at 09:00', '20 Jan at 09:00']);
    expect([for (final q in quickTimes(now)) q.name], ['Tonight', 'Tomorrow', 'Monday']);
  });

  test('export: har qism, poori chat, aur adhoori kabhi nahi', () async {
    final c = group;
    await reach(ali, c, sara, '@sara dekho: kal 5 baje');
    ali.sendPoll(c, 'Kahan?', ['Lake', 'Pahar']);
    await until(() => c.last?.content?.kind == 'poll' && c.last?.id != null, 'poll');
    await ali.sendFile(c, kind: 'file', bytes: Uint8List(50), name: 'hisaab.pdf', mime: 'application/pdf', text: 'yeh lo');
    await until(() => c.last?.content?.kind == 'file' && c.last?.id != null, 'file');
    for (var n = 0; n < 55; n++) { ali.sendText(c, 'number $n'); }
    await until(() => c.last?.content?.text == 'number 54' && c.items.values.every((i) => i.id != null), 'sab gaye');
    final s = device('ali3');
    await s.logIn('ali', pass);
    final mine = s.chats[c.id]!;
    expect(await loadWhole(s, mine), isTrue);
    final text = exportText(s, mine);
    expect(text, startsWith('Chat: Dost\nExported from Enclave on '));
    expect(text, contains('] Ali Khan: @Sara Khan dekho: kal 5 baje\n'));
    expect(text, contains('Poll: Kahan?\n   - Lake (0)\n   - Pahar (0)\n'));
    expect(text, contains('Ali Khan: [File: hisaab.pdf] yeh lo\n'));
    expect(text, contains('] Omar Khan: kaun aa raha hai?\n'));
    expect(RegExp(r': number \d+\n').allMatches(text).length, 55);
    expect(text.indexOf('kaun aa raha'), lessThan(text.indexOf('number 54')));
    expect(exportName(s, mine), 'Enclave - Dost.txt');
    await s.signOut();
  });

  testWidgets('screen: yaad dihani lagana, parda, link kholna, khamosh, schedule, export', (t) async {
    Future<void> beat([int n = 10]) async { for (var i = 0; i < n; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 40))); await t.pump(const Duration(milliseconds: 100)); } }
    final c = chat(ali, 'sara');
    late String cid;
    await t.runAsync(() async { await reach(sara, chat(sara, 'ali'), ali, 'meeting 4 baje'); cid = c.last!.cid; await reach(ali, c, sara, messageLink(server.place, c.id, cid)); await ali.signOut(); await ali.logIn('ali', pass); });
    final d = chat(ali, 'sara');
    await t.pumpWidget(EnclaveApp(ali, home: const HomeScreen()));
    await beat(4);
    openChat(t.element(find.byType(HomeScreen)), d);
    await beat();
    await t.longPress(find.textContaining('meeting 4 baje', findRichText: true)); await beat(5);
    await t.tap(find.text('More')); await beat(4);
    await t.ensureVisible(find.text('Remind me')); await t.tap(find.text('Remind me')); await beat(5);
    await t.tap(find.text('In 1 hour')); await beat(4);
    expect(ali.reminders.has(cid), isTrue);
    expect(find.byWidgetPredicate((w) => w is Semantics && w.properties.label == 'Reminder set'), findsWidgets);
    expect(find.textContaining('Reminder set for'), findsOneWidget);

    // Khamosh ki patti, phir schedule likhe hue se.
    await t.enterText(find.byType(EditableText), 'subah bakhair'); await beat(2);
    await t.longPress(find.bySemanticsLabel('Send')); await beat(5);
    expect(find.text('Send without sound'), findsOneWidget);
    await t.tap(find.text('Schedule message')); await beat(6);
    expect(find.text('subah bakhair'), findsNWidgets(2));
    await t.tap(find.text('Tomorrow')); await beat(2);
    await t.tap(find.text('Send tomorrow at 09:00')); await beat(8);
    expect(find.textContaining('Scheduled for'), findsOneWidget);
    expect((d.draft, find.text('subah bakhair').evaluate().length), ('', 0));
    d.hush = true; d.changed(); await beat(4);
    await t.tap(find.text('Sending without sound')); await beat(4);
    expect((d.hush, find.text('Sending without sound').evaluate().length), (false, 0));

    ali.notices.open.value = 'remind:toota hua'; await beat(2); // koi aur app ghalat shakal bheje: kuch nahi hota
    expect(ali.notices.open.value, isNull);
    // Yaad dihani ki notification dabai: seedha us message par.
    ali.notices.open.value = 'remind:${d.id}|${d.items[cid]!.id}|$cid'; await beat(8);
    expect(find.byType(ChatScreen), findsOneWidget);
    expect(find.textContaining('meeting 4 baje', findRichText: true), findsOneWidget);
    await t.runAsync(() async { final all = await ali.scheduled(d); for (final m in all) { if (m.content!.text == 'subah bakhair') await ali.unschedule(m.id); } });

    await t.tap(find.bySemanticsLabel(RegExp('^Sara Khan, .*Info'))); await beat(6);
    await t.ensureVisible(find.text('Wallpaper')); await t.tap(find.text('Wallpaper')); await beat(5);
    await t.tap(find.text('Stars')); await beat(3);
    expect(ali.keep.wallpaper(d.id), 'stars');
    await t.tapAt(const Offset(40, 20)); await beat(5);
    await t.ensureVisible(find.text('Export chat')); await t.tap(find.text('Export chat')); await beat(5);
    expect(phone.saved, isEmpty);
    await t.tap(find.text('Export')); await beat(12);
    expect(phone.saved.single.$1, 'Enclave - Sara Khan.txt');
    expect(phone.saved.single.$2, contains('Sara Khan: meeting 4 baje'));
    expect(Directory(box.path).listSync(recursive: true).where((f) => f.path.endsWith('.txt')), isEmpty, reason: 'nakal baqi nahi');
    ali.reminders.drop([cid]); await beat(2);
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(minutes: 2));
  });

  test('waqt aane par server bhejta hai, aur sara use khol leti hai', () async {
    await until(() => chat(sara, 'ali').items.values.any((i) => i.content?.text == 'waqt par') || chat(sara, 'ali').last?.content?.text == 'waqt par', 'waqt par', seconds: 50);
    expect(Store.now(), greaterThanOrEqualTo(due));
    expect([for (final m in await ali.scheduled(chat(ali, 'sara'))) m.content?.text], isNot(contains('waqt par')));
  }, timeout: const Timeout(Duration(seconds: 60)));
}
