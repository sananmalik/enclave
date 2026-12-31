// Hindson ka takhta, aur PIN lagane, badalne aur hatane ke qadam. (web: Lock.tsx PinPad, PinSteps)
import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/character.dart' show PentagonBorder;
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/lock.dart';
import 'lock.dart' show Finger;

String waitText(int ms) { final s = (ms / 1000).ceil(); return 'Too many wrong tries. Wait ${s < 60 ? '$s s' : '${s ~/ 60}:${'${s % 60}'.padLeft(2, '0')}'}.'; }

/// Jab tak intezar chal raha ho, har second dobara banta hai.
mixin Waits<T extends StatefulWidget> on State<T> {
  Timer? _again;
  int get waiting {
    final left = AppLock.it.waiting;
    _again?.cancel();
    if (left > 0) _again = Timer(Duration(milliseconds: min(left, 500)), () { if (mounted) setState(() {}); });
    return left;
  }
  @override
  void dispose() { _again?.cancel(); super.dispose(); }
}

/// length: itne poore hote hi khud bhej do; na ho to button (send) se. onPin false de to ghalat: khane hil kar khaali.
class PinPad extends StatefulWidget {
  const PinPad({super.key, this.length, this.send, this.off = false, this.onType, this.onDigit, required this.onPin, this.onFinger, this.big = false, this.fill, this.tap});
  final int? length;
  final String? send;
  final bool off, big;
  final VoidCallback? onType, onDigit, onFinger;
  final Future<bool> Function(String pin) onPin;
  final Color? fill, tap;
  @override
  State<PinPad> createState() => _PinPadState();
}

enum _How { typing, busy, bad }

class _PinPadState extends State<PinPad> with TickerProviderStateMixin {
  var _pin = '', _how = _How.typing;
  late final _no = AnimationController(vsync: this, duration: const Duration(milliseconds: 420)), _wave = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));
  Timer? _slow;
  bool get _free => !widget.off && _how == _How.typing;
  int get _least => widget.length ?? AppLock.shortest;
  @override
  void dispose() { _slow?.cancel(); _no.dispose(); _wave.dispose(); super.dispose(); }

  Future<void> _check() async {
    setState(() => _how = _How.busy);
    // Kamzor phone par hisaab lamba ho to dane lehar mein.
    _slow = Timer(const Duration(milliseconds: 300), () { if (mounted && !calm(context)) _wave.repeat(); });
    final right = await widget.onPin(_pin);
    _slow?.cancel();
    if (!mounted) return;
    _wave..stop()..value = 0;
    if (right) return;
    Buzz.heavyImpact();
    setState(() => _how = _How.bad);
    await _no.forward(from: 0).orCancel.catchError((_) {});
    if (mounted) setState(() { _pin = ''; _how = _How.typing; });
  }
  void _digit(String d) {
    if (!_free || _pin.length >= (widget.length ?? AppLock.longest)) return;
    if (_pin.isEmpty) widget.onType?.call(); // naya PIN shuru: purani ghalti ka paigham hatao
    Buzz.selectionClick();
    setState(() => _pin += d);
    widget.onDigit?.call();
    if (_pin.length == widget.length) unawaited(_check());
  }
  void _erase() { if (!_free || _pin.isEmpty) return; Buzz.selectionClick(); setState(() => _pin = _pin.substring(0, _pin.length - 1)); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), high = MediaQuery.sizeOf(context).height, side = widget.big ? (high * .096).clamp(50.0, 78.0) : (high * .084).clamp(48.0, 68.0);
    final bad = _how == _How.bad, ink = bad ? p.wrong : widget.fill ?? p.accent, tap = widget.tap ?? p.button.withValues(alpha: .2), still = calm(context);
    Widget key(String label, Widget child, VoidCallback act, {bool now = true}) => _Key(label: label, side: side, tap: tap, act: act, now: now, child: child);
    Widget num(String d) => key(d, Text(d, textScaler: TextScaler.noScaling, style: type(context, (high * .043).clamp(27.0, 35.0), height: 1).copyWith(fontFeatures: const [FontFeature.tabularFigures()])), () => _digit(d));
    final gap = (high * .008).clamp(2.0, 8.0);
    return Column(mainAxisSize: MainAxisSize.min, children: [
      Semantics(liveRegion: true, label: _pin.isEmpty ? 'PIN' : '${_pin.length} ${_pin.length == 1 ? 'digit' : 'digits'} entered', child: AnimatedBuilder(animation: Listenable.merge([_no, _wave]), builder: (context, _) => Transform.translate(
        offset: Offset(still ? 0 : sin(_no.value * pi * 4) * 9 * (1 - _no.value * .4) * (_no.isAnimating ? 1 : 0), 0),
        child: Row(mainAxisSize: MainAxisSize.min, children: [for (var i = 0; i < max(_least, _pin.length); i++) Transform.translate(
          offset: Offset(0, _wave.isAnimating ? -6 * max(0, sin((_wave.value * 2 - (i % 2) * .28) * pi)) * (_wave.value < .6 ? 1 : 0) : 0),
          child: Padding(padding: const EdgeInsets.symmetric(horizontal: 8.5), child: SizedBox(width: 16, height: 15.2, child: Stack(fit: StackFit.expand, children: [
            Transform.scale(scale: .7, child: DecoratedBox(decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.soft.withValues(alpha: .34)))),
            AnimatedScale(scale: i < _pin.length ? 1.12 : 0, duration: Duration(milliseconds: still ? 0 : i < _pin.length ? 300 : 200), curve: i < _pin.length ? Curves.easeOutBack : Curves.easeOut, child: DecoratedBox(decoration: ShapeDecoration(shape: const PentagonBorder(), color: ink))),
          ]))),
        )]),
      ))),
      SizedBox(height: (high * (widget.big ? .034 : .024)).clamp(10.0, widget.big ? 32.0 : 22.0)),
      AnimatedOpacity(opacity: widget.off ? .35 : 1, duration: const Duration(milliseconds: 200), child: Column(mainAxisSize: MainAxisSize.min, children: [
        for (final row in const [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']]) Padding(padding: EdgeInsets.only(bottom: gap), child: Row(children: [for (final d in row) Expanded(child: Center(child: num(d)))])),
        Row(children: [
          Expanded(child: Center(child: widget.onFinger == null ? SizedBox(width: side) : key('Unlock with your fingerprint', Ico('finger', size: 36, colour: p.ink), widget.onFinger!, now: false))),
          Expanded(child: Center(child: num('0'))),
          Expanded(child: Center(child: AnimatedOpacity(opacity: _pin.isEmpty ? 0 : 1, duration: const Duration(milliseconds: 200), child: key('Delete', Ico('erase', size: 28, colour: p.ink), _erase)))),
        ]),
      ])),
      if (widget.send != null) Padding(padding: const EdgeInsets.only(top: 16), child: Opacity(opacity: _pin.length < _least || widget.off ? .45 : 1, child: Big(widget.send!, busy: _how == _How.busy, onTap: _free && _pin.length >= _least ? _check : null))),
    ]);
  }
}

