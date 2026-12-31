// Wall aur Stories ki tasveerein, aur kaghaz uthana, tick lagana, utarna: asal server par teen log. PICTURES=folder ONLY=regex flutter test test/wall_pictures_test.dart
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/look/bricks.dart';
import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/state/board.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' hide Form;

import 'chat_pictures_test.dart' show scene;
import 'tools/kit.dart';

void main() {
  final out = Platform.environment['PICTURES'], only = Platform.environment['ONLY'];
  testWidgets('wall', (t) async {
    t.view..physicalSize = const Size(390 * 2, 844 * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40);
    HttpOverrides.global = null;
    debugDisableShadows = false;
    late TestServer server;
    late Store ali, sara, omar;
    late String d, g;
    final board = GlobalKey();
    var opens = 0;
    await t.runAsync(() async {
      Future<void> font(String family, String path) async { final f = File(path); if (f.existsSync()) await (FontLoader(family)..addFont(Future.value(ByteData.sublistView(f.readAsBytesSync())))).load(); }
      for (final w in [400, 500, 600, 700, 800]) { await font('Baloo', 'fonts/Baloo-$w.ttf'); }
      await font('MaterialIcons', '${Platform.resolvedExecutable.replaceAll(r'\', '/').split('/bin/cache/').first}/bin/cache/artifacts/material_fonts/materialicons-regular.otf');
      await font('Noto Color Emoji', 'C:/Windows/Fonts/seguiemj.ttf');
      server = await TestServer.start();
      Store phone() => Store(server: Server(server.place), vault: MemoryVault());
      ali = phone(); sara = phone(); omar = phone();
      const pass = 'kaafi lamba password';
      await ali.signUp(who: 'ali', fullName: 'Ali Raza', password: pass, invite: server.invite);
      Future<String> invite() async => (await ali.server.post('invite', {}))['code'] as String;
      await Future.wait([sara.signUp(who: 'sara', fullName: 'Sara Khan', password: pass, invite: await invite()), omar.signUp(who: 'omar', fullName: 'Omar Sheikh', password: pass, invite: await invite())]);
      await until(() => ali.contacts.length == 2 && [ali, sara, omar].every((s) => s.server.isLive), 'dosti');
      d = Store.directId('ali', 'sara');
      g = (await ali.saveGroup(null, newName: 'Weekend trip', add: ['sara', 'omar']))!.id;
      await until(() => sara.chats[g]?.group != null, 'group');
      for (final s in [ali, sara]) { await s.walls.load(d); }
      opens = Store.now() + 21000;
      await sara.walls.stick(d, 'o' * 22, NoteBody(Form.letter, text: 'For Ali', tint: 5, opens: opens), letter: 'Dear Ali,\n\nThank you for every cup of chai and every long walk this year.\n\nSara');
      await ali.walls.stick(d, 'n' * 22, const NoteBody(Form.note, text: 'The wifi password is on the fridge', tint: 1));
      await sara.walls.stick(d, 'd' * 22, NoteBody(Form.days, text: 'Hunza trip', tint: 4, day: dayText(DateTime.now().add(const Duration(days: 23)))));
      final pic = await scene(1, 640, 480), small = await scene(1, 240, 180);
      final photo = await sara.walls.putPhoto(d, bytes: pic, mime: 'image/png', w: 640, h: 480, preview: small.length < 13000 ? small : null);
      await sara.walls.stick(d, 'p' * 22, NoteBody(Form.photo, text: 'Our first morning there', tint: 3, file: photo.file, preview: photo.preview));
      await ali.walls.stick(d, 'l' * 22, const NoteBody(Form.list, text: 'Shopping', tint: 2, items: [(id: 'a', text: 'Milk'), (id: 'b', text: 'Bread'), (id: 'c', text: 'Batteries for the clock')]));
      await ali.walls.stick(d, 'e' * 22, NoteBody(Form.letter, text: 'For us', tint: 6, opens: Store.now() + 7 * 86400000 - 60000), letter: 'Remember this year and smile.');
      await until(() => ali.walls.notes[d]?.length == 6 && sara.walls.notes[d]?.length == 6, 'deewar');
      ali.walls.open = d;
      Note on(Store s, String c) => s.walls.notes[d]!.firstWhere((n) => n.cid == c * 22);
      sara.walls..tick(on(sara, 'l'), 'a', true)..mark(on(sara, 'n'), (m) => m.but(emoji: '👍'));
      ali.walls.mark(on(ali, 'p'), (m) => m.but(emoji: '❤️'));
      sara.walls.mark(on(sara, 'p'), (m) => m.but(emoji: '❤️'));
      await until(() => on(ali, 'n').marks['sara'] != null && on(ali, 'p').marks['sara'] != null && linesOf(on(ali, 'l')).first.done == 'sara', 'nishan');
      await until(() => on(ali, 'o').letter != null, 'khat khula', seconds: 40);
      ali.walls.open = d;
    });
    final wrong = <String>[];
    Future<void> settle([int n = 10]) async { for (var i = 0; i < n; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 15))); await t.pump(const Duration(milliseconds: 110)); } }
    Future<void> keep(String name) async {
      if (out == null) return;
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
        File('$out/$name.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }
    Future<void> shot(String name, {int tab = 3, bool dark = false, double text = 1, String? on, Future<void> Function()? then}) async {
      if (only != null && !RegExp(only).hasMatch(name)) return;
      ali.walls.open = on ?? d;
      try {
        t.platformDispatcher.textScaleFactorTestValue = text;
        await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(ali, key: ValueKey('$name$dark$text'), mode: dark ? ThemeMode.dark : ThemeMode.light, home: HomeScreen(tab: tab))));
        await settle();
        if (then != null) { await then(); await settle(6); }
      } catch (e) { wrong.add('$name: ${'$e'.split('\n').first}'); }
      final e = t.takeException();
      if (e != null) wrong.add('$name: ${'$e'.split('\n').first}');
      await keep('$name${dark ? '-dark' : ''}');
    }
    Finder open(String what) => find.bySemanticsLabel(RegExp('^Open. .*$what'));
    Future<void> down(double by) async { await t.drag(find.byType(CustomScrollView).first, Offset(0, -by)); await settle(6); }

    for (final dark in const [false, true]) { await shot('wall', dark: dark); await shot('wall-low', dark: dark, then: () => down(330)); }
    await shot('wall-empty', on: g);
    await shot('wall-big-text', text: 1.4);
    await shot('wall-small', then: () async { t.view.physicalSize = const Size(320 * 2, 640 * 2); });
    t.view.physicalSize = const Size(390 * 2, 844 * 2);
    // Uthana aur kahin aur rakhna
    await shot('wall-held', then: () async {
      final before = [for (final n in arranged(ali.walls.notes[d]!)) n.cid[0]];
      final hand = await t.startGesture(t.getCenter(open('For us')) + const Offset(0, -40));
      await t.pump(const Duration(milliseconds: 300));
      for (var i = 0; i < 12; i++) { await hand.moveBy(const Offset(15, 24)); await t.pump(const Duration(milliseconds: 30)); }
      await settle(4);
      await keep('wall-held-now');
      await hand.up();
      await settle(8);
      final after = [for (final n in arranged(ali.walls.notes[d]!)) n.cid[0]];
      if ('$before' == '$after') throw StateError('kaghaz apni jagah se nahi hila $before');
      expect(t.renderObject<RenderBricks>(find.byType(Bricks)).attached, isTrue);
    });
    await shot('wall-tick', then: () async { await t.tap(find.bySemanticsLabel('Bread')); await settle(3); expect(linesOf(ali.walls.notes[d]!.firstWhere((n) => n.cid[0] == 'l'))[1].done, 'ali'); });
    // Dekhna
    for (final (name, what) in const [('note', 'wifi'), ('days', 'Hunza'), ('photo', 'morning'), ('list', 'Shopping'), ('letter', 'For us'), ('ready', 'For Ali')]) {
      await shot('view-$name', then: () async { await t.scrollUntilVisible(open(what), 160, scrollable: find.byType(Scrollable).at(1)).catchError((Object _) {}); await t.ensureVisible(open(what)); await settle(3); await t.tapAt(t.getTopLeft(open(what)) + const Offset(60, 34)); });
    }
    await shot('view-opened', then: () async {
      await t.ensureVisible(open('For Ali')); await settle(3); await t.tap(open('For Ali')); await settle(6);
      await t.tap(find.bySemanticsLabel('Open the letter'));
      await t.pump(); await t.pump(const Duration(milliseconds: 420)); await keep('opening-1');
      await t.pump(const Duration(milliseconds: 260)); await keep('opening-2');
      await t.pump(const Duration(milliseconds: 260)); await t.pump(); await t.pump(const Duration(milliseconds: 480)); await keep('opening-3');
      await t.pump(const Duration(milliseconds: 200)); await keep('opening-4');
      await settle(14);
      expect(ali.walls.notes[d]!.firstWhere((n) => n.cid[0] == 'o').marks['ali']!.opened, isTrue);
    });
    await shot('wall-opened');
    // Banana
    Future<void> make(String what) async { await t.tap(find.bySemanticsLabel('Add: $what')); await settle(5); }
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/image_picker'), (_) async => null);
    await shot('make-note', then: () async { await make('Note'); await t.enterText(find.byType(EditableText), 'The wifi password is on the fridge'); });
    await shot('make-list', dark: true, then: () async { await make('List'); await t.enterText(find.byType(EditableText).at(0), 'Shopping'); await t.enterText(find.byType(EditableText).at(1), 'Bread'); await t.pump(); await t.enterText(find.byType(EditableText).at(2), 'Tea'); });
    await shot('make-days', then: () async { await make('Countdown'); await t.enterText(find.byType(EditableText), 'Hunza trip'); await t.ensureVisible(find.text('New Year')); await t.tap(find.text('New Year')); });
    await shot('make-letter', then: () async { await make('Letter'); await t.enterText(find.byType(EditableText).at(0), 'For us'); await t.enterText(find.byType(EditableText).at(1), 'Remember this year and smile.'); await t.tap(find.text('In a week')); });
    await shot('make-photo', then: () async { await make('Note'); await t.tap(find.bySemanticsLabel('Photo').last); });
    await shot('make-date', then: () async { await make('Countdown'); await t.tap(find.text('Choose a day')); });
    await shot('make-keys', then: () async { await make('Note'); await t.enterText(find.byType(EditableText), 'Milk'); t.view.viewInsets = const FakeViewPadding(bottom: 600); });
    t.view.viewInsets = FakeViewPadding.zero;
    // Lagana aur utarna, aakhir tak
    await shot('stick', then: () async {
      await make('Note'); await t.enterText(find.byType(EditableText), 'Water the plants'); await settle(2);
      await t.ensureVisible(find.bySemanticsLabel('Put it on the wall')); await t.tap(find.bySemanticsLabel('Put it on the wall'));
      for (var i = 0; i < 40 && ali.walls.notes[d]!.length < 7; i++) { await settle(1); }
      await t.pump(const Duration(milliseconds: 60)); await keep('stick-now'); await settle(10);
      expect(ali.walls.notes[d]!.length, 7);
    });
    await shot('gone', then: () async {
      await t.tap(open('Water')); await settle(6); await t.ensureVisible(find.text('Take down')); await t.tap(find.text('Take down')); await settle(6); await t.tap(find.text('Take down').last);
      for (var i = 0; i < 40 && ali.walls.notes[d]!.length > 6; i++) { await settle(1); }
      await t.pump(const Duration(milliseconds: 300)); await keep('gone-now'); await settle(8);
      expect((ali.walls.notes[d]!.length, find.textContaining('Water the plants').evaluate().length), (6, 0));
    });
    await shot('from-info', tab: 0, on: g, then: () async {
      await t.tap(find.textContaining('Sara Khan').first); await settle(6); await t.tap(find.textContaining('Sara Khan').hitTestable().first); await settle(6); await keep('info');
      await t.ensureVisible(find.text('Wall').last); await settle(2); await t.tap(find.text('Wall').last); await settle(8);
      if (ali.walls.open != d || find.text('You and Sara Khan').hitTestable().evaluate().isEmpty) throw StateError('Info se Wall nahi khuli');
    });
    t.platformDispatcher.clearTextScaleFactorTestValue();
    debugDisableShadows = true;
    await t.pumpWidget(const SizedBox());
    await t.runAsync(() async { for (final s in [ali, sara, omar]) { s.front(false); s.server.hangUp(); s.walls.clear(); } await server.close(); });
    await t.pump(const Duration(minutes: 2));
    expect(wrong, isEmpty);
  }, timeout: const Timeout(Duration(minutes: 3)));
}
