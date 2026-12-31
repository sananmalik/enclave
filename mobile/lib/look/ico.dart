// Icons: web wale hi, isi liye app aur website aik cheez lagti hain.
import 'package:material_ui/material_ui.dart';

import 'character.dart' show svgPath;
import 'theme.dart';

part 'icons.g.dart';

enum _Kind { line, lit, bare, solid, cut, faint } // lit: chuna ho to bharta hai. solid: hamesha bhara. cut: bhare hue ke andar ki lakeer

/// Sirf app mein: awaz kahan se nikle, aur kamzor internet.
const _ours = <String, List<(String, _Kind, double)>>{
  'bluetooth': [('M7 7.500l10 9-5 4.500V3l5 4.500-10 9', _Kind.line, 0)],
  'wired': [('M4 14v-2a8 8 0 0116 0v2M4 14h3v6H5.500A1.500 1.500 0 014 18.500zM20 14h-3v6h1.500a1.500 1.500 0 001.500-1.500z', _Kind.line, 0)],
  'ear': [('M7 9.500a5.500 5.500 0 0111 0c0 4-3.500 4.500-3.500 8a3 3 0 01-6 0M10 10a2.500 2.500 0 015 0c0 1.800-2 2-2 3.700', _Kind.line, 0)],
  'weak': [('M5 19v-3', _Kind.line, 3.2), ('M12 19v-8', _Kind.faint, 3.2), ('M19 19V5', _Kind.faint, 3.2)],
};

class Ico extends StatelessWidget {
  const Ico(this.name, {super.key, this.size = 24, this.colour, this.lit, this.width = 2.1, this.cut});
  final String name;
  final double size, width;
  final Color? colour, lit, cut;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(child: CustomPaint(size: Size.square(size), painter: _IcoPainter(name, colour ?? IconTheme.of(context).color ?? Palette.of(context).ink, lit, width, cut ?? Palette.of(context).lamp)));
}

class _IcoPainter extends CustomPainter {
  _IcoPainter(this.name, this.colour, this.lit, this.width, this.cut) : assert(_icons.containsKey(name) || _ours.containsKey(name), name);
  final String name;
  final Color colour, cut;
  final Color? lit;
  final double width;
  @override
  void paint(Canvas c, Size s) {
    c.scale(s.width / 24);
    final pen = Paint()..style = PaintingStyle.stroke..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round;
    for (final (i, (d, kind, w)) in (_icons[name] ?? _ours[name])!.indexed) {
      final path = svgPath(d), fill = switch (kind) { _Kind.solid => colour, _Kind.lit || _Kind.bare => lit, _Kind.line => i == 0 ? lit : null, _Kind.cut || _Kind.faint => null };
      if (fill != null) c.drawPath(path, Paint()..color = fill);
      if (kind != _Kind.bare) c.drawPath(path, pen..color = kind == _Kind.cut ? cut : kind == _Kind.faint ? colour.withValues(alpha: colour.a * .32) : colour..strokeWidth = w > 0 ? w : kind == _Kind.solid ? .6 : kind == _Kind.cut ? 1.8 : width);
    }
  }
  @override
  bool shouldRepaint(_IcoPainter o) => o.name != name || o.colour != colour || o.lit != lit || o.width != width || o.cut != cut;
}
