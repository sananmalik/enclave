// Call ki screen: do log ya group, chhoti patti jab saath saath chat ho, aur taale par ki patti. (web: dialogs/Call.tsx, GroupCall.tsx, callparts.tsx, Later.tsx)
// Yeh sab Navigator ke upar rehta hai (CallHost), is liye app ka koi bhi safha khula ho call saamne aa jati hai.
import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/call_scene.dart';
import '../look/character.dart' show PentagonBorder;
import '../look/face.dart';
import '../look/ico.dart';
import '../look/logo.dart';
import '../look/look.dart' show hue;
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/sheets.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/wire.dart' show Outlet;
import '../state/calls.dart';
import '../state/format.dart';
import '../state/store.dart';
import '../state/talks.dart' show someNames;
import 'chat.dart';
import 'report.dart';
import 'voice.dart';

const _go = Palette.green;
Color stopOf(Palette p) => p.isDark ? const Color(0xffcc3f4c) : const Color(0xffc43645);
const _barHigh = 50.0;
String _first(Store s, String who) => s.nameOf(who).split(' ').first;
const _figures = [FontFeature.tabularFigures()];

// ---------- mezban ----------
class CallHost extends StatefulWidget {
  const CallHost({super.key, required this.store, required this.nav, required this.child});
  final Store store;
  final GlobalKey<NavigatorState> nav;
  final Widget child;
  @override
  State<CallHost> createState() => _CallHostState();
}

class _CallHostState extends State<CallHost> {
  late final Calls _calls = widget.store.calls;
  Call? _last; // patti jate hue bhi wohi call dikhaye
  var _full = false, _hidden = false; // hidden: call ne poori screen dhak li, neeche wali app banane ki zaroorat nahi
  Timer? _hiding;
  @override
  void initState() { super.initState(); _over.addListener(_locked); _locked(); _calls..addListener(_turned)..tell = (text) { if (mounted) say(context, text); }; _turned(); }
  @override
  void dispose() { _hiding?.cancel(); _leaving?.cancel(); _over.removeListener(_locked); _calls..removeListener(_turned)..tell = null; super.dispose(); }
  // Phone ke taale ke upar (Notices.over): sirf call nazar aati hai. Khatam hote hi phone ka taala phir upar aa jata hai.
  late final _over = widget.store.notices.over;
  Timer? _leaving;
  var _had = false; // taale ke upar call dikh chuki
  void _locked() {
    _had = false;
    _turned();
    _leaving?.cancel();
    if (!_over.value) return;
    WidgetsBinding.instance.addPostFrameCallback((_) => WidgetsBinding.instance.addPostFrameCallback((_) => widget.store.notices.covered()));
    WidgetsBinding.instance.scheduleFrame();
    _leaving = Timer(const Duration(seconds: 15), () { if (_calls.now == null) widget.store.notices.leaveLock(); }); // ghanti pohanchi hi nahi
  }
  /// Chat ya report phone khulne ke baad.
  void _free(VoidCallback go) => _over.value ? unawaited(widget.store.notices.unlock().then((ok) { if (ok && mounted) go(); })) : go();

  void _turned() {
    final c = _calls.now, full = c != null && (!c.small || _over.value);
    if (_over.value && c != null && !c.over) { _had = true; _leaving?.cancel(); }
    if (_over.value && _had && (c == null || c.over)) { _leaving?.cancel(); _leaving = Timer(Duration(milliseconds: c == null ? 0 : 1800), widget.store.notices.leaveLock); }
    _last = c ?? _last;
    if (full != _full) {
      _full = full;
      _hiding?.cancel();
      if (full) { FocusManager.instance.primaryFocus?.unfocus(); _hiding = Timer(const Duration(milliseconds: 450), () { if (mounted) setState(() => _hidden = true); }); } else { _hidden = false; }
    }
    if (mounted) setState(() {});
  }

  /// Us chat mein jao: call patti ban jati hai.
  void _chat(Call c) {
    final s = widget.store, chat = s.chats[c.chat], nav = widget.nav.currentState;
    if (c.coming) { _calls.silence(); } else if (c.over) { _calls.leave(); } else { _calls.shrink(true); }
    if (chat == null || nav == null || s.current == chat) return;
    unawaited(nav.pushAndRemoveUntil(MaterialPageRoute<void>(builder: (_) => ChatScreen(chat)), (r) => r.isFirst));
  }
  void _later(Call c) {
    final chat = widget.store.chats[c.chat], at = widget.nav.currentContext;
    _calls.hangUp();
    if (chat != null && at != null) callLater(at, chat);
  }
  void _report() { _calls.leave(); reportOn('calls'); widget.nav.currentState?.push(MaterialPageRoute<void>(builder: (_) => const Report())); }