/// Ungli lagte hi, uthne ka intezar nahi: do angoothon se tez likhne par bhi koi hindsa na chhoote.
class _Key extends StatefulWidget {
  const _Key({required this.label, required this.side, required this.tap, required this.act, required this.child, required this.now});
  final String label;
  final double side;
  final Color tap;
  final VoidCallback act;
  final Widget child;
  final bool now;
  @override
  State<_Key> createState() => _KeyState();
}

class _KeyState extends State<_Key> {
  var _down = false;
  void _set(bool v) { if (mounted && _down != v) setState(() => _down = v); }
  @override
  Widget build(BuildContext context) => Semantics(button: true, label: widget.label, excludeSemantics: true, onTap: widget.act, child: Listener(
        behavior: HitTestBehavior.opaque,
        onPointerDown: (_) { _set(true); if (widget.now) widget.act(); }, onPointerUp: (_) { _set(false); if (!widget.now) widget.act(); }, onPointerCancel: (_) => _set(false),
        child: SizedBox.square(dimension: widget.side, child: Stack(alignment: Alignment.center, children: [
          AnimatedOpacity(opacity: _down ? 1 : 0, duration: Duration(milliseconds: _down ? 40 : 340), child: AnimatedScale(scale: _down ? 1 : .8, duration: Duration(milliseconds: _down ? 40 : 340), curve: Curves.easeOut, child: DecoratedBox(decoration: BoxDecoration(color: widget.tap, shape: BoxShape.circle), child: SizedBox.square(dimension: widget.side)))),
          Padding(padding: const EdgeInsets.only(top: 5), child: widget.child),
        ])),
      ));
}

// ---------- lagana, badalna, hatana ----------
enum PinJob { on, off, change }
Future<void> showPin(BuildContext context, PinJob job) => showModalBottomSheet<void>(
      context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))), builder: (_) => _Steps(job));

enum _Step { old, fresh, again, finger }

class _Steps extends StatefulWidget {
  const _Steps(this.job);
  final PinJob job;
  @override
  State<_Steps> createState() => _StepsState();
}

class _StepsState extends State<_Steps> with Waits {
  final _lock = AppLock.it;
  late var _step = widget.job == PinJob.on ? _Step.fresh : _Step.old;
  var _first = '', _bad = '', _busy = false, _can = false;
  @override
  void initState() { super.initState(); Finger.can().then((v) => _can = v); }
  bool _next(_Step to) { setState(() { _bad = ''; _step = to; }); return true; }
  void _done(String words) { final at = Navigator.of(context); at.pop(); say(at.context, words); }

