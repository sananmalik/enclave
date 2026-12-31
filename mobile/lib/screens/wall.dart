// Wall: har chat ki saanjhi deewar. Kaghaz eenton ki tarah lagte hain; utha kar kahin aur rakho to baqi raasta dete hain. (web: Board.tsx)
import 'dart:async';
import 'dart:math';

import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:material_ui/material_ui.dart' hide Form;

import '../look/bricks.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart';
import '../look/paper.dart';
import '../look/look.dart';
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/board.dart';
import '../state/store.dart';
import 'note.dart';
import 'people.dart';
import '../look/buzz.dart';

class WallPage extends StatefulWidget {
  const WallPage({super.key, this.shown = true});
  final bool shown; // isi safhe par hain: tab hi "dekh liya"
  @override
  State<WallPage> createState() => _WallPageState();
}

class _WallPageState extends State<WallPage> {
  late final _s = Home.of(context);
  final _scroll = ScrollController(), _away = ValueNotifier(false), _lifted = ValueNotifier(false);
  var _was = 0.0;
  final _asked = <String>{};

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_look);
    WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) { _s.walls.onWrong = (t) { if (mounted) say(context, t); }; _start(); } });
  }
  @override
  void dispose() { _s.walls.onWrong = null; _scroll.dispose(); _away.dispose(); _lifted.dispose(); super.dispose(); }

  /// Neeche jate hue auzaar chhup jate hain (kaghaz parhne ki jagah), upar aate hi wapas.
  void _look() {
    final at = _scroll.position, now = at.pixels;
    if ((now - _was).abs() < 12) return;
    _away.value = now > _was && now > 60 && now < at.maxScrollExtent - 40;
    _was = now;
  }
  List<Chat> get _list {
    final w = _s.walls, all = _s.listed(''), more = [for (final c in _s.listed('', stored: true)) if (w.news[c.id] != null || c.id == w.open) c];
    return [...all, ...more];
  }
  /// Pehli dafa: jahan kuch naya hai, warna jahan kuch laga hai, warna pehli chat.
  void _start() {
    final list = _list, w = _s.walls;
    if (list.isEmpty) return;
    final now = list.where((c) => c.id == w.open).firstOrNull ?? list.where(w.fresh).firstOrNull ?? list.where((c) => w.news[c.id] != null).firstOrNull ?? list.first;
    _go(now);
  }
  void _go(Chat c) {
    _s.walls.open = c.id;
    _asked.add(c.id);
    _s.walls.told();
    unawaited(_s.walls.load(c.id).then((_) {}, onError: (Object e) { if (mounted && !_s.offline && !(e is Failure && e.code == 'signed_out')) say(context, errorText(e)); }));
  }
  void _choose(Chat c) {
    if (c.id == _s.walls.open) return;
    Buzz.selectionClick();
    if (_scroll.hasClients && _scroll.offset > 0) _scroll.jumpTo(0);
    _away.value = false;
    _go(c);
  }
  Future<void> _add(Chat c, Form form) async {
    Buzz.selectionClick();
    final before = _s.walls.notes[c.id]?.length ?? 0;
    await makeNote(context, c, start: NoteBody(form));
    if (mounted && (_s.walls.notes[c.id]?.length ?? 0) > before && _scroll.hasClients) unawaited(_scroll.animateTo(0, duration: Duration(milliseconds: calm(context) ? 1 : 380), curve: Curves.easeOutCubic));
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: Listenable.merge([_s, _s.walls]), builder: (context, _) {
        final list = _list, w = _s.walls, c = list.where((c) => c.id == w.open).firstOrNull;
        if (c == null && list.isNotEmpty) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && !list.any((c) => c.id == _s.walls.open)) _start(); });
        final tail = dockHigh + dockGap(context) + 22, silent = c != null && c.announce && !_s.runs(c);
        if (widget.shown && c != null && w.notes[c.id] != null && w.fresh(c)) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) w.saw(c); });
        return Stack(children: [
          TabPage(scroll: _scroll, slivers: [
            SliverToBoxAdapter(child: PlainHead('Wall', underOr(_s, 'Things worth keeping together'))),
            if (list.isNotEmpty) SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.only(top: 14, bottom: 10), child: _Picks(list, c, _choose))),
            _Rest(less: tail, child: Padding(padding: EdgeInsets.fromLTRB(10, list.isEmpty ? 16 : 0, 10, 0), child: c == null ? _NoWalls(_s) : AnimatedSwitcher(
              duration: Duration(milliseconds: calm(context) ? 0 : 260), switchInCurve: Curves.easeOutCubic, switchOutCurve: const Threshold(1),
              transitionBuilder: (child, a) => FadeTransition(opacity: a, child: SlideTransition(position: Tween(begin: const Offset(0, .025), end: Offset.zero).animate(a), child: child)),
              layoutBuilder: (now, _) => now ?? const SizedBox(),
              child: _Surface(c, key: ValueKey(c.id), silent: silent, scroll: _scroll, lifted: _lifted),
            ))),
          ]),
          if (c != null && !silent) Positioned(left: 15, right: 15, bottom: tail + 8, child: ListenableBuilder(listenable: Listenable.merge([_away, _lifted]), builder: (context, child) {
            final off = _away.value || _lifted.value;
            return IgnorePointer(ignoring: off, child: AnimatedSlide(offset: Offset(0, off ? .9 : 0), duration: Duration(milliseconds: calm(context) ? 0 : 260), curve: Curves.easeOutCubic, child: AnimatedOpacity(opacity: off ? 0 : 1, duration: const Duration(milliseconds: 200), child: child)));
          }, child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 470), child: _Tools((f) => unawaited(_add(c, f))))))),
        ]);
      });
}

