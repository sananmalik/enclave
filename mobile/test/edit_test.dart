// Link ka card, doosri app ki cheezein, aur photo editor: hisaab, aur bani hui tasveer ke asal rang.
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:enclave/look/paint.dart';
import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/edit.dart';
import 'package:enclave/state/edit.dart';
import 'package:enclave/state/library.dart' show spanOf;
import 'package:enclave/state/links.dart';
import 'package:enclave/state/models.dart';
import 'package:enclave/state/read.dart' show checked, rawOf;
import 'package:enclave/state/share.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

const red = Color(0xffe5484d);
Future<Uint8List> picture(int w, int h, void Function(Canvas c) draw) async {
  final pen = ui.PictureRecorder();
  draw(Canvas(pen));
  return (await (await pen.endRecording().toImage(w, h)).toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
}
/// Khuli hui tasveer: at(x, y) ka rang 0xRRGGBB.
Future<({int w, int h, int Function(int, int) at})> read(Uint8List png) async {
  final img = (await (await ui.instantiateImageCodec(png)).getNextFrame()).image, d = (await img.toByteData())!;
  return (w: img.width, h: img.height, at: (int x, int y) => d.getUint32((y * img.width + x) * 4) >> 8);
}
Item said(String text, {String kind = 'text'}) => Item(id: 1, chat: 'd:ali:sara', cid: 'c', from: 'ali', ts: 1, content: checked({'kind': kind, 'text': text}));

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('link', () {
    String? t(String url) { final i = linkInfo(url); return i == null ? null : '${i.title} | ${i.host}'; }
    test('unwan sirf pate se banta hai', () {
      expect(t('https://www.youtube.com/watch?v=abc'), 'YouTube video | youtube.com');
      expect(t('https://youtu.be/abc'), 'YouTube video | youtu.be');
      expect(t('https://github.com/a/b/pull/7'), 'a/b, pull request 7 | github.com');
      expect(t('https://ur.wikipedia.org/wiki/%D9%84%D8%A7%DB%81%D9%88%D8%B1'), 'لاہور | ur.wikipedia.org');
      expect(t('https://news.example/2026/12/karachi-wins-the-final-1234.html'), 'Karachi wins the final | news.example');
      expect(t('https://www.google.com/maps/place/Lahore+Fort/@31,74'), 'Lahore Fort | google.com');
      expect(t('https://open.spotify.com/intl-de/track/1'), 'Song on Spotify | open.spotify.com');
      expect([t('https://example.com/'), t('https://example.com/a%'), t('https://example.com/?q=%ff'), t('bakwas')], [null, null, null, null]);
    });
    test('dhoka dene wale pate', () {
      expect(t('https://github.com@bura.example/a/b'), null);
      expect(linkInfo('https://youtube.com.bura.example/watch-this-video-now')?.host, 'youtube.com.bura.example');
      expect(linkInfo('https://a.example/one-two-%E2%80%AEthree')?.title, 'One two three');
    });
    test('chhupi baat ka link kahin nahi khulta, apna message link bhi nahi', () {
      const own = 'https://enclaveweb.app';
      expect(firstLink('dekho https://a.example/x aur https://b.example/y'), 'https://a.example/x');
      expect(firstLink('||https://a.example/x||'), null);
      expect(linksOf(said('||https://a.example/x|| https://b.example/y https://b.example/y $own/#open=a%3Ab&message=abcdefghijklmnop'), own), ['https://b.example/y']);
      expect(linksOf(said('https://b.example/y', kind: 'poll'), own), isEmpty);
    });
  });

  test('doosri app: likhai, unwan, aur aik share aik hi dafa', () {
    expect([wordsOf(' https://a.example ', 'Khabar'), wordsOf('', ' Khabar '), wordsOf('a' * 9000, '').length], ['https://a.example', 'Khabar', 8000]);
    final s = Sharing();
    s.take({'n': 1, 'text': 'salam', 'title': '', 'many': 1, 'busy': true});
    expect((s.now!.busy, s.now!.files.length, s.now!.many), (true, 0, 1));
    s.take({'n': 1, 'text': 'salam', 'title': '', 'many': 1, 'busy': false, 'files': [{'path': 'x', 'name': 'a.pdf', 'type': 'application/pdf', 'size': 5}]});
    expect((s.now!.busy, s.now!.files.single.name), (false, 'a.pdf'));
    s.done();
    s.take({'n': 1, 'text': 'salam', 'title': '', 'many': 1, 'busy': false});
    expect(s.now, null, reason: 'jawab ho chuka');
    s.take({'n': 2, 'text': 'phir', 'title': '', 'many': 0, 'busy': false});
    expect(s.now!.text, 'phir');
  });

  test('waqt ke khane', () {
    final now = DateTime(2027, 1, 1, 12);
    String at(int y, int m, int d) => spanOf(DateTime(y, m, d, 23).millisecondsSinceEpoch, now);
    expect([at(2027, 1, 1), at(2026, 12, 31), at(2026, 12, 27), at(2026, 12, 20), at(2025, 3, 1)], ['Today', 'Yesterday', 'Last 7 days', 'December 2026', 'March 2025']);
  });

  test('message khol kar wapas band: wohi shakal', () {
    final raw = {'kind': 'image', 'text': 'dekho', 'album': 'a', 'forwarded': true, 'reply': {'cid': 'q', 'from': 'sara', 'text': 'kya'}, 'file': {'id': 'f1', 'key': 'k', 'name': 'x.webp', 'type': 'image/webp', 'size': 9, 'thumb': 'AAAA', 'w': 4, 'h': 3}};
    final once = rawOf(checked(raw)!), twice = rawOf(checked(once)!);
    expect(twice.toString(), once.toString());
    expect((once['text'], (once['file'] as Map)['key'], (once['file'] as Map)['thumb'], (once['reply'] as Map)['cid']), ('dekho', 'k', 'AAAA', 'q'));
  });

  group('hisaab', () {
    void near(Rect a, Rect b) { for (final (x, y) in [(a.left, b.left), (a.top, b.top), (a.right, b.right), (a.bottom, b.bottom)]) { expect(x, closeTo(y, 1e-9)); } }
    const mark = LabelMark('hi', red, .1, Offset(.25, .75), angle: .3), start = Edit(crop: Rect.fromLTWH(.1, .2, .3, .4), marks: [mark]);
    test('chaar dafa ghuma kar aur do dafa aaina mein wapas wohi', () {
      var e = start;
      for (var i = 0; i < 4; i++) { e = e.turned(); }
      expect(e.turns, 0); near(e.crop, start.crop);
      final m = start.mirrored();
      expect((m.flip, (m.marks.single as LabelMark).at, (m.marks.single as LabelMark).angle), (true, const Offset(.75, .75), -.3));
      expect(m.turned().turns, 3); // photo pehle ghoomti hai phir ulti
      near(m.mirrored().crop, start.crop);
      expect([const Edit().changed, const Edit().turned().changed, const Edit().mirrored().changed], [false, true, true]);
    });
    test('katna: tasveer se bahar kabhi nahi, shakal qaim', () {
      near(dragCrop(wholePhoto, 1, 1, const Offset(-.5, -.5)), const Rect.fromLTWH(0, 0, .5, .5));
      expect(dragCrop(const Rect.fromLTWH(0, 0, .5, .5), -1, -1, const Offset(.9, .9)).width, closeTo(.05, 1e-9));
      near(dragCrop(wholePhoto, 0, -1, const Offset(.4, .2)), const Rect.fromLTWH(0, .2, 1, .8));
      near(moveCrop(const Rect.fromLTWH(.1, .1, .5, .5), const Offset(1, 1)), const Rect.fromLTWH(.5, .5, .5, .5));
      for (final x in const [-1, 1]) { for (final y in const [-1, 1]) { for (final dx in const [-2.0, -.2, .1, 2.0]) { for (final dy in const [-2.0, -.3, .2, 2.0]) {
        final r = dragCrop(const Rect.fromLTWH(.3, .2, .2, .4), x, y, Offset(dx, dy), .5);
        expect(r.width / r.height, closeTo(.5, 1e-9));
        expect([r.left, r.top, 1 - r.right, 1 - r.bottom].reduce(min), greaterThan(-1e-9));
        expect(r.width, greaterThan(.02));
      } } } }
      // Kinare par, bohat chhote dabbe ke sath bhi hisaab nahi phatta.
      for (final r in const [Rect.fromLTWH(.95, .95, .05, .05), Rect.fromLTWH(0, 0, .05, .05)]) { for (final x in const [-1, 0, 1]) { for (final y in const [-1, 0, 1]) { dragCrop(r, x, y, const Offset(3, -3)); dragCrop(r, x, y, const Offset(-3, 3), 1.7); } } }
    });
    test('bara karna: ungli ke neeche wala nuqta apni jagah, kinara khali nahi', () {
      const box = Size(300, 400);
      final z = zoomAt(noZoom, 2, const Offset(50, -40), box);
      expect((z.s, z.at), (2.0, const Offset(-50, 40)));
      expect(zoomAt(z, 100, Offset.zero, box).s, mostZoom);
      expect(zoomAt(z, .01, Offset.zero, box), noZoom);
    });
    test('wapas aur aage', () {
      final h = History(), a = h.now.turned(), b = a.turned();
      h..keep(a)..keep(b)..undo();
      expect(h.now, a);
      h.redo(); expect(h.now, b);
      h..undo()..keep(a.mirrored());
      expect((h.canRedo, h.canUndo), (false, true));
    });
  });

  group('bani hui tasveer', () {
    // Baayan aadha laal, daayan neela, upar baayein kone mein safed.
    Future<Photo> photo() async => Photo.open(await picture(400, 200, (c) { c.drawRect(const Rect.fromLTWH(0, 0, 200, 200), Paint()..color = const Color(0xffff0000)); c.drawRect(const Rect.fromLTWH(200, 0, 200, 200), Paint()..color = const Color(0xff0000ff)); c.drawRect(const Rect.fromLTWH(0, 0, 40, 40), Paint()..color = const Color(0xffffffff)); }), 2560);
    testWidgets('ghumana, ulta karna aur katna', (t) => t.runAsync(() async {
      final p = await photo();
      var r = await read(await makePhoto(p, const Edit().turned()));
      expect((r.w, r.h, r.at(180, 20), r.at(20, 20), r.at(100, 390)), (200, 400, 0xffffff, 0xff0000, 0x0000ff)); // safed kona ab upar daayein
      r = await read(await makePhoto(p, const Edit().mirrored()));
      expect((r.w, r.at(380, 20), r.at(20, 100)), (400, 0xffffff, 0x0000ff));
      r = await read(await makePhoto(p, const Edit().mirrored().turned()));
      expect((r.w, r.h, r.at(180, 380)), (200, 400, 0xffffff)); // ulti photo bhi screen par seedhi taraf ghoomti hai
      r = await read(await makePhoto(p, const Edit(crop: Rect.fromLTWH(.5, .5, .5, .5))));
      expect((r.w, r.h, r.at(10, 10)), (200, 100, 0x0000ff));
      p.dispose();
    }));
    testWidgets('lakeer, teer, marker aur likhai apni jagah', (t) => t.runAsync(() async {
      final p = await photo();
      final r = await read(await makePhoto(p, Edit(marks: [
        LineMark(Stroke.pen, const Color(0xff00ff00), .1, const [Offset(.1, .5), Offset(.2, .5), Offset(.4, .5)]),
        LineMark(Stroke.arrow, const Color(0xff00ffff), .05, const [Offset(.6, .8), Offset(.9, .8)]),
        LineMark(Stroke.marker, const Color(0xffffc83d), .2, const [Offset(0, .1), Offset(.05, .1), Offset(.1, .1)]),
        const LabelMark('Salam', Color(0xff30a46c), .2, Offset(.75, .3), plate: true),
      ])));
      expect((r.at(100, 100), r.at(280, 160)), (0x00ff00, 0x00ffff));
      expect(r.at(20, 20), isNot(0xffffff)); expect(r.at(20, 20) >> 16, greaterThan(200)); // marker ke neeche ki cheez nazar aati rehti hai
      final plate = labelSize(const LabelMark('Salam', red, .2, Offset.zero, plate: true), 200);
      expect(r.at(300 - plate.width ~/ 2 + 8, 60), 0x30a46c);
      p.dispose();
    }));
    testWidgets('chhupana: neeche kya tha us ka koi nishan nahi bachta', (t) => t.runAsync(() async {
      // Do photos aik jaisi, sirf darmiyan ki "likhai" mukhtalif. Chhupane ke baad dono mein farq utna hi ho jitna be-tarteeb shor se hota hai.
      Future<Photo> with_(int seed) async { final dice = Random(seed); return Photo.open(await picture(600, 400, (c) { c.drawColor(const Color(0xff999999), BlendMode.src); for (var y = 0; y < 10; y++) { for (var x = 0; x < 30; x++) { if (dice.nextBool()) c.drawRect(Rect.fromLTWH(240.0 + x * 4, 180.0 + y * 4, 4, 4), Paint()..color = const Color(0xff000000)); } } }), 2560); }
      final hide = Edit(marks: [LineMark(Stroke.hide, red, .17, const [Offset(.35, .5), Offset(.5, .5), Offset(.65, .5)])]);
      final a = await with_(1), a2 = await with_(1), b = await with_(2);
      final ra = await read(await makePhoto(a, hide)), ra2 = await read(await makePhoto(a2, hide)), rb = await read(await makePhoto(b, hide));
      double far(int Function(int, int) x, int Function(int, int) y) { var sum = 0, n = 0; for (var i = 244; i < 360; i += 3) { for (var j = 182; j < 218; j += 3) { sum += ((x(i, j) & 255) - (y(i, j) & 255)).abs(); n++; } } return sum / n; }
      final same = far(ra.at, ra2.at), other = far(ra.at, rb.at);
      expect(same, greaterThan(8), reason: 'shor har dafa naya');
      expect((other - same).abs(), lessThan(8), reason: '$same $other');
      expect(ra.at(20, 20), 0x999999);
      // Aik khana poora aik rang ka: us ke andar koi baareeki nahi.
      expect({for (var i = 0; i < 18; i++) ra.at(281 + i, 201)}, hasLength(1));
      for (final p in [a, a2, b]) { p.dispose(); }
    }));
  });

  testWidgets('editor: lakeer khincho, wapas lo, likho, Done par nayi photo; dobara khole to wahin se', (t) async {
    final dir = Directory.systemTemp.createTempSync('enclave-edit'), from = File('${dir.path}/a.png');
    await t.runAsync(() async => from.writeAsBytesSync(await picture(400, 400, (c) => c.drawColor(const Color(0xffffffff), BlendMode.src))));
    final store = Store(server: Server('http://127.0.0.1:9'), vault: MemoryVault());
    Edited? made;
    var again = const Edit();
    await t.pumpWidget(EnclaveApp(store, home: Builder(builder: (context) => Center(child: TextButton(onPressed: () async => made = await Navigator.of(context).push(MaterialPageRoute<Edited>(builder: (_) => EditPage(from.path, tool: Tool.draw, edit: again))), child: const Text('kholo'))))));
    Future<void> beat([int n = 8]) async { for (var i = 0; i < n; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 30))); await t.pump(const Duration(milliseconds: 100)); } }
    await beat();
    await t.tap(find.text('kholo'));
    await beat();
    final box = t.getRect(find.byWidgetPredicate((w) => w is CustomPaint && w.size == Size.infinite)), mid = box.center;
    Future<void> rub(Offset a, Offset b) async { final g = await t.startGesture(a); for (var i = 1; i <= 8; i++) { await g.moveTo(Offset.lerp(a, b, i / 8)!); await t.pump(const Duration(milliseconds: 16)); } await g.up(); await t.pump(); }
    await rub(mid - const Offset(100, 0), mid + const Offset(100, 0));
    await rub(mid - const Offset(0, 100), mid + const Offset(0, 100));
    await t.tap(find.bySemanticsLabel('Undo'));
    await beat(3);
    // Do ungliyan: lakeer nahi banti, tasveer bari hoti hai.
    final a = await t.startGesture(mid - const Offset(20, 0), pointer: 7), b = await t.startGesture(mid + const Offset(20, 0), pointer: 8);
    await a.moveBy(const Offset(-30, 0)); await b.moveBy(const Offset(30, 0)); await a.up(); await b.up();
    await t.tap(find.text('Text')); await beat(4);
    await t.tap(find.text('Add text')); await beat(4);
    await t.enterText(find.byType(TextField), 'Salam');
    await t.tap(find.text('Done')); await beat(4); // pehla Done: likhai rakhna
    expect(find.byType(TextField), findsNothing);
    await t.tap(find.text('Done')); await beat(14);
    expect(made?.path, isNotNull);
    final e = made!.edit;
    expect((e.marks.length, (e.marks[0] as LineMark).stroke, (e.marks[1] as LabelMark).text), (2, Stroke.pen, 'Salam'));
    await t.runAsync(() async { final r = await read(File(made!.path!).readAsBytesSync()); expect((r.w, r.h, r.at(120, 200), r.at(200, 120)), (400, 400, 0xe5484d, 0xffffff)); });
    // Dobara: "Reset" ke baad asal photo hi jaye.
    again = e; made = null;
    await t.tap(find.text('kholo')); await beat();
    await t.tap(find.text('Crop')); await beat(4);
    await t.tap(find.text('Reset')); await beat(3);
    await t.tap(find.text('Done')); await beat();
    expect((made!.path, made!.edit.changed), (null, false));
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(minutes: 1));
  });
}
