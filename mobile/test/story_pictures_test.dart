// Stories ki tasveerein, aur dekhna, khenchna, jawab dena, lagana: asal server par teen log. PICTURES=folder ONLY=regex flutter test test/story_pictures_test.dart
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/screens/story.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'chat_pictures_test.dart' show scene;
import 'tools/kit.dart';

void main() {
  final out = Platform.environment['PICTURES'], only = Platform.environment['ONLY'];
  testWidgets('stories', (t) async {
    t.view..physicalSize = const Size(390 * 2, 844 * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40);
    HttpOverrides.global = null;
    debugDisableShadows = false;
    late TestServer server;
    late Store ali, sara, omar;
    late String d;
    final board = GlobalKey();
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
      final pic = await scene(1, 720, 960), small = await scene(1, 90, 120);
      await sara.shareStory(kind: 'text', text: 'Chai on the roof today', tint: 6);
      await sara.shareStory(kind: 'image', text: 'Look at this view', bytes: pic, mime: 'image/png', shape: {'w': 720, 'h': 960}, preview: base64Encode(small));
      await sara.shareStory(kind: 'text', text: 'Home again', tint: 2);
      await omar.shareStory(kind: 'text', text: 'Long drive with old songs, and the road was completely empty all the way back', tint: 3);
      await ali.shareStory(kind: 'text', text: 'Finally finished the big project!', tint: 7);
      await until(() => ali.stories.length == 5 && sara.storiesOf('ali').isNotEmpty && omar.storiesOf('ali').isNotEmpty, 'stories');
      sara.seenStory(sara.storiesOf('ali').first); omar.seenStory(omar.storiesOf('ali').first);
      sara.answerStory(sara.storiesOf('ali').first, '🔥');
      await until(() => ali.storiesOf('ali').first.views.length == 2 && ali.chats[d]!.last != null, 'dekhne wale');
    });
    final wrong = <String>[];
    Future<void> settle([int n = 10, int ms = 110]) async { for (var i = 0; i < n; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 15))); await t.pump(Duration(milliseconds: ms)); } }
    Future<void> keep(String name) async {
      if (out == null) return;
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
        File('$out/$name.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }
    Future<void> shot(String name, {bool dark = false, bool fresh = true, double text = 1, int tab = 1, Future<void> Function()? then}) async {
      if (only != null && !RegExp(only).hasMatch(name)) return;
      for (final x in ali.stories) { x.seen = !fresh; }
      try {
        t.platformDispatcher.textScaleFactorTestValue = text;
        await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(ali, key: ValueKey('$name$dark$text'), mode: dark ? ThemeMode.dark : ThemeMode.light, home: HomeScreen(tab: tab))));
        await settle();
        if (then != null) { await then(); await settle(4); }
      } catch (e) { wrong.add('$name: ${'$e'.split('\n').first}'); }
      final e = t.takeException();
      if (e != null) wrong.add('$name: ${'$e'.split('\n').first}');
      await keep('$name${dark ? '-dark' : ''}');
    }
    Finder tale(String who) => find.bySemanticsLabel(RegExp("^Watch $who.*'s story"));
    Future<void> open(String who) async { await t.tap(tale(who).first); await settle(6); }
    final right = Offset(300, 420), left = Offset(40, 420);
    void must(bool ok, String what) { if (!ok) throw StateError(what); }

    await shot('page'); await shot('page', dark: true); await shot('page-seen', fresh: false); await shot('page-chats', tab: 0);
    await shot('open-half', then: () async { await t.tap(tale('Sara').first); await t.pump(); await t.pump(const Duration(milliseconds: 16)); await t.pump(const Duration(milliseconds: 45)); await keep('open-1'); await t.pump(const Duration(milliseconds: 60)); await keep('open-2'); });
    await shot('view-text', then: () async { await open('Sara'); must(find.textContaining('cannot be shown').evaluate().isEmpty && ali.storiesOf('sara').first.seen && !ali.storiesOf('sara').last.seen, 'pehli dekhi hui honi chahiye thi'); });
    await shot('view-photo', then: () async { await open('Sara'); await t.tapAt(right); await settle(4); must(find.text('Look at this view').evaluate().isNotEmpty && find.textContaining('2 of 3').evaluate().isNotEmpty, 'agli nahi aayi'); });
    await shot('view-back', then: () async { await open('Sara'); await t.tapAt(right); await settle(3); await t.tapAt(left); await settle(3); must(find.textContaining('1 of 3').evaluate().isNotEmpty, 'pichli nahi aayi'); });
    await shot('view-run', then: () async { await open('Sara'); await settle(62); must(find.textContaining('2 of 3').evaluate().isNotEmpty, 'waqt poora hone par khud agli nahi aayi'); });
    await shot('view-hold', then: () async { await open('Sara'); final hand = await t.startGesture(right); await settle(70); must(find.textContaining('1 of 3').evaluate().isNotEmpty, 'ungli rakhne par nahi ruki'); await hand.up(); });
    await shot('view-long', then: () => open('Omar'));
    await shot('view-big-text', text: 1.4, then: () => open('Omar'));
    await shot('view-react', then: () async { await open('Sara'); await t.tap(find.bySemanticsLabel('React with 🔥')); await t.pump(); await t.pump(const Duration(milliseconds: 120)); await t.pump(const Duration(milliseconds: 220)); await keep('react-now'); });
    await shot('view-reply', then: () async {
      await open('Sara'); await t.tap(find.byType(EditableText)); await t.pump(); t.view.viewInsets = const FakeViewPadding(bottom: 600); await t.enterText(find.byType(EditableText), 'Save me a cup!'); await settle(4); await keep('reply-keys');
      await t.tap(find.bySemanticsLabel('Send reply')); t.view.viewInsets = FakeViewPadding.zero; await settle(3);
      for (var i = 0; i < 40 && sara.chats[d]!.last?.content?.text != 'Save me a cup!'; i++) { await settle(1); }
      must(sara.chats[d]!.last?.content?.text == 'Save me a cup!' && sara.chats[d]!.last?.content?.reply?.text == 'Story: Chai on the roof today', 'jawab nahi pohancha');
    });
    t.view.viewInsets = FakeViewPadding.zero;
    await shot('view-swipe', then: () async {
      await open('Omar'); final hand = await t.startGesture(right); for (var i = 0; i < 12; i++) { await hand.moveBy(const Offset(-20, 0)); await t.pump(const Duration(milliseconds: 16)); } await settle(2); await keep('swipe-now'); await hand.up(); await settle(6);
      await settle(4); await keep('swipe-end'); must(find.textContaining(' of 3').evaluate().isNotEmpty && find.textContaining('Long drive').evaluate().isEmpty, 'agla shakhs nahi aaya');
      await t.timedDragFrom(right, const Offset(-160, 0), const Duration(milliseconds: 300)); await settle(6); must(find.byType(StoryPage).evaluate().isEmpty, 'aakhri shakhs ke baad band nahi hui');
    });
    await shot('view-pull', then: () async {
      await open('Sara'); final hand = await t.startGesture(right); for (var i = 0; i < 12; i++) { await hand.moveBy(const Offset(-3, 20)); await t.pump(const Duration(milliseconds: 16)); } await settle(2); await keep('pull-now');
      await t.pump(const Duration(milliseconds: 100)); await hand.up(); await t.pump(); await t.pump(const Duration(milliseconds: 90)); await keep('pull-back'); await settle(6); must(find.byType(StoryPage).evaluate().isEmpty, 'khenchne par band nahi hui');
    });
    await shot('view-pull-little', then: () async { await open('Sara'); await t.timedDragFrom(right, const Offset(0, 80), const Duration(milliseconds: 900)); await settle(5); must(find.byType(StoryPage).evaluate().isNotEmpty, 'thora sa khenchne par band ho gayi'); });
    await shot('own', then: () async { await t.tap(find.bySemanticsLabel('Watch your story')); await settle(6); });
    await shot('own-seen', then: () async { await t.tap(find.bySemanticsLabel('Watch your story')); await settle(6); await t.tap(find.bySemanticsLabel('Seen by 2')); });
    await shot('own-small', then: () async { t.view.physicalSize = const Size(320 * 2, 568 * 2); await settle(2); await t.tap(find.bySemanticsLabel('Watch your story')); await settle(6); await t.tap(find.bySemanticsLabel('Seen by 2')); });
    t.view.physicalSize = const Size(390 * 2, 844 * 2);
    await shot('make', then: () async { await t.tap(find.bySemanticsLabel('Add more')); await settle(5); });
    for (final dark in const [false, true]) { await shot('make-who', dark: dark, then: () async { await t.tap(find.bySemanticsLabel('Add more')); await settle(5); await t.enterText(find.byType(EditableText), 'Chai on the roof today'); await t.tap(find.bySemanticsLabel('Pink')); await t.tap(find.bySemanticsLabel(RegExp('^Who can see it'))); await settle(5); await t.ensureVisible(find.bySemanticsLabel('Omar Sheikh').last); await t.tap(find.bySemanticsLabel('Omar Sheikh').last); }); }
    final photo = File('${Directory.systemTemp.path.replaceAll('\\', '/')}/enclave-story.png');
    await t.runAsync(() async => photo.writeAsBytesSync(await scene(1, 720, 960)));
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/image_picker'), (c) async => c.method.contains('Media') || c.method.contains('Multi') ? [photo.path] : photo.path);
    await shot('make-photo', then: () async { await t.tap(find.bySemanticsLabel('Photo or video')); await settle(8); });
    await shot('share', then: () async {
      final had = sara.storiesOf('ali').length;
      await t.tap(find.bySemanticsLabel('Add more')); await settle(5); await t.enterText(find.byType(EditableText), 'One more thing'); await settle(1); await t.ensureVisible(find.bySemanticsLabel('Share')); await t.tap(find.bySemanticsLabel('Share'));
      for (var i = 0; i < 60 && sara.storiesOf('ali').length == had; i++) { await settle(1); }
      await settle(4);
      must(sara.storiesOf('ali').last.text == 'One more thing' && find.byType(StoryMaker).evaluate().isEmpty, 'story nahi lagi');
    });
    t.platformDispatcher.clearTextScaleFactorTestValue();
    debugDisableShadows = true;
    await t.pumpWidget(const SizedBox());
    await t.runAsync(() async { for (final s in [ali, sara, omar]) { s.front(false); s.server.hangUp(); s.walls.clear(); } await server.close(); });
    ali.stories = []; await t.pump(const Duration(hours: 25)); // story khatam hone ki ghari bhi
    expect(wrong, isEmpty);
  }, timeout: const Timeout(Duration(minutes: 3)));
}
