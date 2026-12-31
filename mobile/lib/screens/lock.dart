// App lock: khulte hi, aur itni der bahar rehne par jitni Settings mein chuni ho. Aap ka kirdaar so jata hai aur us ke gird halke ghere saans lete hain;
// hindsa likho to hilta hai, khule to jaagta hai aur ghere batti ban jate hain. (web: Lock.tsx LockScreen)
import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:local_auth/local_auth.dart';
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/character.dart';
import '../look/logo.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../native/phone.dart';
import '../state/lock.dart';
import '../state/store.dart';
import 'call.dart' show CallAtLock;
import 'pin.dart';

abstract final class Finger {
  @visibleForTesting static LocalAuthentication auth = LocalAuthentication();
  static Future<bool> there() => auth.isDeviceSupported().catchError((_) => false);
  /// Ungli ya chehra asal mein laga hua ho, sirf sensor hona kafi nahi.
  static Future<bool> can() async { try { return (await auth.getAvailableBiometrics()).isNotEmpty; } catch (_) { return false; } }
  /// only: sirf ungli. Phone ka apna PIN Enclave ko nahi kholta: woh ghar mein doosron ko bhi pata hota hai.
  /// null: is phone par lock hi nahi laga hua, ya sawal dikh na saka.
  static Future<bool?> ask(String why, {bool only = false}) async {
    try { return await auth.authenticate(localizedReason: why, biometricOnly: only, persistAcrossBackgrounding: true); }
    on LocalAuthException catch (e) { return e.code == LocalAuthExceptionCode.userCanceled || e.code == LocalAuthExceptionCode.temporaryLockout ? false : null; }
    catch (_) { return null; }
  }
}

class LockGuard extends StatefulWidget {
  const LockGuard({super.key, required this.store, required this.child});
  final Store store;
  final Widget child;
  static final _hand = ValueNotifier(0);
  static void now() => _hand.value++;
  /// Taala laga hua hai: neeche ki app nazar nahi aati.
  static var shut = false;
  @override
  State<LockGuard> createState() => _LockGuardState();
}

class _LockGuardState extends State<LockGuard> with SingleTickerProviderStateMixin {
  final _lock = AppLock.it;
  bool? _shut; // null: abhi pata nahi, tab tak kuch na dikhao
  int? _left;
  var _asking = false, _byHand = false, _times = 0;
  late final AppLifecycleListener _life;
  /// 0 band, 1 parda uth gaya.
  late final _out = AnimationController(vsync: this, duration: const Duration(milliseconds: 420), value: 1);
  final _bad = ValueNotifier('');
  @override
  void initState() {
    super.initState();
    _life = AppLifecycleListener(onPause: () { if (!_asking) { _left ??= Store.now(); if (_lock.after == 0) _close(); } }, onResume: () {
      final left = _left;
      _left = null;
      if (_shut == true) { if (!_byHand) unawaited(_scan()); return; }
      if (left != null && Store.now() - left >= _lock.after) { _close(); if (_shut == true) unawaited(_scan()); }
    });
    LockGuard._hand.addListener(_now);
    widget.store.addListener(_gone);
    _lock.addListener(_again);
    unawaited(_first());
  }
  void _again() { if (mounted) setState(() {}); }
  void _now() { _close(); _byHand = true; } // khud band ki: ungli ka sawal nahi, woh to ja raha hai
  void _close() {
    if (!_lock.on || widget.store.phase != Phase.inside || _shut == true || !mounted) return;
    FocusManager.instance.primaryFocus?.unfocus();
    _byHand = false; _bad.value = '';
    _out.value = 0;
    setState(() { _shut = true; _times++; });
  }
  Future<void> _first() async {
    try { await _lock.load(widget.store.vault); } catch (_) { /* tijori na khule to login bhi nahi khulega */ }
    if (_lock.on) unawaited(Phone.cover(true));
    if (!mounted) return;
    setState(() { _shut = _lock.on; if (_lock.on) _out.value = 0; });
    if (_lock.on) { await WidgetsBinding.instance.endOfFrame; unawaited(_scan()); }
  }
  // Login hi nahi to chhupane ko kuch nahi.
  void _gone() { if (widget.store.phase == Phase.out && (_shut == true || _lock.on)) { _out.value = 1; setState(() => _shut = false); unawaited(_lock.remove()); } }
  @override
  void dispose() { AppLock.it.shut = LockGuard.shut = false; _life.dispose(); LockGuard._hand.removeListener(_now); widget.store.removeListener(_gone); _lock.removeListener(_again); _out.dispose(); _bad.dispose(); super.dispose(); }

