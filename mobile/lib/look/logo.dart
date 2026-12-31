// Nishan: paanch-kona ghar, us ke andar muskurata chehra. Bilkul wohi jo website (web/src/ui/basics.tsx) aur us ki install hone wali app mein hai.
// Yehi shakal phone ke icon mein bhi hai (tool/icons.py). Harkat ke hisse: kitna ban chuka, aankhein kahan dekh rahi hain, kitni khuli hain.
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'theme.dart';

class LogoPainter extends CustomPainter {
  const LogoPainter({required this.wall, this.born = 1, this.lookX = 0, this.lookY = 0, this.open = 1});
  final Color wall;
  final double born; // 0 kuch nahi, 1 poora: pehle lakeer khinchti hai, phir deewar bharti hai, phir chehra aata hai
  final double lookX, lookY; // -1..1
  final double open; // 1 khuli, 0 band

  // Website wale number, 512 ke naqshe par: shuru, phir har kone ka mor (4) aur agli seedhi lakeer (2).
  static final _out = _pent(const [203.6, 98.1, 256, 60, 308.4, 98.1, 409, 171.2, 461.4, 209.3, 441.4, 270.9, 403, 389.1, 383, 450.7, 318.2, 450.7, 193.8, 450.7, 129, 450.7, 109, 389.1, 70.6, 270.9, 50.6, 209.3, 103, 171.2]);
  static final _in = _pent(const [221.1, 154.5, 256, 129.1, 290.9, 154.5, 360.7, 205.2, 395.7, 230.6, 382.3, 271.7, 355.7, 353.7, 342.3, 394.8, 299.1, 394.8, 212.9, 394.8, 169.7, 394.8, 156.3, 353.7, 129.7, 271.7, 116.3, 230.6, 151.3, 205.2]);
  static Path _pent(List<double> n) {
    final p = Path()..moveTo(n[0], n[1]);
    for (var i = 2; i < n.length; i += 6) { p..quadraticBezierTo(n[i], n[i + 1], n[i + 2], n[i + 3])..lineTo(n[(i + 4) % n.length], n[(i + 5) % n.length]); }
    return p..close();
  }

  static double _part(double t, double from, double to, Curve c) => c.transform(((t - from) / (to - from)).clamp(0, 1));

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 512);
    final line = _part(born, 0, .5, Curves.easeInOutCubic), full = _part(born, .36, .62, Curves.easeOut), face = _part(born, .5, .86, const Cubic(.2, 1.4, .4, 1)), grin = _part(born, .72, 1, Curves.easeOut);
    final edge = 14 * (1 - _part(born, .62, .9, Curves.easeInOut)); // lakeer aahista ghul jati hai, jhatke se nahi
    if (line > 0 && edge > 0) {
      final pen = Paint()..color = wall..style = PaintingStyle.stroke..strokeWidth = edge..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round;
      for (final m in _out.computeMetrics()) { canvas.drawPath(line < 1 ? m.extractPath(0, m.length * line) : _out, pen); }
    }
    if (full > 0) canvas.drawPath(_out, Paint()..color = wall.withValues(alpha: wall.a * full));
    if (face <= 0) return;
    canvas.save();
    canvas..translate(256, 268)..scale(face)..translate(-256, -268);
    canvas.drawPath(_in, Paint()..color = Palette.yellow);
    final ink = Paint()..color = Palette.dark, stroke = Paint()..color = Palette.dark..style = PaintingStyle.stroke..strokeWidth = 14..strokeCap = StrokeCap.round;
    final dx = lookX * 20, dy = lookY * 14;
    for (final x in const [210.6, 301.4]) {
      if (open > .16) {
        canvas.drawOval(Rect.fromCenter(center: Offset(x + dx, 267.4 + dy), width: 30.2, height: 30.2 * open), ink);
      } else {
        canvas.drawPath(Path()..moveTo(x - 19 + dx, 264 + dy)..relativeQuadraticBezierTo(19, 18, 38, 0), stroke);
      }
    }
    if (grin > 0) {
      final smile = Path()..moveTo(223.6 + dx * .6, 310.6 + dy * .6)..relativeQuadraticBezierTo(32.4, 38.8, 64.8, 0);
      for (final m in smile.computeMetrics()) { canvas.drawPath(m.extractPath(m.length * (.5 - .5 * grin), m.length * (.5 + .5 * grin)), stroke); }
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(LogoPainter o) => o.born != born || o.lookX != lookX || o.lookY != lookY || o.open != open || o.wall != wall;
}

/// Khulte waqt nishan ke neeche naam. Khulne ka parda aur pehli screen dono isi jagah rakhte hain, is liye haath badalte waqt hilta nahi.
class LogoName extends StatelessWidget {
  const LogoName(this.size, this.shown, {super.key});
  final double size, shown;
  @override
  Widget build(BuildContext context) => Positioned(left: -80, right: -80, top: size * .88 + 12, child: Opacity(opacity: shown.clamp(0, 1), child: Transform.translate(offset: Offset(0, 8 * (1 - shown)),
      child: Material(type: MaterialType.transparency, child: Text('Enclave', textAlign: TextAlign.center, style: type(context, 36, weight: FontWeight.w800, colour: Colors.white, height: 1.1))))));
}

/// Zinda nishan: jahan likha ja raha ho wahan dekhta hai, password par aankhein band kar leta hai, aur kabhi kabhi palak jhapakta hai.
class Logo extends StatefulWidget {
  const Logo({super.key, this.size = 96, this.wall, this.look = Offset.zero, this.shut = false, this.lively = true});
  final double size;
  final Color? wall;
  final Offset look;
  final bool shut, lively;
  @override
  State<Logo> createState() => _LogoState();
}

class _LogoState extends State<Logo> with TickerProviderStateMixin {
  late final _blink = AnimationController(vsync: this, duration: const Duration(milliseconds: 5200));
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.lively && !calm(context)) { if (!_blink.isAnimating) _blink.repeat(); } else { _blink.stop(); }
  }

  @override
  void dispose() { _blink.dispose(); super.dispose(); }

  static double _lid(double t) { // aik chakkar mein do halki jhapak
    double at(double from) { final x = (t - from) / .028; return x < 0 || x > 1 ? 1 : (2 * x - 1).abs(); }
    return min(at(.34), at(.83));
  }

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: TweenAnimationBuilder(
          tween: _Gaze(end: (widget.look, widget.shut ? 0.0 : 1.0)),
          duration: calm(context) ? Duration.zero : const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          builder: (context, at, _) => AnimatedBuilder(
            animation: _blink,
            builder: (context, _) => CustomPaint(size: Size.square(widget.size), painter: LogoPainter(wall: widget.wall ?? Palette.of(context).brand, lookX: at.$1.dx, lookY: at.$1.dy, open: at.$2 * _lid(_blink.value))),
          ),
        ),
      );
}

class _Gaze extends Tween<(Offset, double)> {
  _Gaze({super.end});
  @override
  (Offset, double) lerp(double t) => (Offset.lerp(begin!.$1, end!.$1, t)!, begin!.$2 + (end!.$2 - begin!.$2) * t);
}