  @override
  Widget build(BuildContext context) {
    final locked = _over.value, call = _calls.now, bar = call != null && call.small && !locked, still = calm(context), media = MediaQuery.of(context), top = media.padding.top;
    return TweenAnimationBuilder(
      tween: Tween(end: bar ? 1.0 : 0.0), duration: Duration(milliseconds: still ? 0 : 260), curve: Curves.easeOutCubic,
      child: Offstage(offstage: _hidden || locked, child: TickerMode(enabled: !_full, child: ExcludeSemantics(excluding: _full, child: ExcludeFocus(excluding: _full, child: IgnorePointer(ignoring: _full, child: widget.child))))),
      builder: (context, t, app) => Stack(children: [
        Positioned.fill(top: bar ? top + _barHigh : 0, child: Transform.translate(offset: Offset(0, _full ? 0 : bar ? _barHigh * (t - 1) : _barHigh * t), child: MediaQuery(
          data: bar ? media.copyWith(size: Size(media.size.width, media.size.height - top - _barHigh), padding: media.padding.copyWith(top: 0), viewPadding: media.viewPadding.copyWith(top: 0)) : media, child: app!,
        ))),
        if (locked) const Positioned.fill(child: _Shade()),
        if ((bar || (t > 0 && !_full)) && _last != null && !locked) Positioned(left: 0, right: 0, top: _barHigh * (t - 1), height: top + _barHigh, child: _CallBar(_last!, live: bar)),
        Positioned.fill(child: AnimatedSwitcher(
          duration: Duration(milliseconds: still ? 0 : 320), reverseDuration: Duration(milliseconds: still ? 0 : 220), switchInCurve: Curves.easeOutCubic, switchOutCurve: Curves.easeIn,
          transitionBuilder: (child, a) => FadeTransition(opacity: a, child: SlideTransition(position: Tween(begin: const Offset(0, .05), end: Offset.zero).animate(a), child: child)),
          child: !_full ? const SizedBox.shrink() : Material(key: ValueKey(call!.id), type: MaterialType.transparency, child: call.isGroup ? _GroupRoom(call, onChat: () => _free(() => _chat(call))) : _TwoRoom(call, onChat: () => _free(() => _chat(call)), onLater: () => _free(() => _later(call)), onReport: () => _free(_report))),
        )),
      ]),
    );
  }
}

/// Phone ke taale ke upar, call ke peeche: app ki koi cheez nahi.
class _Shade extends StatelessWidget {
  const _Shade();
  @override
  Widget build(BuildContext context) => const ColoredBox(color: Palette.blue, child: Center(child: Logo(size: 120, wall: Colors.white, lively: false)));
}

/// Jab tak yeh screen par hai, store awaz ki unchai naapta hai.
class _Ears extends StatefulWidget {
  const _Ears({required this.child});
  final Widget child;
  @override
  State<_Ears> createState() => _EarsState();
}
class _EarsState extends State<_Ears> {
  late final _calls = Home.of(context).calls;
  @override
  void initState() { super.initState(); _calls.watch(true); }
  @override
  void dispose() { _calls.watch(false); super.dispose(); }
  @override
  Widget build(BuildContext context) => widget.child;
}

// ---------- likhai ----------
/// Har second sirf yeh likhai badalti hai.
class _Clock extends StatefulWidget {
  const _Clock(this.since, {this.style, this.before = '', this.after = ''});
  final int since;
  final TextStyle? style;
  final String before, after;
  @override
  State<_Clock> createState() => _ClockState();
}
class _ClockState extends State<_Clock> {
  late final Timer _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
  @override
  void initState() { super.initState(); _tick.isActive; }
  @override
  void dispose() { _tick.cancel(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Text('${widget.before}${spoken(max(0, Store.now() - widget.since) ~/ 1000)}${widget.after}', maxLines: 1, style: (widget.style ?? const TextStyle()).copyWith(fontFeatures: _figures));
}

bool _talks(Mate m) => m.stage == MateStage.on || m.stage == MateStage.again;
/// Call abhi kis haal mein hai. short: patti par jagah kam hai.
Widget _status(Store s, Call c, TextStyle style, {bool short = false}) {
  Widget says(String text, {bool dots = false}) => Row(mainAxisSize: MainAxisSize.min, children: [Flexible(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: style)), if (dots) Padding(padding: const EdgeInsets.only(left: 6), child: Dots(colour: style.color!, size: 6))]);
  if (c.over) return says(c.note);
  if (c.folk case final folk?) {
    if (c.coming) return says(short ? 'Group call' : folk.length > 1 ? '${someNames([for (final m in folk) _first(s, m.who)])} are talking' : '${_first(s, c.who)} is calling the group');
    if (c.stage == Stage.joining) return says('Joining', dots: true);
    final n = folk.where(_talks).length;
    if (n > 0) return _Clock(c.since, style: style, after: short ? '' : ', ${n + 1} people');
    if (folk.any((m) => m.stage == MateStage.ringing)) return says('Ringing', dots: true);
    return folk.any((m) => m.stage == MateStage.joining) ? says('Connecting', dots: true) : says(short ? 'Waiting' : 'Waiting for others');
  }
  return switch (c.stage) { Stage.on => _Clock(c.since, style: style), Stage.calling => says('Calling', dots: true), Stage.ringing => says('Ringing', dots: true), Stage.joining => says('Connecting', dots: true), Stage.again => says('Reconnecting', dots: true), _ => says(short ? 'Calling you' : 'is calling you') };
}
/// Kis ka internet kamzor hai. Pata na chale to ilzaam kisi par nahi.
String? _weakness(Store s, Call c) {
  if (c.weak == Weak.no || !(c.stage == Stage.on || (c.stage == Stage.again && c.weak == Weak.me)) || (c.isGroup && c.weak != Weak.me)) return null;
  return switch (c.weak) { Weak.me => 'Your internet is weak', Weak.them => '${_first(s, c.who)}’s internet is weak', _ => 'The connection is weak' };
}

// ---------- hisse ----------
class _Top extends StatelessWidget {
  const _Top(this.sky, {required this.icon, required this.label, required this.onTap, this.end});
  final CallSky sky;
  final String icon, label;
  final VoidCallback onTap;
  final Widget? end;
  @override
  Widget build(BuildContext context) => Positioned(left: 12, right: 12, top: max(8, MediaQuery.paddingOf(context).top + 2), child: Row(children: [
        Press(label: label, by: .86, onTap: onTap, child: SizedBox(width: 46, height: 46, child: Center(child: Ico(icon, size: 25, colour: sky.on)))),
        Expanded(child: Opacity(opacity: .86, child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          Padding(padding: const EdgeInsets.only(bottom: 3), child: Ico('lock', size: 16, colour: sky.on)), const SizedBox(width: 6),
          Flexible(child: Text('End-to-end encrypted', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14.5, weight: FontWeight.w600, colour: sky.on))),
        ]))),
        SizedBox(width: 46, height: 46, child: end),
      ]));
}

