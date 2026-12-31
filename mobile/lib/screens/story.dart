// Stories dekhna. Aik shakhs aik safha: ungli ke sath side par chalta hai, neeche khenchne par sukar kar wapas apne card mein jata hai. (web: dialogs/Story.tsx)
import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/semantics.dart' as semantics;
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../look/burst.dart';
import '../look/character.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/ring.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/files.dart';
import '../state/format.dart';
import '../state/models.dart';
import '../state/store.dart';
import 'info.dart' show sure;
import 'story_maker.dart';
import '../look/buzz.dart';

export 'story_maker.dart';

const _night = Color(0xff0b0d16), _glass = Color(0xb808090d);
String ago(int ts) { final m = (Store.now() - ts) ~/ 60000; return m < 1 ? 'Just now' : m < 60 ? '$m min ago' : '${m ~/ 60} h ago'; }

// ---------- khulna aur band hona ----------
/// Screen par kis ka card kahan hai: story wahin se uthti hai, aur jis par khatam ho us ke card mein wapas jati hai.
final _spots = <(String, String), BuildContext>{};
class StorySpot extends StatefulWidget {
  const StorySpot({super.key, required this.place, required this.who, required this.child});
  final String place, who; // place: ghar ki qatar ya Stories ka safha
  final Widget child;
  @override
  State<StorySpot> createState() => _StorySpotState();
}
class _StorySpotState extends State<StorySpot> {
  @override
  void initState() { super.initState(); _spots[(widget.place, widget.who)] = context; }
  @override
  void didUpdateWidget(StorySpot o) { super.didUpdateWidget(o); if (o.who != widget.who || o.place != widget.place) { _leave(o); _spots[(widget.place, widget.who)] = context; } }
  void _leave(StorySpot o) { if (identical(_spots[(o.place, o.who)], context)) _spots.remove((o.place, o.who)); }
  @override
  void dispose() { _leave(widget); super.dispose(); }
  @override
  Widget build(BuildContext context) => widget.child;
}
Rect? _spotOf(String place, String who, Size screen) {
  final box = switch (_spots[(place, who)]) { final c? when c.mounted => c.findRenderObject(), _ => null };
  if (box is! RenderBox || !box.attached || !box.hasSize) return null;
  final r = box.localToGlobal(Offset.zero) & box.size;
  return r.isFinite && r.top > -r.height * .6 && r.bottom < screen.height + r.height * .6 && r.left > -r.width * .6 && r.right < screen.width + r.width * .6 ? r : null;
}

void openStories(BuildContext context, String who, {String place = ''}) => Navigator.of(context).push(_Rise(who, place));

class _Rise extends PageRoute<void> {
  _Rise(this.who, this.place);
  String who;
  final String place;
  final pull = ValueNotifier(Offset.zero); // ungli ne kitna khencha
  Rect? _from;
  @override
  bool get opaque => true;
  @override
  bool get maintainState => true;
  @override
  Color? get barrierColor => null;
  @override
  String? get barrierLabel => null;
  @override
  Duration get transitionDuration => const Duration(milliseconds: 380);
  @override
  Duration get reverseTransitionDuration => const Duration(milliseconds: 280);
  @override
  bool canTransitionTo(TransitionRoute<dynamic> next) => false;
  /// Khenchte waqt neeche wala safha dikhe; baqi waqt wo banta hi nahi, taake phone par bojh na ho.
  void show(bool under) { if (isActive && overlayEntries.isNotEmpty && !(controller?.isAnimating ?? false)) overlayEntries.first.opaque = !under; }
  @override
  void dispose() { pull.dispose(); super.dispose(); }
  @override
  Widget buildPage(BuildContext context, Animation<double> a, Animation<double> b) => StoryPage(who);
  @override
  Widget buildTransitions(BuildContext context, Animation<double> a, Animation<double> b, Widget child) {
    final full = MediaQuery.sizeOf(context), quiet = calm(context), page = SizedBox.fromSize(size: full, child: RepaintBoundary(child: child));
    return AnimatedBuilder(animation: Listenable.merge([a, pull]), child: page, builder: (context, page) {
      final back = a.status == AnimationStatus.reverse, still = a.isCompleted && pull.value == Offset.zero;
      if (!still && !quiet && (_from == null || !back || a.value > .8)) _from = _spotOf(place, who, full);
      final t = back ? Curves.easeInCubic.transform(a.value) : const Cubic(.16, 1, .3, 1).transform(a.value);
      final low = (pull.value.dy / full.height).clamp(0.0, 1.0), by = 1 - low * .42;
      final out = Rect.fromCenter(center: Offset(full.width / 2 + pull.value.dx * .7, full.height / 2 + pull.value.dy * .72), width: full.width * by, height: full.height * by);
      final from = _from ?? Rect.fromCenter(center: out.center, width: out.width * .9, height: out.height * .9);
      final r = still ? Offset.zero & full : Rect.lerp(from, out, t)!, corner = still ? 0.0 : ui.lerpDouble(_from == null ? 30 : 26, min(1, low * 8) * 34, t)!;
      return Stack(children: [
        Positioned.fill(child: IgnorePointer(child: ColoredBox(color: Colors.black.withValues(alpha: still ? 1 : (t * (1 - low * 1.5)).clamp(0, 1) * .86)))),
        Positioned.fromRect(rect: r, child: Opacity(opacity: quiet ? a.value : _from == null ? t.clamp(0, 1) : (a.value / (back ? .2 : .08)).clamp(0, 1), child: ClipRRect(
          clipBehavior: still ? Clip.none : Clip.antiAlias, borderRadius: BorderRadius.circular(corner), child: FittedBox(fit: BoxFit.cover, child: page)))),
      ]);
    });
  }
}

