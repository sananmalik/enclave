// Badli hui photo banana. Screen par bhi yehi, aur bhejne wali photo par bhi: jo dikhta hai wohi jata hai. (web: lib/paint.ts)
import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';

import '../state/edit.dart';
import '../state/format.dart' show isRtl;

const paintColours = [(Color(0xffffffff), 'White'), (Color(0xff1e2547), 'Dark blue'), (Color(0xffe5484d), 'Red'), (Color(0xffffc83d), 'Yellow'), (Color(0xff30a46c), 'Green'), (Color(0xff3e63dd), 'Blue')];
const _dark = Color(0xff1e2547);
bool _light(Color c) => c == const Color(0xffffffff) || c == const Color(0xffffc83d);

class Photo {
  Photo(this.image, this._cover);
  final ui.Image image;
  final ui.Image _cover; // "Hide" ka kaghaz
  Size get size => Size(image.width * 1.0, image.height * 1.0);
  void dispose() { image.dispose(); _cover.dispose(); }

  /// [most]: lambi taraf itni se bari nahi kholni, warna phone ki memory bhar jati hai.
  static Future<Photo> open(Uint8List bytes, int most) async {
    final codec = await ui.instantiateImageCodecWithSize(await ui.ImmutableBuffer.fromUint8List(bytes), getTargetSize: (w, h) => max(w, h) <= most ? const ui.TargetImageSize() : w >= h ? ui.TargetImageSize(width: most) : ui.TargetImageSize(height: most));
    final ui.Image image;
    try { image = (await codec.getNextFrame()).image; } finally { codec.dispose(); }
    try { return Photo(image, await _coverOf(image)); } catch (_) { image.dispose(); rethrow; }
  }
}

/// Chhupi hui jagah ka kaghaz. Rang sirf paanch khanon ka ausat hai, aur us par be-tarteeb halka gehra jo photo se bilkul alag hai:
/// neeche kya tha us ki koi baareek baat is mein hoti hi nahi, is liye koi tareeqa usay wapas nahi parh sakta.
const _coarse = 5, _fine = 20;
Future<ui.Image> _coverOf(ui.Image from) async {
  final short = min(from.width, from.height);
  (int, int) grid(int n) => (max(1, (from.width / short * n).round()), max(1, (from.height / short * n).round()));
  final (cw, ch) = grid(_coarse);
  final (fw, fh) = grid(_fine);
  // Aadha aadha karte hue chhoti, taake har khana apni poori jagah ka ausat ho.
  var k = 1;
  while (cw * k * 2 <= min(from.width, 1280)) { k *= 2; }
  ui.Image? now;
  for (; k >= 1; k ~/= 2) {
    final pen = ui.PictureRecorder(), c = Canvas(pen), src = now ?? from, size = Size(cw * k * 1.0, ch * k * 1.0);
    c.drawRect(Offset.zero & size, Paint()..color = const Color(0xffffffff));
    c.drawImageRect(src, Offset.zero & Size(src.width * 1.0, src.height * 1.0), Offset.zero & size, Paint()..filterQuality = now == null ? FilterQuality.medium : FilterQuality.low);
    final drawn = pen.endRecording(), next = await drawn.toImage(cw * k, ch * k);
    drawn.dispose(); now?.dispose(); now = next;
  }
  final small = (await now!.toByteData())!.buffer.asUint8List(), out = Uint8List(fw * fh * 4), dice = Random.secure();
  now.dispose();
  for (var y = 0; y < fh; y++) {
    for (var x = 0; x < fw; x++) {
      final a = ((y * ch ~/ fh) * cw + x * cw ~/ fw) * 4, o = (y * fw + x) * 4, by = (dice.nextDouble() - .5) * 64;
      for (var n = 0; n < 3; n++) { out[o + n] = (24 + small[a + n] * .81 + by).round().clamp(0, 255); }
      out[o + 3] = 255;
    }
  }
  final buffer = await ui.ImmutableBuffer.fromUint8List(out), about = ui.ImageDescriptor.raw(buffer, width: fw, height: fh, pixelFormat: ui.PixelFormat.rgba8888), codec = await about.instantiateCodec();
  final cover = (await codec.getNextFrame()).image;
  codec.dispose(); about.dispose(); buffer.dispose();
  return cover;
}

/// Asal tasveer ke nuqte -> ghumi aur ulti tasveer ki jagah.
Matrix4 _place(Size s, Edit e) {
  final t = turnedSize(s, e.turns), m = Matrix4.identity();
  if (e.flip) m..translateByDouble(t.width, 0, 0, 1)..scaleByDouble(-1, 1, 1, 1);
  switch (e.turns) {
    case 1: m..translateByDouble(t.width, 0, 0, 1)..rotateZ(pi / 2);
    case 2: m..translateByDouble(t.width, t.height, 0, 1)..rotateZ(pi);
    case 3: m..translateByDouble(0, t.height, 0, 1)..rotateZ(-pi / 2);
  }
  return m;
}

final _paths = Expando<(int, Size, Path)>();
Path _trace(LineMark m, Size s) {
  final had = _paths[m];
  if (had != null && had.$1 == m.points.length && had.$2 == s) return had.$3;
  final path = Path(), all = [for (final p in m.points) Offset(p.dx * s.width, p.dy * s.height)];
  path.moveTo(all.first.dx, all.first.dy);
  if (all.length < 3) { path.lineTo(all.last.dx + .01, all.last.dy); } // aik nuqta: gol daagh
  else {
    // Nuqton ke beech se guzarti hui naram lakeer: tez ungli par bhi kone nahi bante.
    for (var i = 1; i < all.length - 1; i++) { final mid = (all[i] + all[i + 1]) / 2; path.quadraticBezierTo(all[i].dx, all[i].dy, mid.dx, mid.dy); }
    path.lineTo(all.last.dx, all.last.dy);
  }
  _paths[m] = (m.points.length, s, path);
  return path;
}