/// Naam, haal, aur jo batana ho.
class _Who extends StatelessWidget {
  const _Who(this.sky, this.name, this.status, {this.weak, this.also = const []});
  final CallSky sky;
  final String name;
  final Widget status;
  final String? weak;
  final List<Widget> also;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), size = MediaQuery.sizeOf(context), flat = size.height < 460; // tirchha phone: naam baayein, kirdaar daayein
    return Positioned(left: flat ? 26 : 20, right: flat ? size.width * .68 : 20, top: max(8, MediaQuery.paddingOf(context).top + 2) + 48, child: MediaQuery.withClampedTextScaling(maxScaleFactor: 1.3, child: Column(crossAxisAlignment: flat ? CrossAxisAlignment.start : CrossAxisAlignment.center, children: [
      Semantics(header: true, child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: flat ? TextAlign.start : TextAlign.center, style: type(context, flat ? 25 : 33, weight: FontWeight.w800, height: 1.15, colour: sky.on))),
      Semantics(liveRegion: true, child: status),
      if (weak != null) Padding(padding: const EdgeInsets.only(top: 7), child: Pop(child: Container(
        padding: const EdgeInsets.fromLTRB(9, 5, 13, 3), decoration: BoxDecoration(color: p.sheet.withValues(alpha: .9), borderRadius: BorderRadius.circular(16)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [Padding(padding: const EdgeInsets.only(bottom: 3), child: Ico('weak', size: 19, colour: stopOf(p))), const SizedBox(width: 6), Flexible(child: Text(weak!, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15, weight: FontWeight.w600)))]),
      ))),
      ...also,
    ])));
  }
}
Widget _note(BuildContext context, CallSky sky, String text) => Padding(padding: const EdgeInsets.only(top: 2), child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 290), child: Even(text, style: type(context, 15, weight: FontWeight.w600, height: 1.35, colour: sky.on))));

class _Tag extends StatelessWidget {
  const _Tag(this.text);
  final String text;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return IgnorePointer(child: Pop(child: Semantics(liveRegion: true, child: Container(
      constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .62), padding: const EdgeInsets.fromLTRB(10, 7, 14, 4),
      decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x29182046), blurRadius: 18, offset: Offset(0, 6))]),
      child: Row(mainAxisSize: MainAxisSize.min, children: [Padding(padding: const EdgeInsets.only(bottom: 3), child: Ico('micOff', size: 18, colour: p.ink)), const SizedBox(width: 5), Flexible(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15, weight: FontWeight.w600)))]),
    ))));
  }
}

/// Aik button. pent: beech wala, patti se upar nikla hua.
class _Key extends StatelessWidget {
  const _Key(this.icon, this.label, this.onTap, {this.pent, this.on = false, this.red = false, this.wide = 82, this.nudge = false});
  final String icon, label;
  final VoidCallback? onTap;
  final Color? pent;
  final bool on, red, nudge;
  final double wide;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), ink = red ? p.wrong : p.ink, able = onTap != null;
    final Widget top = pent != null
        ? _Nudge(on: nudge, child: Container(width: wide, height: wide * .951, alignment: const Alignment(0, .14), decoration: ShapeDecoration(shape: const PentagonBorder(), color: pent), child: Ico(icon, size: 31, colour: Colors.white, lit: Colors.white)))
        : AnimatedContainer(duration: const Duration(milliseconds: 200), width: 48, height: 36, alignment: Alignment.center, decoration: BoxDecoration(color: on ? p.ink : p.ink.withValues(alpha: 0), borderRadius: BorderRadius.circular(18)), child: Ico(icon, size: 24, colour: on ? p.sheet : ink));
    return Opacity(opacity: able ? 1 : .38, child: Press(label: label, chosen: pent == null && !red ? on : null, by: .9, onTap: able ? () { Buzz.lightImpact(); onTap!(); } : () {}, child: Column(mainAxisSize: MainAxisSize.min, children: [
      top, SizedBox(height: pent != null ? 0 : 2),
      Text(label, maxLines: 1, softWrap: false, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.12), style: type(context, 14, weight: FontWeight.w600, height: 1.35, colour: ink)),
    ])));
  }
}
/// Ghanti baj rahi ho to jawab ka button bulata hai.
class _Nudge extends StatefulWidget {
  const _Nudge({required this.on, required this.child});
  final bool on;
  final Widget child;
  @override
  State<_Nudge> createState() => _NudgeState();
}
class _NudgeState extends State<_Nudge> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600));
  void _run() { if (widget.on && !calm(context)) { if (!_t.isAnimating) _t.repeat(); } else { _t..stop()..value = 0; } }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); _run(); }
  @override
  void didUpdateWidget(_Nudge o) { super.didUpdateWidget(o); _run(); }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => AnimatedBuilder(animation: _t, child: widget.child, builder: (_, child) { final v = (_t.value / .45).clamp(0.0, 1.0); return Transform.rotate(angle: sin(v * pi * 4) * (1 - v) * .16, child: Transform.scale(scale: 1 + sin(v * pi) * .05, child: child)); });
}