/// Home par: sirf woh dost jin ki nayi story hai, aur aakhir mein apni lagane ka button.
class StoryRow extends StatelessWidget {
  const StoryRow({super.key});
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), p = Palette.of(context);
    Widget one(String name, String label, Widget ring, VoidCallback onTap) => Press(label: label, by: .93, onTap: onTap, child: SizedBox(width: 74, child: Column(children: [
      ring, const SizedBox(height: 4),
      Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: type(context, 14.5, weight: FontWeight.w600)),
    ])));
    return Padding(padding: const EdgeInsets.fromLTRB(12, 12, 12, 0), child: SizedBox(height: 70 + MediaQuery.textScalerOf(context).scale(20), child: ListView(scrollDirection: Axis.horizontal, children: [
      for (final t in s.tellers.where((t) => t.fresh).take(8)) Builder(key: ValueKey(t.who), builder: (context) {
        final list = s.storiesOf(t.who);
        return one(s.nameOf(t.who).split(' ').first, "Watch ${s.nameOf(t.who)}'s story", StorySpot(place: 'row', who: t.who, child: Ring(size: 66, parts: list.length, lit: (i) => !list[i].seen, base: p.line, colour: Palette.of(context).lamp, width: 10, child: Face.person(s, t.who, size: 50))), () => openStories(context, t.who, place: 'row'));
      }),
      one('Add', 'Add your story', Ring(size: 66, parts: 1, lit: (_) => false, base: p.line, colour: p.line, width: 10, child: Ico('plus', size: 25, colour: p.soft)), () => openMaker(context)),
    ])));
  }
}

// ---------- dekhna ----------
class StoryPage extends StatefulWidget {
  const StoryPage(this.who, {super.key});
  final String who;
  @override
  State<StoryPage> createState() => _StoryPageState();
}

class _StoryPageState extends State<StoryPage> with SingleTickerProviderStateMixin {
  late final Store s = Home.of(context);
  late final List<String> _order;
  late final PageController _pages;
  late int _at;
  final _touched = ValueNotifier(false); // ungli rakhi hui: ruk jao
  var _over = 0.0, _far = false;
  late final AppLifecycleListener _life;
  late final AnimationController _home = AnimationController(vsync: this, duration: const Duration(milliseconds: 320))..addListener(() => _rise?.pull.value = Offset.lerp(_pulled, Offset.zero, Curves.easeOutCubic.transform(_home.value))!)..addStatusListener((a) { if (a == AnimationStatus.completed) _rise?.show(false); });
  var _pulled = Offset.zero;
  _Rise? _rise;

