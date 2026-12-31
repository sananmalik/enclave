// Band lifafa: waqt tak ginti, phir mohar tootti hai, dhakkan uthta hai aur khat bahar aata hai. (web: Letter.tsx)
import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart' hide Form;

import '../look/burst.dart';
import '../look/face.dart';
import '../look/paper.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/board.dart';
import '../state/format.dart' show isRtl;
import '../state/store.dart';
import '../look/buzz.dart';

const _tall = 212.0, _flap = 116.0, _edge = 8.0, _low = 10.0;

class Letter extends StatefulWidget {
  const Letter(this.note, {super.key});
  final Note note;
  @override
  State<Letter> createState() => _LetterState();
}

class _LetterState extends State<Letter> with TickerProviderStateMixin {
  late final _s = Home.of(context);
  late final _break = AnimationController(vsync: this, duration: const Duration(milliseconds: 880)); // mohar aur dhakkan
  late final _rise = AnimationController(vsync: this, duration: const Duration(milliseconds: 1150)); // khat
  late final _no = AnimationController(vsync: this, duration: const Duration(milliseconds: 380)); // abhi nahi: sir hilata hai
  late var _open = _ready && _mine?.opened == true;
  var _busy = false;
  Note get n => widget.note;
  Mark? get _mine => n.marks[_s.username];
  bool get _ready => canOpen(n, _s.username, Store.now());

  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (_open && _rise.value == 0) _rise.value = 1; }
  @override
  void dispose() { _break.dispose(); _rise.dispose(); _no.dispose(); super.dispose(); }

  Future<void> _tap() async {
    if (_busy || _open) return;
    if (!_ready) { Buzz.selectionClick(); if (!calm(context)) unawaited(_no.forward(from: 0)); return; }
    _busy = true;
    unawaited(Buzz.mediumImpact());
    if (!calm(context)) await _break.forward().orCancel.then((_) {}, onError: (_) {});
    if (!mounted) return;
    setState(() => _open = true);
    if (_mine?.opened != true) _s.walls.mark(n, (m) => m.but(opened: true));
    if (calm(context)) { _rise.value = 1; return; }
    unawaited(_rise.forward());
    await Future<void>.delayed(const Duration(milliseconds: 500));
    if (mounted) burst(context, '💌✨💛');
  }

  static double _part(double t, double from, double to, [Curve curve = Curves.linear]) => curve.transform(((t - from) / (to - from)).clamp(0, 1));

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), b = n.body, tint = b.tint, friend = Palette.friends[tint];
    final paper = Color.lerp(Colors.white, friend, .44)!, back = Color.lerp(const Color(0xff1d2550), friend, .84)!, inner = Color.lerp(const Color(0xff1d2550), friend, .74)!, outer = Color.lerp(Colors.white, friend, .5)!;
    final readers = [for (final e in n.marks.entries) if (e.value.opened) e.key];
    Widget low(double high, Widget child, {double up = 0}) => Positioned(left: _edge, right: _edge, bottom: _low + up, height: high, child: child);
    return Column(mainAxisSize: MainAxisSize.min, children: [
      AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 340), curve: Curves.easeOutCubic, alignment: Alignment.bottomCenter, clipBehavior: Clip.none, child: Now(until: b.opens!, step: 1000, builder: (context, now) {
        final ready = _ready;
        return AnimatedBuilder(animation: Listenable.merge([_break, _rise, _no]), builder: (context, _) {
          final t = _break.value * 880, shake = _no.isAnimating ? sin(_no.value * pi * 4) * 7 * (1 - _no.value) : 0.0;
          final gone = _part(t, 180, 820, Curves.easeIn), pulse = t < 190 ? 1 - .14 * sin(_part(t, 0, 190) * pi) : 1.0, turn = _part(t, 420, 880, Curves.easeInOutCubic);
          final wide = Transform.translate(offset: Offset(shake, 0), child: SizedBox(height: _tall + 128, child: _open ? null : Stack(clipBehavior: Clip.none, children: [
            Positioned(left: 0, right: 0, top: 0, height: 118, child: Opacity(opacity: 1 - _part(t, 0, 260), child: Transform.translate(offset: Offset(-shake, -8 * _part(t, 0, 260)), child: Center(child: ready ? Text('It is time. Tap the seal.', textAlign: TextAlign.center, style: type(context, 22, weight: FontWeight.w700)) : _Clock(b.opens!, now))))),
            low(_tall, _Back(back)),
            low(_tall, CustomPaint(painter: PocketPainter(paper, .54, round: 20, shine: true))),
            if (b.text.isNotEmpty) low(50, Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: Center(child: Text(b.text, maxLines: 1, overflow: TextOverflow.ellipsis, style: ink(context, 21, FontWeight.w700))))),
            low(_flap, up: _tall - _flap, Transform(alignment: Alignment.topCenter, transform: Matrix4.diagonal3Values(1, 1 - 2 * turn, 1), child: CustomPaint(painter: FlapPainter(turn > .5 ? inner : outer, round: 8)))),
            Positioned(left: 0, right: 0, bottom: _low + _tall - _flap - 32, child: Center(child: Semantics(button: true, label: ready ? 'Open the letter' : 'Sealed until ${dueText(b.opens!)}', excludeSemantics: true, onTap: _tap, child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: _tap, child: Wobble(on: ready && !_busy, child: Transform.scale(scale: pulse, child: Stack(clipBehavior: Clip.none, children: [
              for (final half in const [0, 1]) _Falling(gone, half, child: WaxHalf(tint, half, 70)),
            ]))))))),
          ])));
          if (!_open) return wide;
          final r = _rise.value * 1150, up = _part(r, 200, 1100, const Cubic(.3, .9, .3, 1));
          return Stack(clipBehavior: Clip.none, children: [
            low(_tall, _Back(back)),
            low(_flap, up: _tall, Transform.flip(flipY: true, child: CustomPaint(painter: FlapPainter(inner, round: 8)))),
            // Khat lifafe ke andar se uthta hai: neeche ka hissa jeb ke peeche, us se neeche kata hua.
            Padding(padding: const EdgeInsets.fromLTRB(_edge + 20, 8, _edge + 20, _low + 34), child: ClipRect(clipper: const _Well(), child: FractionalTranslation(translation: Offset(0, 1 - up), child: Container(
              width: double.infinity, constraints: const BoxConstraints(minHeight: _tall + 104), padding: const EdgeInsets.fromLTRB(20, 22, 20, _tall - 12),
              decoration: const BoxDecoration(color: Color(0xfffffdf8), borderRadius: BorderRadius.all(Radius.circular(5)), boxShadow: [BoxShadow(color: Color(0x38182046), blurRadius: 9, offset: Offset(0, 2))]),
              child: Opacity(opacity: _part(r, 620, 1120), child: SelectableText(n.letter ?? '', textDirection: isRtl(n.letter ?? '') ? TextDirection.rtl : TextDirection.ltr, style: ink(context, 19, FontWeight.w500, 1.5))),
            )))),
            low(_tall, IgnorePointer(child: CustomPaint(painter: PocketPainter(paper, .54, round: 20, shine: true)))),
            if (b.text.isNotEmpty) low(50, IgnorePointer(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: Center(child: Text(b.text, maxLines: 1, overflow: TextOverflow.ellipsis, style: ink(context, 21, FontWeight.w700)))))),
          ]);
        });
      })),
      if (readers.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Wrap(spacing: 5, crossAxisAlignment: WrapCrossAlignment.center, alignment: WrapAlignment.center, children: [
        Text('Opened by', style: type(context, 16, weight: FontWeight.w600, colour: p.ink)), const SizedBox(width: 1), for (final u in readers) Semantics(label: _s.nameOf(u), child: Face.person(_s, u, size: 28)),
      ])),
    ]);
  }
}

