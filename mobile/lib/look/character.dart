// Kirdaar ki tasveer. Shaklein web ki ui/Character.tsx se, wohi 190.2 x 180.9 ka naqsha.
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_parsing/path_parsing.dart';

import '../state/mood.dart';
import 'look.dart';
import 'theme.dart';

const bodyPath = 'M65.2 10.6Q95.1 -10.6 125 10.6L168.6 41.4Q198.5 62.6 187.1 96.8L170.4 146.7Q159 180.9 122 180.9L68.2 180.9Q31.2 180.9 19.8 146.7L3.1 96.8Q-8.3 62.6 21.6 41.4z';
const _size = Size(190.2, 180.9);

class _Sink implements PathProxy {
  final path = Path();
  @override
  void close() => path.close();
  @override
  void cubicTo(double x1, double y1, double x2, double y2, double x3, double y3) => path.cubicTo(x1, y1, x2, y2, x3, y3);
  @override
  void lineTo(double x, double y) => path.lineTo(x, y);
  @override
  void moveTo(double x, double y) => path.moveTo(x, y);
}

final _paths = <String, Path>{};
Path svgPath(String d) => _paths[d] ??= (() { final s = _Sink(); writeSvgPathDataToPath(d, s); return s.path; })();

/// Body ki shakal kisi bhi naap mein: badge aur + button isi se bante hain.
class PentagonBorder extends ShapeBorder {
  const PentagonBorder({this.flip = false});
  final bool flip;
  @override
  EdgeInsetsGeometry get dimensions => EdgeInsets.zero;
  @override
  Path getInnerPath(Rect rect, {TextDirection? textDirection}) => getOuterPath(rect);
  @override
  Path getOuterPath(Rect rect, {TextDirection? textDirection}) {
    final m = Matrix4.translationValues(rect.left, flip ? rect.bottom : rect.top, 0)..multiply(Matrix4.diagonal3Values(rect.width / _size.width, (flip ? -1 : 1) * rect.height / _size.height, 1));
    return svgPath(bodyPath).transform(m.storage);
  }
  @override
  void paint(Canvas canvas, Rect rect, {TextDirection? textDirection}) {}
  @override
  ShapeBorder scale(double t) => this;
}

class _Pen {
  _Pen(this.c, this.stroke);
  final Canvas c;
  final double stroke;
  static const ink = Palette.dark;
  void fill(String d, Color colour) => c.drawPath(svgPath(d), Paint()..color = colour);
  void line(String d, {Color colour = ink, double? width}) => c.drawPath(svgPath(d), Paint()
    ..color = colour
    ..style = PaintingStyle.stroke
    ..strokeWidth = width ?? stroke
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round);
  void dot(double x, double y, double r, [Color colour = ink]) => c.drawCircle(Offset(x, y), r, Paint()..color = colour);
  void oval(double x, double y, double rx, double ry, Color colour) => c.drawOval(Rect.fromCenter(center: Offset(x, y), width: rx * 2, height: ry * 2), Paint()..color = colour);
  void slab(double x, double y, double w, double h, double r, Color colour) => c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r)), Paint()..color = colour);
}

const _white = Color(0xffffffff), _tongue = Color(0xffff8f8a), _yellow = Palette.yellow;

// Chunne wale hisson mein nahi: sirf mood aur ghalat PIN se.
const _tired = 8, _sad = 9, _scarf = 4, _party = 6;
const _tear = Color(0xff58b7f0);

