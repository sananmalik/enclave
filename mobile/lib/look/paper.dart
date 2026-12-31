// Deewar par laga kaghaz: parchi, list, photo, band lifafa ya ulti ginti. Deewar par bhi yehi, banate waqt namoona bhi yehi. (web: Paper.tsx)
import 'dart:async';
import 'dart:math';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart' hide Form;

import '../main.dart';
import '../state/board.dart';
import '../state/format.dart';
import '../state/store.dart';
import 'character.dart' show PentagonBorder, bodyPath, svgPath;
import 'face.dart';
import 'ico.dart';
import 'page.dart' show Press;
import 'parts.dart' show Pop;
import 'theme.dart';
import 'buzz.dart';

const _shade = Color(0xff182046);
const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const _long = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const _week = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
String shortDay(DateTime d) => '${_week[d.weekday - 1].substring(0, 3)} ${d.day} ${_months[d.month - 1]}';
String longDay(DateTime d) => '${_week[d.weekday - 1]}, ${d.day} ${_long[d.month - 1]} ${d.year}';
String dayAndYear(DateTime d) => '${d.day} ${_months[d.month - 1]} ${d.year}';
String dueText(int ms) => '${dayAndYear(DateTime.fromMillisecondsSinceEpoch(ms))}, ${clock(ms)}';

TextDirection _side(String t) => isRtl(t) ? TextDirection.rtl : TextDirection.ltr;
TextStyle ink(BuildContext context, double size, [FontWeight weight = FontWeight.w600, double height = 1.25]) => type(context, size, weight: weight, height: height, colour: Palette.dark);

/// Paanch kism ke kaghaz.
const forms = [(Form.note, 'Note', 'note'), (Form.photo, 'Photo', 'photo'), (Form.list, 'List', 'list'), (Form.days, 'Days', 'days'), (Form.letter, 'Letter', 'letter')];

class Pin extends StatelessWidget {
  const Pin(this.tint, {super.key});
  final int tint;
  @override
  Widget build(BuildContext context) => IgnorePointer(child: Container(width: 23, height: 22, decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.of(context).dimmed(Palette.pins[tint]))));
}

/// Kaghaz: rang, gol kone, halka saya aur upar pin.
class Paper extends StatelessWidget {
  const Paper({super.key, required this.tint, this.form = Form.note, this.held = false, this.pad, required this.child});
  final int tint;
  final Form form;
  final bool held;
  final EdgeInsets? pad;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Stack(clipBehavior: Clip.none, alignment: Alignment.topCenter, children: [
      AnimatedContainer(
        duration: Duration(milliseconds: calm(context) ? 0 : 240), width: double.infinity,
        padding: pad ?? switch (form) { Form.photo => const EdgeInsets.fromLTRB(11, 11, 11, 13), Form.days || Form.letter => const EdgeInsets.only(bottom: 13), _ => const EdgeInsets.fromLTRB(14, 22, 14, 11) },
        decoration: BoxDecoration(color: form == Form.photo ? p.paper(tint, .05) : p.paper(tint), borderRadius: BorderRadius.circular(20),
            boxShadow: [held ? BoxShadow(color: _shade.withValues(alpha: p.isDark ? .5 : .3), blurRadius: 34, offset: const Offset(0, 20)) : BoxShadow(color: _shade.withValues(alpha: p.isDark ? .3 : .11), blurRadius: 16, offset: const Offset(0, 6))]),
        child: child,
      ),
      Positioned(top: -8, child: Pin(tint)),
    ]);
  }
}

// ---------- waqt ----------
/// Abhi ka waqt, us lamhe tak chalta hua. Aakhri ghante mein har second, us se pehle har minute.
class Now extends StatefulWidget {
  const Now({super.key, required this.until, this.step, required this.builder});
  final int until;
  final int? step;
  final Widget Function(BuildContext context, int now) builder;
  @override
  State<Now> createState() => _NowState();
}

class _NowState extends State<Now> {
  Timer? _t;
  @override
  void initState() { super.initState(); _next(); }
  @override
  void didUpdateWidget(Now o) { super.didUpdateWidget(o); if (o.until != widget.until) _next(); }
  void _next() {
    _t?.cancel();
    final left = widget.until - Store.now();
    if (left <= 0) return;
    final every = widget.step ?? (left > 3660000 ? 60000 : 1000);
    _t = Timer(Duration(milliseconds: (left % every == 0 ? every : left % every) + 4), () { if (mounted) setState(() {}); _next(); });
  }
  @override
  void dispose() { _t?.cancel(); super.dispose(); }
  @override
  Widget build(BuildContext context) => widget.builder(context, Store.now());
}

