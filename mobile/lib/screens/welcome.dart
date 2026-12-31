// Pehli screen: nishan bara ho kar doston ke baithne ki jagah ban jata hai.
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/face.dart';
import '../look/logo.dart';
import '../look/look.dart';
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import 'login.dart';
import 'signup.dart';

class Welcome extends StatefulWidget {
  const Welcome({super.key, this.rise = false, this.still = false});
  final bool rise, still; // rise: abhi abhi app khuli hai, parda upar uthta hai
  @override
  State<Welcome> createState() => _WelcomeState();
}

class _WelcomeState extends State<Welcome> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1300), value: widget.still ? 1 : widget.rise ? 0 : .4);
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _t.value = 1; } else if (!_t.isAnimating && !_t.isCompleted) { _t.forward(); } }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  double _part(double from, double to, Curve c) => c.transform(((_t.value - from) / (to - from)).clamp(0, 1));
  void _go(Widget to) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => to));

  // Dost aur un ki jagah, nishan ke apne 200 x 200 naqshe mein: x aur paon ki unchai.
  static const _friends = [
    ('sara', 0, Look(eyes: 1, mouth: 1), -16.0, 188.0, 64.0),
    ('usman', 5, Look(eyes: 0, mouth: 0, hat: 8), 73.0, 29.0, 54.0),
    ('hina', 3, Look(eyes: 3, mouth: 0), 154.0, 188.0, 60.0),
  ];

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), why = Home.of(context).goodbye;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: barsOf(p).copyWith(statusBarIconBrightness: Brightness.light),
      child: Scaffold(
        body: LayoutBuilder(builder: (context, box) {
          final h = box.maxHeight, safe = MediaQuery.paddingOf(context);
          final small = h < 640;
          return AnimatedBuilder(animation: _t, builder: (context, _) {
            final up = _part(0, .42, Curves.easeInOutCubicEmphasized);
            final hero = h + (h * (small ? .46 : .56) - h) * up;
            final size = 150 + ((box.maxWidth * .74).clamp(150.0, hero * .74) - 150) * up;
            return Stack(children: [
              Positioned(left: 0, right: 0, bottom: safe.bottom + 20, child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                child: Opacity(opacity: _part(.3, .6, Curves.easeOut), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text('Enclave', style: type(context, small ? 42 : 52, weight: FontWeight.w800, height: 1.05)),
                  const SizedBox(height: 6),
                  Text(why ?? 'Chats that only you and your friends can open.', style: type(context, 19, colour: p.soft)),
                  SizedBox(height: small ? 16 : 28),
                  Big('Create account', onTap: () => _go(const SignUp())),
                  const SizedBox(height: 10),
                  Big('I have an account', quiet: true, onTap: () => _go(const LogIn())),
                ])),
              )),
              Positioned(left: 0, right: 0, top: 0, height: hero, child: DecoratedBox(
                decoration: BoxDecoration(color: Palette.blue, borderRadius: BorderRadius.vertical(bottom: Radius.circular(44 * up))),
                child: Align(alignment: Alignment(0, .42 * up), child: SizedBox.square(dimension: size, child: Stack(clipBehavior: Clip.none, children: [
                  // Aik dost choti par, do aagay darwaze ke dono taraf.
                  Logo(size: size, wall: Colors.white, lively: !widget.still),
                  if (widget.rise && _t.value < .2) LogoName(size, 1 - _part(0, .18, Curves.easeOut)),
                  for (final (i, (seed, colour, look, x, y, w)) in _friends.indexed)
                    Builder(builder: (_) {
                      final in_ = _part(.4 + i * .1, .72 + i * .1, Curves.bounceOut), u = size / 200;
                      return Positioned(left: x * u, top: (y - w * .951) * u - (1 - in_) * 90, child: Opacity(opacity: (in_ * 4).clamp(0, 1), child: widget.still ? Alive(seed, look: look, colour: colour, size: w * u) : Alive(seed, look: look, colour: colour, size: w * u)));
                    }),
                ]))),
              )),
            ]);
          });
        }),
      ),
    );
  }
}
