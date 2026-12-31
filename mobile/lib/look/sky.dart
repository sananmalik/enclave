// Aasman aur us ke neeche ke dost: ghar ke upar, aur login par. Waqt ke hisaab se subah, din, shaam, raat. (web: Nav.tsx Yard, Crowd.tsx)
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'character.dart';
import 'face.dart';
import 'look.dart';
import 'theme.dart';

enum Hour { dawn, day, dusk, night }

class Sky {
  const Sky(this.hour, this.ink, this.top, this.low, this.orb, this.hill);
  final Hour hour;
  final Color ink, top, low, orb, hill;
  static DateTime Function() clock = DateTime.now;
  static Hour get hourNow { final h = clock().hour; return h < 5 || h >= 20 ? Hour.night : h < 8 ? Hour.dawn : h < 17 ? Hour.day : Hour.dusk; }
  static String get greeting { final h = clock().hour; return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  static Sky of(BuildContext context) {
    final p = Palette.of(context), dark = p.isDark;
    if (p.sky case final k?) return Sky(hourNow, k.ink, k.top, k.low, p.lamp, k.hill);
    const light = Color(0xfff2f4ff);
    return switch ((hourNow, dark)) {
      (Hour.dawn, false) => const Sky(Hour.dawn, Color(0xff1e2f66), Color(0xffb9c8fb), Color(0xffffe3d3), Color(0xffffc27a), Color(0xffc9b8ee)),
      (Hour.day, false) => const Sky(Hour.day, Color(0xff1e2f66), Color(0xffa9d2fb), Color(0xffe3f1ff), Color(0xffffd76a), Color(0xff9fdcc0)),
      (Hour.dusk, false) => const Sky(Hour.dusk, Color(0xff45234f), Color(0xfff3a7b4), Color(0xffffdcb0), Color(0xffff8a5c), Color(0xffe58f9f)),
      (Hour.night, false) => const Sky(Hour.night, Color(0xffffffff), Color(0xff1f2b66), Color(0xff5566b8), Color(0xffffe9b0), Color(0xff35438f)),
      (Hour.dawn, true) => const Sky(Hour.dawn, light, Color(0xff2a2c66), Color(0xff7b5a86), Color(0xffffc27a), Color(0xff4d4180)),
      (Hour.day, true) => const Sky(Hour.day, light, Color(0xff1c3470), Color(0xff3f62ab), Color(0xffffd76a), Color(0xff2c5a80)),
      (Hour.dusk, true) => const Sky(Hour.dusk, light, Color(0xff34204f), Color(0xff8c4a5e), Color(0xffff8a5c), Color(0xff63365c)),
      (Hour.night, true) => const Sky(Hour.night, light, Color(0xff0b1130), Color(0xff2b3a7d), Color(0xffffe9b0), Color(0xff1c2759)),
    };
  }
  SystemUiOverlayStyle get bars => (ink.computeLuminance() > .5 ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(statusBarColor: Colors.transparent, systemNavigationBarColor: Colors.transparent, systemNavigationBarContrastEnforced: false);
}

/// Sirf manzar: chand ya suraj, tare ya baadal, aur door ki pahari. Khulte waqt chand ubharta hai, phir sab thehra hua: battery kharch nahi hoti.
class SkyView extends StatefulWidget {
  const SkyView({super.key, this.orb = const Alignment(.46, -.55), this.orbSize = 34, this.hill = 58, this.child});
  final Alignment orb;
  final double orbSize, hill;
  final Widget? child;
  @override
  State<SkyView> createState() => _SkyViewState();
}

class _SkyViewState extends State<SkyView> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _t.value = 1; } else if (_t.value == 0) { _t.forward(); } }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => CustomPaint(painter: _SkyPainter(Sky.of(context), widget, Palette.of(context).isDark, _t), child: widget.child);
}