void _eyes(_Pen p, int kind, bool shut) {
  final gap = const [29.0, 31.0, 27.0, 32.0, 30.0, 29.0, 31.0, 31.0, 31.0, 31.0][kind];
  final l = 95 - gap, r = 95 + gap;
  if (shut) return p.line('M${l - 12} 88q12 11 24 0M${r - 12} 88q12 11 24 0');
  for (final x in kind == 1 || kind == 3 ? [l, r] : const <double>[]) { p.dot(x, 88, kind == 1 ? 19 : 17, _white); }
  for (final x in kind < 4 ? [l, r] : const <double>[]) {
    if (kind == 2) { p.oval(x, 88, 8.5, 13, _Pen.ink); } else { p.dot(x, 88, kind == 0 ? 11 : 10); }
    p.dot(x + 3.5, kind == 2 ? 82 : 84.5, 3.4, _white);
  }
  switch (kind) {
    case 3: p.line('M${l - 19} 88a19 19 0 1 0 38 0a19 19 0 1 0 -38 0M${r - 19} 88a19 19 0 1 0 38 0a19 19 0 1 0 -38 0M${l + 19} 87h${2 * gap - 38}');
    case 4: for (final x in [l, r]) { p.line('M${x - 13} 94q13 -20 26 0'); }
    case 5: p..dot(l, 88, 11)..dot(l + 3.5, 84.5, 3.4, _white)..line('M${r - 13} 91q13 -13 26 0');
    case 6: for (final x in [l, r]) { p.fill('M$x 70l5.3 11.8 12.9 1.3 -9.7 8.6 2.8 12.7 -11.3 -6.5 -11.3 6.5 2.8 -12.7 -9.7 -8.6 12.9 -1.3z', _Pen.ink); }
    case 7: p..fill('M40 74h110v5l-5 3q-2 23 -21 23h-8q-15 0 -18 -20h-6q-3 20 -18 20h-8q-19 0 -21 -23l-5 -3z', _Pen.ink)..line('M54 94l10 -13M116 94l10 -13', colour: const Color(0x8cffffff), width: 5);
    case _tired: for (final x in [l, r]) { p..fill('M${x - 15} 87h30a15 14 0 0 1 -30 0z', _Pen.ink)..line('M${x - 17} 86h34')..line('M${x - 9} 109q9 5 18 0', colour: _Pen.ink.withValues(alpha: .4)); }
    case _sad:
      for (final x in [l, r]) { p..dot(x, 90, 11)..dot(x + 3.5, 86, 4, _white); }
      p..line('M50 74q12 -3 21 -12M140 74q-12 -3 -21 -12')..fill('M52 104q-12 16 -3 22t12 -5zM138 104q12 16 3 22t-12 -5z', _tear);
  }
}
void _laugh(_Pen p) => p..line('M50 80l24 9 -24 9M140 80l-24 9 24 9')..fill('M68 109h54q-3 36 -27 36t-27 -36z', _Pen.ink)..fill('M79 134q16 -13 32 0q-6 11 -16 11t-16 -11z', _tongue);

void _mouth(_Pen p, int kind) {
  switch (kind) {
    case 0: p.line('M77 117q18 19 36 0');
    case 1: p..fill('M74 114h42q-2 27 -21 27t-21 -27z', _Pen.ink)..fill('M83 134q12 -11 24 0q-5 7 -12 7t-12 -7z', _tongue);
    case 2: p.oval(95, 124, 9, 10, _Pen.ink);
    case 3: p..fill('M88 121h13v9q-6.5 4 -13 0z', _white)..line('M75 116q20 11 40 0');
    case 5: p..fill('M92 121h19v10a9.5 9.5 0 0 1 -19 0z', _tongue)..line('M73 115q22 13 44 0');
    case 6: p.line('M73 116q11 14 22 0q11 14 22 0');
    case 7: p..fill('M95 114q-9 -9 -21 -3q-8 4 -15 -1q3 17 20 16q11 -1 16 -8q5 7 16 8q17 1 20 -16q-7 5 -15 1q-12 -6 -21 3z', _Pen.ink)..line('M85 135q10 6 20 0');
    case _tired: p..oval(95, 128, 12, 14, _Pen.ink)..fill('M87 135q8 -8 16 0q-3 5 -8 5t-8 -5z', _tongue);
    case _sad: p.line('M78 134q17 -20 34 0');
    default: p.line('M80 122q16 9 32 -7');
  }
}

void _mark(_Pen p, int kind, double down) {
  const blush = Color(0x6bffffff);
  switch (kind) {
    case 1: p.line('M54 62q12 -9 24 -3M112 59q12 -6 24 3');
    case 2: p..oval(55, 112, 11, 8, blush)..oval(135, 112, 11, 8, blush);
    case 3:
      p.c.save(); p.c.translate(0, down);
      p.fill('M82 34l13 -10 13 10 -13 10zM70 45l9 -7 9 7 -9 7zM102 45l9 -7 9 7 -9 7z', blush);
      p.c.restore();
    case 4: for (final (x, y) in const [(46.0, 112.0), (57.0, 117.0), (66.0, 110.0), (124.0, 110.0), (133.0, 117.0), (144.0, 112.0)]) { p.dot(x, y, 3.25, _Pen.ink.withValues(alpha: .5)); }
  }
}