/// Deewar kam az kam safhe ke neeche tak: khaali ho to bhi adhoori na lage.
class _Rest extends SingleChildRenderObjectWidget {
  const _Rest({required this.less, required super.child});
  final double less;
  @override
  RenderObject createRenderObject(BuildContext context) => _RenderRest(less);
  @override
  void updateRenderObject(BuildContext context, _RenderRest renderObject) => renderObject.less = less;
}

class _RenderRest extends RenderSliverSingleBoxAdapter {
  _RenderRest(this._less);
  double _less;
  set less(double v) { if (_less != v) { _less = v; markNeedsLayout(); } }
  @override
  void performLayout() {
    final c = constraints;
    child!.layout(c.asBoxConstraints(minExtent: max(0, c.viewportMainAxisExtent - c.precedingScrollExtent - _less)), parentUsesSize: true);
    final high = child!.size.height, seen = calculatePaintOffset(c, from: 0, to: high);
    geometry = SliverGeometry(scrollExtent: high, paintExtent: seen, cacheExtent: calculateCacheOffset(c, from: 0, to: high), maxPaintExtent: high, hitTestExtent: seen, hasVisualOverflow: high > c.remainingPaintExtent || c.scrollOffset > 0);
    setChildParentData(child!, c, geometry!);
  }
}

class _Tools extends StatelessWidget {
  const _Tools(this.onAdd);
  final ValueChanged<Form> onAdd;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), room = MediaQuery.sizeOf(context).width > 380 && MediaQuery.textScalerOf(context).scale(1) < 1.15;
    return Semantics(container: true, label: 'Add to the wall', child: Container(
      padding: const EdgeInsets.fromLTRB(6, 5, 6, 5),
      decoration: BoxDecoration(color: p.isDark ? Color.lerp(p.sheet, Colors.white, .09) : p.sheet, borderRadius: BorderRadius.circular(36), boxShadow: [BoxShadow(color: p.isDark ? const Color(0x73000000) : const Color(0x33182046), blurRadius: 30, offset: const Offset(0, 10))]),
      child: Row(children: [for (final (f, label, icon) in forms) Expanded(flex: f == Form.days && room ? 12 : 10, child: Press(label: 'Add: ${f == Form.days ? 'Countdown' : label}', by: .88, onTap: () => onAdd(f), child: SizedBox(height: 54, child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        Ico(icon, size: 24, colour: p.accent), const SizedBox(height: 4),
        Text(f == Form.days && room ? 'Countdown' : label, maxLines: 1, overflow: TextOverflow.visible, softWrap: false, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.1), style: type(context, 13, weight: FontWeight.w600, height: 1.15)),
      ]))))]),
    ));
  }
}

