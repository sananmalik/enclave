// Darwaza: app khulne ki harkat, phir andar (home) ya bahar (pehli screen).
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/logo.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/store.dart';
import 'home.dart';
import 'welcome.dart';

class Gate extends StatefulWidget {
  const Gate({super.key});
  @override
  State<Gate> createState() => _GateState();
}

class _GateState extends State<Gate> {
  late final Store _store = Home.of(context);
  var _shown = false; // harkat poori ho chuki
  var _gone = false;  // parda hat chuka
  Phase? _was;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_was != null) return;
    _was = _store.phase;
    _store.addListener(_look);
  }

  @override
  void dispose() { _store.removeListener(_look); super.dispose(); }
  void _look() {
    if (_store.phase == _was) return;
    // Andar ya bahar jate hi upar khuli hui screens (login, chat) hat jati hain.
    if (_was != Phase.opening) Navigator.of(context).popUntil((r) => r.isFirst);
    setState(() { _was = _store.phase; _lift(); });
  }

  @override
  Widget build(BuildContext context) {
    final phase = _store.phase;
    if (phase == Phase.inside) _wasIn = true;
    return Stack(children: [
      if (phase == Phase.inside) const HomeScreen(),
      // Pehli dafa neela parda khud hi pehli screen ka manzar ban jata hai.
      if (phase == Phase.out && _gone) Welcome(key: const ValueKey('welcome'), rise: !_wasIn),
      if (!_gone) Opening(leaving: _shown && phase == Phase.inside, onShown: () => setState(() { _shown = true; _lift(); }), onGone: () => setState(() => _gone = true)),
    ]);
  }

  var _wasIn = false;
  void _lift() { if (_shown && _store.phase == Phase.out) _gone = true; }
}

/// Message aik aik kar ke aate hain, E banta hai, peela idhar udhar dekh kar palak jhapakta hai.
class Opening extends StatefulWidget {
  const Opening({super.key, this.leaving = false, this.onShown, this.onGone, this.at});
  final bool leaving;
  final VoidCallback? onShown, onGone;
  final double? at; // sirf tasveer ke liye: harkat ka aik lamha
  @override
  State<Opening> createState() => _OpeningState();
}

class _OpeningState extends State<Opening> with TickerProviderStateMixin {
  late final _come = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500), value: widget.at ?? 0);
  late final _leave = AnimationController(vsync: this, duration: const Duration(milliseconds: 340));
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.at != null || _come.isAnimating || _come.isCompleted) return;
    if (calm(context)) _come.value = 1;
    _come.forward().whenComplete(() { if (mounted) widget.onShown?.call(); });
  }

  @override
  void didUpdateWidget(Opening old) { super.didUpdateWidget(old); if (widget.leaving && !old.leaving) _leave.forward().whenComplete(() { if (mounted) widget.onGone?.call(); }); }
  @override
  void dispose() { _come.dispose(); _leave.dispose(); super.dispose(); }

  static double _part(double t, double from, double to, Curve c) => c.transform(((t - from) / (to - from)).clamp(0, 1));

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light.copyWith(systemNavigationBarColor: Colors.transparent),
        child: AnimatedBuilder(
          animation: Listenable.merge([_come, _leave]),
          builder: (context, _) {
            final t = _come.value, out = Curves.easeInCubic.transform(_leave.value);
            final look = _part(t, .55, .64, Curves.easeOut) * -1 + _part(t, .68, .78, Curves.easeInOut) * 2 - _part(t, .82, .9, Curves.easeOut);
            final lid = t < .9 ? 1.0 : (cos((t - .9) / .1 * 2 * pi) + 1) / 2;
            return Opacity(
              opacity: 1 - out,
              child: ColoredBox(color: Palette.blue, child: Center(child: Transform.scale(scale: 1 + out * .5, child: Stack(clipBehavior: Clip.none, children: [
                CustomPaint(size: const Size.square(150), painter: LogoPainter(wall: Colors.white, born: _part(t, 0, .54, Curves.linear), lookX: look, open: lid)),
                LogoName(150, _part(t, .3, .5, Curves.easeOut)),
              ])))),
            );
          },
        ),
      );
}
