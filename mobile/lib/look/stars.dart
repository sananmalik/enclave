// Raat ka aasman safhe ke peeche: har dafa wohi tare, aik hi dafa bante hain. (web: Night.tsx)
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../main.dart';
import 'theme.dart';

class Stars extends StatelessWidget {
  const Stars({super.key});
  @override
  Widget build(BuildContext context) {
    final skin = Home.skinOf(context), dark = Palette.of(context).isDark;
    return ListenableBuilder(listenable: skin, builder: (_, _) => dark && skin.stars ? const IgnorePointer(child: RepaintBoundary(child: CustomPaint(painter: _StarPainter()))) : const SizedBox());
  }
}

class _StarPainter extends CustomPainter {
  const _StarPainter();
  static const _big = [(8, 34, 3.0), (19, 58, 2.0), (31, 18, 2.5), (44, 44, 3.0), (57, 27, 2.0), (66, 62, 2.5), (76, 38, 3.5), (87, 53, 2.0), (94, 24, 2.5)];
  @override
  void paint(Canvas c, Size s) {
    final next = Random(7), pen = Paint();
    for (var i = (s.width * s.height / 10000).clamp(45, 150).round(); i > 0; i--) {
      final y = pow(next.nextDouble(), 1.4).toDouble(), a = (.25 + next.nextDouble() * .6) * (1 - y * .6);
      final colour = const [Color(0xffffffff), Color(0xffcfdcff), Color(0xffffeccb)][(pow(next.nextDouble(), 2) * 3).floor()];
      c.drawCircle(Offset(next.nextDouble() * s.width, y * s.height * .9), .5 + pow(next.nextDouble(), 3) * 1.1, pen..color = colour.withValues(alpha: a));
    }
    for (final (x, y, r) in _big) {
      final at = Offset(x * s.width / 100, y * s.height / 100);
      c.drawCircle(at, r * 1.6, pen..color = const Color(0x24c8d8ff));
      c.drawCircle(at, r / 2, pen..color = const Color(0xccffffff));
    }
  }
  @override
  bool shouldRepaint(_StarPainter o) => false;
}