// ---------- ulti ginti ----------
class DayCount extends StatelessWidget {
  const DayCount(this.day, this.text, {super.key});
  final String day, text;
  @override
  Widget build(BuildContext context) {
    final (:big, :small) = countText(day, Store.now());
    final today = big == 'Today', wide = big.length > 4;
    final number = Text(big, textAlign: TextAlign.center, style: ink(context, wide ? 42 : 66, FontWeight.w800, wide ? 1.1 : .95).copyWith(letterSpacing: -1.6, fontFeatures: const [FontFeature.tabularFigures()]));
    return Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(10, 23, 10, 8), child: Text(shortDay(dayOf(day)!), style: ink(context, 16, FontWeight.w700))),
      if (today) _Sway(child: number) else number,
      if (small.isNotEmpty) Text(small, style: ink(context, 16)),
      if (text.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(14, 7, 14, 0), child: Text(text, textAlign: TextAlign.center, textDirection: _side(text), style: ink(context, 18, FontWeight.w700, 1.2))),
    ]);
  }
}

/// "Today" khushi se jhoolta hai.
class _Sway extends StatefulWidget {
  const _Sway({required this.child});
  final Widget child;
  @override
  State<_Sway> createState() => _SwayState();
}

class _SwayState extends State<_Sway> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500));
  late final _at = CurvedAnimation(parent: _t, curve: Curves.easeInOut);
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _t..stop()..value = .5; } else if (!_t.isAnimating) { _t.repeat(reverse: true); } }
  @override
  void dispose() { _at.dispose(); _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => RepaintBoundary(child: RotationTransition(turns: Tween(begin: -3 / 360, end: 3 / 360).animate(_at), child: ScaleTransition(scale: Tween(begin: .98, end: 1.05).animate(_at), child: widget.child)));
}

// ---------- list ----------
const _shown = 6;
class Lines extends StatelessWidget {
  const Lines(this.note, {super.key, this.all = false, required this.onTick});
  final Note note;
  final bool all;
  final void Function(ListLine line) onTick;
  @override
  Widget build(BuildContext context) {
    final lines = linesOf(note), s = Home.of(context), p = Palette.of(context), tint = note.body.tint;
    // Kaghaz par jagah kam: baqi kaam pehle dikhte hain.
    final show = all || lines.length <= _shown ? lines : [...lines.where((l) => l.done == null), ...lines.where((l) => l.done != null)].take(_shown).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final l in show) Semantics(key: ValueKey(l.id), container: true, checked: l.done != null, label: l.text, excludeSemantics: true, onTap: () => onTick(l), child: GestureDetector(
        behavior: HitTestBehavior.opaque, onTap: () => onTick(l),
        child: ConstrainedBox(constraints: BoxConstraints(minHeight: all ? 46 : 40), child: Padding(padding: const EdgeInsets.symmetric(vertical: 5), child: TweenAnimationBuilder(
          tween: Tween(end: l.done == null ? 0.0 : 1.0), duration: Duration(milliseconds: calm(context) ? 0 : 300), curve: Curves.easeOut,
          builder: (context, t, _) => Row(children: [
            Transform.scale(scale: 1 + .06 * t + .22 * sin(t * pi), child: Container(width: 25, height: 24, alignment: const Alignment(0, .15), decoration: ShapeDecoration(shape: const PentagonBorder(), color: Color.lerp(p.dimmed(Colors.white), p.dimmed(Palette.ticks[tint]), t)),
                child: t < .05 ? null : Opacity(opacity: t, child: const Ico('one', size: 15, colour: Colors.white, width: 3.6)))),
            const SizedBox(width: 9),
            Expanded(child: Text(l.text, textDirection: _side(l.text), style: ink(context, all ? 18 : 16.5).copyWith(color: Palette.dark.withValues(alpha: 1 - .26 * t), decoration: t > 0 ? TextDecoration.lineThrough : null, decorationColor: Palette.dark.withValues(alpha: .74 * t), decorationThickness: 1.6))),
            if (l.done case final who?) Padding(padding: const EdgeInsets.only(left: 6), child: Pop(key: ValueKey(who), child: Face.person(s, who, size: 28))),
          ]),
        ))),
      )),
      if (show.length < lines.length) Padding(padding: const EdgeInsets.fromLTRB(34, 4, 0, 0), child: Text('${lines.length - show.length} ${lines.every((l) => l.done != null || show.contains(l)) ? 'done' : 'more'}', style: ink(context, 15))),
    ]);
  }
}

