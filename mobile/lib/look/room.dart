// Chat ka kamra: us shakhs ka halka rang, beech mein bara paanch-kona, din ki lakeer, aur "likh raha hai". (web: ChatView.tsx)
import 'package:material_ui/material_ui.dart';

import 'character.dart' show PentagonBorder;
import 'theme.dart';

class RoomBack extends StatelessWidget {
  const RoomBack({super.key, required this.tint, required this.child});
  final int tint;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), edge = MediaQuery.viewPaddingOf(context);
    return ColoredBox(color: p.room(tint), child: Stack(fit: StackFit.expand, children: [
      Positioned.fill(left: 14, right: 14, top: edge.top + 70, bottom: edge.bottom + 78, child: IgnorePointer(child: RepaintBoundary(child: Center(child: AspectRatio(aspectRatio: 1 / .951, child: DecoratedBox(decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.rug))))))),
      child,
    ]));
  }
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