/// Neeche ki patti. Beech wala paanch-kona us se upar nikla hota hai, aur wahan bhi dabta hai.
class _Dock extends StatelessWidget {
  const _Dock({required this.left, required this.pent, required this.right, this.three = false});
  final List<Widget> left, right;
  final Widget pent;
  final bool three;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    Widget side(List<Widget> keys) => Expanded(child: SizedBox(height: 78, child: Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [for (final k in keys) Flexible(child: ConstrainedBox(constraints: BoxConstraints(minWidth: three ? 90 : 58), child: FittedBox(fit: BoxFit.scaleDown, child: k)))])));
    return SizedBox(height: 78.0 + (three ? 42 : 33), child: Stack(children: [
      Positioned(left: 0, right: 0, bottom: 0, height: 78, child: DecoratedBox(decoration: BoxDecoration(color: p.dock, borderRadius: BorderRadius.circular(39), boxShadow: [BoxShadow(color: p.isDark ? const Color(0x73000000) : const Color(0x3d182046), blurRadius: 34, offset: const Offset(0, 12))]))),
      Positioned.fill(left: 8, right: 8, child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [side(left), SizedBox(width: three ? 100 : 84, height: double.infinity, child: Align(alignment: Alignment.bottomCenter, child: Padding(padding: const EdgeInsets.only(bottom: 10.5), child: pent))), side(right)])),
    ]));
  }
}

/// Neeche: patti, aur us ke upar khulne wala dabba. Buttons badlein to naye neeche se aate hain.
class _Foot extends StatelessWidget {
  const _Foot({required this.mode, required this.dock, this.panel});
  final String mode;
  final Widget? dock, panel;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), still = calm(context);
    return Positioned(left: 14, right: 14, bottom: max(16, MediaQuery.paddingOf(context).bottom + 6), child: Center(heightFactor: 1, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (panel != null) TweenAnimationBuilder(
        tween: Tween(begin: still ? 1.0 : 0.0, end: 1.0), duration: const Duration(milliseconds: 200), curve: Curves.easeOutCubic, builder: (_, t, child) => Opacity(opacity: t, child: Transform.translate(offset: Offset(0, 12 * (1 - t)), child: child)),
        child: Container(
          margin: const EdgeInsets.only(bottom: 16), constraints: BoxConstraints(maxHeight: min(320, MediaQuery.sizeOf(context).height * .46)),
          decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(24), boxShadow: const [BoxShadow(color: Color(0x33182046), blurRadius: 34, offset: Offset(0, 10))]),
          clipBehavior: Clip.antiAlias, child: SingleChildScrollView(padding: const EdgeInsets.all(10), child: panel),
        ),
      ),
      if (dock != null) TweenAnimationBuilder(key: ValueKey(mode), tween: Tween(begin: still ? 1.0 : 0.0, end: 1.0), duration: const Duration(milliseconds: 280), curve: Curves.easeOutCubic, builder: (_, t, child) => Opacity(opacity: t, child: Transform.translate(offset: Offset(0, 14 * (1 - t)), child: child)), child: dock),
    ]))));
  }
}

String _outName(Outlet o) => switch (o.kind) { 'ear' => 'Phone', 'speaker' => 'Speaker', 'wired' => 'Headphones', _ => o.name.isEmpty ? 'Bluetooth' : o.name };
String _outIcon(String kind) => switch (kind) { 'bluetooth' => 'bluetooth', 'wired' => 'wired', 'ear' => 'ear', _ => 'speaker' };
/// Awaz kahan se nikle. Sirf kaan aur speaker hon to aik dabane par badle, warna list.
List<Widget> _soundKey(Calls calls, ({List<Outlet> all, String now}) out, {required bool open, required VoidCallback onOpen}) {
  final now = out.all.where((o) => o.id == out.now).firstOrNull, speaker = out.all.where((o) => o.kind == 'speaker').firstOrNull;
  if (out.all.length < 2) return const [];
  if (out.all.length == 2 && speaker != null && out.all.any((o) => o.kind == 'ear')) return [_Key('speaker', 'Speaker', () => calls.sound.pick(now == speaker ? out.all.firstWhere((o) => o != speaker).id : speaker.id), on: now == speaker)];
  return [_Key(_outIcon(now?.kind ?? 'speaker'), 'Sound', onOpen, on: open)];
}
class _Outlets extends StatelessWidget {
  const _Outlets(this.out, this.onPick);
  final ({List<Outlet> all, String now}) out;
  final ValueChanged<String> onPick;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.fromLTRB(10, 4, 10, 2), child: Text('Hear the call on', style: type(context, 14, weight: FontWeight.w600, colour: p.soft))),
      for (final o in out.all) Press(label: _outName(o), chosen: o.id == out.now, by: .98, onTap: () { Buzz.selectionClick(); onPick(o.id); }, child: Padding(padding: const EdgeInsets.fromLTRB(10, 11, 10, 9), child: Row(children: [
        Ico(_outIcon(o.kind), size: 23, colour: p.ink), const SizedBox(width: 13),
        Expanded(child: Text(_outName(o), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: o.id == out.now ? FontWeight.w700 : FontWeight.w600))),
        if (o.id == out.now) Ico('one', size: 20, colour: p.ink, width: 2.6),
      ]))),
    ]);
  }
}

