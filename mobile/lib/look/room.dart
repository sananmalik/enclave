// Chat ka kamra: us shakhs ka halka rang, beech mein bara paanch-kona, din ki lakeer, aur "likh raha hai". (web: ChatView.tsx)
import 'dart:math';
import 'dart:ui' show PointMode;

import 'package:material_ui/material_ui.dart';

import 'character.dart' show PentagonBorder;
import 'theme.dart';

class RoomBack extends StatelessWidget {
  const RoomBack({super.key, required this.tint, this.wall = '', required this.child});
  final int tint;
  final String wall; // `wallpapers` mein se
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), edge = MediaQuery.viewPaddingOf(context);
    return ColoredBox(color: p.room(tint), child: Stack(fit: StackFit.expand, children: [
      Positioned.fill(left: 14, right: 14, top: edge.top + 70, bottom: edge.bottom + 78, child: IgnorePointer(child: RepaintBoundary(child: Center(child: AspectRatio(aspectRatio: 1 / .951, child: DecoratedBox(decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.rug))))))),
      if (wall.isNotEmpty) IgnorePointer(child: Wallpaper(wall)),
      child,
    ]));
  }
}

/// Parda: website wale hi namoone. Aik dafa banta hai, messages us ke upar chalte hain.
class Wallpaper extends StatelessWidget {
  const Wallpaper(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return switch (id) {
      'sun' => const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment(-.2, -1), end: Alignment(.2, 1), colors: [Color(0x2eff9a5a), Color(0x24b04aff)]))),
      '' => const SizedBox(),
      _ => RepaintBoundary(child: CustomPaint(isComplex: true, painter: _WallPainter(id, p.soft, p.accent))),
    };
  }
}

class _WallPainter extends CustomPainter {
  const _WallPainter(this.id, this.soft, this.accent);
  final String id;
  final Color soft, accent;
  @override
  void paint(Canvas c, Size s) {
    final pen = Paint()..strokeCap = StrokeCap.round;
    void spots(double step, Offset from, double size, Color colour) => c.drawPoints(PointMode.points, [for (var y = from.dy; y < s.height; y += step) for (var x = from.dx; x < s.width; x += step) Offset(x, y)], pen..strokeWidth = size..color = colour);
    switch (id) {
      case 'dots': spots(22, const Offset(11, 11), 3, soft.withValues(alpha: .24));
      case 'stars': spots(60, const Offset(30, 30), 2.8, accent.withValues(alpha: .5)); spots(37, const Offset(0, 6), 2.4, soft.withValues(alpha: .34));
      case 'grid': c.drawPoints(PointMode.lines, [for (var x = 0.0; x < s.width; x += 28) ...[Offset(x, 0), Offset(x, s.height)], for (var y = 0.0; y < s.height; y += 28) ...[Offset(0, y), Offset(s.width, y)]], pen..strokeWidth = 1..color = soft.withValues(alpha: .15));
      case 'waves': c.clipRect(Offset.zero & s); pen..style = PaintingStyle.stroke..strokeWidth = 2..color = soft.withValues(alpha: .13); final far = sqrt(s.width * s.width + s.height * s.height); for (var r = 19.0; r < far; r += 20) { c.drawCircle(Offset(0, s.height), r, pen); }
    }
  }
  @override
  bool shouldRepaint(_WallPainter o) => o.id != id || o.soft != soft || o.accent != accent;
}

/// Din, ya "New messages": likhai baayein, aage lakeer.
class DayLine extends StatelessWidget {
  const DayLine(this.text, {super.key, this.fresh});
  final String text;
  final Color? fresh;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(padding: const EdgeInsets.only(top: 26, bottom: 4), child: Row(children: [
      Semantics(header: true, child: Text(text, style: type(context, 15, colour: fresh ?? p.soft))), const SizedBox(width: 14),
      Expanded(child: Container(height: 1.5, margin: const EdgeInsets.only(bottom: 3), color: fresh ?? p.ink.withValues(alpha: .17))),
    ]));
  }
}

/// Teen nanhe paanch-kone baari baari uchhalte hain.
class Hops extends StatefulWidget {
  const Hops({super.key, required this.colour, this.size = 20});
  final Color colour;
  final double size;
  @override
  State<Hops> createState() => _HopsState();
}

class _HopsState extends State<Hops> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _t.stop(); } else if (!_t.isAnimating) { _t.repeat(); } }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  static double _up(double t) => t > .5 ? 0 : 4 * (t * 2) * (1 - t * 2);
  @override
  Widget build(BuildContext context) => RepaintBoundary(child: AnimatedBuilder(animation: _t, builder: (context, _) => Row(mainAxisSize: MainAxisSize.min, children: [
        for (var i = 0; i < 3; i++) Transform.translate(offset: Offset(0, -9 * _up((_t.value - i * .16) % 1)), child: Container(width: widget.size, height: widget.size * .95, margin: const EdgeInsets.only(right: 6), decoration: ShapeDecoration(shape: const PentagonBorder(), color: widget.colour))),
      ])));
}

/// Messages aa rahe hain: khaali bubbles, narmi se.
class RoomGhost extends StatefulWidget {
  const RoomGhost({super.key, required this.tint});
  final int tint;
  @override
  State<RoomGhost> createState() => _RoomGhostState();
}

class _RoomGhostState extends State<RoomGhost> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1000), value: 0);
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _t.stop(); } else if (!_t.isAnimating) { _t.repeat(reverse: true); } }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Semantics(label: 'Loading messages', child: FadeTransition(opacity: Tween(begin: .75, end: .35).animate(_t), child: Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 12), child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
      for (final (mine, wide, first) in const [(false, .5, true), (false, .34, false), (true, .56, true), (false, .62, true), (true, .3, true), (true, .48, false)]) Align(alignment: mine ? Alignment.centerRight : Alignment.centerLeft, child: FractionallySizedBox(widthFactor: wide, child: Container(height: 36, margin: EdgeInsets.only(top: first ? 12 : 5), decoration: BoxDecoration(color: mine ? p.mine(widget.tint) : p.sheet, borderRadius: BorderRadius.circular(16))))),
    ]))));
  }
}