void _line(Canvas c, Photo p, Edit e, LineMark m, Size s) {
  final wide = m.width * s.shortestSide, pen = Paint()..style = PaintingStyle.stroke..strokeWidth = wide..strokeJoin = StrokeJoin.round..strokeCap = StrokeCap.round..color = m.colour;
  switch (m.stroke) {
    case Stroke.arrow:
      final a = Offset(m.points.first.dx * s.width, m.points.first.dy * s.height), b = Offset(m.points.last.dx * s.width, m.points.last.dy * s.height), way = (b - a).direction, head = min((b - a).distance * .6, wide * 4.4);
      final path = Path()..moveTo(a.dx, a.dy)..lineTo(b.dx, b.dy);
      for (final side in const [-1, 1]) { final end = b - Offset.fromDirection(way + side * .62, head); path..moveTo(b.dx, b.dy)..lineTo(end.dx, end.dy); }
      c.drawPath(path, pen);
      return;
    case Stroke.marker: pen..blendMode = BlendMode.multiply..color = m.colour.withValues(alpha: .75)..strokeCap = m.points.length < 3 ? StrokeCap.round : StrokeCap.butt;
    case Stroke.hide: pen.shader = ui.ImageShader(p._cover, TileMode.clamp, TileMode.clamp, (_place(p.size, e)..scaleByDouble(p.size.width / p._cover.width, p.size.height / p._cover.height, 1, 1)).storage, filterQuality: FilterQuality.none);
    case Stroke.pen: break;
  }
  c.drawPath(_trace(m, s), pen);
}

/// Likhai aik hi size (100) par napi jati hai: bara chhota karte hue lineen nahi badaltin.
typedef _Set = ({TextPainter fill, TextPainter? edge});
final _sets = Expando<_Set>();
_Set _setOf(LabelMark m) => _sets[m] ??= () {
      TextPainter make(Paint how) => TextPainter(textAlign: TextAlign.center, textDirection: isRtl(m.text) ? TextDirection.rtl : TextDirection.ltr, textWidthBasis: TextWidthBasis.longestLine,
          text: TextSpan(text: m.text, style: TextStyle(fontFamily: 'Baloo', fontFamilyFallback: const ['Noto Color Emoji'], fontSize: 100, height: 1.16, fontWeight: FontWeight.w700, foreground: m.emoji ? null : how)))..layout(maxWidth: 1100);
      final edge = m.emoji || m.plate ? null : make(Paint()..style = PaintingStyle.stroke..strokeWidth = 17..strokeJoin = StrokeJoin.round..color = m.colour == _dark ? const Color(0xd9ffffff) : const Color(0xb8141830));
      return (fill: make(Paint()..color = !m.plate ? m.colour : _light(m.colour) ? _dark : const Color(0xffffffff)), edge: edge);
    }();
/// Likhai ka dabba, jhukao se pehle, tasveer ki chhoti taraf [unit] ho to.
Size labelSize(LabelMark m, double unit) { final f = _setOf(m).fill, k = m.size * unit / 100; return Size((max(60, f.width) + (m.plate ? 80 : 40)) * k, (f.height + (m.plate ? 34 : 14)) * k); }
void _label(Canvas c, LabelMark m, Size s) {
  final (:fill, :edge) = _setOf(m);
  final k = m.size * s.shortestSide / 100;
  c.save();
  c.translate(m.at.dx * s.width, m.at.dy * s.height);
  c.rotate(m.angle);
  c.scale(k);
  if (m.plate) { final box = labelSize(m, s.shortestSide) / k; c.drawRRect(RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: box.width, height: box.height), const Radius.circular(34)), Paint()..color = m.colour); }
  final at = Offset(-fill.width / 2, -fill.height / 2 + (m.emoji ? 0 : 5));
  edge?.paint(c, at);
  fill.paint(c, at);
  c.restore();
}

/// Tasveer ka [region] (0 se 1) canvas par [view] ki jagah, us se bahar kuch nahi. live: jo nishan abhi ungli mein hai.
void paintPhoto(Canvas c, Photo p, Edit e, Rect region, Rect view, {Mark? live, Mark? skip}) {
  final s = turnedSize(p.size, e.turns);
  c.save();
  c.clipRect(view);
  c.translate(view.left, view.top);
  c.scale(view.width / (region.width * s.width), view.height / (region.height * s.height));
  c.translate(-region.left * s.width, -region.top * s.height);
  c.save();
  c.transform(_place(p.size, e).storage);
  c.drawImage(p.image, Offset.zero, Paint()..filterQuality = FilterQuality.medium);
  c.restore();
  for (final m in [...e.marks, ?live]) {
    if (identical(m, skip)) continue;
    switch (m) { case final LineMark l: _line(c, p, e, l, s); case final LabelMark l: _label(c, l, s); }
  }
  c.restore();
}

/// Bani hui photo, PNG. Nayi tasveer hai, is liye asal file ki koi chhupi baat (GPS) is mein nahi.
Future<Uint8List> makePhoto(Photo p, Edit e, {double most = 4096}) async {
  final s = turnedSize(p.size, e.turns), out = outSize(Size(s.width * e.crop.width, s.height * e.crop.height), most), pen = ui.PictureRecorder();
  paintPhoto(Canvas(pen), p, e, e.crop, Offset.zero & out);
  final drawn = pen.endRecording();
  try {
    final whole = await drawn.toImage(out.width.toInt(), out.height.toInt());
    try { return (await whole.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List(); } finally { whole.dispose(); }
  } finally { drawn.dispose(); }
}
