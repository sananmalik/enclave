// Nishan jahan jahan nazar aata hai, aur khulne ki harkat ke lamhe: PICTURES=folder flutter test test/logo_pictures_test.dart
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/look/logo.dart';
import 'package:enclave/look/theme.dart';
import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/gate.dart';
import 'package:enclave/screens/login.dart';
import 'package:enclave/screens/welcome.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  final out = Platform.environment['PICTURES'];
  testWidgets('nishan', (t) async {
    t.view..physicalSize = const Size(393 * 2, 852 * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40);
    final board = GlobalKey(), blank = Store(server: Server('http://127.0.0.1:9'), vault: MemoryVault())..phase = Phase.out;
    await t.runAsync(() async { for (final w in [400, 500, 600, 700, 800]) { await (FontLoader('Baloo')..addFont(Future.value(ByteData.sublistView(File('fonts/Baloo-$w.ttf').readAsBytesSync())))).load(); } });
    Future<void> shot(String name, Widget screen, {bool dark = false, Duration step = const Duration(milliseconds: 120), int steps = 12}) async {
      await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(blank, key: ValueKey('$name$dark'), mode: dark ? ThemeMode.dark : ThemeMode.light, home: screen)));
      for (var i = 0; i < steps; i++) { await t.pump(step); }
      expect(t.takeException(), isNull, reason: name);
      if (out == null) return;
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 1);
        File('$out/$name${dark ? '-dark' : ''}.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }

    for (final at in const [.12, .24, .33, .42, .64, 1.0]) { await shot('open-${(at * 100).round()}', Opening(at: at)); }
    for (final ms in const [16, 100, 420]) { await shot('rise-$ms', Welcome(key: ValueKey(ms), rise: true), step: Duration(milliseconds: ms), steps: 1); }
    for (final dark in const [false, true]) {
      await shot('welcome', const Welcome(still: true), dark: dark);
      await shot('login', const LogIn(username: 'naveed'), dark: dark);
      await shot('looks', Builder(builder: (context) => Scaffold(backgroundColor: Palette.of(context).ground, body: const Center(child: Wrap(spacing: 20, runSpacing: 20, children: [
        Logo(size: 160, lively: false), Logo(size: 160, look: Offset(-1, 0), lively: false), Logo(size: 160, look: Offset(1, 1), lively: false), Logo(size: 160, shut: true, lively: false), Logo(size: 26, lively: false),
      ])))), dark: dark);
    }
    t.view.physicalSize = const Size(320 * 2, 568 * 2);
    await shot('welcome-small', const Welcome(still: true));
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(minutes: 2));
  });
}