class _Bar extends StatelessWidget {
  const _Bar(this.done, this.all, this.tint);
  final int done, all, tint;
  @override
  Widget build(BuildContext context) => Semantics(label: '$done of $all done', child: Container(height: 6, margin: const EdgeInsets.fromLTRB(0, 8, 0, 4), clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: _shade.withValues(alpha: .13), borderRadius: BorderRadius.circular(3)),
      child: TweenAnimationBuilder(tween: Tween(end: done / all), duration: Duration(milliseconds: calm(context) ? 0 : 500), curve: Curves.easeOutCubic, builder: (context, t, _) => FractionallySizedBox(alignment: Alignment.centerLeft, widthFactor: t, child: DecoratedBox(decoration: BoxDecoration(color: Palette.of(context).dimmed(Palette.deep[tint]), borderRadius: BorderRadius.circular(3)))))));
}

// ---------- photo ----------
final _developed = <String>{};
/// Pehle note ke andar wali chhoti tasveer, phir asli jab kaghaz nazar ke paas aaye. Nayi lagi ho to polaroid ki tarah dheere dheere ubharti hai.
class Shot extends StatefulWidget {
  const Shot(this.note, {super.key, this.whole = false});
  final Note note;
  final bool whole;
  @override
  State<Shot> createState() => _ShotState();
}

class _ShotState extends State<Shot> {
  Uint8List? _data;
  var _bad = false, _asked = false;
  ScrollPosition? _page;
  late final bool _fresh = !widget.whole && _developed.add(widget.note.body.file!.id) && Store.now() - widget.note.ts < 15000;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _page?.removeListener(_look);
    _page = widget.whole || _asked ? null : Scrollable.maybeOf(context, axis: Axis.vertical)?.position;
    _page?.addListener(_look);
    WidgetsBinding.instance.addPostFrameCallback((_) => _look());
  }
  @override
  void didUpdateWidget(Shot o) { super.didUpdateWidget(o); if (o.note.body.file!.id != widget.note.body.file!.id) { _data = null; unawaited(_load()); } }
  @override
  void dispose() { _page?.removeListener(_look); super.dispose(); }
  void _look() {
    if (_asked || !mounted) return;
    final box = context.findRenderObject();
    if (!widget.whole && box is RenderBox && box.attached && box.hasSize) {
      final y = box.localToGlobal(Offset.zero).dy, high = MediaQuery.sizeOf(context).height;
      if (y > high * 1.6 || y + box.size.height < -high * .6) return;
    }
    _asked = true;
    _page?.removeListener(_look);
    unawaited(_load());
  }
  Future<void> _load() async {
    final f = widget.note.body.file!;
    try { final d = await Home.of(context).files.open(f); if (mounted && widget.note.body.file!.id == f.id) setState(() { _data = d; _bad = false; }); } catch (_) { if (mounted) setState(() => _bad = true); }
  }

  @override
  Widget build(BuildContext context) {
    final f = widget.note.body.file!, shape = f.w / f.h, data = _data ?? widget.note.body.preview, text = widget.note.body.text;
    final wide = widget.whole ? min(MediaQuery.sizeOf(context).width, MediaQuery.sizeOf(context).height * .54 * shape) : 290.0;
    final picture = data == null ? const SizedBox() : Image.memory(data, fit: BoxFit.cover, gaplessPlayback: true, cacheWidth: (wide * MediaQuery.devicePixelRatioOf(context)).round(), semanticLabel: text.isEmpty ? 'Photo' : text, errorBuilder: (_, _, _) => const SizedBox());
    return Column(children: [
      ConstrainedBox(constraints: BoxConstraints(maxWidth: wide), child: AspectRatio(aspectRatio: widget.whole ? shape : shape.clamp(.8, 1.3), child: Container(
        clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: _fresh ? const Color(0xff2b2a33) : Color.lerp(const Color(0xffdfe3ee), Palette.friends[widget.note.body.tint], .3), borderRadius: BorderRadius.circular(13)),
        child: !_fresh || calm(context) ? picture : TweenAnimationBuilder(tween: Tween(begin: 0.0, end: 1.0), duration: const Duration(milliseconds: 3400), curve: const Interval(.1, 1, curve: Cubic(.3, .1, .3, 1)), child: picture, builder: (_, t, child) => t >= 1 ? child! : Opacity(opacity: t, child: ColorFiltered(colorFilter: _developing(t), child: child))),
      ))),
      if (widget.whole && _bad) Padding(padding: const EdgeInsets.only(top: 8), child: Text('The full photo could not be loaded.', style: ink(context, 15))),
    ]);
  }
  /// Rang dheere dheere aate hain.
  static ColorFilter _developing(double t) {
    final s = t * t, b = 60 * sin(t * pi), r = .213 * (1 - s), g = .715 * (1 - s), l = .072 * (1 - s);
    return ColorFilter.matrix([r + s, g, l, 0, b, r, g + s, l, 0, b * .9, r, g, l + s, 0, b * .7, 0, 0, 0, 1, 0]);
  }
}

