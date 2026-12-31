// Sirf ghar ke safhon ki tasveerein, website ki tasveeron ke saath rakhne ke liye: PICTURES=folder DATA=folder WHO=ali flutter test test/home_pictures_test.dart
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/look/sky.dart';
import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/screens/you.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'tools/kit.dart';

void main() {
  final out = Platform.environment['PICTURES'], data = Platform.environment['DATA'], who = Platform.environment['WHO'] ?? 'ali';
  testWidgets('ghar', (t) async {
    t.view..physicalSize = const Size(390 * 2, 844 * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40);
    HttpOverrides.global = null;
    debugDisableShadows = false;
    late TestServer server;
    late Store store;
    final board = GlobalKey();
    await t.runAsync(() async {
      Future<void> font(String family, String path) async { final f = File(path); if (f.existsSync()) await (FontLoader(family)..addFont(Future.value(ByteData.sublistView(f.readAsBytesSync())))).load(); }
      for (final w in [400, 500, 600, 700, 800]) { await font('Baloo', 'fonts/Baloo-$w.ttf'); }
      await font('MaterialIcons', '${Platform.resolvedExecutable.replaceAll(r'\', '/').split('/bin/cache/').first}/bin/cache/artifacts/material_fonts/materialicons-regular.otf');
      await font('Noto Color Emoji', 'C:/Windows/Fonts/seguiemj.ttf');
      server = await TestServer.start(data);
      store = Store(server: Server(server.place), vault: MemoryVault());
      await store.open();
      await store.logIn(who, 'temporary test pass 1');
      await store.loadWeek();
      await store.loadStories();
    });
    final wrong = <String>[];
    Future<void> shot(String name, Widget screen, {bool dark = false, double text = 1, Future<void> Function()? then}) async {
      t.platformDispatcher.textScaleFactorTestValue = text;
      await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(store, key: ValueKey('$name$dark$text'), mode: dark ? ThemeMode.dark : ThemeMode.light, home: screen)));
      for (var i = 0; i < 12; i++) { await t.pump(const Duration(milliseconds: 120)); }
      if (then != null) { await then(); for (var i = 0; i < 8; i++) { await t.pump(const Duration(milliseconds: 120)); } }
      final e = t.takeException();
      if (e != null) wrong.add('$name: ${'$e'.split('\n').first}');
      if (out == null) return;
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
        File('$out/$name${dark ? '-dark' : ''}.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }

    for (final (hour, dark) in const [(17, false), (17, true)]) {
      Sky.clock = () => DateTime(2027, 1, 20, hour, 30);
      for (final (i, n) in const ['chats', 'stories', 'calls', 'wall'].indexed) { await shot(n, HomeScreen(tab: i), dark: dark); }
      await shot('large', const HomeScreen(large: true), dark: dark);
      await shot('settings', const You(), dark: dark);
    }
    for (final (n, hour) in const [('dawn', 6), ('day', 12), ('night', 22)]) { Sky.clock = () => DateTime(2027, 1, 20, hour, 30); await shot('sky-$n', const HomeScreen()); }
    await shot('scrolled', const HomeScreen(), then: () async { await t.drag(find.byType(CustomScrollView).first, const Offset(0, -260)); });
    await shot('search', const HomeScreen(), then: () async { await t.tap(find.bySemanticsLabel('Search')); await t.pump(const Duration(milliseconds: 300)); await t.enterText(find.byType(EditableText), 'a'); });
    for (final d in const [false, true]) { await shot('plus', const HomeScreen(), dark: d, then: () async { await t.tapAt(const Offset(195, 844 - 52)); }); }
    await shot('small', const HomeScreen(), then: () async { t.view.physicalSize = const Size(320 * 2, 640 * 2); });
    t.view.physicalSize = const Size(390 * 2, 844 * 2);
    await shot('big-text', const HomeScreen(), text: 1.4);
    // Menu se har safha, aur wapas
    await shot('tour', const HomeScreen(), then: () async { for (final n in ['Wall', 'Stories', 'Calls', 'Chats']) { await t.tap(find.bySemanticsLabel(RegExp('^$n')).last); await t.pump(const Duration(milliseconds: 60)); await t.pump(const Duration(milliseconds: 500)); } });
    t.platformDispatcher.clearTextScaleFactorTestValue();
    Sky.clock = DateTime.now;
    debugDisableShadows = true;
    await t.pumpWidget(const SizedBox());
    await t.runAsync(() async { store.front(false); store.server.hangUp(); await store.signOut(); await server.close(); });
    await t.pump(const Duration(minutes: 2));
    expect(wrong, isEmpty);
  }, skip: data == null);
}