  @override
  void initState() {
    super.initState();
    // Nayi se shuru karo to aage bhi sirf nayi.
    final fresh = s.storiesOf(widget.who).any((x) => !x.seen);
    _order = widget.who == s.username ? [widget.who] : [for (final t in s.tellers) if (t.who == widget.who || t.fresh == fresh) t.who];
    _at = max(0, _order.indexOf(widget.who));
    _pages = PageController(initialPage: _at);
    _life = AppLifecycleListener(onHide: () => _touched.value = true, onShow: () => _touched.value = false);
    if (s.storiesOf(widget.who).isEmpty) WidgetsBinding.instance.addPostFrameCallback((_) => _close());
  }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (ModalRoute.of(context) case final _Rise r) _rise = r; }
  @override
  void dispose() { _life.dispose(); _home.dispose(); _pages.dispose(); _touched.dispose(); super.dispose(); }

  var _shut = false;
  void _close() { if (!mounted || _shut) return; _shut = true; FocusScope.of(context).unfocus(); Navigator.of(context).pop(); }
  void _person(int by) {
    var to = _at + by;
    while (to >= 0 && to < _order.length && s.storiesOf(_order[to]).isEmpty) { to += by; }
    if (to >= _order.length) return _close();
    if (to < 0 || !_pages.hasClients) return;
    if (calm(context) || (to - _at).abs() > 1) { _pages.jumpToPage(to); } else { unawaited(_pages.animateToPage(to, duration: const Duration(milliseconds: 360), curve: Curves.easeOutCubic)); }
  }
  /// Agle shakhs ki pehli story pehle se mangwa lo: us par jate hi tayar mile.
  void _warm() {
    if (_at + 1 >= _order.length) return;
    final l = s.storiesOf(_order[_at + 1]);
    if ((l.where((x) => !x.seen).firstOrNull ?? l.firstOrNull)?.file case final f?) unawaited(s.files.open(f).then((_) {}, onError: (_) {}));
  }

  void _drag(Offset by) {
    _home.stop();
    final now = Offset(by.dx, max(0, by.dy));
    if (now.dy > 0) _rise?.show(true);
    _rise?.pull.value = now;
    if ((now.dy > 110) != _far) { _far = !_far; if (_far) Buzz.selectionClick(); }
  }
  void _drop(double speed) {
    final far = _far;
    _far = false;
    if (far && speed > -300 || speed > 900) return _close();
    _pulled = _rise?.pull.value ?? Offset.zero;
    _home.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) => Scaffold(backgroundColor: Colors.transparent, resizeToAvoidBottomInset: false, body: NotificationListener<ScrollNotification>(
        onNotification: (n) {
          if (n.metrics.axis != Axis.horizontal || n.depth > 0) return false;
          if (n is OverscrollNotification && n.dragDetails != null) _over += n.overscroll;
          if (n is ScrollEndNotification) { final o = _over; _over = 0; if (o > 60 || (o < -60 && _order.length == 1)) _close(); }
          return false;
        },
        child: ScrollConfiguration(behavior: const _Plain(), child: PageView.builder(
          controller: _pages, itemCount: _order.length, physics: const PageScrollPhysics(parent: ClampingScrollPhysics(parent: AlwaysScrollableScrollPhysics())),
          onPageChanged: (i) { Buzz.selectionClick(); setState(() => _at = i); _rise?.who = _order[i]; },
          itemBuilder: (context, i) => AnimatedBuilder(animation: _pages, child: _Telling(_order[i], key: ValueKey(_order[i]), active: i == _at, back: i < _at, touched: _touched, onStep: _person, onClose: _close, onDrag: _drag, onDrop: _drop, onReady: _warm), builder: (_, child) {
            final away = _pages.hasClients && _pages.position.haveDimensions ? ((_pages.page ?? i.toDouble()) - i).abs().clamp(0.0, 1.0) : 0.0;
            return Transform.scale(scale: 1 - away * .1, child: ClipRRect(clipBehavior: away == 0 ? Clip.none : Clip.antiAlias, borderRadius: BorderRadius.circular(away == 0 ? 0 : min(1, away * 5) * 32), child: child));
          }),
        )),
      ));
}

class _Plain extends ScrollBehavior {
  const _Plain();
  @override
  Widget buildOverscrollIndicator(BuildContext context, Widget child, ScrollableDetails details) => child;
}

class _Telling extends StatefulWidget {
  const _Telling(this.who, {super.key, required this.active, required this.back, required this.touched, required this.onStep, required this.onClose, required this.onDrag, required this.onDrop, required this.onReady});
  final String who;
  final bool active, back; // back: peeche jate hue aaye, to aakhri se
  final ValueNotifier<bool> touched;
  final ValueChanged<int> onStep;
  final VoidCallback onClose, onReady;
  final ValueChanged<Offset> onDrag;
  final ValueChanged<double> onDrop;
  @override
  State<_Telling> createState() => _TellingState();
}

class _TellingState extends State<_Telling> with SingleTickerProviderStateMixin {
  static const _quick = ['❤️', '😂', '😮', '😢', '👏', '🔥'];
  late final Store s = Home.of(context);
  late final _run = AnimationController(vsync: this)..addStatusListener((a) { if (a == AnimationStatus.completed && _now?.kind != 'video') _step(1); });
  final _text = TextEditingController(), _focus = FocusNode(), _foot = GlobalKey();
  final _hop = ValueNotifier(0); // reaction par kirdaar uchhalta hai
  int? _id;
  VideoPlayerController? _film;
  File? _plain;
  ImageProvider? _photo;
  String? _wrong, _said;
  Timer? _hush;
  var _ready = false, _viewers = false, _asking = false, _pressed = DateTime(0);
  Offset? _start;

  List<Story> get _list => s.storiesOf(widget.who);
  Story? get _now => _list.where((x) => x.id == _id).firstOrNull;
  bool get _mine => widget.who == s.username;