// ---------- do log ----------
class _TwoRoom extends StatefulWidget {
  const _TwoRoom(this.call, {required this.onChat, required this.onLater, required this.onReport});
  final Call call;
  final VoidCallback onChat, onLater, onReport;
  @override
  State<_TwoRoom> createState() => _TwoRoomState();
}
class _TwoRoomState extends State<_TwoRoom> {
  late final Store s = Home.of(context);
  late final Calls calls = s.calls;
  Recording? _rec; // nahi uthayi: yahin awaz ka paigham
  var _gears = false;
  bool get _noting => _rec?.on ?? false;
  @override
  void dispose() { _rec?.dispose(); super.dispose(); }
  void _recorded() { if (_rec?.wrong case final why?) calls.tell?.call(why); if (mounted) setState(() {}); }
  Future<void> _voice() async {
    final chat = s.chats[widget.call.chat];
    if (chat == null || _noting) return;
    calls.hold(true);
    final r = _rec ??= Recording(s, chat)..addListener(_recorded);
    await r.press();
    if (!mounted) return;
    r.release();
    if (!r.on) calls.hold(false);
  }
  Future<void> _voiceDone(bool send) async {
    final r = _rec!;
    if (send && r.seconds < .7) return;
    await r.finish(send);
    if (send) { calls.leave(); } else { calls.hold(false); }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: Listenable.merge([calls, s, calls.sound.outlets]), builder: (context, _) {
        final c = widget.call, sky = CallSky.of(context), chat = s.chats[c.chat], name = s.nameOf(c.who), first = _first(s, c.who), over = c.over, coming = c.coming, noting = _noting, on = !over && !coming, out = calls.sound.outlets.value;
        final scene = noting ? Scene.note : switch (c.stage) { Stage.over => c.since > 0 ? Scene.over : Scene.missed, Stage.incoming => Scene.incoming, Stage.again => Scene.weak, Stage.on || Stage.joining => Scene.talk, _ => Scene.calling };
        final open = over && chat != null && s.cannotWrite(chat) == null, style = type(context, 18, weight: FontWeight.w600, colour: sky.on);
        final Widget? dock = noting ? ListenableBuilder(key: const ValueKey('note'), listenable: _rec!, builder: (_, _) => _Dock(three: true, left: [_Key('bin', 'Discard', () => _voiceDone(false), red: true)], pent: _Key('send', 'Send', () => _voiceDone(true), pent: _go, wide: 92), right: [_Key(_rec!.paused ? 'mic' : 'pause', _rec!.paused ? 'Continue' : 'Pause', _rec!.pauseOrGo)]))
            : over ? (c.again && chat != null ? _Dock(three: true, left: [if (open) _Key('voice', 'Voice note', _voice)], pent: _Key('call', 'Call again', () { calls.leave(); calls.start(chat); }, pent: _go, wide: 92), right: [_Key('chats', 'Message', widget.onChat)]) : null)
            : coming ? _Dock(three: true, left: [_Key('clock', 'Later', widget.onLater)], pent: _Key('call', 'Answer', calls.answer, pent: _go, wide: 92, nudge: true), right: [_Key('hang', 'Decline', calls.hangUp, red: true)])
            : _Dock(
                left: [_Key(c.muted ? 'micOff' : 'mic', c.muted ? 'Unmute' : 'Mute', calls.toggleMute, on: c.muted), ..._soundKey(calls, out, open: _gears, onOpen: () => setState(() => _gears = !_gears))],
                pent: _Key('hang', 'End', calls.hangUp, pent: stopOf(Palette.of(context))),
                right: [_Key('chats', 'Chat', widget.onChat), _Key('smile', 'Smile', c.stage == Stage.on ? calls.laugh : null)],
              );
        return AnnotatedRegion<SystemUiOverlayStyle>(value: _bars(sky), child: _Ears(child: GestureDetector(
          behavior: HitTestBehavior.deferToChild, onTap: _gears ? () => setState(() => _gears = false) : null,
          child: CallStage(
            s: s, scene: scene, who: c.who, tint: chat == null ? hueOf(s, c.who) : s.tintOf(chat), mine: s.myTint, muted: c.muted && on, rough: c.weak != Weak.no && c.stage == Stage.on, laughs: calls.laughs, onAnswer: calls.answer,
            loud: () => _noting ? (0, _rec!.paused ? 0 : (_rec!.levels.lastOrNull ?? 0) * 1.6) : (calls.loud(c.who), calls.loud(s.username)),
            children: (context, fit) => [
              _Top(sky, icon: over ? 'close' : 'down', label: over ? 'Close' : 'Keep chatting during the call', onTap: () { if (_noting) unawaited(_rec!.finish(false)); calls.putDown(); }),
              _Who(sky, name, noting ? ListenableBuilder(listenable: _rec!, builder: (context, _) => Row(mainAxisSize: MainAxisSize.min, children: [
                Container(width: 15, height: 14.3, decoration: ShapeDecoration(shape: const PentagonBorder(), color: _rec!.paused ? sky.on.withValues(alpha: .5) : stopOf(Palette.of(context)))), const SizedBox(width: 8),
                Text('${_rec!.paused ? 'Paused, ' : ''}${spoken(_rec!.seconds)}', style: style.copyWith(fontFeatures: _figures)),
              ])) : _status(s, c, style), weak: noting ? null : _weakness(s, c), also: [
                if (noting) _note(context, sky, 'Voice note for $first') else if (c.tip.isNotEmpty) _note(context, sky, c.tip),
                if (over && c.broke && !noting) Padding(padding: const EdgeInsets.only(top: 9), child: Press(label: 'Report this', onTap: widget.onReport, child: Container(padding: const EdgeInsets.fromLTRB(17, 9, 17, 6), decoration: BoxDecoration(color: sky.on.withValues(alpha: .14), borderRadius: BorderRadius.circular(18)), child: Text('Report this', style: type(context, 15.5, weight: FontWeight.w700, colour: sky.on))))),
              ]),
              if (c.hushed && c.stage == Stage.on) Positioned(right: max(16, fit.ox + (18 - fit.gap / 2) * fit.s), top: fit.oy + 440 * fit.s, child: _Tag('$first is muted')),
              if (c.muted && on) Positioned(left: max(12, fit.ox + (28 - fit.gap / 2) * fit.s), top: fit.oy + 640 * fit.s, child: const _Tag('You are muted')),
              _Foot(mode: noting ? 'note' : over ? 'over' : coming ? 'in' : 'on', dock: dock, panel: _gears && on && out.all.length > 2 ? _Outlets(out, (id) { unawaited(calls.sound.pick(id)); setState(() => _gears = false); }) : null),
            ],
          ),
        )));
      });
}
int hueOf(Store s, String who) => s.people[who]?.look?.colour ?? hue(Store.directId(s.username, who));
SystemUiOverlayStyle _bars(CallSky k) => (k.top.computeLuminance() < .3 ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(statusBarColor: Colors.transparent, systemNavigationBarColor: Colors.transparent, systemNavigationBarContrastEnforced: false);

// ---------- group ----------
class _GroupRoom extends StatefulWidget {
  const _GroupRoom(this.call, {required this.onChat});
  final Call call;
  final VoidCallback onChat;
  @override
  State<_GroupRoom> createState() => _GroupRoomState();
}
class _GroupRoomState extends State<_GroupRoom> {
  late final Store s = Home.of(context);
  late final Calls calls = s.calls;
  String? _panel;
  void _show(String what) => setState(() => _panel = _panel == what ? null : what);
  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: Listenable.merge([calls, s, calls.sound.outlets]), builder: (context, _) {
        final c = widget.call, folk = c.folk ?? const <Mate>[], sky = CallSky.of(context), chat = s.chats[c.chat], over = c.over, coming = c.coming, on = !over && !coming, out = calls.sound.outlets.value, panel = on ? _panel : null;
        final Widget? dock = over ? null
            : coming ? _Dock(three: true, left: [_Key('chats', 'Chat', widget.onChat)], pent: _Key('call', 'Join', calls.answer, pent: _go, wide: 92, nudge: true), right: [_Key('hang', 'Decline', calls.hangUp, red: true)])
            : _Dock(
                left: [_Key(c.muted ? 'micOff' : 'mic', c.muted ? 'Unmute' : 'Mute', calls.toggleMute, on: c.muted), ..._soundKey(calls, out, open: panel == 'gears', onOpen: () => _show('gears'))],
                pent: _Key('hang', 'Leave', calls.hangUp, pent: stopOf(Palette.of(context))),
                right: [_Key('chats', 'Chat', widget.onChat), _Key('smile', 'Smile', folk.any(_talks) ? calls.laugh : null)],
              );
        return AnnotatedRegion<SystemUiOverlayStyle>(value: _bars(sky), child: _Ears(child: GestureDetector(
          behavior: HitTestBehavior.deferToChild, onTap: panel != null ? () => setState(() => _panel = null) : null,
          child: CircleStage(s: s, folk: folk, here: c.stage == Stage.on, muted: c.muted && on, over: over, loud: calls.loud, laughs: calls.laughs, children: (context, sky) => [
            _Top(sky, icon: over ? 'close' : 'down', label: over ? 'Close' : 'Keep chatting during the call', onTap: calls.putDown, end: c.stage != Stage.on ? null : Press(label: 'Ring someone', chosen: panel == 'ask', by: .86, onTap: () { Buzz.selectionClick(); _show('ask'); }, child: Center(child: Ico('add', size: 25, colour: sky.on)))),
            _Who(sky, chat == null ? 'Group' : s.titleOf(chat), _status(s, c, type(context, 18, weight: FontWeight.w600, colour: sky.on)), weak: _weakness(s, c), also: [if (c.tip.isNotEmpty) _note(context, sky, c.tip)]),
            _Foot(mode: over ? 'over' : coming ? 'in' : 'on', dock: dock, panel: panel == 'gears' && out.all.length > 2 ? _Outlets(out, (id) { unawaited(calls.sound.pick(id)); setState(() => _panel = null); }) : panel == 'ask' && chat != null ? _Ask(chat, folk) : null),
          ]),
        )));
      });
}

