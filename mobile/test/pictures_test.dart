// Screens ki tasveerein, asal font ke sath: PICTURES=folder flutter test test/pictures_test.dart
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/account.dart';
import 'package:enclave/screens/chat.dart';
import 'package:enclave/screens/forgot.dart';
import 'package:enclave/screens/gate.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/screens/info.dart';
import 'package:enclave/screens/login.dart';
import 'package:enclave/screens/search.dart';
import 'package:enclave/screens/people.dart';
import 'package:enclave/screens/send.dart' show Attach;
import 'package:enclave/screens/signup.dart';
import 'package:enclave/screens/story.dart';
import 'package:enclave/screens/welcome.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'tools/kit.dart';

void main() {
  final out = Platform.environment['PICTURES'], data = Platform.environment['DATA'];
  late TestServer server;
  late Store store;
  final board = GlobalKey();

  Future<void> font(String family, String path) async { final f = File(path); if (f.existsSync()) await (FontLoader(family)..addFont(Future.value(ByteData.sublistView(f.readAsBytesSync())))).load(); }

  testWidgets('tasveerein', (t) async {
    t.view..physicalSize = const Size(393 * 2, 852 * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40);
    HttpOverrides.global = null;
    await t.runAsync(() async {
      for (final w in [400, 500, 600, 700, 800]) { await font('Baloo', 'fonts/Baloo-$w.ttf'); }
      await font('MaterialIcons', '${Platform.resolvedExecutable.replaceAll(r'\', '/').split('/bin/cache/').first}/bin/cache/artifacts/material_fonts/materialicons-regular.otf');
      await font('Noto Color Emoji', 'C:/Windows/Fonts/seguiemj.ttf'); // sirf tasveer ke liye; phone apne emoji khud rakhta hai
      server = await TestServer.start(data);
      store = Store(server: Server(server.place), vault: MemoryVault());
      await store.open();
      await store.logIn(Platform.environment['WHO'] ?? 'ali', 'temporary test pass 1');
    });
    Future<void> shot(String name, Widget? screen, {bool dark = false, Store? s, Future<void> Function()? then, bool image = false}) async {
      await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(s ?? store, key: ValueKey('$name$dark'), mode: dark ? ThemeMode.dark : ThemeMode.light, home: screen)));
      for (var i = 0; i < 12; i++) { await t.pump(const Duration(milliseconds: 120)); }
      if (then != null) { await then(); for (var i = 0; i < 8; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 40))); await t.pump(const Duration(milliseconds: 120)); } }
      final e = t.takeException();
      if (e != null) stderr.writeln('$name${dark ? ' dark' : ''}: $e');
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
        File('$out/$name${dark ? '-dark' : ''}.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }

    final blank = Store(server: Server(server.place), vault: MemoryVault())..phase = Phase.out;
    for (final at in const [.16, .3, .64, 1.0]) { await shot('open-${(at * 100).round()}', Opening(at: at)); }
    for (final dark in const [false, true]) {
      await shot('welcome', const Welcome(still: true), dark: dark, s: blank);
      await shot('login', const LogIn(username: 'naveed'), dark: dark, s: blank, then: () async { await t.enterText(find.byType(EditableText).last, 'temporary pas'); });
      await shot('home', const HomeScreen(), dark: dark);
      final busy = store.chats.values.where((c) => c.last?.id != null && !store.isOwn(c)).toList()..sort((a, b) => b.last!.id!.compareTo(a.last!.id!));
      for (final (n, c) in busy.take(3).indexed) { await shot('chat$n', ChatScreen(c), dark: dark, then: () async { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 500))); }); }
    }
    await shot('signup', const SignUp(), s: blank, then: () async { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 300))); await t.pump(); await t.enterText(find.byType(EditableText).at(0), 'Naveed Ahmed'); await t.enterText(find.byType(EditableText).at(1), 'naveed'); });
    await shot('code', CodeStep(email: 'naveed@example.com', onCode: (_) async {}, onAgain: () async {}, onBack: () {}), s: blank, then: () async { await t.enterText(find.byType(EditableText), '482'); });
    await shot('password', const NewPassword());
    await shot('forgot', const Forgot(start: 'naveed'), s: blank);
    await shot('attach', const Scaffold(body: Align(alignment: Alignment.bottomCenter, child: Attach())));
    final group = store.chats.values.where((c) => c.isGroup).firstOrNull;
    if (group != null) { for (final dark in const [false, true]) { await shot('group', ChatInfo(group), dark: dark); } await shot('group-chat', ChatScreen(group), then: () async { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 500))); }); await shot('search', SearchPage(group), then: () async { await t.enterText(find.byType(EditableText), 'a'); await t.pump(const Duration(milliseconds: 300)); await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 400))); }); }
    await shot('new-group', const GroupForm(), then: () async { await t.enterText(find.byType(EditableText).first, 'Chai club'); await t.tap(find.text('People')); });
    await shot('person', ChatInfo(store.chats.values.firstWhere((c) => !c.isGroup && !store.isOwn(c))));
    if (store.stories.isEmpty) stderr.writeln('koi story nahi');
    for (final (n, x) in store.tellers.take(2).indexed) { await shot('story$n', StoryPage(x.who), then: () async { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 300))); }); }
    await shot('story-new', const Scaffold(body: Align(alignment: Alignment.bottomCenter, child: StoryMaker())), then: () async { await t.enterText(find.byType(EditableText), 'Chai time'); });
    await shot('people', const Scaffold(body: Align(alignment: Alignment.bottomCenter, child: People())));
    await t.pumpWidget(const SizedBox());
    await t.runAsync(() async { store.front(false); store.server.hangUp(); await store.signOut(); await server.close(); });
    await t.pump(const Duration(minutes: 2));
  }, skip: out == null || data == null);
}
