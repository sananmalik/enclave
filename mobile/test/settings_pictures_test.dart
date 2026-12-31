// Settings ke sab safhon ki tasveerein: PICTURES=folder DATA=folder [ONLY=regex] flutter test test/settings_pictures_test.dart
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/look/aim.dart';
import 'package:enclave/main.dart';
import 'package:enclave/native/phone.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/about.dart';
import 'package:enclave/screens/bell.dart';
import 'package:enclave/screens/hide.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/screens/lock.dart';
import 'package:enclave/screens/looks.dart';
import 'package:enclave/screens/maker.dart';
import 'package:enclave/screens/pin.dart';
import 'package:enclave/screens/privacy.dart';
import 'package:enclave/screens/profile.dart';
import 'package:enclave/screens/report.dart';
import 'package:enclave/screens/security.dart';
import 'package:enclave/screens/storage.dart';
import 'package:enclave/screens/you.dart';
import 'package:enclave/state/lock.dart';
import 'package:enclave/state/skin.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:local_auth/local_auth.dart';
import 'package:material_ui/material_ui.dart';

import 'tools/kit.dart';

class _Finger implements LocalAuthentication {
  @override
  Future<List<BiometricType>> getAvailableBiometrics() async => [BiometricType.strong];
  @override
  Future<bool> isDeviceSupported() async => true;
  @override
  Future<bool> authenticate({required String localizedReason, Iterable<Object> authMessages = const [], bool biometricOnly = false, bool sensitiveTransaction = true, bool persistAcrossBackgrounding = false}) async => false;
  @override
  dynamic noSuchMethod(Invocation i) => super.noSuchMethod(i);
}