// ---------- kis ki deewar ----------
class _Picks extends StatelessWidget {
  const _Picks(this.all, this.now, this.onPick);
  final List<Chat> all;
  final Chat? now;
  final ValueChanged<Chat> onPick;
  @override
  Widget build(BuildContext context) => SingleChildScrollView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 14), child: Row(children: [for (final c in all) _Pick(c, key: ValueKey(c.id), on: c.id == now?.id, onTap: () => onPick(c))]));
}

class _Pick extends StatefulWidget {
  const _Pick(this.c, {super.key, required this.on, required this.onTap});
  final Chat c;
  final bool on;
  final VoidCallback onTap;
  @override
  State<_Pick> createState() => _PickState();
}

class _PickState extends State<_Pick> {
  @override
  void initState() { super.initState(); if (widget.on) _middle(false); }
  @override
  void didUpdateWidget(_Pick o) { super.didUpdateWidget(o); if (widget.on && !o.on) _middle(true); }
  /// Chuni hui deewar beech mein: dono taraf dikhe ke aur bhi hain.
  void _middle(bool slow) => WidgetsBinding.instance.addPostFrameCallback((_) {
        final box = mounted ? context.findRenderObject() : null, row = mounted ? Scrollable.maybeOf(context, axis: Axis.horizontal)?.position : null;
        if (box is! RenderBox || row == null) return;
        final to = RenderAbstractViewport.of(box).getOffsetToReveal(box, .5).offset.clamp(row.minScrollExtent, row.maxScrollExtent);
        if (slow && !calm(context)) { unawaited(row.animateTo(to, duration: const Duration(milliseconds: 340), curve: Curves.easeOutCubic)); } else { row.jumpTo(to); }
      });
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), c = widget.c, fresh = s.walls.fresh(c) && !widget.on;
    return Press(label: '${s.titleOf(c)}${fresh ? ', something new' : ''}', chosen: widget.on, onTap: widget.onTap, child: AnimatedContainer(
      duration: Duration(milliseconds: calm(context) ? 0 : 200), constraints: BoxConstraints(minHeight: 48, maxWidth: MediaQuery.sizeOf(context).width * .82), padding: const EdgeInsets.fromLTRB(9, 4, 16, 4), margin: const EdgeInsets.only(right: 3),
      decoration: BoxDecoration(color: widget.on ? p.chosen : p.chosen.withValues(alpha: 0), borderRadius: BorderRadius.circular(25)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Stack(clipBehavior: Clip.none, children: [
          Face(seed: c.isGroup ? c.id : s.peerOf(c), photo: s.photoOf(c), look: s.lookOf(c), tint: s.tintOf(c), size: 38, group: c.isGroup),
          if (fresh) Positioned(right: -4, top: -3, child: Pop(child: Container(width: 17, height: 17, decoration: BoxDecoration(color: Palette.of(context).lamp, shape: BoxShape.circle, border: Border.all(color: p.ground, width: 2.5))))),
        ]),
        const SizedBox(width: 8),
        Flexible(child: Padding(padding: const EdgeInsets.only(top: 2), child: Text(s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w600, colour: widget.on ? p.ink : p.soft)))),
      ]),
    ));
  }
}

class _NoWalls extends StatelessWidget {
  const _NoWalls(this.s);
  final Store s;
  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(color: Palette.of(context).wall(s.myTint), borderRadius: BorderRadius.circular(28)), padding: const EdgeInsets.fromLTRB(24, 30, 24, 30),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Alive.of(s, s.username, size: 128), const SizedBox(height: 14),
          Text('No walls yet', style: type(context, 26, weight: FontWeight.w700, height: 1.2)), const SizedBox(height: 6),
          Text('You share a wall with each of your contacts.', textAlign: TextAlign.center, style: type(context, 17)), const SizedBox(height: 20),
          Go('Add a contact', onTap: () => showPeople(context)),
        ]),
      );
}

// ---------- deewar ----------
/// Kaghaz uthane ke liye daba kar rakhna. List ki qataar par zara der se, warna tick lagate hue kaghaz uth jata.
class _Lift extends LongPressGestureRecognizer {
  _Lift() : super(duration: const Duration(milliseconds: 240));
}

class _Surface extends StatefulWidget {
  const _Surface(this.c, {super.key, required this.silent, required this.scroll, required this.lifted});
  final Chat c;
  final bool silent;
  final ScrollController scroll;
  final ValueNotifier<bool> lifted;
  @override
  State<_Surface> createState() => _SurfaceState();
}