class _SkyPainter extends CustomPainter {
  _SkyPainter(this.sky, this.how, this.dark, this.t) : super(repaint: t);
  final Sky sky;
  final SkyView how;
  final bool dark;
  final Animation<double> t;
  static const _stars = [(.12, .2, 2.5), (.31, .11, 2.5), (.47, .33, 2.5), (.63, .16, 2.5), (.21, .55, 2.5), (.78, .66, 2.5), (.92, .26, 2.5), (.56, .73, 2.5), (.07, .42, 1.6), (.26, .3, 1.6), (.39, .62, 1.6), (.52, .08, 1.6), (.71, .41, 1.6), (.86, .8, 1.6), (.95, .52, 1.6), (.04, .72, 1.6)];
  @override
  void paint(Canvas c, Size s) {
    final all = Offset.zero & s, up = Curves.easeOutCubic.transform(t.value);
    c.clipRect(all);
    c.drawRect(all, Paint()..shader = LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [sky.top, sky.low]).createShader(all));
    final at = how.orb.withinRect(all) + Offset(0, (1 - up) * 70), r = how.orbSize / 2;
    void disc(double r, double a) => c.drawCircle(at, r, Paint()..color = sky.orb.withValues(alpha: a * up));
    disc(r + r * 1.18, .13); disc(r + r * .53, .26); disc(r, 1);
    if (sky.hour == Hour.night) {
      for (final (x, y, r) in _stars) { c.drawCircle(Offset(x * s.width, y * s.height), r * .8, Paint()..color = Colors.white.withValues(alpha: r > 2 ? .85 : .6)); }
    } else {
      final cloud = sky.hour == Hour.dusk ? const Color(0xfffff0df) : Colors.white;
      void puff(double x, double y, double w, double a) {
        final h = w / 3.4, p = Paint()..color = cloud.withValues(alpha: dark ? a * .22 : a);
        c.drawPath(Path.combine(PathOperation.union, Path()..addRRect(RRect.fromLTRBR(x, y, x + w, y + h, Radius.circular(h))), Path()..addOval(Rect.fromLTWH(x + w * .24, y + h * .66 - w * .42, w * .42, w * .42))), p);
      }
      puff(s.width * .7, s.height * .5, s.width * .15, .62); puff(s.width * .42, s.height * .2, s.width * .1, .42);
    }
    c.drawOval(Rect.fromLTRB(-s.width * .12, s.height - how.hill, s.width * 1.12, s.height + how.hill * 1.4), Paint()..color = sky.hill);
  }
  @override
  bool shouldRepaint(_SkyPainter o) => o.sky != sky || o.dark != dark || o.how != how;
}

/// Login ka manzar: ghar wale likhne wale ko dekhte hain, password par aankhein band kar lete hain. Beech wala aap hain: username likhte jao, wohi banta jata hai.
class Crowd extends StatefulWidget {
  const Crowd({super.key, this.who = '', this.shut = false, this.wrong = 0, this.says, this.ground = 24});
  final String who;
  final bool shut;
  final int wrong; // har ghalti par barhta hai: sar hilate hain
  final String? says;
  final double ground; // neeche kitna hissa safed dabbe ke peeche hai
  @override
  State<Crowd> createState() => _CrowdState();
}

