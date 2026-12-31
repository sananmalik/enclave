// Mera message kahan tak pohancha: -1 nahi gaya, 0 ja raha, 1 server par, 2 pohancha, 3 parha.
import 'package:material_ui/material_ui.dart';

import 'theme.dart';

class Tick extends StatelessWidget {
  const Tick(this.state, {super.key, required this.ink, this.read});
  final int state;
  final Color ink;
  final Color? read; // parha hua: kamre ka rang
  @override
  Widget build(BuildContext context) => Semantics(label: const ['Sending', 'Sent', 'Delivered', 'Read'].elementAtOrNull(state) ?? 'Not sent', child: CustomPaint(size: const Size(17, 10), painter: _TickPainter(state, state == 3 ? read ?? (Palette.of(context).isDark ? const Color(0xff9fc3ff) : Palette.of(context).button) : ink)));
}

class _TickPainter extends CustomPainter {
  const _TickPainter(this.state, this.colour);
  final int state;
  final Color colour;
  @override
  void paint(Canvas c, Size s) {
    final pen = Paint()..color = colour..style = PaintingStyle.stroke..strokeWidth = 1.9..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round;
    if (state < 1) { c.drawCircle(const Offset(9, 5), 4.4, pen..strokeWidth = 1.6); if (state == 0) c.drawPath(Path()..moveTo(9, 2.8)..lineTo(9, 5.2)..lineTo(10.6, 6), pen); return; }
    c.drawPath(Path()..moveTo(state == 1 ? 4 : 1, 5.4)..relativeLineTo(3, 3.2)..relativeLineTo(6, -7), pen);
    if (state > 1) c.drawPath(Path()..moveTo(8.6, 8.2)..relativeLineTo(.5, .4)..relativeLineTo(6, -7), pen);
  }
  @override
  bool shouldRepaint(_TickPainter o) => o.state != state || o.colour != colour;
}
