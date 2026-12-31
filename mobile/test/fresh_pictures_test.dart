// "Naya version" ka card har haal mein, aur us ke button: PICTURES=folder flutter test test/fresh_pictures_test.dart
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/look/sky.dart';
import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/about.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/state/fresh.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'tools/kit.dart';

void main() {
  final out = Platform.environment['PICTURES'];
  testWidgets('naya version', (t) async {
    t.view..physicalSize = const Size(390 * 2, 844 * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40);
    HttpOverrides.global = null;
    debugDisableShadows = false;
    Sky.clock = () => DateTime(2026, 6, 10, 11);
    const offer = (version: '0.2.0', size: 34800000, sha: '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff', notes: ['Voice calls, for two people or a group of up to 8', 'The same logo as the web app', 'Answering a call right after the internet comes back now works every time']);
    late TestServer server;
    late Store s;
    final board = GlobalKey(), wrong = <String>[];
    await t.runAsync(() async {
      for (final w in [400, 500, 600, 700, 800]) { await (FontLoader('Baloo')..addFont(Future.value(ByteData.sublistView(File('fonts/Baloo-$w.ttf').readAsBytesSync())))).load(); }
      // Server ke paas asal mein yehi file hai: About har dafa dobara poochta hai.
      final room = await Directory.systemTemp.createTemp('enclave-fresh-');
      addTearDown(() => room.delete(recursive: true).then((_) {}, onError: (_) {}));
      await File('${room.path}/enclave-0.2.0.apk').writeAsBytes(Uint8List(offer.size));
      await File('${room.path}/app.json').writeAsString(jsonEncode({'version': offer.version, 'date': 0, 'notes': offer.notes, 'size': offer.size, 'sha256': offer.sha}));
      server = await TestServer.start(null, false, room.path);
      s = Store(server: Server(server.place), vault: MemoryVault());
      await s.signUp(who: 'ali', fullName: 'Ali Raza', password: 'kaafi lamba password', invite: server.invite);
      await until(() => s.server.isLive, 'connection');
      await s.update.check(now: true);
      expect(s.update.offer?.notes, offer.notes);
    });
    final f = s.update;
    void at(Stage step, {double moved = 0, String? error}) { f..offer = offer..step = step..moved = moved..error = error; }
    Future<void> shot(String name, Widget screen, {bool dark = false, double text = 1, Size size = const Size(390, 844), Future<void> Function()? then}) async {
      t.platformDispatcher.textScaleFactorTestValue = text;
      t.view.physicalSize = size * 2;
      await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(s, key: ValueKey('$name$dark'), mode: dark ? ThemeMode.dark : ThemeMode.light, home: screen)));
      for (var i = 0; i < 8; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 15))); await t.pump(const Duration(milliseconds: 120)); }
      if (then != null) { await then(); for (var i = 0; i < 5; i++) { await t.pump(const Duration(milliseconds: 120)); } }
      Object? e; while ((e = t.takeException()) != null) { wrong.add('$name: ${'$e'.split('\n').take(3).join(' ')}'); }
      if (out == null) return;
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
        File('$out/$name${dark ? '-dark' : ''}.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }

    for (final dark in const [false, true]) {
      at(Stage.offered);
      await shot('offered', const HomeScreen(), dark: dark);
      await shot('open', const HomeScreen(), dark: dark, then: () => t.tap(find.text('What is new')));
      await shot('about', const About(), dark: dark);
      at(Stage.loading, moved: .42);
      await shot('loading', const HomeScreen(), dark: dark);
      at(Stage.ready);
      await shot('ready', const HomeScreen(), dark: dark);
    }
    await shot('ready-late', const HomeScreen(), then: () async => expect(find.bySemanticsLabel('Not now'), findsNothing));
    at(Stage.offered, error: 'The download stopped. Press again to go on from there.');
    await shot('error', const HomeScreen());
    at(Stage.loading, moved: .42);
    await shot('big-text', const HomeScreen(), text: 1.6, size: const Size(330, 700));
    // "Not now": card hat jata hai, About mein rehta hai
    at(Stage.offered);
    await shot('later', const HomeScreen(), then: () async { await t.tap(find.bySemanticsLabel('Not now')); await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 30))); await t.pump(const Duration(milliseconds: 400)); expect(find.text('Download latest version'), findsNothing); });
    await shot('later-about', const About(), then: () async => expect(find.text('Download latest version'), findsOneWidget));
    debugDisableShadows = true;
    expect(wrong, isEmpty);
    await t.pumpWidget(const SizedBox());
    t.platformDispatcher.clearTextScaleFactorTestValue();
    await t.runAsync(() async { s.front(false); s.server.hangUp(); await s.signOut(); await server.close(); });
    await t.pump(const Duration(minutes: 2));
  });
}