class _CrowdState extends State<Crowd> with TickerProviderStateMixin {
  // chehra, x (0..100), chaurai (manzar ka hissa), kitna upar (apni unchai ka hissa), rang, topi; peeche wale pehle
  static const _cast = [('saathi 75', 5, 17, 112, 4, 0), ('saathi 10', 95, 18, 104, 3, 7), ('saathi 5', 31.5, 22, 82, 2, 0), ('saathi 55', 68.5, 23, 72, 6, 2), ('saathi 20', 17, 27, -9, 5, 2), ('saathi 35', 83, 28, -7, 1, 0)];
  static final _winter = const {11, 12, 1, 2}.contains(DateTime.now().month);
  late final _in = AnimationController(vsync: this, duration: const Duration(milliseconds: 1250));
  late final _no = AnimationController(vsync: this, duration: const Duration(milliseconds: 520), value: 1);
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _in.value = 1; } else if (_in.value == 0) { _in.forward(); } }
  @override
  void didUpdateWidget(Crowd o) { super.didUpdateWidget(o); if (o.wrong != widget.wrong && !calm(context)) _no.forward(from: 0); }
  @override
  void dispose() { _in.dispose(); _no.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return SkyView(orb: const Alignment(.62, -.42), orbSize: 46, hill: 92, child: LayoutBuilder(builder: (context, box) {
      final w = min(box.maxWidth, 460.0), left = (box.maxWidth - w) / 2, floor = box.maxHeight - widget.ground, big = min(1.0, floor / (w * .62));
      Widget one(int i, double x, double size, double up, Widget face) {
        final s = w * size / 100 * big, h = s * .951;
        return Positioned(left: left + w * x / 100 - s / 2, top: floor - h - h * up / 100, width: s, height: h, child: AnimatedBuilder(animation: Listenable.merge([_in, _no]), child: face, builder: (_, child) {
          final t = ((_in.value * 1250 - 100 - i * 65) / 620).clamp(0.0, 1.0), rise = Curves.easeOutBack.transform(t), shake = sin(_no.value * pi * 4) * (1 - _no.value) * s * .06;
          return Opacity(opacity: min(1, t * 3), child: Transform.translate(offset: Offset(shake, (1 - rise) * h * .7), child: child));
        }));
      }
      return Stack(clipBehavior: Clip.none, children: [
        for (final (i, (seed, x, size, up, colour, hat)) in _cast.indexed) one(i, x.toDouble(), size.toDouble(), up.toDouble(), Alive(seed, look: Look.born(seed).but(colour: colour, hat: hat == 2 && !_winter ? 0 : hat), size: w * size / 100 * big, shut: widget.shut)),
        one(6, 50, 35, -8, AnimatedSwitcher(duration: const Duration(milliseconds: 200), child: Alive(widget.who.isEmpty ? 'enclave' : widget.who, key: ValueKey(widget.who), look: widget.who.isEmpty ? const Look(eyes: 1, mouth: 1, mark: 1, colour: 7) : null, size: w * .35 * big, shut: widget.shut))),
        if (widget.says case final t?) Positioned(left: 20, right: 20, top: floor - w * .35 * big * .951 * .92 - 42, child: Center(child: TweenAnimationBuilder(
          key: ValueKey(t), tween: Tween(begin: calm(context) ? 1.0 : .5, end: 1.0), duration: const Duration(milliseconds: 380), curve: Curves.easeOutBack,
          builder: (_, v, child) => Transform.scale(scale: v, alignment: Alignment.bottomLeft, child: child),
          child: Container(padding: const EdgeInsets.fromLTRB(15, 7, 15, 5), decoration: BoxDecoration(color: Palette.of(context).lamp, borderRadius: const BorderRadius.only(topLeft: Radius.circular(17), topRight: Radius.circular(17), bottomRight: Radius.circular(17), bottomLeft: Radius.circular(5))),
              child: Text(t, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16, weight: FontWeight.w600, colour: Palette.of(context).onLamp))),
        ))),
      ]);
    }));
  }
}

/// Pahari ke dost. tag: sar par naam (Calls ke safhe par jaage hue).
typedef Folk = ({Widget face, bool awake, String? tag, String label, VoidCallback onTap});

/// Ghar aur Calls ka upar wala hissa: aasman, aur dost pahari ke peeche se jhaankte hue. Jo online hain woh jaage hue, aur zara oonche.
class Yard extends StatelessWidget {
  const Yard({super.key, required this.top, required this.folk, this.tall = false});
  final Widget top;
  final List<Folk> folk;
  final bool tall;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), pad = MediaQuery.paddingOf(context).top;
    return AnnotatedRegion<SystemUiOverlayStyle>(value: Sky.of(context).bars, child: SkyView(orb: const Alignment(.42, -.5), hill: tall ? 74 : 58, child: Stack(children: [
      Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(padding: EdgeInsets.fromLTRB(18, pad + 12, 16, 0), child: top),
        SizedBox(height: tall ? 118 : 80, child: ClipRect(child: Row(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: tall ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
          for (final (i, f) in folk.indexed) _Peek(f, i, tall: tall, low: tall ? 0 : 14 + pow(i - (folk.length - 1) / 2, 2) * 2 - (f.awake ? 5 : 0)),
        ]))),
      ]),
      Positioned(left: 0, right: 0, bottom: -1, height: 24, child: IgnorePointer(child: CustomPaint(painter: _Hill(p.ground)))),
    ])));
  }
}