void main() {
  final out = Platform.environment['PICTURES'], data = Platform.environment['DATA'], only = RegExp(Platform.environment['ONLY'] ?? '');
  final board = GlobalKey();
  Future<void> font(String family, String path) async { final f = File(path); if (f.existsSync()) await (FontLoader(family)..addFont(Future.value(ByteData.sublistView(f.readAsBytesSync())))).load(); }

  testWidgets('settings', (t) async {
    late TestServer server;
    late Store store;
    debugDisableShadows = false;
    void tall(double high) { t.view..physicalSize = Size(393 * 2, high * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40); }
    HttpOverrides.global = null;
    Finger.auth = _Finger();
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('enclave/phone'), (call) async => call.method == 'about' ? 'Android 16, Infinix X6853' : null);
    var health = {'allowed': true, 'google': true, 'free': true, 'calls': true};
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('enclave/notices'), (call) async => switch (call.method) { 'health' => health, 'register' => 'https://fcm.googleapis.com/fcm/send/${'a' * 40}', _ => null });
    await t.runAsync(() async {
      for (final w in [400, 500, 600, 700, 800]) { await font('Baloo', 'fonts/Baloo-$w.ttf'); }
      await font('MaterialIcons', '${Platform.resolvedExecutable.replaceAll(r'\', '/').split('/bin/cache/').first}/bin/cache/artifacts/material_fonts/materialicons-regular.otf');
      await font('Noto Color Emoji', 'C:/Windows/Fonts/seguiemj.ttf');
      server = await TestServer.start(data);
      store = Store(server: Server(server.place), vault: MemoryVault());
      await store.open();
      await store.logIn(Platform.environment['WHO'] ?? 'ali', 'temporary test pass 1');
      await AppLock.it.load(store.vault);
    });
    Future<void> beat([int n = 8]) async { for (var i = 0; i < n; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 25))); await t.pump(const Duration(milliseconds: 120)); } }
    Future<void> shot(String name, Widget screen, {String paint = 'enclave', bool dark = false, bool black = false, double high = 852, Future<void> Function()? then}) async {
      if (!only.hasMatch(name)) return;
      tall(high);
      final skin = Skin(MemoryVault(), mode: dark ? ThemeMode.dark : ThemeMode.light)..set(paint: paint, black: black);
      await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(store, key: ValueKey(name), skin: skin, home: screen)));
      await beat(14);
      if (then != null) { await then(); await beat(); }
      final e = t.takeException();
      if (e != null) stderr.writeln('$name: $e');
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 1.4);
        File('$out/$name.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }
    Widget opens(Future<void> Function(BuildContext) how) => Builder(builder: (context) { WidgetsBinding.instance.addPostFrameCallback((_) => how(context)); return const Scaffold(body: SizedBox.expand()); });

    await shot('you', const You(), high: 1060);
    await shot('you-dark', const You(), high: 1060, dark: true);
    await shot('you-black', const You(), high: 1060, dark: true, black: true);
    await shot('you-find', const You(), then: () => t.enterText(find.byType(EditableText), 'pho'));
    for (final x in ['ocean', 'forest', 'grape', 'rose', 'clay']) { await shot('you-$x', const You(), paint: x); await shot('home-$x', const HomeScreen(), paint: x); await shot('home-$x-dark', const HomeScreen(), paint: x, dark: true); }
    await shot('home-black', const HomeScreen(), dark: true, black: true);
    await shot('profile', const EditProfile(), high: 1200);
    await shot('profile-dark', const EditProfile(), high: 1200, dark: true);
    await shot('birthday', opens(showBirthday));
    await shot('maker', opens(showMaker));
    await shot('maker-dark', opens(showMaker), dark: true);
    if (only.hasMatch('bell')) {
      await shot('bell', const Bell(), high: 1240);
      await shot('bell-dark', const Bell(), high: 1240, dark: true);
      health = {'allowed': true, 'google': true, 'free': false, 'calls': false};
      await shot('bell-todo', const Bell(), high: 1240);
      health = {'allowed': false, 'google': true, 'free': true, 'calls': true};
      await t.runAsync(store.notices.look);
      await shot('bell-off', const Bell(), high: 1240);
      await shot('bell-home', const HomeScreen());
      await shot('bell-home-dark', const HomeScreen(), dark: true);
      health = {'allowed': true, 'google': true, 'free': true, 'calls': true};
      await t.runAsync(store.notices.look);
    }
    await shot('email', const EmailPage());
    await shot('delete', const DeletePage());
    await shot('security', const Security(), high: 1750);
    await shot('security-dark', const Security(), high: 1750, dark: true);
    await shot('pin', opens((c) => showPin(c, PinJob.on)), then: () async { for (final n in ['1', '2', '3']) { await t.tap(find.text(n)); await t.pump(const Duration(milliseconds: 60)); } });
    if (only.hasMatch('locked')) {
      await t.runAsync(() async { await AppLock.it.set('2580'); await AppLock.it.setFinger(true); });
      await shot('locked-security', const Security(), high: 1750);
      await shot('locked', LockGuard(store: store, child: const SizedBox()));
      await shot('locked-dark', LockGuard(store: store, child: const SizedBox()), dark: true);
      await t.runAsync(AppLock.it.remove);
    }
    await shot('privacy', const Privacy());
    await shot('privacy-dark', const Privacy(), dark: true, then: () async { await t.tap(find.text('Read receipts')); });
    if (only.hasMatch('privacy-dark')) await t.runAsync(() => store.setPrivacy(noReceipts: false));
    await shot('looks', const Looks(), high: 1420);
    await shot('looks-dark', const Looks(), high: 1420, dark: true, paint: 'grape');
    await shot('storage', const Storage(), high: 1980);
    await shot('storage-dark', const Storage(), high: 1980, dark: true);
    Spot.aim = null;
    await shot('report', const Report(), high: 1080);
    await shot('report-dark', const Report(), high: 1080, dark: true, then: () async { await t.tap(find.text('Calls')); await t.enterText(find.byType(EditableText), 'The call connects, but I hear nothing until I hang up and call again.'); });
    if (only.hasMatch('mine')) {
      await t.runAsync(() async {
        for (final x in ['The list jumps when I scroll up in a long chat.', 'My photo stays grey after posting a story.']) {
          await Future<void>.delayed(const Duration(milliseconds: 300));
          await store.server.post('bug', {'place': x.contains('story') ? 'stories' : 'chats', 'text': x, 'device': null, 'picture': null});
        }
      });
      await shot('mine', const Report(), then: () async { await t.tap(find.text('My reports')); });
    }
    await shot('about', const About(), high: 960);
    await shot('about-dark', const About(), high: 960, dark: true);
    if (only.hasMatch('hide')) await shot('hide', HidePage(File('$out/storage.png').absolute.path), then: () async { await t.dragFrom(const Offset(110, 260), const Offset(140, 40)); });
    await t.pumpWidget(const SizedBox());
    await t.runAsync(() async { store.front(false); store.server.hangUp(); await store.signOut(); await server.close(); });
    await t.pump(const Duration(minutes: 2));
    debugDisableShadows = true;
    expect(Quality.values.length, 4);
  }, skip: out == null || data == null);
}
