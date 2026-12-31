// Emoji ka chhota sa phuwara: reaction diya, list poori hui, khat khula. (web: motion.ts ka burst)
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// [from] ke darmiyan se uthta hai. at: us ke andar kahan se.
void burst(BuildContext from, String emojis, {Alignment at = const Alignment(0, -.2)}) {
  final box = from.findRenderObject(), over = Overlay.maybeOf(from, rootOverlay: true);
  if (calm(from) || over == null || box is! RenderBox || !box.attached) return;
  final start = box.localToGlobal(at.alongSize(box.size));
  late final OverlayEntry one;
  one = OverlayEntry(builder: (_) => _Burst(start, emojis.characters.toList(), one.remove));
  over.insert(one);
}

class _Burst extends StatefulWidget {
  const _Burst(this.start, this.parts, this.done);
  final Offset start;
  final List<String> parts;
  final VoidCallback done;
  @override
  State<_Burst> createState() => _BurstState();
}

class _BurstState extends State<_Burst> with SingleTickerProviderStateMixin {
  static final _any = Random();
  static const _ease = Cubic(.2, .7, .4, 1);
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1350))..forward().whenComplete(widget.done);
  late final _ways = [for (var i = 0; i < 10; i++) (angle: -pi / 2 + (i - 4.5) * .27, far: 90 + _any.nextDouble() * 90)];
  @override
  void initState() { super.initState(); _t.value; }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Positioned.fill(child: IgnorePointer(child: ExcludeSemantics(child: RepaintBoundary(child: Stack(children: [
        for (final (i, w) in _ways.indexed) Positioned(left: widget.start.dx - 18, top: widget.start.dy - 18, child: AnimatedBuilder(animation: _t, builder: (_, child) {
          final x = cos(w.angle) * w.far, y = sin(w.angle) * w.far, up = _ease.transform((_t.value / .45).clamp(0, 1)), down = _ease.transform(((_t.value - .45) / .55).clamp(0, 1));
          final at = Offset.lerp(Offset(x * .75, y) * up, Offset(x, y * .4 + 40), down)!;
          return Opacity(opacity: down > 0 ? 1 - down : min(1, up * 1.4), child: Transform(alignment: Alignment.center, transform: Matrix4.translationValues(at.dx, at.dy, 0)..rotateZ((x / 3 + x * .66 * down) * pi / 180)..scaleByDouble(.3 + .7 * up - .3 * down, .3 + .7 * up - .3 * down, 1, 1), child: child));
        }, child: SizedBox.square(dimension: 36, child: Center(child: Text(widget.parts[i % widget.parts.length], textScaler: TextScaler.noScaling, style: const TextStyle(fontFamily: 'Baloo', fontFamilyFallback: ['Noto Color Emoji'], fontSize: 27, height: 1.15, decoration: TextDecoration.none)))))),
      ])))));
}