  Future<bool> _take(String pin) async {
    switch (_step) {
      case _Step.fresh: _first = pin; return _next(_Step.again);
      case _Step.again:
        if (pin != _first) { setState(() => _bad = 'The PINs do not match. Try again.'); return false; }
        await _lock.set(pin);
        if (!mounted) return true;
        Buzz.mediumImpact();
        if (widget.job == PinJob.on && _can && !_lock.finger) return _next(_Step.finger);
        _done(widget.job == PinJob.change ? 'Your PIN is changed.' : 'App lock is on.');
        return true;
      default:
        if (!await _lock.check(pin)) { await _lock.wrong(); if (mounted) setState(() => _bad = 'That PIN is not correct.'); return false; }
        await _lock.right();
        if (!mounted) return true;
        if (widget.job == PinJob.change) return _next(_Step.fresh);
        await _lock.remove();
        if (mounted) _done('App lock is off.');
        return true;
    }
  }
  Future<void> _finger() async {
    setState(() => _busy = true);
    final ok = await Finger.ask('Turn on fingerprint', only: true) == true;
    if (ok) await _lock.setFinger(true);
    if (!mounted) return;
    setState(() => _busy = false);
    if (!ok) { setState(() => _bad = 'That did not work. Try again, or turn it on later in Settings, Security.'); return; }
    Buzz.mediumImpact();
    _done('You can now unlock with your fingerprint.');
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), left = _step == _Step.old ? waiting : 0, wrong = _bad.isNotEmpty || left > 0;
    Widget note(String text) => Padding(padding: const EdgeInsets.only(top: 4), child: ConstrainedBox(constraints: const BoxConstraints(minHeight: 46, maxWidth: 340), child: Semantics(liveRegion: wrong, child: Text(left > 0 ? waitText(left) : wrong ? _bad : text, textAlign: TextAlign.center, style: type(context, 16.5, height: 1.35, weight: wrong ? FontWeight.w600 : FontWeight.w500, colour: wrong ? p.wrong : p.soft)))));
    final title = switch (_step) { _Step.old => widget.job == PinJob.off ? 'Turn off app lock' : 'Change PIN', _Step.fresh => widget.job == PinJob.change ? 'Choose a new PIN' : 'Choose a PIN', _Step.again => 'Enter it again', _Step.finger => 'App lock is on' };
    final body = _step == _Step.finger
        ? Column(key: const ValueKey('finger'), mainAxisSize: MainAxisSize.min, children: [
            SizedBox(width: 130, height: 118, child: Stack(clipBehavior: Clip.none, children: [
              Positioned(left: 0, top: 6, child: Pop(child: Alive.of(s, s.username, size: 112, glad: true))),
              Positioned(right: 0, bottom: -2, child: Pop(child: Container(width: 50, height: 50, alignment: Alignment.center, decoration: BoxDecoration(color: p.lamp, borderRadius: BorderRadius.circular(18), border: Border.all(color: p.sheet, width: 4, strokeAlign: BorderSide.strokeAlignOutside)), child: Ico('finger', size: 30, colour: p.onLamp)))),
            ])),
            const SizedBox(height: 12), Text(title, style: type(context, 24, weight: FontWeight.w800)), note('Use your fingerprint to open Enclave faster? Your PIN keeps working too.'), const SizedBox(height: 10),
            Big(_busy ? 'Waiting for your phone' : 'Turn on fingerprint', busy: _busy, onTap: _finger), const SizedBox(height: 10),
            Big('Not now', quiet: true, onTap: _busy ? null : () => _done('App lock is on.')),
          ])
        : Column(key: ValueKey(_step), mainAxisSize: MainAxisSize.min, children: [
            Text(title, textAlign: TextAlign.center, style: type(context, 24, weight: FontWeight.w800)),
            note(switch (_step) { _Step.old => 'Enter your current PIN.', _Step.fresh => widget.job == PinJob.change ? '4 to 8 digits.' : '4 to 8 digits, kept on this phone only. If you forget it, log out and log in again.', _ => 'So we know there is no typing mistake.' }),
            const SizedBox(height: 10),
            ConstrainedBox(constraints: const BoxConstraints(maxWidth: 300), child: PinPad(
              off: left > 0, onType: () { if (_bad.isNotEmpty) setState(() => _bad = ''); }, onPin: _take,
              length: _step == _Step.again ? _first.length : _step == _Step.old ? _lock.length : null,
              send: switch (_step) { _Step.fresh => 'Next', _Step.again => widget.job == PinJob.on ? 'Turn on' : 'Change PIN', _ => widget.job == PinJob.off ? null : 'Continue' },
            )),
            const SizedBox(height: 6),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [for (final (label, act) in [if (_step == _Step.again) ('Start over', () { _next(_Step.fresh); }), ('Cancel', () => Navigator.pop(context))]) Press(label: label, onTap: act, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10), child: Text(label, style: type(context, 16.5, weight: FontWeight.w600, colour: p.soft))))]),
          ]);
    return SafeArea(top: false, child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(24, 0, 24, 10), child: SizedBox(width: double.infinity, child: AnimatedSwitcher(
      duration: Duration(milliseconds: calm(context) ? 0 : 240), switchInCurve: Curves.easeOutCubic, switchOutCurve: const Threshold(1),
      transitionBuilder: (child, t) => FadeTransition(opacity: t, child: SlideTransition(position: Tween(begin: const Offset(.08, 0), end: Offset.zero).animate(t), child: child)),
      layoutBuilder: (now, _) => now ?? const SizedBox(), child: body))));
  }
}
