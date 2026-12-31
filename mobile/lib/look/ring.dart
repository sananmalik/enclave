// Chehre ke gird panch-koni ghera: har story ka aik tukra. Dekhte waqt mojooda tukra bharta jata hai. (web: Stories.tsx ka Frame)
import 'dart:math';
import 'dart:ui' as ui;

import 'package:material_ui/material_ui.dart';

import 'character.dart';

class Ring extends StatelessWidget {
  const Ring({super.key, required this.size, required this.parts, required this.lit, this.now, this.run, required this.base, required this.colour, this.width = 12, this.child});
  final double size, width; // width: 202 ke naqshe mein
  final int parts;
  final bool Function(int i) lit;
  final int? now;
  final Animation<double>? run;
  final Color base, colour;
  final Widget? child;
  @override
  Widget build(BuildContext context) => SizedBox(width: size, height: size * .954, child: RepaintBoundary(child: CustomPaint(
        painter: _RingPainter(parts, [for (var i = 0; i < parts; i++) lit(i)], now, run, base, colour, width),
        child: child == null ? null : Center(child: child),
      )));
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.parts, this.lit, this.now, this.run, this.base, this.colour, this.width) : super(repaint: run);
  final int parts;
  final List<bool> lit;
  final int? now;
  final Animation<double>? run;
  final Color base, colour;
  final double width;
  static final ui.PathMetric _edge = svgPath(bodyPath).computeMetrics().first;

  @override
  void paint(Canvas canvas, Size size) {
    canvas..scale(size.width / 202.2)..translate(6, 6);
    final pen = Paint()..style = PaintingStyle.stroke..strokeWidth = width..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round;
    if (parts < 2 && now == null) return canvas.drawPath(svgPath(bodyPath), pen..color = lit.firstOrNull == true ? colour : base);
    final each = _edge.length / parts, gap = parts > 1 ? min(_edge.length * .024 + width * .7, each * .45) : 0.0;
    Path cut(int i, double much) => _edge.extractPath(i * each + gap / 2, i * each + gap / 2 + (each - gap) * much);
    for (var i = 0; i < parts; i++) { canvas.drawPath(cut(i, 1), pen..color = lit[i] ? colour : base); }
    if (now case final n? when (run?.value ?? 0) > 0) canvas.drawPath(cut(n, run!.value), pen..color = colour);
  }

  @override
  bool shouldRepaint(_RingPainter o) => o.parts != parts || o.now != now || o.run != run || o.base != base || o.colour != colour || o.width != width || o.lit.length != lit.length || Iterable<int>.generate(parts).any((i) => o.lit[i] != lit[i]);
}