/// Khulte waqt pahari ke peeche se uthta hai; dabao to zara aur jhaankta hai.
class _Peek extends StatefulWidget {
  const _Peek(this.f, this.i, {required this.tall, required this.low});
  final Folk f;
  final int i;
  final bool tall;
  final double low;
  @override
  State<_Peek> createState() => _PeekState();
}

class _PeekState extends State<_Peek> {
  var _down = false;
  @override
  Widget build(BuildContext context) {
    final f = widget.f, still = calm(context);
    return Semantics(button: true, label: f.label, excludeSemantics: true, onTap: f.onTap, child: GestureDetector(
      behavior: HitTestBehavior.opaque, onTap: f.onTap,
      onTapDown: (_) => setState(() => _down = true), onTapUp: (_) => setState(() => _down = false), onTapCancel: () => setState(() => _down = false),
      child: Padding(padding: EdgeInsets.symmetric(horizontal: widget.tall ? 4 : 1.5), child: TweenAnimationBuilder(
        tween: Tween(begin: still ? 0.0 : 70.0, end: 0.0), duration: Duration(milliseconds: 520 + widget.i * 70), curve: Curves.easeOutBack,
        builder: (_, y, child) => Transform.translate(offset: Offset(0, y + widget.low), child: child),
        child: AnimatedSlide(offset: Offset(0, _down ? -.1 : 0), duration: Duration(milliseconds: still ? 0 : 180), curve: Curves.easeOutBack, child: Column(mainAxisSize: MainAxisSize.min, children: [
          if (f.tag case final t?) Container(constraints: const BoxConstraints(maxWidth: 74), margin: const EdgeInsets.only(bottom: 5), padding: const EdgeInsets.fromLTRB(9, 4, 9, 2), decoration: BoxDecoration(color: Palette.green, borderRadius: BorderRadius.circular(14)),
              child: Text(t, maxLines: 1, overflow: TextOverflow.ellipsis, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.1), style: type(context, 13.5, weight: FontWeight.w700, colour: Colors.white))),
          f.face,
          if (widget.tall) const SizedBox(height: 4),
        ])),
      )),
    ));
  }
}

class _Hill extends CustomPainter {
  const _Hill(this.colour);
  final Color colour;
  @override
  void paint(Canvas c, Size s) => c.drawOval(Rect.fromLTRB(-s.width * .16, 0, s.width * 1.16, s.height * 2), Paint()..color = colour);
  @override
  bool shouldRepaint(_Hill o) => o.colour != colour;
}

/// Kamre ke peeche halka sa bara paanch-kona.
class RoomGround extends StatelessWidget {
  const RoomGround({super.key, required this.tint, required this.child});
  final int tint;
  final Widget child;
  @override
  Widget build(BuildContext context) { final p = Palette.of(context); return ColoredBox(color: p.room(tint), child: CustomPaint(painter: _Rug(p.isDark ? const Color(0x0affffff) : const Color(0x80ffffff)), child: child)); }
}

class _Rug extends CustomPainter {
  const _Rug(this.colour);
  final Color colour;
  @override
  void paint(Canvas c, Size s) {
    final w = min(s.width - 24, 620.0), h = w * .951;
    c.drawPath(const PentagonBorder().getOuterPath(Rect.fromLTWH((s.width - w) / 2, (s.height - h) / 2 - 10, w, h)), Paint()..color = colour);
  }
  @override
  bool shouldRepaint(_Rug o) => o.colour != colour;
}