  @override
  void initState() {
    super.initState();
    s.addListener(_changed);
    widget.touched.addListener(_flow);
    _focus.addListener(() { _flow(); setState(() {}); });
    _text.addListener(() => setState(() {}));
    final l = _list;
    if (l.isNotEmpty) unawaited(_show(l.firstWhere((x) => !x.seen, orElse: () => widget.back ? l.last : l.first)));
  }
  @override
  void didUpdateWidget(_Telling o) {
    super.didUpdateWidget(o);
    if (o.active == widget.active) return;
    if (widget.active) { if (_ready) _arrive(); } else { _focus.unfocus(); _viewers = false; _run..stop()..value = 0; unawaited(_film?.seekTo(Duration.zero)); }
    _flow();
  }
  @override
  void dispose() { s.removeListener(_changed); widget.touched.removeListener(_flow); _hush?.cancel(); _drop(); _run.dispose(); _text.dispose(); _focus.dispose(); _hop.dispose(); super.dispose(); }

  void _drop() { unawaited(_film?.dispose()); _film = null; final f = _plain; _plain = null; if (f != null) unawaited(Files.dropPlain(f)); }
  /// Dekhte dekhte mit gayi ya waqt poora.
  void _changed() {
    if (!mounted) return;
    if (_now != null) return setState(() {});
    final l = _list;
    if (l.isNotEmpty) { unawaited(_show(l.last)); } else if (widget.active) { widget.onStep(1); }
  }

  Future<void> _show(Story x) async {
    _drop();
    _run..stop()..value = 0;
    _id = x.id; _photo = null; _wrong = null; _ready = false; _viewers = false;
    if (mounted) setState(() {});
    bool here() => mounted && _id == x.id;
    try {
      if (x.file case final f?) {
        final data = await s.files.open(f);
        if (!here()) return;
        if (x.kind == 'video') {
          final at = await s.files.plain(f, bytes: data);
          if (!here()) { await Files.dropPlain(at); return; }
          _plain = at;
          final v = _film = VideoPlayerController.file(at);
          await v.initialize();
          if (!here()) return;
          v.addListener(() { final now = v.value; if (!here() || _film != v || !widget.active || now.duration == Duration.zero) return; _run.value = (now.position.inMilliseconds / now.duration.inMilliseconds).clamp(0, .999); if (now.isCompleted) _step(1); });
        } else {
          final photo = _sized(data);
          if (mounted) await precacheImage(photo, context);
          if (!here()) return;
          _photo = photo;
        }
      }
      _ready = true;
      if (x.kind != 'video') _run.duration = Duration(milliseconds: (min(14, 5 + x.text.length * .045) * 1000).round());
      if (widget.active) _arrive();
      _flow();
    } catch (e) { if (here()) _wrong = e is Failure && e.code == 'no_file' ? 'This story is no longer available.' : e is Failure ? '$e' : 'This story cannot be shown.'; }
    if (here()) setState(() {});
  }
  /// "Dekhi hui" safha poora khulne ke baad lagta hai: warna uthte hue card ke neeche purana card rang badalta dikhta hai.
  void _saw(Story x) => scheduleMicrotask(() { // microtask: safha abhi ban raha ho to us ka route nahi pucha ja sakta
        if (!mounted) return;
        final a = ModalRoute.of(context)?.animation;
        if (a == null || a.isCompleted) return s.seenStory(x);
        void on(AnimationStatus now) { if (!now.isAnimating) { a.removeStatusListener(on); if (now.isCompleted && mounted) s.seenStory(x); } }
        a.addStatusListener(on);
      });
  ImageProvider _sized(Uint8List data) => ResizeImage(MemoryImage(data), width: min(1600, (MediaQuery.sizeOf(context).width * MediaQuery.devicePixelRatioOf(context)).round()), policy: ResizeImagePolicy.fit);
  /// Samne aa gayi: dekhi hui, aur agli pehle se tayar.
  void _arrive() {
    final x = _now, l = _list, next = l.skip(l.indexWhere((y) => y.id == _id) + 1).firstOrNull;
    // Route ke banne ke dauran sab ko khabar na do.
    if (x != null) _saw(x);
    if (next == null) return widget.onReady();
    if (next.file case final f?) unawaited(s.files.open(f).then((d) { if (mounted && next.kind == 'image') return precacheImage(_sized(d), context, onError: (_, _) {}); }, onError: (_) {}));
  }
  /// Rokna ya chalana, sab ki aik jagah.
  void _flow() {
    if (!mounted || !_ready) return;
    final stop = !widget.active || widget.touched.value || _focus.hasFocus || _viewers || _asking;
    if (_film case final v?) { unawaited(stop ? v.pause() : v.play()); } else if (stop) { _run.stop(); } else if (!_run.isCompleted) { _run.forward(); }
  }
  void _step(int by) {
    if (!widget.active) return;
    final l = _list, at = l.indexWhere((x) => x.id == _id) + by;
    if (at >= 0 && at < l.length) return unawaited(_show(l[at]));
    widget.onStep(by);
    if (by < 0 && mounted && l.isNotEmpty) unawaited(_show(l.first)); // pehle shakhs ki pehli: shuru se
  }