// ---------- lifafa ----------
/// Mohar: do tukre jin ke beech darar hai. half: 0 baayan, 1 daayan.
class WaxHalf extends StatelessWidget {
  const WaxHalf(this.tint, this.half, this.size, {super.key});
  final int tint, half;
  final double size;
  @override
  Widget build(BuildContext context) => CustomPaint(size: Size(size, size * .951), painter: _WaxPainter(tint, half, Palette.of(context).isDark));
}

class _WaxPainter extends CustomPainter {
  const _WaxPainter(this.tint, this.half, this.dim);
  final int tint, half;
  final bool dim;
  @override
  void paint(Canvas c, Size s) {
    Path cut(List<(double, double)> at) => Path()..addPolygon([for (final (x, y) in at) Offset(x * s.width, y * s.height)], true);
    final m = Matrix4.diagonal3Values(s.width / 190.2, s.height / 180.9, 1), body = svgPath(bodyPath).transform(m.storage), box = Offset.zero & s;
    final mine = cut(half == 0 ? const [(-.1, -.1), (.56, -.1), (.56, 0), (.45, .32), (.57, .6), (.47, 1), (.47, 1.1), (-.1, 1.1)] : const [(.56, -.1), (1.1, -.1), (1.1, 1.1), (.47, 1.1), (.47, 1), (.57, .6), (.45, .32), (.56, 0)]);
    final wax = dim ? Color.lerp(Colors.black, Palette.waxes[tint], .9)! : Palette.waxes[tint];
    c.drawPath(Path.combine(PathOperation.intersect, body, mine).shift(const Offset(0, 3)), Paint()..color = _shade.withValues(alpha: .3)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2.4));
    c.save();
    c.clipPath(mine);
    c.drawPath(body, Paint()..color = wax);
    c.drawPath(body, Paint()..shader = RadialGradient(center: const Alignment(-.32, -.48), radius: .5, colors: const [Color(0x80ffffff), Color(0x00ffffff)]).createShader(box));
    c.drawPath(body.transform((Matrix4.translationValues(s.width * .23, s.height * .23, 0)..multiply(Matrix4.diagonal3Values(.54, .54, 1))).storage), Paint()..color = Color.lerp(wax, Colors.black, .3)!.withValues(alpha: .6));
    c.restore();
    if (half == 1) c.drawPath(Path()..moveTo(s.width * .56, 0)..lineTo(s.width * .45, s.height * .32)..lineTo(s.width * .57, s.height * .6)..lineTo(s.width * .47, s.height), Paint()..color = const Color(0x24000000)..style = PaintingStyle.stroke..strokeWidth = .8);
  }
  @override
  bool shouldRepaint(_WaxPainter o) => o.tint != tint || o.dim != dim;
}

/// Dhakkan: ulta teen-kona, nok zara gol.
class FlapPainter extends CustomPainter {
  const FlapPainter(this.colour, {this.round = 20});
  final Color colour;
  final double round;
  @override
  void paint(Canvas c, Size s) {
    final path = Path.combine(PathOperation.intersect, Path()..addPolygon([Offset.zero, Offset(s.width, 0), Offset(s.width * .53, s.height * .96), Offset(s.width * .5, s.height), Offset(s.width * .47, s.height * .96)], true), Path()..addRRect(RRect.fromRectAndCorners(Offset.zero & s, topLeft: Radius.circular(round), topRight: Radius.circular(round))));
    c.drawPath(path.shift(const Offset(0, 2)), Paint()..color = _shade.withValues(alpha: .24)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 1.8));
    c.drawPath(path, Paint()..color = colour);
  }
  @override
  bool shouldRepaint(FlapPainter o) => o.colour != colour;
}

