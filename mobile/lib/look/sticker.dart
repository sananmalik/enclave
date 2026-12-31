// Stickers: Enclave ke kirdaar, har aik apne mood mein. Shaklein web ki ui/Sticker.tsx se. Message mein sirf naam jata hai, tasveer har phone par pehle se hai.
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'character.dart';
import 'theme.dart';

const stickerNames = {
  'hello': 'Hello', 'love': 'Love', 'laugh': 'Laughing', 'cry': 'Crying', 'angry': 'Angry', 'shock': 'Shocked', 'cool': 'Cool', 'sleep': 'Sleepy',
  'party': 'Party', 'thumbs': 'Thumbs up', 'chai': 'Chai', 'think': 'Thinking', 'yes': 'Yes', 'no': 'No', 'heart': 'Heart', 'sorry': 'Sorry',
};

class Sticker extends StatelessWidget {
  const Sticker(this.id, {super.key, this.size = 150});
  final String id;
  final double size;
  @override
  Widget build(BuildContext context) => Semantics(image: true, label: '${stickerNames[id]} sticker', child: RepaintBoundary(child: CustomPaint(size: Size(size, size * 212 / 210), painter: _StickerPainter(id))));
}

const _ink = Palette.dark, _white = Color(0xffffffff), _yellow = Palette.yellow, _tear = Color(0xff5db7f5), _red = Color(0xffe5405e), _dim = Color(0xff8a93b5), _blue = Palette.blue, _stop = Color(0xffc43645);
const _bodies = {
  'hello': 0xff8fc7ff, 'love': 0xffffb3c1, 'laugh': 0xffffd66b, 'cry': 0xffa9c4ff, 'angry': 0xffff9b85, 'shock': 0xffc8b6ff, 'cool': 0xff7fdcc6, 'sleep': 0xffb9c6e8,
  'party': 0xffffc2e2, 'thumbs': 0xff9be3a5, 'chai': 0xffffcf9f, 'think': 0xffffe08a, 'yes': 0xffa8e6b0, 'no': 0xffffaea8, 'heart': 0xffffd0da, 'sorry': 0xffc9d3ee,
};

class _StickerPainter extends CustomPainter {
  const _StickerPainter(this.id);
  final String id;