  void _open() {
    if (_shut != true || !mounted) return;
    Buzz.mediumImpact();
    unawaited(_lock.right());
    setState(() => _shut = false);
    AppLock.it.shut = false;
    widget.store.notices.picked(); // notification par "Answer" dabaya tha
    if (calm(context)) { _out.value = 1; } else { _out.forward(from: 0); }
  }

  Future<void> _scan({bool byHand = false}) async {
    if (_asking || _shut != true || !(_lock.finger || _lock.old)) return;
    _asking = true;
    final ok = await Finger.ask('Open your chats', only: !_lock.old);
    _asking = false;
    _left = null;
    if (!mounted || _shut != true) return;
    if (ok == true) return _open();
    // Purana taala (bina PIN): phone ka apna lock hata diya gaya ho to poochhne ko kuch nahi, tab log out hi mehfooz rasta hai.
    if (_lock.old && ok == null && !await Finger.there()) return widget.store.signOut(why: 'This phone no longer has a screen lock, so Enclave logged you out.');
    if (byHand && mounted) _bad.value = 'That did not work. Try again${_lock.old ? '.' : ', or use your PIN.'}';
  }

  @override
  Widget build(BuildContext context) {
    final shut = AppLock.it.shut = LockGuard.shut = _shut != false;
    return Stack(textDirection: TextDirection.ltr, fit: StackFit.passthrough, children: [
      TickerMode(enabled: !shut, child: ExcludeSemantics(excluding: shut, child: ExcludeFocus(excluding: shut, child: Offstage(offstage: shut, child: widget.child)))),
      if (_shut == null) const Positioned.fill(child: ColoredBox(color: Palette.blue)) else Positioned.fill(child: AnimatedBuilder(
        animation: _out, builder: (context, child) => _out.value == 1 && !shut ? const SizedBox() : IgnorePointer(ignoring: !shut, child: Opacity(opacity: 1 - const Interval(.45, 1, curve: Curves.easeOut).transform(_out.value), child: child)),
        child: _LockScreen(key: ValueKey(_times), store: widget.store, bad: _bad, opening: _out, shut: shut, onRight: _open, onFinger: () => _scan(byHand: true)),
      )),
      if (_shut == true) Positioned(left: 14, right: 14, top: max(14, MediaQuery.paddingOf(context).top + 4), child: CallAtLock(widget.store)),
    ]);
  }
}

class _LockScreen extends StatefulWidget {
  const _LockScreen({super.key, required this.store, required this.bad, required this.opening, required this.shut, required this.onRight, required this.onFinger});
  final Store store;
  final ValueNotifier<String> bad;
  final Animation<double> opening;
  final bool shut;
  final VoidCallback onRight, onFinger;
  @override
  State<_LockScreen> createState() => _LockScreenState();
}