/// Lifafe ki jeb: upar V ki shakal, baqi bhari hui. shine: upar se halki roshni.
class PocketPainter extends CustomPainter {
  const PocketPainter(this.colour, this.dip, {this.round = 0, this.shine = false});
  final Color colour;
  final double dip, round;
  final bool shine;
  @override
  void paint(Canvas c, Size s) {
    final box = Offset.zero & s, v = Path()..addPolygon([Offset.zero, Offset(s.width / 2, s.height * dip), Offset(s.width, 0), Offset(s.width, s.height), Offset(0, s.height)], true);
    final path = round == 0 ? v : Path.combine(PathOperation.intersect, v, Path()..addRRect(RRect.fromRectAndCorners(box, topLeft: const Radius.circular(8), topRight: const Radius.circular(8), bottomLeft: Radius.circular(round), bottomRight: Radius.circular(round))));
    c.drawPath(path, Paint()..color = colour);
    if (shine) c.drawPath(path, Paint()..shader = const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x4dffffff), Color(0x00ffffff)], stops: [0, .9]).createShader(box));
  }
  @override
  bool shouldRepaint(PocketPainter o) => o.colour != colour;
}

/// Mohar thori thori der baad hilti hai: khulne ko taiyar.
class Wobble extends StatefulWidget {
  const Wobble({super.key, required this.on, required this.child});
  final bool on;
  final Widget child;
  @override
  State<Wobble> createState() => _WobbleState();
}

class _WobbleState extends State<Wobble> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 2600));
  static TweenSequence<double> _way(List<double> to) => TweenSequence([TweenSequenceItem(tween: ConstantTween(to.first), weight: 58), for (var i = 1; i < to.length; i++) TweenSequenceItem(tween: Tween(begin: to[i - 1], end: to[i]).chain(CurveTween(curve: Curves.easeInOut)), weight: 8.4)]);
  static final _turn = _way(const [0, -9, 8, -5, 3, 0]), _grow = _way(const [1, 1.1, 1.12, 1.08, 1.03, 1]);
  void _set() { if (widget.on && !calm(context)) { if (!_t.isAnimating) _t.repeat(); } else { _t..stop()..value = 0; } }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); _set(); }
  @override
  void didUpdateWidget(Wobble o) { super.didUpdateWidget(o); if (o.on != widget.on) _set(); }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => AnimatedBuilder(animation: _t, builder: (_, child) => Transform.scale(scale: _grow.evaluate(_t), child: Transform.rotate(angle: _turn.evaluate(_t) * pi / 180, child: child)), child: widget.child);
}

class _Glow extends CustomPainter {
  @override
  void paint(Canvas c, Size s) => c.drawPath(Path()..moveTo(s.width / 2, 0)..lineTo(s.width - 9, s.height)..lineTo(9, s.height)..close(), Paint()..shader = const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x57ffffff), Color(0x14ffffff)]).createShader(Offset.zero & s));
  @override
  bool shouldRepaint(_Glow o) => false;
}