  @override
  void paint(Canvas c, Size size) {
    c.scale(size.width / 210);
    c.translate(6, 24);
    void fill(String d, Color colour) => c.drawPath(svgPath(d), Paint()..color = colour);
    void line(String d, {Color colour = _ink, double width = 6}) => c.drawPath(svgPath(d), Paint()..color = colour..style = PaintingStyle.stroke..strokeWidth = width..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round);
    void both(String d, Color colour, {double width = 5, Color edge = _ink}) { fill(d, colour); line(d, width: width, colour: edge); }
    void dot(double x, double y, double r, [Color colour = _ink]) => c.drawCircle(Offset(x, y), r, Paint()..color = colour);
    void oval(double x, double y, double rx, double ry, Color colour) => c.drawOval(Rect.fromCenter(center: Offset(x, y), width: rx * 2, height: ry * 2), Paint()..color = colour);
    void at(double x, double y, double turn, double by, void Function() draw) { c.save(); c.translate(x, y); c.rotate(turn * pi / 180); c.scale(by); draw(); c.restore(); }

    void eyes([double r = 11]) { for (final x in const [66.0, 124.0]) { dot(x, 88, r); dot(x + 3.5, 84.5, 3.4, _white); } }
    void shut() => line('M54 86q12 11 24 0M112 86q12 11 24 0');
    void glad() => line('M54 92q12-15 24 0M112 92q12-15 24 0');
    void smile() => line('M77 117q18 19 36 0');
    void laugh() { fill('M72 111h46q-2 31-23 31t-23-31z', _ink); fill('M82 134q13-12 26 0q-5 8-13 8t-13-8z', const Color(0xffff8f8a)); }
    void frown() => line('M79 128q16-15 32 0');
    void blush() { oval(53, 112, 11, 8, _white.withValues(alpha: .5)); oval(137, 112, 11, 8, _white.withValues(alpha: .5)); }
    void heart(double x, double y, double by) => at(x, y, 0, by, () => fill('M0 9C-4-3-20-2-17 11C-15 20-5 25 0 31C5 25 15 20 17 11C20-2 4-3 0 9z', _red));
    void badge(Color colour) { dot(154, 140, 30.5, _white); dot(154, 140, 25.5, colour); }

    fill(bodyPath, Color(_bodies[id] ?? 0xff8fc7ff));
    switch (id) {
      case 'hello':
        eyes(); smile(); blush();
        const fingers = 'M-11 2L-15-15M-3 0L-5-21M5 0L6-20M12 4L16-12M-12 14L-23 5';
        at(168, 72, 14, 1, () { line(fingers, width: 14); dot(0, 11, 19); line(fingers, width: 7, colour: _yellow); dot(0, 11, 15, _yellow); });
        line('M186 30q9 7 11 18M141 34q4-9 12-14', width: 5);
      case 'love': heart(66, 72, 1); heart(124, 72, 1); laugh(); heart(166, 22, .7); heart(22, 40, .5);
      case 'laugh': glad(); laugh(); fill('M40 96q-15 14-9 24t18 1q4-9-9-25zM150 96q15 14 9 24t-18 1q-4-9 9-25z', _tear);
      case 'cry': shut(); frown(); fill('M58 97h15v40q-7 9-15 0zM117 97h15v40q-8 9-15 0z', _tear);
      case 'angry': eyes(10); line('M48 66l28 12M142 66l-28 12', width: 8); frown(); line('M146 22v13h13M168 22v13h-13M146 57V44h13M168 57V44h-13', colour: _stop);
      case 'shock': for (final x in const [66.0, 124.0]) { dot(x, 86, 19, _white); dot(x, 86, 8); } line('M50 55q14-10 28-4M112 51q14-6 28 4'); oval(95, 128, 13, 17, _ink);
      case 'cool': fill('M38 74h114l-4 20q-3 15-19 15t-20-15l-2-9H83l-2 9q-4 15-20 15T42 94z', _ink); line('M55 82l-5 12M120 82l-5 12', colour: _white, width: 5); line('M80 126q18 11 34-6');
      case 'sleep': shut(); oval(95, 122, 9, 7, _ink); line('M134 34h18l-18 20h18M164 4h14l-14 16h14', colour: _blue);
      case 'party': glad(); laugh(); both('M95-14L122 40Q95 50 68 40z', _blue); line('M82 14l24 8M76 29l38 8', colour: _yellow); dot(95, -14, 8, _yellow); fill('M20 24l12 4-8 9zM168 60l12-3-4 12z', _red); fill('M158 18l11 7-11 6zM10 66l10-5 1 11z', const Color(0xff0f9d83));
      case 'thumbs': eyes(); smile(); both('M142 124h12l9-27q11 0 10 12l-2 11h16q8 0 7 8l-4 26q-1 8-9 8h-39z', _yellow);
      case 'chai': glad(); smile(); blush(); both('M128 122h46l-5 40q-1 7-8 7h-20q-7 0-8-7z', _white); fill('M132.5 130h37l-1.5 11h-34z', const Color(0xffb5703c)); line('M173 130q18-2 16 11t-19 12', width: 5); line('M142 111q-6-8 0-15t0-14M158 111q-6-8 0-15t0-14', colour: _dim, width: 4.5);
      case 'think': eyes(10); line('M52 64q14-8 26 0M112 58q14-10 28 0'); line('M82 124q14-6 28 2'); dot(150, 32, 6, _dim); dot(166, 14, 9, _dim); at(70, 152, 24, 1, () => both('M-15 18V-2q0-5 5-5t5 5v-15q0-5 5-5t5 5v13q0-5 5-5t5 5v16q0 15-15 15t-15-9z', _yellow));
      case 'yes': glad(); smile(); badge(const Color(0xff0b8f5a)); line('M141 141l9 10 18-21', colour: _white, width: 8);
      case 'no': shut(); frown(); badge(_stop); line('M144 130l20 20M164 130l-20 20', colour: _white, width: 8);
      case 'heart': glad(); smile(); blush(); heart(95, 118, 2); at(95, 118, 0, 2, () => line('M0 9C-4-3-20-2-17 11C-15 20-5 25 0 31C5 25 15 20 17 11C20-2 4-3 0 9z', width: 2.2));
      case 'sorry': for (final x in const [66.0, 124.0]) { dot(x, 90, 16); dot(x + 5, 84, 6, _white); dot(x - 5, 96, 3, _white); } line('M50 64l22-7M140 64l-22-7M86 124q9-8 18 0'); blush();
    }
  }
  @override
  bool shouldRepaint(_StickerPainter o) => o.id != id;
}