/// Group ke jo log abhi call mein nahi: aik dabane se ghanti.
class _Ask extends StatelessWidget {
  const _Ask(this.chat, this.folk);
  final Chat chat;
  final List<Mate> folk;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), ringing = {for (final m in folk) if (m.stage == MateStage.ringing) m.who}, here = {for (final m in folk) if (m.stage != MateStage.ringing) m.who}, full = here.length + 1 >= roomMost;
    bool awake(String u) => s.people[u]?.online == true;
    final rest = [for (final u in chat.members.keys) if (u != s.username && !here.contains(u)) u]..sort((a, b) => awake(a) == awake(b) ? s.nameOf(a).toLowerCase().compareTo(s.nameOf(b).toLowerCase()) : awake(a) ? -1 : 1);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.fromLTRB(10, 4, 10, 6), child: Text(rest.isEmpty ? 'Everyone in this group is here' : full ? 'This call is full. Up to $roomMost people can talk at once.' : 'Not in the call yet', style: type(context, 15, weight: FontWeight.w600, colour: p.soft))),
      if (!full) for (final u in rest) Padding(padding: const EdgeInsets.fromLTRB(10, 4, 6, 4), child: Row(children: [
        Face.person(s, u, size: 40), const SizedBox(width: 11),
        Expanded(child: Text(s.nameOf(u), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w600))), const SizedBox(width: 8),
        if (ringing.contains(u)) Padding(padding: const EdgeInsets.fromLTRB(0, 9, 10, 6), child: Row(children: [Text('Ringing', style: type(context, 15, weight: FontWeight.w600, colour: p.soft)), const SizedBox(width: 5), Dots(colour: p.soft, size: 5)]))
        else CallPill('Ring', label: 'Ring ${s.nameOf(u)}', onTap: () => unawaited(s.calls.ringMate(u))),
      ])),
    ]);
  }
}