class _SurfaceState extends State<_Surface> with TickerProviderStateMixin {
  late final _s = Home.of(context);
  late final _seen = _s.walls.seenAt(widget.c); // kholte waqt jo dekha hua tha: us ke baad wale "New"
  late final _move = AnimationController(vsync: this, duration: const Duration(milliseconds: 420));
  late final Ticker _roll = createTicker(_rolling);
  final _carry = Carry(), _space = GlobalKey(), _fell = <int, (Note, Rect)>{};
  List<Note> _last = const [];
  List<int>? _order; // haath mein kaghaz ho to waqti tarteeb
  int? _held;
  var _grab = Offset.zero, _finger = Offset.zero, _turned = Offset.zero;

  RenderBricks? get _wall => _space.currentContext?.findRenderObject() as RenderBricks?;
  List<Note> get _shown {
    final list = arranged(_s.walls.notes[widget.c.id] ?? const []), order = _order;
    if (order == null) return list;
    return [for (final id in order) ?list.where((n) => n.id == id).firstOrNull, for (final n in list) if (!order.contains(n.id)) n];
  }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); _move.duration = Duration(milliseconds: calm(context) ? 0 : 420); }
  @override
  void initState() { super.initState(); WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) { _s.walls.addListener(_changed); _changed(); } }); }
  @override
  void dispose() { _s.walls.removeListener(_changed); if (_held != null) { final l = widget.lifted; WidgetsBinding.instance.addPostFrameCallback((_) => l.value = false); } _roll.dispose(); _move.dispose(); _carry.dispose(); super.dispose(); }

  /// Utra hua kaghaz ghayab nahi hota: deewar se girta hai, phir baqi us ki jagah bharte hain.
  void _changed() {
    final now = _s.walls.notes[widget.c.id] ?? const <Note>[];
    for (final n in _last) {
      if (now.any((x) => x.id == n.id)) continue;
      if (_held == n.id) _drop(false);
      final at = _wall?.seatOf(n.id);
      if (at != null && !calm(context)) _fell[n.id] = (n, at);
    }
    _last = now;
    if (mounted) setState(() {});
  }

  // ---------- utha kar rakhna ----------
  void _lift(Note n, Offset finger) {
    final wall = _wall, at = wall?.seatOf(n.id);
    if (wall == null || at == null || _held != null) return;
    Buzz.mediumImpact();
    _finger = finger; _turned = wall.globalToLocal(finger); _grab = _turned - at.topLeft;
    _carry.to(n.id, at.topLeft);
    setState(() { _held = n.id; _order = [for (final x in _shown) x.id]; });
    widget.lifted.value = true;
    _roll.start();
  }
  void _follow(Offset finger) {
    final wall = _wall, id = _held;
    if (wall == null || id == null) return;
    _finger = finger;
    final at = wall.globalToLocal(finger);
    _carry.to(id, at - _grab);
    if ((at - _turned).distance < 12) return; // jagah badalte hi wapas na palte
    final over = wall.over(at, id) ?? (at.dy > wall.size.height ? _order!.lastWhere((x) => x != id, orElse: () => id) : null);
    if (over == null || over == id) return;
    final to = _order!.indexOf(over);
    if (to == _order!.indexOf(id)) return;
    _turned = at;
    Buzz.selectionClick();
    setState(() => _order = [..._order!.where((x) => x != id)]..insert(to, id));
  }
  /// Kinare ke paas le jao to deewar khud chalti hai.
  void _rolling(Duration _) {
    if (!widget.scroll.hasClients) return;
    final pad = MediaQuery.paddingOf(context), top = pad.top + 70, low = MediaQuery.sizeOf(context).height - pad.bottom - 90;
    final by = _finger.dy < top ? _finger.dy - top : _finger.dy > low ? _finger.dy - low : 0.0;
    if (by == 0) return;
    final at = widget.scroll.position, to = (at.pixels + (by / 5).clamp(-14.0, 14.0)).clamp(at.minScrollExtent, at.maxScrollExtent);
    if (to != at.pixels) { at.jumpTo(to); _follow(_finger); }
  }
  void _drop(bool keep) {
    final id = _held;
    if (id == null) return;
    _roll.stop();
    widget.lifted.value = false;
    _wall?.letGo();
    _carry.to(null, Offset.zero);
    final list = _shown, at = _order!.indexOf(id), n = list.where((x) => x.id == id).firstOrNull;
    final was = arranged(_s.walls.notes[widget.c.id] ?? const []).indexWhere((x) => x.id == id);
    _held = null; _order = null;
    if (keep && n != null && was != at) { Buzz.lightImpact(); _s.walls.placeAt(n, rankAt([for (final x in list) if (x.id != id) x], at)); }
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = _s, c = widget.c, there = s.walls.notes.containsKey(c.id), notes = _shown, own = s.isOwn(c), title = s.titleOf(c);
    final who = widget.silent ? 'Only admins can add to this wall' : own ? 'Only you can see it' : c.isGroup ? '${c.members.length} people can add to it' : 'Only you and $title can see it';
    final hint = notes.length > 1 && !notes.any((n) => n.marks.values.any((m) => m.place != null)), small = type(context, 15.5, height: 1.4, colour: p.ink.withValues(alpha: .8));
    return Container(
      decoration: BoxDecoration(color: p.wall(s.tintOf(c)), borderRadius: BorderRadius.circular(28)), padding: EdgeInsets.fromLTRB(13, 15, 13, widget.silent ? 20 : 106),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(padding: const EdgeInsets.fromLTRB(5, 0, 5, 20), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Semantics(header: true, child: Text(c.isGroup ? title : own ? 'Your own wall' : 'You and $title', style: type(context, 19, weight: FontWeight.w800, height: 1.25))),
          Text(who, style: small),
          if (hint) Text('Hold a note and move it anywhere.${own ? '' : ' Everyone sees the new order.'}', style: small),
        ])),
        if (!there) s.offline ? Text('You are offline. This wall opens when you are back online.', style: small) : const _Ghosts()
        else if (notes.isEmpty && _fell.isEmpty) _Bare(c, silent: widget.silent)
        else Stack(clipBehavior: Clip.none, children: [
          Bricks(key: _space, move: _move, carry: _carry, children: [for (final n in notes) Brick(n.id, child: RepaintBoundary(child: RawGestureDetector(
            gestures: {_Lift: GestureRecognizerFactoryWithHandlers<_Lift>(_Lift.new, (g) => g
              ..onLongPressStart = ((d) => _lift(n, d.globalPosition))
              ..onLongPressMoveUpdate = ((d) => _follow(d.globalPosition))
              ..onLongPressEnd = ((_) => _drop(true))
              ..onLongPressCancel = (() => _drop(false)))},
            child: _Sheet(n, held: _held == n.id, fresh: n.from != s.username && n.id > _seen),
          )))]),
          for (final (n, at) in _fell.values) Positioned.fromRect(rect: at, child: _Fall(key: ValueKey('g${n.id}'), onEnd: () { if (mounted) setState(() => _fell.remove(n.id)); }, child: IgnorePointer(child: ExcludeSemantics(child: _Sheet(n))))),
        ]),
      ]),
    );
  }
}