class _Back extends StatelessWidget {
  const _Back(this.colour);
  final Color colour;
  @override
  Widget build(BuildContext context) => DecoratedBox(decoration: BoxDecoration(color: colour, borderRadius: const BorderRadius.vertical(top: Radius.circular(8), bottom: Radius.circular(20)), boxShadow: const [BoxShadow(color: Color(0x29182046), blurRadius: 9, offset: Offset(0, 6))]));
}

/// Khat ka kinara aur saya nazar aaye, magar lifafe se neeche kuch na nikle.
class _Well extends CustomClipper<Rect> {
  const _Well();
  @override
  Rect getClip(Size size) => Rect.fromLTRB(-14, -14, size.width + 14, size.height);
  @override
  bool shouldReclip(_Well o) => false;
}

/// Mohar ka tukra: pehle zara alag, phir ghoom kar girta hai.
class _Falling extends StatelessWidget {
  const _Falling(this.t, this.half, {required this.child});
  final double t;
  final int half;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final side = half == 0 ? -1 : 1, a = (t / .3).clamp(0.0, 1.0), b = ((t - .3) / .7).clamp(0.0, 1.0);
    final to = Offset.lerp(Offset(9.0 * side * a, 2 * a), Offset(56.0 * side, 88), b)!;
    return Opacity(opacity: 1 - b, child: Transform(alignment: Alignment.center, transform: Matrix4.translationValues(to.dx, to.dy, 0)..rotateZ(side * (13 * a + 99 * b) * pi / 180), child: child));
  }
}

class _Clock extends StatelessWidget {
  const _Clock(this.opens, this.now);
  final int opens, now;
  @override
  Widget build(BuildContext context) {
    final (d, h, m, s) = leftOf(opens, now);
    final p = Palette.of(context), left = [d, h, m, s], from = left.indexWhere((n) => n > 0);
    if (from < 0) return Text('Opens any moment now', textAlign: TextAlign.center, style: type(context, 22, weight: FontWeight.w700));
    return Semantics(label: 'Opens ${dueText(opens)}', excludeSemantics: true, child: Column(mainAxisSize: MainAxisSize.min, children: [
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [for (final (i, n) in left.indexed) if (i >= min(from, 2)) Container(
        width: 62, margin: const EdgeInsets.symmetric(horizontal: 4), padding: const EdgeInsets.fromLTRB(4, 9, 4, 5), clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(15)),
        child: Column(children: [
          AnimatedSwitcher(duration: Duration(milliseconds: calm(context) ? 0 : 260), switchInCurve: Curves.easeOutCubic, transitionBuilder: (child, a) => FadeTransition(opacity: a, child: SlideTransition(position: Tween(begin: const Offset(0, -.3), end: Offset.zero).animate(a), child: child)), layoutBuilder: (now, _) => now ?? const SizedBox(),
              child: Text(i > 0 ? '$n'.padLeft(2, '0') : '$n', key: ValueKey(n), textScaler: TextScaler.noScaling, style: type(context, 31, weight: FontWeight.w800, height: 1).copyWith(fontFeatures: const [FontFeature.tabularFigures()]))),
          Text(const ['days', 'hours', 'min', 'sec'][i], textScaler: TextScaler.noScaling, style: type(context, 14.5)),
        ]),
      )]),
      const SizedBox(height: 7),
      Text(dueText(opens), style: type(context, 16, weight: FontWeight.w600)),
    ]));
  }
}