  void _tell(String words) { _hush?.cancel(); setState(() => _said = words); _hush = Timer(const Duration(milliseconds: 1700), () { if (mounted) setState(() => _said = null); }); }
  void _answer(Story x, String words, {bool typed = false}) {
    if (!s.answerStory(x, words)) return _tell('You cannot send messages to this contact right now.');
    Buzz.lightImpact();
    if (typed) { _text.clear(); _focus.unfocus(); return _tell('Reply sent'); }
    if (_foot.currentContext case final at?) burst(at, words, at: Alignment.topCenter);
    _hop.value++;
    _tell('Reaction sent');
  }
  Future<void> _delete(Story x) async {
    _asking = true; _flow();
    try { if (await sure(context, 'Delete this story?', 'Your contacts will no longer see it.', 'Delete')) await s.deleteStory(x); } catch (e) { if (mounted) _tell(errorText(e)); }
    _asking = false; _flow();
  }
  void _look() { Buzz.selectionClick(); setState(() => _viewers = !_viewers); _flow(); }

  @override
  Widget build(BuildContext context) {
    final x = _now, list = _list, at = list.indexWhere((y) => y.id == _id), safe = MediaQuery.viewPaddingOf(context);
    if (x == null) return const ColoredBox(color: _night, child: SizedBox.expand());
    final words = x.kind == 'text', ground = words ? Palette.friends[x.tint] : _night, ink = words ? Palette.dark : Colors.white, soon = Duration(milliseconds: calm(context) ? 0 : 300);
    Widget icon(String name, String label, VoidCallback onTap) => Press(label: label, by: .85, onTap: onTap, child: SizedBox(width: 48, height: 48, child: Center(child: Ico(name, size: 24, colour: ink))));
    return AnnotatedRegion<SystemUiOverlayStyle>(value: (words ? SystemUiOverlayStyle.dark : SystemUiOverlayStyle.light).copyWith(statusBarColor: Colors.transparent, systemNavigationBarColor: Colors.transparent, systemNavigationBarContrastEnforced: false), child: AnimatedContainer(duration: soon, color: ground, child: Column(children: [
      Padding(padding: EdgeInsets.fromLTRB(14, max(12, safe.top + 6), 6, 8), child: Row(children: [
        Ring(size: 66, parts: list.length, lit: (i) => i < at, now: at, run: _run, base: words ? Palette.dark.withValues(alpha: .22) : const Color(0x47ffffff), colour: words ? Palette.dark : Palette.of(context).lamp, child: Face.person(s, widget.who, size: 48)), const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_mine ? 'Your story' : s.nameOf(widget.who), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 19, weight: FontWeight.w700, colour: ink, height: 1.25)),
          Text('${ago(x.ts)}${list.length > 1 ? ', ${at + 1} of ${list.length}' : ''}', maxLines: 1, style: type(context, 15, colour: ink.withValues(alpha: .82))),
        ])),
        if (_mine) icon('bin', 'Delete story', () => _delete(x)),
        icon('close', 'Close', widget.onClose),
      ])),
      Expanded(child: Listener(
        onPointerDown: (d) { _pressed = DateTime.now(); widget.touched.value = true; }, onPointerUp: (_) => widget.touched.value = false, onPointerCancel: (_) => widget.touched.value = false,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque, excludeFromSemantics: true,
          onTapUp: (d) {
            if (_focus.hasFocus) return _focus.unfocus();
            if (_viewers) return _look();
            if (DateTime.now().difference(_pressed).inMilliseconds < 300) _step(d.globalPosition.dx < MediaQuery.sizeOf(context).width / 3 ? -1 : 1); // zyada der: roka tha, dabaya nahi
          },
          onVerticalDragStart: (d) => _start = d.globalPosition,
          onVerticalDragUpdate: (d) { if (_start case final from? when !_focus.hasFocus) widget.onDrag(d.globalPosition - from); },
          onVerticalDragCancel: () => _start = null,
          onVerticalDragEnd: (d) {
            final up = _start != null && d.globalPosition.dy - _start!.dy < -70, speed = d.primaryVelocity ?? 0;
            _start = null;
            if (_focus.hasFocus) { if (speed > 200) _focus.unfocus(); return; }
            widget.onDrop(speed);
            if (up || speed < -700) { if (!_mine) { _focus.requestFocus(); } else if (x.views.isNotEmpty && !_viewers) { _look(); } }
          },
          child: Semantics(
            label: words ? x.text.trim() : '${x.kind == 'video' ? 'Video' : 'Photo'}${x.text.trim().isEmpty ? '' : ': ${x.text.trim()}'}', customSemanticsActions: {const semantics.CustomSemanticsAction(label: 'Next story'): () => _step(1), const semantics.CustomSemanticsAction(label: 'Previous story'): () => _step(-1)}, excludeSemantics: _wrong == null && !_viewers,
            child: ClipRect(child: Stack(fit: StackFit.expand, children: [
              if (words) _Spoken(x, key: ValueKey(x.id), hop: _hop, low: _viewers) else ..._shown(x),
              IgnorePointer(ignoring: !_focus.hasFocus, child: AnimatedOpacity(opacity: _focus.hasFocus ? 1 : 0, duration: soon, child: ColoredBox(color: ground.withValues(alpha: .72)))),
              if (_mine) Align(alignment: Alignment.bottomCenter, child: AnimatedSwitcher(duration: Duration(milliseconds: calm(context) ? 0 : 260), switchInCurve: Curves.easeOutCubic, switchOutCurve: Curves.easeInCubic,
                transitionBuilder: (child, a) => FadeTransition(opacity: a, child: SlideTransition(position: Tween(begin: const Offset(0, .12), end: Offset.zero).animate(a), child: child)), child: _viewers ? _Seen(x) : const SizedBox())),
              Align(alignment: Alignment.bottomCenter, child: Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 14), child: AnimatedSwitcher(duration: Duration(milliseconds: calm(context) ? 0 : 220), transitionBuilder: (child, a) => FadeTransition(opacity: a, child: ScaleTransition(scale: a.drive(Tween(begin: .8, end: 1.0).chain(CurveTween(curve: Curves.easeOutBack))), child: child)),
                child: _said == null ? const SizedBox() : Semantics(key: ValueKey(_said), liveRegion: true, child: Container(padding: const EdgeInsets.fromLTRB(18, 11, 18, 9), decoration: BoxDecoration(color: Palette.of(context).lamp, borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x40182046), blurRadius: 18, offset: Offset(0, 6))]), child: Text(_said!, textAlign: TextAlign.center, style: type(context, 17, weight: FontWeight.w600, colour: Palette.dark))))))),
            ])),
          ),
        ),
      )),
      _Lift(on: widget.active, key: _foot, child: AnimatedContainer(duration: soon, width: double.infinity, color: _focus.hasFocus ? ground : ground.withValues(alpha: 0), padding: EdgeInsets.fromLTRB(14, 10, 14, max(14, safe.bottom)), child: _mine ? _seenBy(x, ink) : _reply(x, words, ink))),
    ])));
  }

  List<Widget> _shown(Story x) {
    final film = _film, ready = _ready && _wrong == null;
    return [
      if (x.preview case final d?) _Haze(d, key: ValueKey(x.id)),
      if (x.preview case final d? when _wrong == null) Image.memory(d, fit: BoxFit.contain, gaplessPlayback: true, errorBuilder: (_, _, _) => const SizedBox()),
      if (_photo case final photo?) TweenAnimationBuilder(key: ValueKey('p${x.id}'), tween: Tween(begin: 0.0, end: 1.0), duration: const Duration(milliseconds: 180), child: Image(image: photo, fit: BoxFit.contain, gaplessPlayback: true), builder: (_, t, child) => Opacity(opacity: t, child: child)),
      if (film != null && film.value.isInitialized) Center(child: AspectRatio(aspectRatio: film.value.aspectRatio, child: VideoPlayer(film))),
      if (!ready && _wrong == null) const Center(child: Dots(colour: Colors.white)),
      if (_wrong case final w?) ColoredBox(color: const Color(0x9908090d), child: Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [
        Text(w, textAlign: TextAlign.center, style: type(context, 18, colour: Colors.white)), const SizedBox(height: 14),
        Press(label: 'Try again', onTap: () => _show(x), child: Container(padding: const EdgeInsets.fromLTRB(20, 12, 20, 10), decoration: BoxDecoration(color: const Color(0x29ffffff), borderRadius: BorderRadius.circular(17)), child: Text('Try again', style: type(context, 17, weight: FontWeight.w600, colour: Colors.white)))),
      ])))),
      if (x.text.trim().isNotEmpty) Align(alignment: Alignment.bottomCenter, child: Container(margin: const EdgeInsets.fromLTRB(16, 16, 16, 14), padding: const EdgeInsets.fromLTRB(18, 11, 18, 9), decoration: BoxDecoration(color: _glass, borderRadius: BorderRadius.circular(20)),
          child: Text(x.text.trim(), maxLines: 7, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: type(context, 20, colour: Colors.white)))),
    ];
  }

  Widget _reply(Story x, bool words, Color ink) {
    final name = s.nameOf(widget.who), can = _text.text.trim().isNotEmpty, back = words ? Palette.dark : const Color(0x24ffffff);
    void send() { if (_text.text.trim().isNotEmpty) _answer(x, _text.text, typed: true); }
    return Column(mainAxisSize: MainAxisSize.min, children: [
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [for (final e in _quick) Flexible(child: Press(label: 'React with $e', by: .7, onTap: () => _answer(x, e), child: SizedBox(width: 54, height: 46, child: Center(child: Text(e, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 28, height: 1.15))))))]),
      const SizedBox(height: 8),
      Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(child: DecoratedBox(decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(20)), child: TextField(
          controller: _text, focusNode: _focus, maxLength: 2000, minLines: 1, maxLines: 4, cursorColor: Colors.white, keyboardAppearance: Brightness.dark, textInputAction: TextInputAction.send, textCapitalization: TextCapitalization.sentences, onEditingComplete: send, style: type(context, 18, colour: Colors.white),
          decoration: InputDecoration(hintText: 'Reply to $name', hintMaxLines: 1, hintStyle: type(context, 18, colour: const Color(0xc7ffffff)), counterText: '', border: InputBorder.none, isDense: true, contentPadding: const EdgeInsets.fromLTRB(18, 15, 14, 12)),
        ))),
        AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 200), curve: Curves.easeOutCubic, child: !can ? const SizedBox(height: 50) : Padding(padding: const EdgeInsets.only(left: 10), child: Pop(child: Press(label: 'Send reply', by: .88, onTap: send, child: Container(
          width: 54, height: 51, padding: const EdgeInsets.only(top: 5), alignment: Alignment.center, decoration: ShapeDecoration(shape: const PentagonBorder(), color: words ? Palette.dark : Palette.of(context).lamp), child: Ico('send', size: 23, colour: words ? Colors.white : Palette.of(context).onLamp)))))),
      ]),
    ]);
  }

  Widget _seenBy(Story x, Color ink) {
    final some = x.views.take(4).toList(), label = x.views.isEmpty ? 'Not seen yet' : 'Seen by ${x.views.length}';
    final line = Padding(padding: const EdgeInsets.fromLTRB(18, 10, 18, 8), child: Row(mainAxisSize: MainAxisSize.min, children: [
      if (some.isNotEmpty) Padding(padding: const EdgeInsets.only(right: 9), child: SizedBox(width: 28 + 19.0 * (some.length - 1), height: 27, child: Stack(children: [for (final (i, v) in some.indexed) Positioned(left: 19.0 * i, child: Face.person(s, v.username, size: 28))]))),
      Text(label, style: type(context, 18, weight: FontWeight.w700, colour: ink)),
    ]));
    return Center(heightFactor: 1, child: some.isEmpty ? line : Press(label: label, chosen: _viewers, onTap: _look, child: line));
  }
}