class _Fall extends StatelessWidget {
  const _Fall({super.key, required this.onEnd, required this.child});
  final VoidCallback onEnd;
  final Widget child;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(tween: Tween(begin: 0.0, end: 1.0), duration: const Duration(milliseconds: 480), curve: Curves.easeIn, onEnd: onEnd, child: RepaintBoundary(child: child), builder: (_, t, child) {
        final a = (t / .3).clamp(0.0, 1.0), b = ((t - .3) / .7).clamp(0.0, 1.0);
        return Opacity(opacity: 1 - b, child: Transform(alignment: Alignment.center, transform: Matrix4.translationValues(0, 14 * a + 176 * b, 0)..rotateZ((9 * a + 17 * b) * pi / 180), child: child));
      });
}

final _born = <String>{}; // har kaghaz sirf aik dafa chipakta hua aata hai
class _Sheet extends StatefulWidget {
  const _Sheet(this.n, {this.held = false, this.fresh = false});
  final Note n;
  final bool held, fresh;
  @override
  State<_Sheet> createState() => _SheetState();
}

class _SheetState extends State<_Sheet> with SingleTickerProviderStateMixin {
  AnimationController? _in;
  Timer? _soon;
  var _met = false;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_met) return;
    _met = true;
    final n = widget.n;
    if (!_born.add(n.cid) || Store.now() - n.ts > 15000 || calm(context)) return;
    final c = _in = AnimationController(vsync: this, duration: const Duration(milliseconds: 520));
    // Mera naya kaghaz: likhne wala dabba neeche ja chuke, tab chipke. Warna harkat us ke peeche chhup jati hai.
    if (n.from == Home.of(context).username && !(ModalRoute.of(context)?.isCurrent ?? true)) { _soon = Timer(const Duration(milliseconds: 260), c.forward); } else { c.forward(); }
  }
  @override
  void dispose() { _soon?.cancel(); _in?.dispose(); super.dispose(); }
  static TweenSequence<double> _way(double a, double b, double c, double d) => TweenSequence([TweenSequenceItem(tween: Tween(begin: a, end: b).chain(CurveTween(curve: Curves.easeOut)), weight: 55), TweenSequenceItem(tween: Tween(begin: b, end: c), weight: 23), TweenSequenceItem(tween: Tween(begin: c, end: d), weight: 22)]);
  static final _fall = _way(-46, 0, 0, 0), _big = _way(1.3, .96, 1.03, 1), _turn = _way(7, 0, -1.5, 0), _clear = _way(0, 1, 1, 1);

  @override
  Widget build(BuildContext context) {
    final n = widget.n, s = Home.of(context), p = Palette.of(context), b = n.body, held = widget.held, still = Duration(milliseconds: calm(context) ? 0 : 240);
    final name = n.from == s.username ? 'You' : s.nameOf(n.from).trim().split(RegExp(r'\s+')).first, emoji = <String, int>{};
    for (final r in reactionsOf(n)) { emoji[r.emoji] = (emoji[r.emoji] ?? 0) + 1; }
    final what = switch (b.form) { Form.list => 'List: ${b.text.isEmpty ? 'untitled' : b.text}', Form.days => 'Countdown: ${b.text.isEmpty ? 'untitled' : b.text}', Form.photo => 'Photo: ${b.text.isEmpty ? 'no caption' : b.text}', Form.letter => 'Letter: ${b.text.isEmpty ? 'untitled' : b.text}', Form.note => b.text };
    final more = emoji.values.skip(3).fold(0, (a, b) => a + b);
    Widget sheet = Builder(builder: (at) => Paper(tint: b.tint, form: b.form, held: held, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Inside(n, onTick: (l) => ticked(at, n, l)),
          Padding(padding: EdgeInsets.fromLTRB(b.form == Form.days || b.form == Form.letter ? 14 : b.form == Form.photo ? 7 : 0, 11, b.form == Form.days || b.form == Form.letter ? 14 : b.form == Form.photo ? 7 : 0, 0), child: Row(children: [
            Face(seed: n.from, photo: n.from == s.username ? s.photo : s.people[n.from]?.photo, look: n.from == s.username ? s.look : s.people[n.from]?.look, tint: n.from == s.username ? s.myTint : hue(Store.directId(s.username, n.from)), size: 28), const SizedBox(width: 7),
            Expanded(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: ink(context, 14.5).copyWith(color: Palette.dark.withValues(alpha: .84)))),
            if (widget.fresh) Container(padding: const EdgeInsets.fromLTRB(10, 3, 10, 2), decoration: BoxDecoration(color: Palette.of(context).lamp, borderRadius: BorderRadius.circular(11)), child: Text('New', style: ink(context, 13.5, FontWeight.w700))),
          ])),
        ])));
    if (emoji.isNotEmpty) {
      sheet = Stack(clipBehavior: Clip.none, children: [sheet, Positioned(right: 12, bottom: -13, child: Pop(child: Container(
        padding: const EdgeInsets.fromLTRB(7, 3, 7, 2), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(12), boxShadow: const [BoxShadow(color: Color(0x33182046), blurRadius: 7, offset: Offset(0, 2))]),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          for (final MapEntry(key: e, value: many) in emoji.entries.take(3)) Padding(padding: const EdgeInsets.symmetric(horizontal: 1.5), child: Text.rich(TextSpan(children: [TextSpan(text: e, style: const TextStyle(fontSize: 14.5)), if (many > 1) TextSpan(text: ' $many', style: type(context, 13, weight: FontWeight.w700))]), textScaler: TextScaler.noScaling)),
          if (more > 0) Text(' +$more', textScaler: TextScaler.noScaling, style: type(context, 13, weight: FontWeight.w700)),
        ]),
      )))]);
    }
    sheet = Semantics(container: true, button: true, label: 'Open. $what. From $name', onTap: () => openNote(context, n), child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () { Buzz.selectionClick(); openNote(context, n); }, child: sheet));
    if (_in case final a?) sheet = AnimatedBuilder(animation: a, child: sheet, builder: (_, child) => Opacity(opacity: _clear.evaluate(a).clamp(0, 1), child: Transform(alignment: Alignment.center, transform: Matrix4.translationValues(0, _fall.evaluate(a), 0)..rotateZ(_turn.evaluate(a) * pi / 180)..scaleByDouble(_big.evaluate(a), _big.evaluate(a), 1, 1), child: child)));
    return AnimatedScale(scale: held ? 1.06 : 1, duration: still, curve: Curves.easeOutBack, child: AnimatedRotation(turns: (held ? 3 : tiltOf(n.cid)) / 360, duration: still, curve: Curves.easeOutBack, child: sheet));
  }
}