void _flower(_Pen p, double x, double y, Color colour, [Color heart = _yellow]) {
  for (var i = 0; i < 5; i++) { p.dot(x + 9 * sin(i * 1.2566), y - 9 * cos(i * 1.2566), 7.5, colour); }
  p.dot(x, y, 6, heart);
}

void _hat(_Pen p, int kind) {
  const red = Color(0xffdd4457), blue = Color(0xff3056d3), light = Color(0xffff8f8a);
  switch (kind) {
    case 1: p..fill('M40 43C40 3 64 -16 95 -16s55 19 55 59z', blue)..fill('M95 -16q-15 24 -15 57h30q0 -33 -15 -57z', const Color(0xff4a70ec))..dot(95, -16, 5.5, _yellow)..fill('M36 41q58 -15 116 -1 32 4 40 18 -76 -13 -156 -3 -8 -9 0 -14z', const Color(0xff223f9f));
    case 2: p..dot(95, -18, 14, _white)..fill('M32 42C32 -2 58 -16 95 -16s63 14 63 58z', red)..line('M66 -9l-9 42M95 -14v46M124 -9l9 42', colour: const Color(0xffb92f42), width: 6)..slab(22, 29, 146, 24, 12, _white);
    case 3:
      p.c.save(); p.c.translate(95, 30); p.c.rotate(-7 * pi / 180); p.c.translate(-95, -30);
      p..fill('M46 28C38 -10 66 -22 98 -21s54 14 46 49z', const Color(0xffc19a6b))..line('M64 -3q30 -12 62 1', colour: const Color(0xffa98254), width: 5)..fill('M40 22q55 -15 110 0c17 5 17 27 0 26q-55 -11 -110 0c-17 1 -17 -21 0 -26z', const Color(0xff8f6a43))..line('M42 33q53 -13 106 0', colour: const Color(0xffb08a5e), width: 5);
      p.c.restore();
    case 4:
      final hole = Path.combine(PathOperation.difference, svgPath(bodyPath), Path()..addOval(Rect.fromCenter(center: const Offset(95, 100), width: 136, height: 110)));
      p.c.drawPath(hole, Paint()..color = const Color(0xffc9447a));
      p.c.drawPath(hole, Paint()..color = const Color(0xffc9447a)..style = PaintingStyle.stroke..strokeWidth = 9..strokeJoin = StrokeJoin.round);
      p.line('M34 148q42 30 92 16M60 20q36 -16 72 4', colour: const Color(0x80ffffff), width: 5);
    case 5: p..fill('M42 48L32 -2l31 19L95 -18l32 35 31 -19 -10 50q-53 -11 -106 0z', _yellow)..dot(95, 25, 8, red)..dot(65, 31, 5.5, blue)..dot(125, 31, 5.5, blue);
    case 6: p..fill('M95 -32L138 41q-43 13 -86 0z', const Color(0xff7b52d6))..fill('M78 -2l33 0 11 20H67z', _yellow)..dot(95, -26, 10, light)..dot(78, 32, 4, _white)..dot(95, 30, 4, _white)..dot(112, 32, 4, _white);
    case 7:
      p.line('M22 47Q95 -22 168 47', colour: const Color(0xff2f8f5b), width: 9);
      _flower(p, 30, 41, light); _flower(p, 60, 20, _white); _flower(p, 95, 11, red, const Color(0xffffe29a)); _flower(p, 130, 20, _white); _flower(p, 160, 41, light);
    case 8: p..line('M14 84C2 -34 188 -34 176 84', colour: const Color(0xff46528a), width: 13)..slab(-5, 66, 30, 52, 14, const Color(0xff46528a))..slab(165, 66, 30, 52, 14, const Color(0xff46528a))..line('M6 82v20M184 82v20', colour: _yellow, width: 6);
    case 9: p..fill('M50 12v32q45 16 90 0V12z', const Color(0xff33407a))..fill('M95 -26L176 5 95 35 14 5z', const Color(0xff4d5a98))..line('M95 5L156 15v26', colour: _yellow, width: 5)..dot(156, 45, 7, _yellow);
  }
}