/// Neeche ki patti keyboard ke sath uthti hai; baqi safha apni jagah rehta hai.
class _Lift extends StatelessWidget {
  const _Lift({super.key, required this.on, required this.child});
  final bool on;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final keys = on ? MediaQuery.viewInsetsOf(context).bottom : 0.0;
    return Transform.translate(offset: Offset(0, -max(0.0, keys - max(0.0, MediaQuery.viewPaddingOf(context).bottom - 10))), child: child);
  }
}

/// Emoji chat mein jawab ban kar aata hai: yahan bhi us ke naam ke sath dikhe.
class _Seen extends StatelessWidget {
  const _Seen(this.x);
  final Story x;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    String emoji(String who) {
      var last = '';
      for (final i in s.chats[Store.directId(s.username, who)]?.items.values ?? const <Item>[]) { if (i.from == who && i.content?.reply?.cid == x.cid && isBigEmoji(i.content!.text)) last = i.content!.text; }
      return last;
    }
    return Container(
      margin: const EdgeInsets.fromLTRB(14, 14, 14, 2), constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .42), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(22)), clipBehavior: Clip.antiAlias,
      child: ListView(shrinkWrap: true, padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8), children: [for (final v in x.views) Padding(padding: const EdgeInsets.symmetric(vertical: 7), child: Row(children: [
        Face.person(s, v.username, size: 44), const SizedBox(width: 12),
        Expanded(child: Text(s.nameOf(v.username), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600))),
        if (emoji(v.username) case final e when e.isNotEmpty) Padding(padding: const EdgeInsets.only(right: 10), child: Text(e, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 22, height: 1.2))),
        Text(ago(v.ts), style: type(context, 15, colour: p.soft)),
      ]))]),
    );
  }
}

