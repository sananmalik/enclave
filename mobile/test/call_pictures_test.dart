// Call ki screens: tasveerein, aur woh cheezein jo sirf screen par hoti hain (back, patti, awaz ka paigham). PICTURES=folder ONLY=regex flutter test test/call_pictures_test.dart
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/look/call_scene.dart';
import 'package:enclave/look/character.dart';
import 'package:enclave/look/sky.dart';
import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/call.dart';
import 'package:enclave/screens/chat.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/screens/privacy.dart';
import 'package:enclave/state/calls.dart';
import 'package:enclave/state/lock.dart';
import 'package:enclave/state/models.dart';
import 'package:enclave/state/skin.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'tools/fakecall.dart';
import 'tools/kit.dart';

const _two = (all: [(id: 'e', kind: 'ear', name: ''), (id: 's', kind: 'speaker', name: '')], now: 'e');
const _more = (all: [(id: 'b', kind: 'bluetooth', name: 'Buds Pro'), (id: 'e', kind: 'ear', name: ''), (id: 's', kind: 'speaker', name: '')], now: 'b');

void main() {
  final out = Platform.environment['PICTURES'], only = Platform.environment['ONLY'];
  testWidgets('call', (t) async {
    t.view..physicalSize = const Size(390 * 2, 844 * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40);
    HttpOverrides.global = null;
    debugDisableShadows = false;
    late TestServer server;
    late Store ali, sara, omar;
    late Chat one, group;
    final sounds = {for (final n in ['ali', 'sara', 'omar']) n: FakeSound()}, board = GlobalKey();
    await t.runAsync(() async {
      Future<void> font(String family, String path) async { final f = File(path); if (f.existsSync()) await (FontLoader(family)..addFont(Future.value(ByteData.sublistView(f.readAsBytesSync())))).load(); }
      for (final w in [400, 500, 600, 700, 800]) { await font('Baloo', 'fonts/Baloo-$w.ttf'); }
      server = await TestServer.start();
      Store phone(String who) => Store(server: Server(server.place), vault: MemoryVault(), sound: sounds[who]);
      ali = phone('ali'); sara = phone('sara'); omar = phone('omar');
      const pass = 'kaafi lamba password';
      await ali.signUp(who: 'ali', fullName: 'Ali Raza', password: pass, invite: server.invite);
      Future<String> invite() async => (await ali.server.post('invite', {}))['code'] as String;
      await Future.wait([sara.signUp(who: 'sara', fullName: 'Sara Khan', password: pass, invite: await invite()), omar.signUp(who: 'omar', fullName: 'Omar Sheikh', password: pass, invite: await invite())]);
      await until(() => ali.contacts.length == 2 && [ali, sara, omar].every((s) => s.server.isLive), 'dosti');
      one = ali.chats[Store.directId('ali', 'sara')]!;
      group = (await ali.saveGroup(null, newName: 'Weekend trip', add: ['sara', 'omar']))!;
      await until(() => sara.chats[group.id]?.group != null && omar.chats[group.id]?.group != null, 'group');
      ali.sendText(one, 'Salam! Are you free for a call?');
      await until(() => one.last?.id != null, 'message');
    });
    sounds['ali']!.outlets.value = _two;
    final wrong = <String>[];
    Future<void> settle([int n = 10]) async { for (var i = 0; i < n; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20))); await t.pump(const Duration(milliseconds: 110)); } }
    bool skip(String name) => only != null && !name.contains(RegExp(only));
    Future<void> shot(String name, {Widget screen = const HomeScreen(), bool dark = false, int hour = 11, double text = 1, Skin? skin, Size? size, bool whole = false, Future<void> Function()? then}) async {
      if (skip(name)) return;
      Sky.clock = () => DateTime(2026, 6, 10, hour);
      t.platformDispatcher.textScaleFactorTestValue = text;
      t.view.physicalSize = (size ?? const Size(390, 844)) * 2;
      await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(ali, key: ValueKey('$name$dark'), mode: dark ? ThemeMode.dark : ThemeMode.light, skin: skin, home: whole ? null : screen)));
      await settle();
      if (then != null) { try { await then(); } catch (e) { wrong.add('$name: ${'$e'.split('\n').take(3).join(' ')}'); } await settle(8); }
      Object? e; while ((e = t.takeException()) != null) { wrong.add('$name: ${'$e'.split('\n').take(3).join(' ')}'); }
      if (out == null) return;
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
        File('$out/$name${dark ? '-dark' : ''}.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }
    /// Banayi hui call: har haal asal ghanti ke intezar ke baghair.
    void put(Stage stage, {bool sent = true, int ago = 0, void Function(Call c)? but, List<Mate>? folk, Chat? chat}) {
      final c = Call(id: 'x${stage.name}${folk?.length}', chat: (chat ?? one).id, who: 'sara', out: sent, stage: stage, folk: folk);
      if (ago > 0) c.since = Store.now() - ago * 1000;
      but?.call(c);
      ali.calls.now = c;
    }
    void none() => ali.calls.now = null;

    // ---------- do log ----------
    for (final dark in const [false, true]) {
      put(Stage.incoming, sent: false); await shot('in', dark: dark);
      put(Stage.ringing); await shot('out', dark: dark);
      put(Stage.on, ago: 83, but: (c) => c..muted = true..hushed = true); await shot('muted', dark: dark);
    }
    put(Stage.incoming, sent: false); await shot('in-dusk', hour: 18); await shot('in-night', hour: 22); await shot('in-dawn', hour: 6);
    put(Stage.on, ago: 754, but: (c) => c.weak = Weak.them); await shot('weak');
    put(Stage.again, ago: 754, but: (c) => c.weak = Weak.me); await shot('again');
    put(Stage.over, ago: 90, but: (c) => c.note = 'Call ended'); await shot('ended');
    put(Stage.over, but: (c) => c..note = 'No answer'..again = true); await shot('missed');
    put(Stage.over, but: (c) => c..note = 'Could not connect'..again = true..broke = true..tip = 'These two networks did not allow a direct call. Try another Wi-Fi or mobile data.'); await shot('failed');
    put(Stage.on, ago: 40); sounds['ali']!.outlets.value = _more;
    await shot('sound', then: () => t.tap(find.bySemanticsLabel('Sound')));
    sounds['ali']!.outlets.value = _two;
    await shot('small-phone', size: const Size(340, 600)); await shot('tall-phone', size: const Size(400, 900)); await shot('big-text', text: 1.6); await shot('wide', size: const Size(844, 390));
    await shot('black', dark: true, skin: Skin(MemoryVault(), mode: ThemeMode.dark)..set(black: true)); await shot('paint', skin: Skin(MemoryVault(), mode: ThemeMode.light)..set(paint: 'rose'));
    for (final dark in const [false, true]) { put(Stage.on, ago: 40, but: (c) => c.small = true); await shot('bar', dark: dark); await shot('bar-chat', dark: dark, screen: ChatScreen(one)); }
    put(Stage.incoming, sent: false, but: (c) => c.small = true); await shot('bar-in', screen: ChatScreen(one));
    none();

    // Khatam par yahin se awaz ka paigham.
    if (!skip('note')) {
      t.binding.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('enclave/phone'), (c) async => switch (c.method) { 'mic' => 'yes', 'level' => 9000 + (DateTime.now().millisecond * 13) % 9000, _ => null });
      put(Stage.over, but: (c) => c..note = 'No answer'..again = true);
      await shot('note', then: () async { await t.tap(find.bySemanticsLabel('Voice note')); await settle(20); expect(find.text('Voice note for Sara'), findsOneWidget); });
      await t.tap(find.bySemanticsLabel('Discard')); await settle(4);
      expect(find.bySemanticsLabel('Call again'), findsOneWidget);
      none();
    }

    // Asal call: awaz se dhaaga hilta hai; back patti banata hai; patti wapas kholti hai.
    if (!skip('talk')) {
      await t.runAsync(() async { ali.calls.start(one); await until(() => sara.calls.now?.stage == Stage.incoming, 'ghanti'); await sara.calls.answer(); await until(() => ali.calls.now?.stage == Stage.on && sara.calls.now?.stage == Stage.on, 'jure'); });
      sounds['sara']!.voice = .34;
      for (final dark in const [false, true]) { await shot('talk', dark: dark, then: () => settle(12)); }
      await shot('laugh', then: () async { ali.calls.laugh(); await settle(1); final faces = t.widgetList<Character>(find.descendant(of: find.byType(CallStage), matching: find.byType(Character))); expect(faces.map((f) => f.glad), [true, true], reason: 'dono hanste hain'); });
      await t.binding.handlePopRoute(); await settle(6);
      expect((ali.calls.now!.small, find.bySemanticsLabel('Open the call with Sara Khan').evaluate().length), (true, 1));
      await t.binding.handlePopRoute(); await settle(4);
      expect(ali.calls.now!.stage, Stage.on, reason: 'back se call nahi katti');
      await t.tap(find.bySemanticsLabel('Open the call with Sara Khan')); await settle(6);
      expect(ali.calls.now!.small, false);
      await t.tap(find.bySemanticsLabel('Speaker')); await settle(2);
      expect(sounds['ali']!.picked.last, 's');
      await t.tap(find.bySemanticsLabel('Chat')); await settle(8);
      expect((ali.calls.now!.small, ali.current?.id, find.byType(ChatScreen).evaluate().length), (true, one.id, 1), reason: 'chat khuli, call patti mein');
      await t.tap(find.bySemanticsLabel('End call')); await settle(20);
      expect(ali.calls.busy, false);
      await t.runAsync(() => until(() => !sara.calls.busy, 'khatam'));
      ali.calls.leave(); sara.calls.leave();
      sounds['sara']!.voice = 0;
    }

    // ---------- group ----------
    const names = ['Sara Khan', 'Omar Sheikh', 'Hina Malik', 'Bilal Ahmed', 'Zara Ali', 'Danish Iqbal', 'Noor Fatima'], users = ['sara', 'omar', 'hina', 'bilal', 'zara', 'danish', 'noor'];
    for (final (i, u) in users.indexed) { if (i > 1) { ali.people[u] = Person(username: u, realName: names[i], publicKey: '', shared: Uint8List(32), online: i.isEven); group.members[u] = group.members['sara']!; } }
    Mate mate(int i, [MateStage stage = MateStage.on]) => (who: users[i], stage: stage, hushed: i == 2, rough: i == 4);
    for (final dark in const [false, true]) {
      put(Stage.on, ago: 200, chat: group, folk: [mate(0), mate(1)]); await shot('group-3', dark: dark);
      put(Stage.on, ago: 200, chat: group, folk: [for (var i = 0; i < 7; i++) mate(i)]); await shot('group-8', dark: dark);
    }
    put(Stage.incoming, sent: false, chat: group, folk: [mate(0)]); await shot('group-in');
    put(Stage.on, chat: group, folk: [mate(0, MateStage.ringing), mate(1, MateStage.ringing)]); await shot('group-ring');
    put(Stage.on, ago: 30, chat: group, folk: [mate(0), mate(1, MateStage.ringing), mate(3, MateStage.joining), mate(4, MateStage.again)]);
    await shot('group-ask', then: () => t.tap(find.bySemanticsLabel('Ring someone')));
    put(Stage.on, ago: 200, chat: group, folk: [for (var i = 0; i < 7; i++) mate(i)]); await shot('group-small', size: const Size(340, 600)); await shot('group-text', text: 1.6); await shot('group-wide', size: const Size(844, 390));
    put(Stage.on, ago: 200, chat: group, folk: [mate(0), mate(1)], but: (c) => c.small = true); await shot('group-bar', screen: ChatScreen(group));
    none();
    for (final (i, u) in users.indexed) { if (i > 1) { ali.people.remove(u); group.members.remove(u); } }
    ali.calls.rooms[group.id] = Room.read({'chat': group.id, 'id': 'r', 'v': 1, 'by': 'sara', 'folk': [{'u': 'sara', 'seat': 'a', 'n': 1}, {'u': 'omar', 'seat': 'b', 'n': 2}], 'ring': const <Object>[]})!;
    for (final dark in const [false, true]) { await shot('join', dark: dark, screen: ChatScreen(group)); }

    // ---------- Calls, Later, Privacy, taala ----------
    if (!skip('calls')) await t.runAsync(() async { sara.sendCall(one.id, 'missed', 0); await until(() => one.last?.content?.how == 'missed', 'missed'); omar.sendCall(Store.directId('ali', 'omar'), 'ended', 340); await until(() => ali.chats[Store.directId('ali', 'omar')]!.last?.content?.how == 'ended', 'ended'); });
    for (final dark in const [false, true]) { await shot('calls', dark: dark, screen: const HomeScreen(tab: 2)); }
    await shot('calls-text', text: 1.5, screen: const HomeScreen(tab: 2));
    await shot('direct', screen: ChatScreen(one));
    for (final dark in const [false, true]) { await shot('later', dark: dark, screen: Builder(builder: (context) => Scaffold(body: Center(child: TextButton(onPressed: () => callLater(context, one), child: const Text('khol'))))), then: () => t.tap(find.text('khol'))); }
    await shot('privacy', screen: const Privacy());
    if (!skip('lock')) {
      await t.runAsync(() async { await AppLock.it.load(ali.vault); await AppLock.it.set('1234'); }); // is ke baad har taala isi app ka
      put(Stage.incoming, sent: false); await shot('lock', whole: true); 
      put(Stage.on, ago: 61); await shot('lock-on', whole: true, dark: true);
      none();
      await t.runAsync(AppLock.it.remove);
    }
    t.platformDispatcher.clearTextScaleFactorTestValue();
    Sky.clock = DateTime.now;
    debugDisableShadows = true;
    await t.pumpWidget(const SizedBox());
    await t.runAsync(() async { for (final s in [ali, sara, omar]) { s.front(false); s.server.hangUp(); } await server.close(); });
    await t.pump(const Duration(minutes: 2));
    expect(wrong, isEmpty);
  });
}
