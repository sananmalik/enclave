// Chat ki tasveerein: asal server par do dost aur aik group, har qisam ka message. PICTURES=folder flutter test test/chat_pictures_test.dart
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/chat.dart';
import 'package:enclave/screens/chat_menu.dart';
import 'package:enclave/screens/edit.dart';
import 'package:enclave/screens/home.dart';
import 'package:enclave/screens/library.dart';
import 'package:enclave/screens/send.dart';
import 'package:enclave/screens/share.dart';
import 'package:enclave/screens/info.dart';
import 'package:enclave/screens/remind.dart';
import 'package:enclave/screens/starred.dart';
import 'package:enclave/state/keep.dart' show wallpapers;
import 'package:enclave/state/edit.dart';
import 'package:enclave/state/library.dart' show Part;
import 'package:enclave/state/models.dart';
import 'package:enclave/state/skin.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'tools/kit.dart';

/// Manzar: aasman, suraj, pahar. Asal photo ki jagah.
Future<Uint8List> scene(int n, int w, int h) async {
  final rec = ui.PictureRecorder(), c = Canvas(rec), size = Size(w.toDouble(), h.toDouble());
  const skies = [[Color(0xffffb199), Color(0xffff6a88)], [Color(0xff89f7fe), Color(0xff66a6ff)], [Color(0xfffddb92), Color(0xffd1fdff)], [Color(0xff2b5876), Color(0xff4e4376)], [Color(0xffa8edea), Color(0xfffed6e3)]];
  c.drawRect(Offset.zero & size, Paint()..shader = ui.Gradient.linear(Offset.zero, Offset(0, size.height), skies[n % 5]));
  c.drawCircle(Offset(w * (.25 + .12 * n % .6), h * .32), w * .09, Paint()..color = const Color(0xccffffff));
  for (var k = 0; k < 3; k++) { c.drawPath(Path()..moveTo(0, h * (.6 + .12 * k))..quadraticBezierTo(w * (.3 + .15 * k), h * (.35 + .16 * k), w * .62, h * (.62 + .1 * k))..quadraticBezierTo(w * .85, h * (.72 + .06 * k), w.toDouble(), h * (.55 + .13 * k))..lineTo(w.toDouble(), h.toDouble())..lineTo(0, h.toDouble())..close(), Paint()..color = Color.lerp(const Color(0xff2f7d6b), const Color(0xff16324f), k / 2 + (n % 2) * .1)!); }
  return (await (await rec.endRecording().toImage(w, h)).toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
}

void main() {
  final out = Platform.environment['PICTURES'], only = Platform.environment['ONLY'];
  testWidgets('chat', (t) async {
    t.view..physicalSize = const Size(390 * 2, 844 * 2)..devicePixelRatio = 2..padding = const FakeViewPadding(top: 76, bottom: 40)..viewPadding = const FakeViewPadding(top: 76, bottom: 40);
    HttpOverrides.global = null;
    debugDisableShadows = false;
    late TestServer server;
    late Store ali, sara, omar;
    late Chat one, group;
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
      one = ali.chats[Store.directId('ali', 'sara')]!;
      group = (await ali.saveGroup(null, newName: 'Weekend trip', add: ['sara', 'omar']))!;
      await until(() => sara.chats[group.id]?.group != null && omar.chats[group.id]?.group != null, 'group');
      var sent = 0;
      Future<void> gone(Store s, Chat c) async { sent++; await until(() => c.items.values.every((i) => i.id != null) && c.sorted.isNotEmpty, 'message $sent'); }
      Future<void> says(Store s, String id, String text, {Item? to}) async { final c = s.chats[id]!; if (to != null) { await until(() => c.last?.cid == to.cid || c.items.containsKey(to.cid), 'jawab'); c.reply = to; } s.sendText(c, text); await gone(s, c); }
      Future<void> photo(Store s, String id, int n, {String text = '', String? album, int w = 640, int h = 480}) async {
        final c = s.chats[id]!, bytes = await scene(n, w, h), small = await scene(n, 24, 24 * h ~/ w);
        await s.sendFile(c, kind: 'image', bytes: bytes, name: 'photo.png', mime: 'image/png', text: text, album: album, shape: {'w': w, 'h': h, 'thumb': base64Encode(small)});
        await gone(s, c);
      }
      // Do logon ki chat
      final d = one.id;
      await says(sara, d, 'Salam! How was your trip?');
      await says(ali, d, 'It was *amazing*, the mountains were so green');
      await says(ali, d, 'I have so many photos');
      await says(sara, d, 'Show me 😍', to: ali.chats[d]!.last);
      for (var n = 0; n < 6; n++) { await photo(ali, d, n, album: 'a' * 22, text: n == 0 ? 'Hunza in one picture each' : ''); }
      await says(sara, d, '😍');
      await until(() => ali.chats[d]!.last?.from == 'sara', 'emoji');
      final c = ali.chats[d]!, album = [for (final i in c.sorted.reversed) if (i.content?.album != null) i];
      await sara.react(sara.chats[d]!, sara.chats[d]!.items[album[1].cid]!, '❤️');
      final first = c.sorted.lastWhere((i) => i.from == 'ali');
      await sara.react(sara.chats[d]!, sara.chats[d]!.items[first.cid]!, '🔥');
      await ali.sendFile(c, kind: 'voice', bytes: Uint8List(4000), name: 'voice', mime: 'audio/mp4', shape: {'seconds': 14.0, 'peaks': [for (var k = 0; k < 48; k++) ((k * 37) % 17) / 17]});
      await gone(ali, c);
      await sara.sendFile(sara.chats[d]!, kind: 'file', bytes: Uint8List(240000), name: 'Budget for the next trip.pdf', mime: 'application/pdf');
      await gone(sara, sara.chats[d]!);
      await says(sara, d, 'See https://example.com/plan and tell me what you think, we can change ||everything||');
      sara.sendSticker(sara.chats[d]!, 'love'); await gone(sara, sara.chats[d]!);
      await until(() => ali.chats[d]!.last?.content?.kind == 'sticker', 'sticker');
      // Group
      final g = group.id;
      await says(ali, g, 'Who is bringing the food?');
      await says(sara, g, 'I can drive');
      await says(sara, g, 'Leaving at 8, please be on time');
      await says(omar, g, '@ali food is on me', to: ali.chats[g]!.items.values.first);
      await photo(omar, g, 3, text: 'This is the place', h: 420);
      omar.sendPoll(omar.chats[g]!, 'Where do we stop for chai?', ['Murree', 'Bhurban', 'On the road']); await gone(omar, omar.chats[g]!);
      await until(() => ali.chats[g]!.last?.content?.kind == 'poll' && sara.chats[g]!.last?.content?.kind == 'poll', 'poll');
      await sara.vote(sara.chats[g]!.last!, 0); await omar.vote(omar.chats[g]!.last!, 0); await ali.vote(ali.chats[g]!.last!, 2);
      await ali.pin(ali.chats[g]!.items.values.firstWhere((i) => i.content!.text.startsWith('Leaving')), true);
      for (final (s, e) in [(ali, '👍'), (omar, '👍')]) { final x = s.chats[g]!; await s.react(x, x.items.values.firstWhere((i) => i.content!.text.startsWith('Leaving')), e); }
      await says(sara, g, 'See you all on Saturday');
      await until(() => ali.chats[g]!.pinned.isNotEmpty && ali.chats[g]!.last?.content?.text == 'See you all on Saturday' && ali.chats[g]!.items.values.any((i) => i.votes.length == 3), 'sab');
      ali.keep..front(g, true)..quiet(d, true)..saveFolder(null, 'Family', [d]);
    });
    final wrong = <String>[];
    Future<void> settle([int n = 10]) async { for (var i = 0; i < n; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 25))); await t.pump(const Duration(milliseconds: 110)); } }
    Future<void> shot(String name, Widget screen, {bool dark = false, double text = 1, Skin? skin, Future<void> Function()? then}) async {
      if (only != null && !name.contains(RegExp(only))) return;
      t.platformDispatcher.textScaleFactorTestValue = text;
      await t.pumpWidget(RepaintBoundary(key: board, child: EnclaveApp(ali, key: ValueKey('$name$dark$text'), mode: dark ? ThemeMode.dark : ThemeMode.light, skin: skin, home: screen)));
      await settle();
      if (then != null) { try { await then(); } catch (e) { wrong.add('$name: ${'$e'.split('\n').first}'); } await settle(8); }
      Object? e; while ((e = t.takeException()) != null) { wrong.add('$name: ${'$e'.split('\n').take(3).join(' ')}'); }
      if (out == null) return;
      await t.runAsync(() async {
        final img = await (board.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
        File('$out/$name${dark ? '-dark' : ''}.png').writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }
    final list = find.byType(ListView).first;
    Finder said(String text) => find.textContaining(text, findRichText: true).last;

    for (final dark in const [false, true]) {
      group.unread = dark ? 0 : 3;
      await shot('group', ChatScreen(group), dark: dark);
      await shot('direct', ChatScreen(one), dark: dark);
      await shot('direct-up', ChatScreen(one), dark: dark, then: () => t.drag(list, const Offset(0, 460)));
      await shot('menu', ChatScreen(group), dark: dark, then: () => t.longPress(said('See you all')));
    }
    await shot('group-up', ChatScreen(group), then: () => t.drag(list, const Offset(0, 900)));
    await shot('menu-more', ChatScreen(one), then: () async { await t.longPress(said('what you think')); await settle(4); await t.tap(find.text('More')); });
    await shot('emoji', ChatScreen(one), then: () => t.tap(find.bySemanticsLabel('Emoji and stickers')));
    await shot('stickers', ChatScreen(one), then: () async { await t.tap(find.bySemanticsLabel('Emoji and stickers')); await settle(4); await t.tap(find.text('Stickers')); });
    Future<void> keys(double high) async { t.view.viewInsets = FakeViewPadding(bottom: high * 2); await settle(3); }
    await shot('keyboard', ChatScreen(group), then: () async { await t.tap(find.byType(EditableText)); await keys(300); });
    await shot('emoji-search', ChatScreen(one), then: () async { await t.tap(find.bySemanticsLabel('Emoji and stickers')); await settle(4); await t.tap(find.text('Emoji')); /* pichli dafa Stickers khula tha, wohi yaad hai */ await settle(4); await t.tap(find.text('Search emoji')); await keys(300); await t.enterText(find.byType(EditableText).last, 'heart'); });
    t.view.viewInsets = FakeViewPadding.zero;
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('enclave/phone'), (c) async => switch (c.method) { 'mic' => 'yes', 'level' => 9000 + (DateTime.now().millisecond * 13) % 9000, _ => null });
    for (final locked in const [false, true]) {
      await shot(locked ? 'record-locked' : 'record', ChatScreen(one), then: () async {
        final g = await t.startGesture(t.getCenter(find.bySemanticsLabel('Record a voice note')));
        await settle(24);
        await g.moveBy(locked ? const Offset(0, -90) : const Offset(-24, -20));
        await settle(14);
        if (locked) await g.up();
        addTearDown(() async { if (!locked) await g.cancel(); });
      });
    }
    await shot('attach', ChatScreen(group), then: () => t.tap(find.bySemanticsLabel('Attach a photo or file')));
    await shot('typing', ChatScreen(one), then: () async { await t.runAsync(() async { sara.typing(sara.chats[one.id]!); await until(() => one.typing.isNotEmpty, 'likh rahi hai'); }); await t.pump(const Duration(milliseconds: 100)); await t.enterText(find.byType(EditableText), 'That looks great, send me'); });
    await shot('mention', ChatScreen(group), then: () => t.enterText(find.byType(EditableText), 'Yes @'));
    await shot('reply', ChatScreen(group), then: () => t.drag(said('See you all'), const Offset(180, 0)));
    group.reply = null;
    await shot('pick', ChatScreen(group), then: () async { await t.longPress(said('See you all')); await settle(4); await t.tap(find.text('More')); await settle(4); await t.tap(find.text('Select')); });
    await shot('pick-album', ChatScreen(one), then: () async { await t.drag(list, const Offset(0, 420)); await settle(3); await t.longPress(said('I have so many')); await settle(4); await t.tap(find.text('More')); await settle(4); await t.tap(find.text('Select')); });
    await shot('gallery', ChatScreen(one), then: () async { await t.drag(list, const Offset(0, 420)); await settle(3); await t.tap(find.bySemanticsLabel('Photo').first); await settle(6); });
    await shot('info', ChatScreen(group), then: () async { await t.drag(list, const Offset(0, 1200)); await settle(3); await t.drag(said('Who is bringing'), const Offset(-180, 0)); });
    await shot('who', ChatScreen(group), then: () async { await t.drag(list, const Offset(0, 1200)); await settle(3); await t.tap(find.text('👍').last); });
    await shot('chat-menu', ChatScreen(one), then: () => t.tap(find.bySemanticsLabel('Chat options')));
    await shot('home', const HomeScreen());
    await shot('home-menu', const HomeScreen(), then: () async { await t.longPress(find.text('Sara Khan').last); await settle(3); await t.tap(find.text('More')); });
    await shot('home-search', const HomeScreen(), then: () async { await t.tap(find.bySemanticsLabel('Search').last); await settle(3); await t.enterText(find.byType(EditableText), 'mountains'); });
    await shot('folder', Builder(builder: (context) => Scaffold(body: Center(child: TextButton(onPressed: () => editFolder(context), child: const Text('khol'))))), then: () => t.tap(find.text('khol')));
    final empty = ali.chats[Store.directId('ali', 'omar')]!;
    if (only == null || 'saver'.contains(RegExp(only))) await t.runAsync(ali.files.clearKept);
    await shot('saver', ChatScreen(one), skin: Skin(MemoryVault(), mode: ThemeMode.light)..set(saver: true), then: () => t.drag(list, const Offset(0, 460)));
    await shot('empty', ChatScreen(empty));
    // Files ka safha, sitare, link ka card, editor, aur doosri app se share
    final place = Directory.systemTemp.createTempSync('enclave-shots');
    late File photo, tall;
    await t.runAsync(() async {
      final d = one.id, c = ali.chats[d]!;
      Future<void> gone() => until(() => c.items.values.every((i) => i.id != null), 'gaya');
      for (final (n, (name, size)) in const [('Tickets.pdf', 480000), ('Hotel booking.docx', 92000)].indexed) { await ali.sendFile(c, kind: 'file', bytes: Uint8List(size + n), name: name, mime: 'application/pdf'); await gone(); }
      for (final text in ['This is the place https://ur.wikipedia.org/wiki/Hunza_Valley', 'https://www.youtube.com/watch?v=abc123', 'Read this before we go: https://news.example/2026/12/ten-things-to-pack-for-the-mountains.html']) { ali.sendText(c, text); await gone(); }
      await until(() => c.last?.content?.text.startsWith('Read') ?? false, 'links');
      photo = File('${place.path}/a.png')..writeAsBytesSync(await scene(1, 1200, 900)); tall = File('${place.path}/b.png')..writeAsBytesSync(await scene(3, 900, 1300));
      for (final i in [c.items.values.firstWhere((i) => i.content?.album != null), c.items.values.firstWhere((i) => i.content!.text.startsWith('See https')), c.items.values.firstWhere((i) => i.content!.text.startsWith('It was')), group.items.values.firstWhere((i) => i.content!.text.startsWith('Leaving'))]) { ali.stars.toggle(i); }
    });
    for (final dark in const [false, true]) {
      await shot('x-links', ChatScreen(one), dark: dark);
      await shot('x-library', LibraryPage(one), dark: dark);
      await shot('x-library-files', LibraryPage(one, part: Part.files), dark: dark);
      await shot('x-starred', const Starred(), dark: dark);
      ali.sharing.take({'n': dark ? 2 : 1, 'text': '', 'title': '', 'many': 2, 'busy': false, 'files': [for (final f in [photo, tall]) {'path': f.copySync('${f.path}$dark.png').path, 'name': 'a.png', 'type': 'image/png', 'size': 500000}]});
      await shot('x-share', const SharePage(), dark: dark);
    }
    await shot('x-library-pick', LibraryPage(one), then: () async { await t.longPress(find.bySemanticsLabel(RegExp('^Photo from')).first); await settle(3); await t.tap(find.bySemanticsLabel(RegExp('^Photo from')).at(2)); });
    await shot('x-library-delete', LibraryPage(one), then: () async { await t.longPress(find.bySemanticsLabel(RegExp('^Photo from')).first); await settle(3); await t.tap(find.bySemanticsLabel('Delete')); });
    await shot('x-library-voice', LibraryPage(one, part: Part.voice));
    await shot('x-library-links', LibraryPage(one, part: Part.links));
    await shot('x-library-none', LibraryPage(empty));
    await shot('x-send', PhotosPage(one, [photo.path, tall.path]));
    const words = LabelMark('Hunza 2026', Color(0xffffffff), .11, Offset(.5, .2)), plate = LabelMark('Best view!', Color(0xffffc83d), .08, Offset(.68, .62), angle: -.14, plate: true), face = LabelMark('😍', Color(0xffffffff), .2, Offset(.2, .7), emoji: true, angle: .2);
    final drawn = Edit(marks: [
      LineMark(Stroke.arrow, const Color(0xffe5484d), .016, const [Offset(.3, .42), Offset(.46, .56)]), LineMark(Stroke.pen, const Color(0xff3e63dd), .013, [for (var k = 0; k <= 40; k++) Offset(.1 + k * .012, .88 + .025 * (k % 8 < 4 ? k % 4 : 4 - k % 4) / 4)]),
      LineMark(Stroke.hide, const Color(0xffffffff), .17, const [Offset(.72, .34), Offset(.8, .34), Offset(.88, .35)]), words, plate, face,
    ]);
    await shot('x-edit-crop', EditPage(tall.path, edit: const Edit(crop: Rect.fromLTWH(.12, .18, .7, .55))));
    await shot('x-edit-draw', EditPage(photo.path, tool: Tool.draw, edit: drawn));
    await shot('x-edit-hide', EditPage(photo.path, tool: Tool.hide, edit: drawn));
    await shot('x-edit-text', EditPage(photo.path, tool: Tool.text, edit: drawn), then: () async { final box = t.getRect(find.byWidgetPredicate((w) => w is CustomPaint && w.size == Size.infinite)); await t.tapAt(box.center + const Offset(66, 34)); });
    await shot('x-edit-write', EditPage(photo.path, tool: Tool.text, edit: drawn), then: () async { await t.tap(find.text('Add text')); await settle(3); await t.enterText(find.byType(TextField), 'See you there'); await keys(300); });
    t.view.viewInsets = FakeViewPadding.zero;
    await shot('x-edit-emoji', EditPage(photo.path, tool: Tool.emoji, edit: drawn));
    for (final (name, screen) in [('library', LibraryPage(one)), ('starred', const Starred()), ('links', ChatScreen(one)), ('edit', EditPage(photo.path, tool: Tool.crop, edit: drawn))]) { await shot('x-$name-big', screen, text: 1.4); }
    await shot('big-text', ChatScreen(group), text: 1.4);
    // Yaad dihani, baad mein, khamosh, parda, export
    Finder more() => find.text('More');
    Future<void> menuOn(String words) async { await t.longPress(said(words)); await settle(4); await t.tap(more()); await settle(4); }
    final asked = group.items.values.firstWhere((i) => i.content!.text.startsWith('Leaving')), plan = one.items.values.firstWhere((i) => i.content!.text.startsWith('See https')), wasTwo = ali.reminders.count;
    await t.runAsync(() async {
      if (only != null && !'y-'.contains(RegExp(only.replaceAll(RegExp('-.*'), '')))) return;
      final n = DateTime.now();
      ali.reminders..set(asked, DateTime(n.year, n.month, n.day + 1, 9).millisecondsSinceEpoch, ali.saidIn(asked))..set(plan, n.millisecondsSinceEpoch + 7200000, ali.saidIn(plan));
      await ali.schedule(one, 'Happy birthday! Have a great day', DateTime(n.year, n.month, n.day + 1, 9).millisecondsSinceEpoch);
      await ali.schedule(one, 'Did you book the bus?', DateTime(n.year, n.month, n.day + 3, 18, 30).millisecondsSinceEpoch);
    });
    for (final dark in const [false, true]) {
      await shot('y-menu', ChatScreen(group), dark: dark, then: () => menuOn('See you all'));
      await shot('y-remind', ChatScreen(group), dark: dark, then: () async { await menuOn('See you all'); await t.ensureVisible(find.text('Remind me')); await t.tap(find.text('Remind me')); await settle(4); });
      await shot('y-list', const RemindersPage(), dark: dark);
      await shot('y-schedule', ChatScreen(one), dark: dark, then: () async { await t.tap(find.bySemanticsLabel('Attach a photo or file')); await settle(4); await t.tap(find.text('Schedule a message')); await settle(6); await t.enterText(find.byType(EditableText).last, 'Good luck for your exam today!'); });
      await shot('y-attach', ChatScreen(one), dark: dark, then: () => t.tap(find.bySemanticsLabel('Attach a photo or file')));
      one.hush = true;
      await shot('y-quiet', ChatScreen(one), dark: dark, then: () => t.enterText(find.byType(EditableText), 'No need to wake up, all good'));
      one..hush = false..draft = '';
      await shot('y-waiting', ChatInfo(one), dark: dark, then: () async { await t.ensureVisible(find.text('Scheduled messages')); await t.tap(find.text('Scheduled messages')); await settle(6); });
      for (final id in wallpapers.keys) { ali.keep.paper(one.id, id); await shot('y-wall-${id.isEmpty ? 'none' : id}', ChatScreen(one), dark: dark); }
      ali.keep.paper(one.id, 'waves');
      await shot('y-walls', ChatScreen(one), dark: dark, then: () async { await t.tap(find.bySemanticsLabel('Chat options')); await settle(4); await t.tap(more()); await settle(4); await t.ensureVisible(find.text('Wallpaper')); await t.tap(find.text('Wallpaper')); await settle(4); });
      ali.keep.paper(one.id, '');
      await shot('y-export', ChatInfo(one), dark: dark, then: () async { await t.ensureVisible(find.text('Export chat')); await settle(4); await t.tap(find.text('Export chat')); await settle(4); });
      await shot('y-info', ChatInfo(one), dark: dark);
    }
    await shot('y-hold', ChatScreen(one), then: () async { await t.enterText(find.byType(EditableText), 'All good'); await settle(3); await t.longPress(find.bySemanticsLabel('Send')); });
    one.draft = '';
    await shot('y-remind-big', ChatScreen(group), text: 1.4, then: () async { await menuOn('See you all'); await t.ensureVisible(find.text('Remind me')); await t.tap(find.text('Remind me')); await settle(4); });
    await shot('y-schedule-big', ChatScreen(one), text: 1.4, then: () async { await t.tap(find.bySemanticsLabel('Attach a photo or file')); await settle(4); await t.ensureVisible(find.text('Schedule a message')); await t.tap(find.text('Schedule a message')); await settle(6); });
    ali.reminders.clear();
    expect(wasTwo, 0);
    t.platformDispatcher.clearTextScaleFactorTestValue();
    debugDisableShadows = true;
    await t.pumpWidget(const SizedBox());
    await t.runAsync(() async { for (final s in [ali, sara, omar]) { s.front(false); s.server.hangUp(); } await server.close(); });
    await t.pump(const Duration(minutes: 2));
    expect(wrong, isEmpty);
  });
}