/// Lifafa deewar par: band, khulne ko taiyar, ya khula hua.
class Envelope extends StatelessWidget {
  const Envelope(this.note, {super.key});
  final Note note;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), me = Home.of(context).username, b = note.body, tint = b.tint;
    return Now(until: b.opens!, builder: (context, now) {
      final ready = canOpen(note, me, now), to = b.text.isEmpty ? null : Text(b.text, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, textDirection: _side(b.text), style: ink(context, 20, FontWeight.w700, 1.2));
      if (ready && note.marks[me]?.opened == true) {
        return Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(12, 15, 12, 0), child: Stack(clipBehavior: Clip.none, children: [
            Container(
              width: double.infinity, padding: const EdgeInsets.fromLTRB(13, 15, 13, 44), decoration: BoxDecoration(color: p.dimmed(const Color(0xfffffdf8)), borderRadius: const BorderRadius.vertical(top: Radius.circular(4)), boxShadow: [BoxShadow(color: _shade.withValues(alpha: .16), blurRadius: 5, offset: const Offset(0, -1))]),
              child: Text(note.letter!, maxLines: 5, overflow: TextOverflow.ellipsis, textDirection: _side(note.letter!), style: ink(context, 16.5, FontWeight.w500, 1.36)),
            ),
            Positioned(left: -12, right: -12, bottom: -1, height: 37, child: CustomPaint(painter: PocketPainter(p.paper(tint), .88))),
          ])),
          if (to != null) Padding(padding: const EdgeInsets.fromLTRB(13, 2, 13, 0), child: to),
        ]);
      }
      return Stack(alignment: Alignment.topCenter, clipBehavior: Clip.none, children: [
        Positioned(left: 0, right: 0, top: 40, bottom: -48, child: CustomPaint(painter: _Glow())),
        Padding(padding: const EdgeInsets.fromLTRB(13, 114, 13, 0), child: Column(children: [
          ?to, const SizedBox(height: 5),
          ready ? Container(padding: const EdgeInsets.fromLTRB(13, 4, 13, 2), decoration: BoxDecoration(color: Palette.dark, borderRadius: BorderRadius.circular(12)), child: Text('Ready to open', textAlign: TextAlign.center, style: type(context, 15.5, weight: FontWeight.w600, colour: Colors.white)))
              : Text(opensText(b.opens!, now), textAlign: TextAlign.center, style: ink(context, 15.5)),
        ])),
        Positioned(left: 0, right: 0, top: 0, height: 82, child: CustomPaint(painter: FlapPainter(p.paper(tint, .5)))),
        Positioned(top: 54, child: RepaintBoundary(child: Wobble(on: ready, child: Stack(children: [WaxHalf(tint, 0, 54), WaxHalf(tint, 1, 54)])))),
      ]);
    });
  }
}

// ---------- sab ka andar ----------
class Inside extends StatelessWidget {
  const Inside(this.note, {super.key, this.all = false, required this.onTick});
  final Note note;
  final bool all; // bara kar ke dekh rahe hain
  final void Function(ListLine line) onTick;
  @override
  Widget build(BuildContext context) {
    final b = note.body, text = b.text;
    switch (b.form) {
      case Form.photo: return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Center(child: Shot(note, whole: all)),
        if (text.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(7, 10, 7, 0), child: Text(text, maxLines: all ? null : 3, overflow: all ? null : TextOverflow.ellipsis, textDirection: _side(text), style: ink(context, all ? 23 : 18, FontWeight.w600, 1.22))),
      ]);
      case Form.letter: return Envelope(note);
      case Form.days: return DayCount(b.day!, text);
      case Form.note:
        final huge = isBigEmoji(text), short = text.length < 40;
        return Text(text, maxLines: all ? null : 9, overflow: all ? null : TextOverflow.ellipsis, textAlign: huge ? TextAlign.center : null, textDirection: _side(text), textScaler: huge ? TextScaler.noScaling : null,
            style: huge ? TextStyle(fontSize: all ? 96 : 54, height: 1.15) : short ? ink(context, all ? 30 : 22, FontWeight.w700, 1.2) : ink(context, all ? 20 : 17, FontWeight.w600, 1.32));
      case Form.list:
        final lines = linesOf(note);
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (text.isNotEmpty) Text(text, textDirection: _side(text), style: ink(context, 20, FontWeight.w700, 1.2)),
          if (lines.isNotEmpty) _Bar(lines.where((l) => l.done != null).length, lines.length, b.tint),
          Lines(note, all: all, onTick: onTick),
        ]);
    }
  }
}

// ---------- rang chunna ----------
const tintNames = ['Red', 'Orange', 'Green', 'Teal', 'Blue', 'Purple', 'Pink', 'Sky'];
class Tints extends StatelessWidget {
  const Tints(this.now, this.onPick, {super.key});
  final int now;
  final ValueChanged<int> onPick;
  @override
  Widget build(BuildContext context) => Row(children: [
        for (final (i, name) in tintNames.indexed) Expanded(child: Press(label: name, chosen: i == now, by: .85, onTap: () { Buzz.selectionClick(); onPick(i); }, child: SizedBox(height: 46, child: Center(child: AnimatedScale(
          scale: i == now ? 1.08 : .74, duration: Duration(milliseconds: calm(context) ? 0 : 260), curve: Curves.easeOutBack,
          child: Container(width: 42, height: 40, decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.friends[i])),
        ))))),
      ]);
}
