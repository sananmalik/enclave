// Login aur naye account ka saanjha naqsha: upar nishan, neeche form. Nishan wahin dekhta hai jahan likha ja raha ho.
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/logo.dart';
import '../look/theme.dart';
import '../look/buzz.dart';

class Door extends StatelessWidget {
  const Door({super.key, required this.title, this.sub, required this.children, this.look = Offset.zero, this.shut = false, this.onBack});
  final String title;
  final Widget? sub;
  final List<Widget> children;
  final Offset look;
  final bool shut;
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: barsOf(p),
      child: Scaffold(
        body: SafeArea(
          child: Align(alignment: Alignment.topCenter, child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: SingleChildScrollView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: const EdgeInsets.fromLTRB(22, 8, 22, 28),
              child: AutofillGroup(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Transform.translate(offset: const Offset(-12, 0), child: IconButton(onPressed: onBack ?? () => Navigator.of(context).maybePop(), tooltip: 'Back', icon: Icon(Icons.arrow_back_rounded, color: p.ink))),
                  const Spacer(),
                  Logo(size: 104, look: look, shut: shut),
                ]),
                const SizedBox(height: 4),
                Text(title, style: type(context, 36, weight: FontWeight.w800, height: 1.1)),
                if (sub != null) Padding(padding: const EdgeInsets.only(top: 4), child: sub),
                const SizedBox(height: 20),
                ...children,
              ])),
            ),
          )),
        ),
      ),
    );
  }

  /// Likhne ke sath sath aankhein bayein se dayein.
  static Offset gaze(TextEditingController c) => Offset(min(1, -1 + c.text.length / 8), 1);
}

/// Ghalti par halka sa "nahi" ka jhatka.
class Shake extends StatefulWidget {
  const Shake({super.key, required this.turn, required this.child});
  final int turn;
  final Widget child;
  @override
  State<Shake> createState() => _ShakeState();
}

class _ShakeState extends State<Shake> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 380), value: 1);
  @override
  void didUpdateWidget(Shake old) {
    super.didUpdateWidget(old);
    if (old.turn == widget.turn) return;
    Buzz.mediumImpact();
    if (!calm(context)) _t.forward(from: 0);
  }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => AnimatedBuilder(animation: _t, child: widget.child, builder: (_, child) => Transform.translate(offset: Offset(sin(_t.value * pi * 5) * 9 * (1 - _t.value), 0), child: child));
}