/// Mood chehra badalta hai ya haath mein kuch de deta hai. Baarish mein topi ki jagah chhatri.
void _prop(_Pen p, String mood, Color soft) {
  const cup = 'M174 138q21 -3 18 12t-21 13';
  switch (mood) {
    case 'busy': p..slab(45, 136, 100, 42, 9, const Color(0xff5b6bc0))..fill('M95 146l10 7 -4 12H89l-4 -12z', const Color(0xffe8ecff))..line('M32 179h126', colour: const Color(0xff8f9ce0), width: 9);
    case 'chai': p..line(cup, width: 17)..line(cup, colour: _white, width: 6)..fill('M120 128h58l-6 46q-1 9 -10 9h-26q-9 0 -10 -9z', _white)..line('M120 128h58l-6 46q-1 9 -10 9h-26q-9 0 -10 -9z', width: 6)..fill('M126 138h46l-2 14h-42z', const Color(0xffb5703c))..line('M144 120q-5 -6 0 -11t0 -10M162 120q-5 -6 0 -11t0 -10', colour: soft, width: 6);
    case 'rain':
      const wood = Color(0xff8f6a43);
      p.c.save(); p.c.translate(12.5, 9); p.c.scale(.87);
      p..line('M172 24v112q0 14 11 14t11 -11', colour: wood, width: 7)..fill('M-14 36C-10 -20 40 -44 95 -44s105 24 109 80q-18 -15 -36 0 -18 -15 -36.5 0 -18 -15 -36.5 0 -18 -15 -36.5 0 -18 -15 -36.5 0 -18 -15 -36 0z', const Color(0xffdd4457))
        ..fill('M95 -44C62 -26 58 4 58.5 36q18 -15 36.5 0 18 -15 36.5 0C132 4 128 -26 95 -44z', _tongue)..line('M95 -52v8', colour: wood, width: 7);
      p.c.restore();
      p.line('M-12 62v13M-4 108v13M-16 146v13M203 66v13M208 112v13', colour: const Color(0xff58a9ee), width: 7);
  }
}

/// Call mein bolte waqt munh alag se hilta hai.
enum _Part { all, body, mouth }
typedef _Today = ({String? mood, bool party, bool sad, bool glad});
const _plain = (mood: null, party: false, sad: false, glad: false);
/// Dupatta kabhi nahi utarta: party hat us ke upar, chhatri us ke sath.
Look _dressed(Look l, _Today d) => Look(
  eyes: d.sad ? _sad : d.mood == 'happy' ? 4 : d.mood == 'tired' ? _tired : l.eyes, mouth: d.sad ? _sad : d.mood == 'happy' ? 1 : d.mood == 'tired' ? _tired : l.mouth,
  mark: d.mood == 'happy' && l.mark == 0 ? 2 : l.mark, hat: l.hat == _scarf ? _scarf : d.party ? _party : d.mood == 'rain' ? 0 : l.hat, colour: l.colour);

void _one(Canvas c, Look look, Color body, double stroke, {bool shut = false, bool nap = false, _Today today = _plain, Color soft = _white, _Part part = _Part.all}) {
  c.save();
  look = _dressed(look, today);
  if (look.hat > 0 || today.mood == 'rain') { c.translate(9.5, 17); c.scale(.9); }
  final p = _Pen(c, stroke);
  if (part == _Part.mouth) { if (!today.glad) _mouth(p, look.mouth); c.restore(); return; }
  p.fill(bodyPath, body);
  _mark(p, look.mark, look.hat > 0 ? 20 : 0);
  if (today.glad) { _laugh(p); } else {
    _eyes(p, look.eyes, shut || nap);
    if (nap) { p.line('M88 120h14'); } else if (part == _Part.all) { _mouth(p, look.mouth); }
  }
  _hat(p, look.hat);
  if (today.party && look.hat == _scarf) _hat(p, _party);
  if (today.mood case final m?) _prop(p, m, soft);
  c.restore();
}