/// Likhi hui story: bolne wala khud neeche se jhaank kar kehta hai.
class _Spoken extends StatefulWidget {
  const _Spoken(this.x, {super.key, required this.hop, this.low = false});
  final Story x;
  final ValueNotifier<int> hop;
  final bool low; // fehrist khuli hai: kirdaar neeche chhup jata hai
  @override
  State<_Spoken> createState() => _SpokenState();
}
class _SpokenState extends State<_Spoken> with TickerProviderStateMixin {
  late final _in = AnimationController(vsync: this, duration: const Duration(milliseconds: 560)), _up = AnimationController(vsync: this, duration: const Duration(milliseconds: 520));
  static final _jump = TweenSequence([TweenSequenceItem(tween: Tween(begin: 0.0, end: -26.0).chain(CurveTween(curve: Curves.easeOutCubic)), weight: 34), TweenSequenceItem(tween: Tween(begin: -26.0, end: 7.0).chain(CurveTween(curve: Curves.easeInCubic)), weight: 32), TweenSequenceItem(tween: Tween(begin: 7.0, end: 0.0).chain(CurveTween(curve: Curves.easeOut)), weight: 34)]);
  void _leap() { if (mounted && !calm(context)) _up.forward(from: 0); }
  @override
  void initState() { super.initState(); widget.hop.addListener(_leap); if (WidgetsBinding.instance.platformDispatcher.accessibilityFeatures.disableAnimations) { _in.value = 1; } else { _in.forward(); } }
  @override
  void dispose() { widget.hop.removeListener(_leap); _in.dispose(); _up.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final words = widget.x.text.trim(), n = words.length, s = Home.of(context), who = widget.x.from, photo = who == s.username ? s.photo : s.people[who]?.photo;
    final style = isBigEmoji(words) ? const TextStyle(fontSize: 90, height: 1.2) : n > 140 ? type(context, 22, weight: FontWeight.w700, height: 1.25, colour: Palette.dark) : n > 50 ? type(context, 30, weight: FontWeight.w700, height: 1.16, colour: Palette.dark) : type(context, 38, weight: FontWeight.w800, height: 1.12, colour: Palette.dark);
    return LayoutBuilder(builder: (context, box) {
      final size = box.maxHeight < 330 ? 120.0 : 200.0;
      return Column(children: [
        Expanded(child: Padding(padding: const EdgeInsets.fromLTRB(24, 8, 24, 8), child: Center(child: FittedBox(fit: BoxFit.scaleDown, child: SizedBox(width: box.maxWidth - 48, child: AnimatedBuilder(animation: _in, child: Center(child: Even(words, style: style)), builder: (_, child) {
          final t = (_in.value / .72).clamp(0.0, 1.0);
          return Opacity(opacity: min(1, t * 2), child: Transform.scale(scale: .7 + .3 * Curves.easeOutBack.transform(t), child: child));
        })))))),
        AnimatedSlide(offset: Offset(0, widget.low ? 1.1 : 0), duration: Duration(milliseconds: calm(context) ? 0 : 280), curve: Curves.easeInOutCubic, child: SizedBox(height: size * .78, width: size, child: OverflowBox(alignment: Alignment.topCenter, maxHeight: size, child: AnimatedBuilder(animation: Listenable.merge([_in, _up]), builder: (_, child) => Transform.translate(offset: Offset(0, size * .665 * (1 - Curves.easeOutBack.transform(_in.value)) + _jump.transform(_up.value)), child: child),
            child: photo != null ? Face(seed: who, photo: photo, size: size) : Alive.of(s, who, size: size, white: true))))),
      ]);
    });
  }
}