class _LockScreenState extends State<_LockScreen> with TickerProviderStateMixin, Waits {
  final _lock = AppLock.it;
  late final _breath = AnimationController(vsync: this, duration: const Duration(milliseconds: 4200)), _stir = AnimationController(vsync: this, duration: const Duration(milliseconds: 320)), _no = AnimationController(vsync: this, duration: const Duration(milliseconds: 420));
  var _sad = false, _forgot = false, _leaving = false;
  Timer? _calmer;
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _breath.stop(); } else if (!_breath.isAnimating) { _breath.repeat(); } }
  @override
  void dispose() { _calmer?.cancel(); _breath.dispose(); _stir.dispose(); _no.dispose(); super.dispose(); }

  Future<bool> _pin(String pin) async {
    final right = await _lock.check(pin);
    if (!mounted || !widget.shut) return true; // is dauran ungli se khul gaya
    if (right) { widget.onRight(); return true; }
    await _lock.wrong();
    widget.bad.value = 'That PIN is not correct.';
    if (!mounted) return true;
    setState(() => _sad = true);
    if (!calm(context)) _no.forward(from: 0);
    _calmer?.cancel();
    _calmer = Timer(const Duration(milliseconds: 1100), () { if (mounted) setState(() => _sad = false); });
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = widget.store, tint = s.username.isEmpty ? 0 : s.myTint, body = Palette.friends[tint], room = p.room(tint), size = MediaQuery.sizeOf(context), pad = MediaQuery.paddingOf(context);
    final face = (size.height * .15).clamp(74.0, 124.0), left = waiting, gap = (size.height * .028).clamp(10.0, 28.0);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: Material(type: MaterialType.transparency, child: DecoratedBox(
      decoration: BoxDecoration(gradient: p.black ? null : LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [room, Color.lerp(p.sheet, room, .45)!]), color: p.black ? Colors.black : null),
      child: LayoutBuilder(builder: (context, box) => SingleChildScrollView(padding: EdgeInsets.fromLTRB(20, max(18, pad.top), 20, max(14, pad.bottom)), child: ConstrainedBox(constraints: BoxConstraints(minHeight: max(0, box.maxHeight - max(18, pad.top) - max(14, pad.bottom))), child: Center(child: SizedBox(width: 312, child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        SizedBox(height: (size.height * .06).clamp(20.0, 52.0)),
        Semantics(label: 'Enclave is locked', image: true, child: AnimatedBuilder(animation: Listenable.merge([_breath, _stir, _no, widget.opening]), builder: (context, _) {
          final open = !widget.shut, t = widget.opening.value, b = _breath.value, up = open ? sin((t * 1.6).clamp(0.0, 1.0) * pi) : 0.0, stir = sin(_stir.value * pi), lit = open ? Curves.easeOutCubic.transform((t * 1.4).clamp(0.0, 1.0)) : 0.0;
          double halo(double by) => 1 + .045 * (.5 - .5 * cos((b - by) * 2 * pi)) + .2 * lit;
          Widget ring(double grow, double alpha, double litAlpha, double by) => Transform.scale(scale: halo(by), child: Container(width: face * grow, height: face * .951 * grow, decoration: ShapeDecoration(shape: const PentagonBorder(), color: Color.lerp(body.withValues(alpha: alpha), p.lamp.withValues(alpha: litAlpha), lit))));
          final nap = widget.shut && !_sad ? .5 - .5 * cos(b * 2 * pi) : 0.0;
          return Transform.translate(offset: Offset(_no.isAnimating ? sin(_no.value * pi * 4) * 9 * (1 - _no.value * .4) : 0, 0), child: SizedBox(width: face * 1.92, height: face * 1.75, child: Stack(alignment: Alignment.center, clipBehavior: Clip.none, children: [
            ring(1.92, .11, .22, .08), ring(1.44, .2, .5, 0),
            Transform.translate(offset: Offset(0, -face * (.14 * up + .03 * stir)), child: Transform.rotate(angle: -.044 * stir, child: Transform(alignment: Alignment.bottomCenter, transform: Matrix4.diagonal3Values(1 + .022 * nap + .05 * up, 1 - .03 * nap + .05 * up, 1),
                child: s.username.isEmpty ? Logo(size: face, shut: true) : Character(s.username, look: s.look, size: face, asleep: widget.shut && !_sad, sad: _sad && widget.shut, mood: s.moodOf(s.username), party: s.hasBirthday(s.username)))) ),
          ])));
        })),
        SizedBox(height: (size.height * .03).clamp(8.0, 30.0)),
        if (_forgot) ...[
          Text('Forgot your PIN?', textAlign: TextAlign.center, style: type(context, 25, weight: FontWeight.w800)), const SizedBox(height: 6),
          Text('Log out, then log in again with your password. This turns off app lock and clears the chats saved on this phone.', textAlign: TextAlign.center, style: type(context, 17, colour: p.soft)), const SizedBox(height: 24),
          Big('Log out', busy: _leaving, onTap: () async { setState(() => _leaving = true); await s.signOut(); }), const SizedBox(height: 10),
          Big('Back', quiet: true, onTap: _leaving ? null : () => setState(() => _forgot = false)),
        ] else ValueListenableBuilder(valueListenable: widget.bad, builder: (context, bad, _) {
          final wrong = bad.isNotEmpty || left > 0;
          final note = Semantics(liveRegion: wrong, child: ConstrainedBox(constraints: const BoxConstraints(minHeight: 27), child: Text(left > 0 ? waitText(left) : wrong ? bad : _lock.old ? 'Enclave is locked' : _lock.finger ? 'Use your fingerprint or PIN' : 'Enter your PIN', textAlign: TextAlign.center, style: type(context, 20, weight: FontWeight.w600, height: 1.35, colour: wrong ? p.wrong : p.ink))));
          return Column(children: [
            note, SizedBox(height: gap),
            // Purana taala: PIN nahi, phone ka apna lock kholta hai.
            if (_lock.old) Padding(padding: const EdgeInsets.only(top: 30), child: Big('Unlock', onTap: widget.onFinger))
            else PinPad(big: true, fill: p.ink, tap: body.withValues(alpha: .34), off: left > 0, length: _lock.length, onType: () => widget.bad.value = '', onDigit: () { if (!calm(context)) _stir.forward(from: 0); }, onPin: _pin, onFinger: _lock.finger ? widget.onFinger : null),
            SizedBox(height: gap * .6),
            if (!_lock.old) Press(label: 'Forgot PIN?', onTap: () { Buzz.selectionClick(); setState(() => _forgot = true); }, child: Padding(padding: const EdgeInsets.fromLTRB(14, 10, 14, 8), child: Text('Forgot PIN?', style: type(context, 16, weight: FontWeight.w600, colour: p.soft)))),
          ]);
        }),
      ])))))),
    )));
  }
}