/// Har shakhs ya group ka chehra. Aik dafa ban kar yaad rehta hai: list tez chalane par dobara nahi banta.
class Character extends StatelessWidget {
  const Character(this.seed, {super.key, this.look, this.colour, this.size = 54, this.asleep = false, this.shut = false, this.group = false, this.white = false, this.mood, this.party = false, this.sad = false, this.glad = false, this.talk, this.zzz});
  final ValueListenable<double>? talk; // call: kitna ooncha bol raha hai, 0 se 1
  final Color? zzz;
  final String seed;
  final String? mood; // aaj ka haal
  final bool party, sad, glad; // saalgirah, ghalat PIN, sab theek
  final Look? look;
  final int? colour; // kamre ka rang; na ho to khud ka
  final double size;
  final bool asleep, shut, group, white; // white: rangeen story par bolne wala

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: RepaintBoundary(
          child: CustomPaint(size: Size(size, size * .951), painter: _CharacterPainter(seed, look, white ? -1 : look?.colour ?? colour ?? hue(seed), asleep, shut, group, size < 40 ? 9 : size < 70 ? 7.5 : 6, Palette.of(context), group ? _plain : (mood: mood, party: party, sad: sad, glad: glad), !group && isEid(), asleep ? null : talk, zzz)),
        ),
      );
}

class _CharacterPainter extends CustomPainter {
  _CharacterPainter(this.seed, this.look, this.colour, this.asleep, this.shut, this.group, this.stroke, this.pal, this.today, this.eid, this.talk, this.zzz) : super(repaint: talk);
  final ValueListenable<double>? talk;
  final Color? zzz;
  final _Today today;
  final bool eid;
  final String seed;
  final Look? look;
  final int colour;
  final bool asleep, shut, group;
  final double stroke;
  final Palette pal;
  static final _made = <Object, ui.Picture>{};

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / _size.width);
    final key = (seed: group || look == null ? seed : '', look, colour, asleep, shut, group, stroke, pal, today, eid, zzz);
    if (_made.length > 400) _made.clear();
    final loud = talk?.value;
    if (loud == null || group) { canvas.drawPicture(_made[key] ??= _draw()); return; }
    canvas.drawPicture(_made[(key, 'body')] ??= _draw(_Part.body));
    canvas..translate(0, 114)..scale(1, 1 + loud * .5)..translate(0, -114);
    canvas.drawPicture(_made[(key, 'mouth')] ??= _draw(_Part.mouth));
  }

  ui.Picture _draw([_Part part = _Part.all]) {
    final rec = ui.PictureRecorder();
    final c = Canvas(rec);
    final base = colour < 0 ? _white : Palette.friends[colour];
    if (group) {
      final [left, right, lead] = Look.trio(seed);
      void pal_(Look l, double x, double y, double s, Color b) { c.save(); c.translate(x, y); c.scale(s); _one(c, l, b, stroke * 1.35); c.restore(); }
      pal_(left, -6, 2, .56, Color.lerp(base, _white, .38)!);
      pal_(right, 90, 2, .56, Color.lerp(base, Palette.dark, .22)!);
      pal_(lead, 33, 57, .68, base);
    } else {
      _one(c, look ?? Look.born(seed), asleep ? Color.lerp(pal.nap, base, pal.isDark ? .5 : .52)! : base, stroke, shut: shut, nap: asleep, today: today, soft: pal.soft, part: part);
      if (eid && part != _Part.mouth) {
        c.save(); c.translate(-4, 12);
        const moon = 'M27 -24a25 25 0 1 0 13 41a20 20 0 1 1 -13 -41zM43 -14l3 7 8 .7 -6 5 2 7.6 -7 -4 -7 4 2 -7.6 -6 -5 8 -.7z';
        _Pen(c, stroke)..line(moon, colour: pal.ground, width: 3)..fill(moon, _yellow);
        c.restore();
      }
      if (asleep) {
        // "z z": soya hua hai. Topi ho to thora upar aur bahar.
        final hat = (look ?? Look.born(seed)).hat > 0 || today.mood == 'rain' || today.party;
        if (hat) c.translate(18, -8);
        _Pen(c, stroke).line('M136 30h15l-15 17h15M161 6h12l-12 13h12', colour: zzz ?? pal.soft);
      }
    }
    return rec.endRecording();
  }

  @override
  bool shouldRepaint(_CharacterPainter o) => o.seed != seed || o.look != look || o.colour != colour || o.asleep != asleep || o.shut != shut || o.group != group || o.pal != pal || o.stroke != stroke || o.today != today || o.eid != eid || o.talk != talk || o.zzz != zzz;
}