/// Chhota button: Ring, Join, Later, Call. now: hara.
class CallPill extends StatelessWidget {
  const CallPill(this.text, {super.key, required this.onTap, this.label, this.now = false});
  final String text;
  final String? label;
  final bool now;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Press(label: label ?? text, onTap: () { Buzz.lightImpact(); onTap(); }, child: Container(padding: const EdgeInsets.fromLTRB(15, 10, 15, 7), decoration: BoxDecoration(color: now ? _go : p.field, borderRadius: BorderRadius.circular(20)), child: Text(text, maxLines: 1, style: type(context, 16, weight: FontWeight.w700, height: 1.3, colour: now ? Colors.white : p.ink))));
  }
}

/// Group ki call mein jo log hain, aik doosre par chadhe hue.
class Pile extends StatelessWidget {
  const Pile(this.room, {super.key, this.size = 36, this.most = 4});
  final Room room;
  final double size;
  final int most;
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), some = room.folk.take(most).toList(), step = size - 9;
    return ExcludeSemantics(child: Row(mainAxisSize: MainAxisSize.min, children: [
      SizedBox(width: some.isEmpty ? 0 : step * (some.length - 1) + size, height: size * .951, child: Stack(children: [for (final (i, f) in some.indexed) Positioned(left: step * i, child: Face.person(s, f.u, size: size, awake: true))])),
      if (room.folk.length > most) Padding(padding: const EdgeInsets.only(left: 5), child: Text('+${room.folk.length - most}', style: type(context, 15, weight: FontWeight.w700))),
    ]));
  }
}
String roomNames(Store s, Room r) => someNames([if (r.folk.any((f) => f.u == s.username)) 'You', for (final f in r.folk) if (f.u != s.username) _first(s, f.u)]);

// ---------- chhoti patti, aur taala ----------
class _Dot extends StatelessWidget {
  const _Dot(this.icon, this.label, this.onTap, {this.back, this.on = false});
  final String icon, label;
  final VoidCallback onTap;
  final Color? back;
  final bool on;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Press(label: label, chosen: back == null ? on : null, by: .9, onTap: () { Buzz.lightImpact(); onTap(); }, child: SizedBox(width: 44, height: 46, child: Center(child: Container(width: 38, height: 38, alignment: Alignment.center, decoration: BoxDecoration(shape: BoxShape.circle, color: back ?? (on ? p.ink : p.ink.withValues(alpha: .11))), child: Ico(icon, size: 19, colour: back != null ? Colors.white : on ? p.sheet : p.ink, lit: back != null ? Colors.white : null)))));
  }
}

class _CallBar extends StatelessWidget {
  const _CallBar(this.c, {required this.live});
  final Call c;
  final bool live; // ja rahi ho to button nahi dabte
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), calls = s.calls;
    return ListenableBuilder(listenable: s, builder: (context, _) {
      final chat = s.chats[c.chat], name = c.isGroup ? (chat == null ? 'Group' : s.titleOf(chat)) : s.nameOf(c.who), weak = _weakness(s, c), tint = chat == null ? hueOf(s, c.who) : s.tintOf(chat);
      final waits = c.stage == Stage.calling || c.stage == Stage.ringing;
      return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: IgnorePointer(ignoring: !live, child: Material(color: Color.lerp(p.sheet, Palette.friends[tint], .44), child: Padding(padding: EdgeInsets.fromLTRB(12, MediaQuery.paddingOf(context).top, 8, 0), child: MediaQuery.withClampedTextScaling(maxScaleFactor: 1.2, child: Row(children: [
        Expanded(child: Press(label: 'Open the call with $name', by: .985, onTap: () => calls.shrink(false), child: SizedBox(height: _barHigh, child: Row(children: [
          Face.person(s, s.username, size: 32),
          Opacity(opacity: c.muted ? .45 : 1, child: SizedBox(width: 54, child: OverflowBox(maxWidth: 64, child: _Ears(child: Strand(colour: p.ink, loud: () => c.isGroup ? ([for (final m in c.folk!) calls.loud(m.who)].fold(0.0, max), calls.loud(s.username)) : (calls.loud(c.who), calls.loud(s.username))))))),
          if (c.isGroup && chat != null) Face.chat(s, chat, size: 32) else Face.person(s, c.who, size: 32, awake: !waits),
          const SizedBox(width: 9),
          Flexible(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16, weight: FontWeight.w700))),
          if (weak != null) Padding(padding: const EdgeInsets.only(left: 6, bottom: 3), child: Ico('weak', size: 19, colour: stopOf(p))),
          const SizedBox(width: 9),
          Flexible(flex: 0, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 128), child: _status(s, c, type(context, 16, weight: FontWeight.w600, colour: p.ink.withValues(alpha: .8)), short: true))),
          const SizedBox(width: 6),
        ])))),
        if (c.coming) _Dot('call', 'Answer', () { calls.shrink(false); unawaited(calls.answer()); }, back: _go) else if (!c.over) _Dot(c.muted ? 'micOff' : 'mic', c.muted ? 'Unmute' : 'Mute', calls.toggleMute, on: c.muted),
        if (!c.over) _Dot('hang', c.coming ? 'Decline' : 'End call', calls.hangUp, back: stopOf(p)),
      ]))))));
    });
  }
}