class _Ghosts extends StatefulWidget {
  const _Ghosts();
  @override
  State<_Ghosts> createState() => _GhostsState();
}

class _GhostsState extends State<_Ghosts> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1000));
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _t.value = .5; } else if (!_t.isAnimating) { _t.repeat(reverse: true); } }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Semantics(label: 'Loading the wall', child: FadeTransition(opacity: Tween(begin: .45, end: .9).animate(_t), child: LayoutBuilder(builder: (context, box) => Wrap(spacing: 18, runSpacing: 18, children: [for (final h in const [150.0, 200.0, 120.0]) Container(width: (box.maxWidth - 18) / 2, height: h, decoration: BoxDecoration(color: Palette.of(context).sheet.withValues(alpha: .55), borderRadius: BorderRadius.circular(20)))]))));
}

/// Khaali deewar: character aur chaar khayal. Baqi sab neeche ki patti mein.
class _Bare extends StatelessWidget {
  const _Bare(this.c, {required this.silent});
  final Chat c;
  final bool silent;
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), own = s.isOwn(c);
    Widget idea(String text, double tilt, NoteBody start) => Transform.rotate(angle: tilt * pi / 180, child: Press(label: text, onTap: () => makeNote(context, c, start: start, colour: true), child: Container(
          padding: const EdgeInsets.fromLTRB(17, 13, 17, 11), decoration: BoxDecoration(color: Palette.of(context).paper(start.tint, .44), borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x21182046), blurRadius: 10, offset: Offset(0, 4))]),
          child: Text(text, style: ink(context, 16.5)))));
    return Padding(padding: const EdgeInsets.fromLTRB(0, 10, 0, 10), child: Column(children: [
      s.photo != null ? Face.person(s, s.username, size: 128) : Alive.of(s, s.username, size: 128), const SizedBox(height: 14),
      Text(silent ? 'Nothing here yet' : 'This wall is yours to fill', textAlign: TextAlign.center, style: type(context, 26, weight: FontWeight.w700, height: 1.2)), const SizedBox(height: 6),
      Text(silent ? 'What the admins put up will stay here.' : 'Things you put here stay up, long after the chat has moved on.', textAlign: TextAlign.center, style: type(context, 17, height: 1.35)),
      if (!silent) Padding(padding: const EdgeInsets.only(top: 22), child: Wrap(spacing: 12, runSpacing: 12, alignment: WrapAlignment.center, children: [
        idea('Shopping list', -2, const NoteBody(Form.list, text: 'Shopping', tint: 2)),
        idea(c.isGroup ? 'A photo you all love' : own ? 'A photo you love' : 'A photo you both love', 1.4, const NoteBody(Form.photo, tint: 6)),
        idea('A letter for New Year', -.8, NoteBody(Form.letter, text: 'Open on New Year', tint: 5, opens: DateTime(DateTime.now().year + 1).millisecondsSinceEpoch)),
        idea('Count down to a trip', 1.8, const NoteBody(Form.days, text: 'Our next trip', tint: 1)),
      ])),
    ]));
  }
}