/// Peeche ka dhundla rang. Aik dafa bohat chhota bana kar phaila diya jata hai: har frame par dhundlana phone ko sust karta.
class _Haze extends StatefulWidget {
  const _Haze(this.data, {super.key});
  final Uint8List data;
  @override
  State<_Haze> createState() => _HazeState();
}
class _HazeState extends State<_Haze> {
  ui.Image? _made;
  @override
  void initState() { super.initState(); unawaited(_make()); }
  Future<void> _make() async {
    try {
      final codec = await ui.instantiateImageCodec(widget.data, targetWidth: 48), first = (await codec.getNextFrame()).image, rec = ui.PictureRecorder();
      const to = Rect.fromLTWH(0, 0, 45, 90);
      final from = Size(first.width.toDouble(), first.height.toDouble()), cut = applyBoxFit(BoxFit.cover, from, to.size);
      Canvas(rec)..clipRect(to)..drawImageRect(first, Alignment.center.inscribe(cut.source, Offset.zero & from), to.inflate(6), Paint()..filterQuality = FilterQuality.medium..imageFilter = ui.ImageFilter.blur(sigmaX: 5, sigmaY: 5, tileMode: TileMode.clamp))..drawRect(to, Paint()..color = const Color(0x73000000));
      final made = await rec.endRecording().toImage(45, 90);
      first.dispose(); codec.dispose();
      if (mounted) { setState(() => _made = made); } else { made.dispose(); }
    } catch (_) { /* baghair dhundle rang ke bhi theek hai */ }
  }
  @override
  void dispose() { _made?.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => _made == null ? const SizedBox() : RawImage(image: _made, fit: BoxFit.cover, filterQuality: FilterQuality.medium);
}