/// App par taala ho: kaun hai yeh nahi batate, magar call rokna mumkin hai.
class CallAtLock extends StatelessWidget {
  const CallAtLock(this.s, {super.key});
  final Store s;
  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: s.calls, builder: (context, _) {
        final c = s.calls.now, p = Palette.of(context);
        if (c == null || c.over) return const SizedBox.shrink();
        final style = type(context, 16, weight: FontWeight.w600);
        return Center(heightFactor: 1, child: Material(type: MaterialType.transparency, child: Container(
          padding: const EdgeInsets.fromLTRB(16, 5, 5, 5), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(28), boxShadow: const [BoxShadow(color: Color(0x24182046), blurRadius: 26, offset: Offset(0, 8))]),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Ico('call', size: 19, colour: p.ink), const SizedBox(width: 10),
            Flexible(child: Padding(padding: const EdgeInsets.only(top: 3), child: c.coming ? Text('Unlock to answer the call', maxLines: 1, overflow: TextOverflow.ellipsis, style: style) : c.since > 0 ? _Clock(c.since, before: 'On a call, ', style: style) : Text('On a call', style: style))),
            const SizedBox(width: 8), _Dot('hang', c.coming ? 'Decline' : 'End call', s.calls.hangUp, back: stopOf(p)),
          ]),
        )));
      });
}

// ---------- "abhi nahi" ----------
typedef Quick = ({String name, String note, int at, String words});
/// Teen waqt, abhi ke hisaab se: guzra hua waqt kabhi nahi, aur do aik jaise bhi nahi. (web: lib/quick.ts)
List<Quick> quickTimes([DateTime? from]) {
  final now = from ?? DateTime.now(), h = now.hour + now.minute / 60;
  int day(int add, int hour) => DateTime(now.year, now.month, now.day + add, hour).millisecondsSinceEpoch;
  Quick make(String name, int at, [String? words]) => (name: name, note: clock(at), at: at, words: words ?? '${name.toLowerCase()} at ${clock(at)}');
  final tomorrow = make('Tomorrow', day(1, 9));
  if (h < 8) return [make('This morning', day(0, 9)), make('Tonight', day(0, 21)), tomorrow];
  const five = 300000;
  final first = h < 20.5 ? make('Tonight', day(0, 21)) : make('In an hour', ((now.millisecondsSinceEpoch + 3600000) / five).ceil() * five, 'in an hour');
  final today = now.weekday % 7; // 0: itwar
  if (today == 0) return [first, tomorrow, make('Tomorrow night', day(1, 21))];
  final monday = today == 1 ? 'Next Monday' : 'Monday', at = day(8 - today, 9);
  return [first, tomorrow, make(monday, at, '${today == 1 ? 'next Monday' : monday} at ${clock(at)}')];
}

/// Dost ko aik line jati hai ke kab wapas call karoge.
Future<void> callLater(BuildContext context, Chat chat) => menuSheet<void>(context, (_) => _Later(chat));
class _Later extends StatefulWidget {
  const _Later(this.chat);
  final Chat chat;
  @override
  State<_Later> createState() => _LaterState();
}
class _LaterState extends State<_Later> {
  late final _times = () { final at = Store.now() + 1800000; return [(name: 'In 30 minutes', note: clock(at), at: at, words: 'in 30 minutes'), ...quickTimes()]; }();
  var _pick = 0;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), who = s.peerOf(widget.chat), name = _first(s, who), said = 'I will call you back ${_times[_pick].words}';
    Widget chip(int i) { final t = _times[i], on = i == _pick; return Expanded(child: Press(label: '${t.name}, ${t.note}', chosen: on, by: .96, onTap: () { Buzz.selectionClick(); setState(() => _pick = i); }, child: AnimatedContainer(
      duration: const Duration(milliseconds: 150), padding: const EdgeInsets.fromLTRB(15, 11, 12, 8), decoration: BoxDecoration(color: on ? p.lamp : p.field, borderRadius: BorderRadius.circular(19)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(t.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w600, height: 1.25, colour: on ? p.onLamp : p.ink)), Text(t.note, style: type(context, 14.5, height: 1.25, colour: on ? p.onLamp : p.soft))]),
    ))); }
    return Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 4), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 14), child: Semantics(header: true, child: Text('Call $name later', style: type(context, 23, weight: FontWeight.w700)))),
      for (var i = 0; i < _times.length; i += 2) Padding(padding: const EdgeInsets.only(bottom: 8), child: Row(children: [chip(i), const SizedBox(width: 8), if (i + 1 < _times.length) chip(i + 1) else const Spacer()])),
      Align(alignment: Alignment.centerRight, child: Container(margin: const EdgeInsets.fromLTRB(4, 8, 4, 16), padding: const EdgeInsets.fromLTRB(16, 10, 16, 7), decoration: BoxDecoration(color: p.field, borderRadius: const BorderRadius.only(topLeft: Radius.circular(19), topRight: Radius.circular(19), bottomLeft: Radius.circular(19), bottomRight: Radius.circular(6))), child: Text(said, style: type(context, 16.5, height: 1.35)))),
      Big('Tell $name', onTap: () { s.sendText(widget.chat, said); Navigator.pop(context); say(context, '$name will see your message.'); }),
      Padding(padding: const EdgeInsets.only(top: 10), child: Text('This goes to your chat as a normal message.', textAlign: TextAlign.center, style: type(context, 15, colour: p.soft))),
    ]));
  }
}
