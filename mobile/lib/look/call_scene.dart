// Call ka manzar: do kirdaar, dabbe wala telephone, aur beech ka dhaaga jo awaz se hilta hai; group mein sab ke dhaage beech ki batti par.
// Sab aik hi Ticker par. Khamoshi mein woh bhi ruk jata hai: tab battery kharch nahi hoti. (web: ui/CallScene.tsx, ui/CircleScene.tsx, lib/circle.ts)
import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:material_ui/material_ui.dart';

import '../state/calls.dart' show Mate, MateStage;
import '../state/store.dart';
import 'character.dart';
import 'face.dart';
import 'ico.dart';
import 'look.dart';
import 'parts.dart' show Dots;
import 'sky.dart';
import 'theme.dart';

enum Scene { calling, incoming, talk, weak, over, missed, note }

/// Call ka apna aasman: ghar wale se gehra, waqt aur chune hue rang ke mutabiq.
class CallSky {
  const CallSky(this.hour, this.top, this.low, this.far, this.near, this.sun, this.cord, this.on, {this.cloud = 0, this.star = 0});
  final Hour hour;
  final Color top, low, far, near, sun, cord, on;
  final double cloud, star;
  bool get dark => on.computeLuminance() > .5;
  static CallSky of(BuildContext context) {
    final p = Palette.of(context), hour = Sky.hourNow;
    const night = Color(0xfff3ead2), white = Color(0xffffffff), ink = Color(0xff1e2547), none = Color(0xff000000);
    if (p.sky case final k?) {
      if (p.black) { Color b(double t) => Color.lerp(none, p.button, t)!; return CallSky(hour, none, b(.24), b(.32), b(.17), p.lamp, night, white, star: .75); }
      Color b(double t) => Color.lerp(k.low, p.button, t)!;
      return CallSky(hour, b(.34), k.low, b(.38), b(.56), p.lamp, p.ink, p.ink);
    }
    if (p.isDark && hour == Hour.dusk) return const CallSky(Hour.dusk, Color(0xff2a2150), Color(0xff7d4a68), Color(0xff5d3a66), Color(0xff3b2850), Color(0xffffe9b0), night, white, star: .75);
    if (p.isDark || hour == Hour.night) return CallSky(p.isDark ? hour : Hour.night, const Color(0xff16204d), const Color(0xff3b4c98), const Color(0xff33438a), const Color(0xff232f68), const Color(0xffffe9b0), night, white, star: .75);
    return switch (hour) {
      Hour.dawn => const CallSky(Hour.dawn, Color(0xffa9b4f2), Color(0xffffe0d0), Color(0xffcdb9e2), Color(0xffa99ad4), Color(0xffffe0a8), ink, ink, cloud: .5),
      Hour.dusk => const CallSky(Hour.dusk, Color(0xff6c60bb), Color(0xffffcfb4), Color(0xffc08bae), Color(0xff7463ab), Color(0xfffff0c2), Color(0xff2a2350), white, cloud: .25),
      _ => const CallSky(Hour.day, Color(0xff8cc8f4), Color(0xffd9effc), Color(0xffa9d9a0), Color(0xff7fc48c), Color(0xfffff3c4), ink, ink, cloud: .75),
    };
  }
  @override
  bool operator ==(Object other) => other is CallSky && other.top == top && other.low == low && other.near == near && other.hour == hour;
  @override
  int get hashCode => Object.hash(top, low, near, hour);
}

/// Suraj ya chand, baadal ya tare. Hilta nahi.
class _Backdrop extends CustomPainter {
  const _Backdrop(this.k, this.dark);
  final CallSky k;
  final bool dark;
  @override
  void paint(Canvas c, Size s) {
    final all = Offset.zero & s;
    c.drawRect(all, Paint()..shader = LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [k.top, k.low], stops: const [0, .68]).createShader(all));
    final low = dark || k.hour == Hour.dusk || k.hour == Hour.night, at = Offset(s.width * (low ? .2 : .8), s.height * (low ? .35 : .26));
    for (final (r, a) in const [(69.0, .12), (47.0, .16), (29.0, 1.0)]) { c.drawCircle(at, r, Paint()..color = k.sun.withValues(alpha: a)); }
    if (k.cloud > 0 && s.height >= 460) {
      void puff(double x, double y, double by) {
        final one = Path()..addRRect(RRect.fromLTRBR(x, y, x + 90 * by, y + 28 * by, const Radius.circular(30)));
        c.drawPath(Path.combine(PathOperation.union, one, Path()..addRRect(RRect.fromLTRBR(x + 21 * by, y - 15 * by, x + 62 * by, y + 21 * by, const Radius.circular(30)))), Paint()..color = Colors.white.withValues(alpha: k.cloud));
      }
      puff(s.width * .07, s.height * .28, 1); puff(s.width - 52, s.height * .21, .8);
    }
    if (k.star > 0) {
      for (final (x, y) in const [(48.0, 112.0), (332.0, 78.0), (366.0, 296.0), (246.0, 166.0)]) { c.drawCircle(Offset(x / 393 * s.width, y / 852 * s.height), 2.5, Paint()..color = Colors.white.withValues(alpha: k.star)); }
      for (final (x, y) in const [(286.0, 204.0), (182.0, 214.0), (24.0, 330.0), (96.0, 176.0)]) { c.drawCircle(Offset(x / 393 * s.width, y / 852 * s.height), 1.5, Paint()..color = Colors.white.withValues(alpha: k.star * .8)); }
    }
  }
  @override
  bool shouldRepaint(_Backdrop o) => o.k != k || o.dark != dark;
}

const _hush = .05;
/// Dhaage ko jagane aur sulane wala: jab tak draw true de ya koi bol raha ho.
mixin _Beat<T extends StatefulWidget> on State<T>, SingleTickerProviderStateMixin<T> {
  late final Ticker _ticker = createTicker(_tick);
  final frame = _Frame();
  Timer? _ear;
  Duration _last = Duration.zero;
  var t = 0.0, still = false;
  /// true: abhi aur chalna hai.
  bool draw(double dt);
  /// Awaz ka naya naap. true: koi bol raha hai.
  bool hear();
  void begin() => _ear ??= Timer.periodic(const Duration(milliseconds: 100), (_) { if (mounted && hear() && !still) wake(); });
  void wake() {
    if (!mounted) return;
    if (still) { draw(0); frame.told(); return; }
    if (_ticker.isActive) return;
    _last = Duration.zero;
    _ticker.start();
  }
  void _tick(Duration now) {
    final dt = _last == Duration.zero ? .016 : ((now - _last).inMicroseconds / 1e6).clamp(.001, .033);
    _last = now;
    t += dt;
    final busy = draw(dt);
    frame.told();
    if (!busy) _ticker.stop();
  }
  @override
  void dispose() { _ear?.cancel(); _ticker.dispose(); frame.dispose(); super.dispose(); }
}
class _Frame extends ChangeNotifier { void told() => notifyListeners(); }

double _soften(double v, double want, double dt) => v + (want - v) * (1 - exp(-dt * (want > v ? 20 : 6))); // jaldi uthe, aahista baithe

class CallHead extends StatelessWidget {
  const CallHead(this.s, this.who, {super.key, required this.size, this.tint, this.asleep = false, this.glad = false, this.talk, this.zzz});
  final Store s;
  final String who;
  final double size;
  final int? tint;
  final bool asleep, glad;
  final ValueListenable<double>? talk;
  final Color? zzz;
  @override
  Widget build(BuildContext context) {
    final me = who == s.username, p = s.people[who], photo = me ? s.photo : p?.photo, colour = tint ?? hue(me ? who : Store.directId(s.username, who)), look = me ? s.look : p?.look;
    if (photo != null) return Face(seed: who, photo: photo, look: look, tint: colour, size: size);
    return Character(who, look: look, colour: colour, size: size, asleep: asleep, glad: glad, mood: s.moodOf(who), party: s.hasBirthday(who), talk: talk, zzz: zzz);
  }
}

/// Nuqton se guzarti narm lakeer.
Path _curve(List<Offset> p) {
  final d = Path()..moveTo(p.first.dx, p.first.dy);
  for (var i = 1; i < p.length - 1; i++) { d.quadraticBezierTo(p[i].dx, p[i].dy, (p[i].dx + p[i + 1].dx) / 2, (p[i].dy + p[i + 1].dy) / 2); }
  return d..lineTo(p.last.dx, p.last.dy);
}
Path _dashed(Path from, double on, double off) {
  final out = Path();
  for (final m in from.computeMetrics()) { for (var at = 0.0; at < m.length; at += on + off) { out.addPath(m.extractPath(at, min(at + on, m.length)), Offset.zero); } }
  return out;
}
Paint _line(Color colour, double width) => Paint()..style = PaintingStyle.stroke..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round..color = colour..strokeWidth = width;
void _cup(Canvas c, Offset at, double degrees, int tint, {double by = 1, double lift = -18}) {
  final body = Palette.friends[tint];
  c.save();
  c.translate(at.dx, at.dy); c.rotate(degrees * pi / 180); c.translate(0, lift); c.scale(by);
  c.drawPath(svgPath('M-15 -19h30l-3.5 32q-.6 5 -5.5 5h-12q-4.9 0 -5.5 -5z'), Paint()..color = Color.lerp(Colors.white, body, .34)!);
  c.drawPath(svgPath('M-12.5 -5h25M-11.3 5h22.6'), _line(Color.lerp(const Color(0xff1e2547), body, .8)!.withValues(alpha: .5), 2.6));
  c.drawRRect(RRect.fromLTRBR(-18, -24, 18, -16, const Radius.circular(4)), Paint()..color = Colors.white);
  c.restore();
}

// ---------- do log ----------
// Sab naap 393 chauri jagah ke hain; asal screen par poori duniya aik sath chhoti bari hoti hai.
const _wide = 393.0, _top = 214.0, _foot = 690.0, _big = 176.0, _small = 128.0;
class _Body {
  _Body(this.x, this.y, this.s);
  double x, y, s, vx = 0, vy = 0, vs = 0;
  /// Spring: kitna hil raha hai woh lautata hai.
  double pull(double tx, double ty, double ts, double dt, [double k = 150, double c = 17]) {
    vx += ((tx - x) * k - vx * c) * dt; x += vx * dt;
    vy += ((ty - y) * k - vy * c) * dt; y += vy * dt;
    vs += ((ts - s) * k - vs * c) * dt; s += vs * dt;
    return vx.abs() + vy.abs() + (tx - x).abs() + (ty - y).abs();
  }
}
const _home = (104.0, 566.0, 1.0);
const _pose = <Scene, ((double, double, double), (double, double, double))>{
  Scene.calling: ((268, 412, .92), _home), Scene.incoming: ((196, 318, 1.16), (104, 820, 1)), Scene.talk: ((262, 344, 1), _home), Scene.weak: ((268, 366, .97), _home),
  Scene.over: ((262, 352, .96), (104, 574, .96)), Scene.missed: ((268, 412, .92), _home), Scene.note: ((268, 412, .92), _home),
};
/// Duniya screen par kahan bethi: bahar wale tukre (chup ka nishan, "Pull down") isi se jagah lete hain.
typedef Fit = ({double s, double ox, double oy, double gap, double w, double h, bool flat});

class CallStage extends StatefulWidget {
  const CallStage({super.key, required this.s, required this.scene, required this.who, required this.tint, required this.mine, required this.muted, required this.rough, required this.loud, required this.laughs, required this.onAnswer, required this.children});
  final Store s;
  final Scene scene;
  final String who;
  final int tint, mine;
  final bool muted, rough;
  final (double them, double me) Function() loud;
  final ValueListenable<Object?> laughs;
  final VoidCallback onAnswer;
  final List<Widget> Function(BuildContext context, Fit fit) children;
  @override
  State<CallStage> createState() => _CallStageState();
}

class _CallStageState extends State<CallStage> with SingleTickerProviderStateMixin, _Beat {
  late final Listenable _glad = widget.laughs;
  _Body? _f, _m;
  var _cupY = 420.0, _cupV = 0.0, _loose = 1.0, _blend = 0.0, _knot = 0.0, _drag = 0.0, _held = false, _laughing = false;
  var _wantF = 0.0, _wantM = 0.0;
  final _vf = ValueNotifier(0.0), _vm = ValueNotifier(0.0);
  Timer? _joke;
  Fit _fit = (s: 1, ox: 0, oy: 0, gap: 0, w: 0, h: 0, flat: false);

  @override
  void initState() { super.initState(); _glad.addListener(_laugh); }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); still = calm(context); begin(); }
  @override
  void didUpdateWidget(CallStage o) { super.didUpdateWidget(o); if (o.scene != widget.scene || o.muted != widget.muted) wake(); }
  @override
  void dispose() { _glad.removeListener(_laugh); _joke?.cancel(); _vf.dispose(); _vm.dispose(); super.dispose(); }
  void _laugh() {
    _joke?.cancel();
    setState(() => _laughing = true);
    if (!still) { _f?.vy = -330; _m?.vy = -330; wake(); }
    _joke = Timer(const Duration(milliseconds: 1500), () { if (mounted) setState(() => _laughing = false); });
  }

  /// Naam ki likhai aur neeche ke buttons ke darmiyan jitni jagah hai, duniya us mein poori aa jaye.
  Fit _place(double w, double h, EdgeInsets pad) {
    final flat = h < 460, big = !flat && w > 760, top = flat ? 14.0 : min((big ? 186.0 : 168.0) + max(0, pad.top - 14), h * .28), foot = h - (flat ? 96 : big ? 146 : 124) - max(0.0, pad.bottom - 10);
    final s = min(min(w / _wide, (foot - top) / (_foot - _top)), big ? 1.6 : 1.25), gap = ((w / s - _wide) * .4).clamp(0.0, 250.0);
    return (s: s, ox: w / 2 + (flat ? w * .08 : 0) - _wide / 2 * s, oy: foot - _foot * s - max(0, foot - top - (_foot - _top) * s) * .5, gap: gap, w: w, h: h, flat: flat);
  }

  @override
  bool hear() {
    final (f, m) = widget.loud();
    _wantF = f > _hush ? f : 0; _wantM = m > _hush ? m : 0;
    return _wantF > 0 || _wantM > 0;
  }

  @override
  bool draw(double dt) {
    final scene = widget.scene, up = scene == Scene.incoming, rings = scene == Scene.calling, gap = _fit.gap;
    final (pf, pm) = _pose[scene]!;
    final fx = pf.$1 + (up ? 0 : gap / 2), mx = pm.$1 - gap / 2;
    if (_f == null) { // pehli dafa: dost pahari ke peeche se uthta hai
      final waiting = up || rings;
      _f = _Body(fx, pf.$2 + (waiting ? 90 : 0), pf.$3); _m = _Body(mx, pm.$2, pm.$3); _blend = up ? 1 : 0;
    }
    final F = _f!, M = _m!, hang = 556 + _drag;
    var moving = 0.0;
    if (dt > 0) {
      _vf.value = _soften(_vf.value, _wantF, dt); _vm.value = _soften(_vm.value, _wantM, dt);
      for (var i = 0; i < 2; i++) {
        moving = F.pull(fx + (up ? sin(t * 2) * 3 : 0), pf.$2, pf.$3, dt / 2) + M.pull(mx, pm.$2, pm.$3, dt / 2);
        _cupV += ((hang - _cupY) * 130 - _cupV * 13) * (dt / 2);
        _cupY += _cupV * (dt / 2);
      }
    } else { // harkat band: seedha apni jagah
      _vf.value = _vm.value = 0; _cupY = hang;
      F..x = fx..y = pf.$2..s = pf.$3; M..x = mx..y = pm.$2..s = pm.$3;
    }
    final loud = max(_vf.value, _vm.value), slack = switch (scene) { Scene.weak => 1.5, Scene.over || Scene.missed => 1.35, Scene.calling => 1.0, _ => .82 - loud * .1 };
    double ease(double rate) => dt > 0 ? min(1, dt * rate) : 1;
    _blend += ((up ? 1 : 0) - _blend) * ease(9);
    _loose += (slack - _loose) * ease(5);
    final tie = widget.muted ? 1.0 : 0.0;
    _knot += (tie - _knot) * ease(12);
    return rings || up || moving > .4 || (slack - _loose).abs() > .004 || _blend > .004 || (tie - _knot).abs() > .01 || max(loud, max(_wantF, _wantM)) > .012;
  }

  Matrix4 _at(_Body b, double size, double loud, double grow, double turn) {
    final f = _fit, half = size / 2, tall = size * .951;
    return Matrix4.translationValues(f.ox + f.s * (b.x - half), f.oy + f.s * (b.y - size * .4755), 0)..scaleByDouble(f.s, f.s, 1, 1)
      ..translateByDouble(half, tall / 2, 0, 1)..scaleByDouble(b.s * (1 + loud * grow), b.s * (1 + loud * grow), 1, 1)..rotateZ(loud * turn * pi / 180)..translateByDouble(-half, -tall / 2, 0, 1);
  }

  @override
  Widget build(BuildContext context) {
    final k = CallSky.of(context), p = Palette.of(context), scene = widget.scene, nap = scene == Scene.calling || scene == Scene.missed || scene == Scene.note, me = widget.s.username;
    return LayoutBuilder(builder: (context, box) {
      final fit = _place(box.maxWidth, box.maxHeight, MediaQuery.paddingOf(context));
      if (fit != _fit || _f == null) { _fit = fit; if (still || _f == null) draw(0); if (!still && scene != Scene.over) { if (_f!.vy == 0 && (scene == Scene.calling || scene == Scene.incoming) && t == 0) _f!.y += 90; WidgetsBinding.instance.addPostFrameCallback((_) => wake()); } }
      Widget one(_Body b, double size, double grow, double turn, ValueNotifier<double> v, Widget child) => AnimatedBuilder(animation: frame, builder: (_, child) => Transform(transform: _at(b, size, v.value, grow, turn), child: child), child: Align(alignment: Alignment.topLeft, child: child));
      return ColoredBox(color: k.low, child: Stack(fit: StackFit.expand, clipBehavior: Clip.hardEdge, children: [
        RepaintBoundary(child: CustomPaint(painter: _Backdrop(k, p.isDark))),
        AnimatedOpacity(opacity: scene == Scene.weak ? .82 : 1, duration: const Duration(milliseconds: 400), child: one(_f!, _big, .035, -1.6, _vf, CallHead(widget.s, widget.who, size: _big, tint: widget.tint, asleep: nap, glad: _laughing, talk: _vf, zzz: k.on))),
        CustomPaint(painter: _Hill(this, k.far, near: false)),
        one(_m!, _small, .04, 1.8, _vm, CallHead(widget.s, me, size: _small, tint: widget.mine, glad: _laughing, talk: _vm)),
        CustomPaint(painter: _Hill(this, k.near, near: true)),
        CustomPaint(painter: _String(this, k, p)),
        if (scene == Scene.incoming) Positioned(left: fit.ox + 76 * fit.s, top: fit.oy + 440 * fit.s, width: 240 * fit.s, height: 215 * fit.s, child: GestureDetector(
          behavior: HitTestBehavior.opaque, excludeFromSemantics: true,
          onVerticalDragStart: (_) => setState(() => _held = true),
          onVerticalDragUpdate: (d) { final far = max(-20.0, (_far += d.delta.dy) / fit.s); _drag = far > 70 ? 70 + (far - 70) * .35 : far; if (still) wake(); },
          onVerticalDragEnd: (_) { final go = _drag > 52; _letGo(); if (go) widget.onAnswer(); }, onVerticalDragCancel: _letGo,
        )),
        ...widget.children(context, fit),
        if (scene == Scene.incoming) Positioned(left: 0, right: 0, top: fit.oy + 622 * fit.s, child: IgnorePointer(child: ExcludeSemantics(child: AnimatedOpacity(opacity: _held ? 0 : 1, duration: const Duration(milliseconds: 160), child: Column(mainAxisSize: MainAxisSize.min, children: [
          AnimatedBuilder(animation: frame, builder: (_, child) => Transform.translate(offset: Offset(0, still ? 0 : 2.5 - 2.5 * cos(t * 4.2)), child: child), child: Ico('down', size: 22, colour: k.on)),
          Text('Pull down to answer', style: type(context, 16, weight: FontWeight.w600, colour: k.on)),
        ]))))),
      ]));
    });
  }
  var _far = 0.0;
  void _letGo() { if (!mounted) return; _far = _drag = 0; setState(() => _held = false); wake(); }
}

class _Hill extends CustomPainter {
  _Hill(this.o, this.colour, {required this.near}) : fit = o._fit, super(repaint: o.frame);
  final _CallStageState o;
  final Color colour;
  final bool near;
  final Fit fit;
  @override
  void paint(Canvas c, Size z) {
    final f = o._fit, w = f.w / f.s, wide = near ? max(1580.0, w * 1.5) : max(760.0, w * .66), up = o._blend;
    final left = near ? 150 - wide / 2 : 420 + f.gap / 2 - wide / 2 - (224 + f.gap / 2) * up, top = near ? 612 + 56 * up : 420 - 24 * up, high = near ? 364.0 : 336.0;
    c..translate(f.ox, f.oy)..scale(f.s);
    c.drawPath(Path()..addOval(Rect.fromLTWH(left, top, wide, high * 2))..addRect(Rect.fromLTWH(left, top + high, wide, 1400)), Paint()..color = colour);
  }
  @override
  bool shouldRepaint(_Hill x) => x.colour != colour || x.fit != fit;
}

class _String extends CustomPainter {
  _String(this.o, this.k, this.p) : super(repaint: o.frame);
  final _CallStageState o;
  final CallSky k;
  final Palette p;
  static const _n = 44;
  @override
  void paint(Canvas c, Size z) {
    final f = o._fit, F = o._f, M = o._m, t = o.t, scene = o.widget.scene, vf = o._vf.value, vm = o._vm.value, blend = o._blend, loose = o._loose, rings = scene == Scene.calling;
    if (F == null || M == null) return;
    c..translate(f.ox, f.oy)..scale(f.s);
    final swing = o.still ? 0.0 : sin(t * 2.3) * 11 * (o._held ? .2 : 1);
    double mix(double x, double y) => x + (y - x) * blend;
    final ax = mix(F.x - 88 * F.s, F.x - 74 * F.s), ay = F.y + 44 * F.s, bx = mix(M.x + 74, 196 + swing), by = mix(M.y + 24, o._cupY);
    final c1x = mix(ax - 108 * loose, ax - 34), c1y = mix(ay + 74 * loose, ay + 96), c2x = mix(bx + 176 * loose, bx - swing * 1.8), c2y = mix(by + (scene == Scene.weak ? 44 : -22), by - 88);
    final pts = <Offset>[];
    for (var i = 0; i <= _n; i++) {
      final u = i / _n, w = 1 - u;
      final x = w * w * w * ax + 3 * w * w * u * c1x + 3 * w * u * u * c2x + u * u * u * bx, y = w * w * w * ay + 3 * w * w * u * c1y + 3 * w * u * u * c2y + u * u * u * by;
      final dx = 3 * w * w * (c1x - ax) + 6 * w * u * (c2x - c1x) + 3 * u * u * (bx - c2x), dy = 3 * w * w * (c1y - ay) + 6 * w * u * (c2y - c1y) + 3 * u * u * (by - c2y), long = max(1e-6, sqrt(dx * dx + dy * dy));
      final wave = ((vf * sin(u * 27 - t * 21) + vm * sin(u * 27 + t * 21)) * 13 + (rings && !o.still ? sin(u * 34 + t * 26) * 2.2 : 0)) * pow(sin(pi * u).abs(), .8) * (1 - blend);
      pts.add(Offset(x - dy / long * wave, y + dx / long * wave));
    }
    final d = _curve(pts), loud = max(vf, vm);
    if (loud > .01) c.drawPath(d, _line(Palette.friends[vm > vf ? o.widget.mine : o.widget.tint].withValues(alpha: loud * .55), 15)); // bolne wale ka rang
    final faint = scene == Scene.weak ? .75 : scene == Scene.over || scene == Scene.missed ? .7 : 1.0;
    c.drawPath(scene == Scene.weak ? _dashed(d, 15, 11) : o.widget.rough ? _dashed(d, 26, 9) : d, _line(k.cord.withValues(alpha: faint), 3.6));
    if (rings && !o.still) {
      final u = (t * .62) % 1, at = pts[((1 - u) * _n).round()], by = sin(pi * u);
      c.drawCircle(at, 9 * by, Paint()..color = p.lamp.withValues(alpha: .35)); c.drawCircle(at, 4.5 * by, Paint()..color = p.lamp);
    }
    if (o._knot > .01) {
      final at = pts[(_n * .8).round()];
      c.save(); c.translate(at.dx, at.dy);
      c.drawPath(svgPath('M-12 4C-22 -14 -2 -22 2 -8S-4 16 6 14 20 -6 6 -10 -14 -2 -6 8'), _line(k.cord.withValues(alpha: o._knot), 3.6));
      c.restore();
    }
    double slant(Offset a, Offset b) => atan2(b.dy - a.dy, b.dx - a.dx) * 57.3 - 90;
    _cup(c, Offset(ax, ay), slant(pts[0], pts[5]) * .55 + 22, o.widget.tint);
    _cup(c, Offset(bx, by), blend > .5 ? 180 + swing * 1.2 : slant(pts[_n], pts[_n - 5]) * .6 - 22, scene == Scene.incoming ? o.widget.tint : o.widget.mine, by: 1 + .75 * blend);
  }
  @override
  bool shouldRepaint(_String x) => true;
}

/// Chhoti call ki patti: do chehron ke beech wohi dhaaga.
class Strand extends StatefulWidget {
  const Strand({super.key, required this.loud, required this.colour});
  final (double, double) Function() loud;
  final Color colour;
  @override
  State<Strand> createState() => _StrandState();
}
class _StrandState extends State<Strand> with SingleTickerProviderStateMixin, _Beat {
  var f = 0.0, m = 0.0, _wf = 0.0, _wm = 0.0;
  @override
  void didChangeDependencies() { super.didChangeDependencies(); still = calm(context); begin(); }
  @override
  bool hear() { final (a, b) = widget.loud(); _wf = a > _hush ? a : 0; _wm = b > _hush ? b : 0; return _wf > 0 || _wm > 0; }
  @override
  bool draw(double dt) { if (dt == 0) { f = m = 0; return false; } f = _soften(f, _wf, dt); m = _soften(m, _wm, dt); return max(max(f, m), max(_wf, _wm)) > .012; }
  @override
  Widget build(BuildContext context) => CustomPaint(size: const Size(64, 34), painter: _StrandPainter(this, widget.colour));
}
class _StrandPainter extends CustomPainter {
  _StrandPainter(this.o, this.colour) : super(repaint: o.frame);
  final _StrandState o;
  final Color colour;
  @override
  void paint(Canvas c, Size s) => c.drawPath(_curve([for (var i = 0; i <= 24; i++) () { final u = i / 24, arch = sin(pi * u); return Offset(u * 64, 15 + arch * (3 - 3 * max(o.f, o.m)) + (o.f * sin(u * 14 - o.t * 20) + o.m * sin(u * 14 + o.t * 20)) * 9 * arch); }()]), _line(colour.withValues(alpha: .75), 2.6));
  @override
  bool shouldRepaint(_StrandPainter x) => x.colour != colour;
}

// ---------- group: kaun kahan baithega ----------
typedef Spot = ({double x, double y, double s}); // chehre ka beech, aur us ki chaurai
typedef Seats = ({List<Spot> spots, Spot lamp, double ground}); // spots[0] main hoon
const _nameHigh = 24.0, _tall = .951;
const _faces = [150.0, 132.0, 122.0, 112.0, 104.0, 96.0, 90.0, 84.0];
/// n: main samet kitne log. Gol daira: main saamne, baqi peeche. row: patli jagah, sab aik qataar mein aur batti upar.
Seats seatsFor(int n, Rect room, {bool row = false}) {
  final w = room.width, h = room.height, cx = room.center.dx;
  if (row) {
    final size = min(min(96.0, (h - _nameHigh) * .5), (w - 8 * (n - 1)) / n / 1.02), step = n > 1 ? min(size * 1.45, (w - size) / (n - 1)) : 0.0, base = room.bottom - _nameHigh - size * _tall / 2, middle = (n - 1) ~/ 2;
    int place(int i) => i == 0 ? middle : i.isOdd ? middle + (i + 1) ~/ 2 : middle - i ~/ 2;
    final s = (h * .16).clamp(18.0, 30.0);
    return (spots: [for (var i = 0; i < n; i++) () { final off = place(i) - (n - 1) / 2; return (x: cx + off * step, y: base - min(10, h * .05) * (1 - pow(off / max(1, (n - 1) / 2), 2)), s: size); }()], lamp: (x: cx, y: room.top + s * .7, s: s), ground: base - size * .1);
  }
  final unit = min(min(w / 393, h / 470), 1.7);
  var size = _faces[min(n, 8) - 1] * unit * (n > 3 && w > h * 1.5 ? 1.2 : 1);
  final ry = min((h - size * _tall * 1.75 - _nameHigh * 2) / 2, 190 * unit), rx = min(w / 2 - size * .5 - 10, max(ry * (n > 5 ? 2.7 : 2), 150 * unit));
  final cy = room.bottom - _nameHigh - size * _tall / 2 - ry, lift = max(0, room.center.dy - (cy - size * .12)) * .5;
  var spots = [for (var i = 0; i < n; i++) () { final turn = pi * 2 * i / n; return (x: cx + rx * sin(turn), y: cy + lift + ry * cos(turn), s: size * (1 - .1 * (1 - cos(turn)))); }()];
  var near = 1.0; // sab se qareeb do logon ke darmiyan kitni jagah hai. 1 se kam: takra rahe hain
  for (var i = 0; i < n; i++) { for (var j = i + 1; j < n; j++) { final a = spots[i], b = spots[j], wide = (a.s + b.s) / 2; near = min(near, max((a.x - b.x).abs() / (wide * 1.06), ((a.y - b.y).abs() - _nameHigh) / (wide * _tall))); } }
  near = max(.35, near);
  if (near < 1) { size *= near; spots = [for (final p in spots) (x: p.x, y: p.y, s: p.s * near)]; }
  final top = spots.map((p) => p.y + p.s * _tall / 2).reduce(min);
  return (spots: spots, lamp: (x: cx, y: cy + lift + ry * .04, s: (size * .42).clamp(26.0, 58.0)), ground: n < 2 ? cy + lift : min(top - size * .2, cy + lift));
}

class _One extends _Body {
  _One(super.x, super.y, super.s);
  final v = ValueNotifier(0.0);
  var want = 0.0;
}

class CircleStage extends StatefulWidget {
  const CircleStage({super.key, required this.s, required this.folk, required this.here, required this.muted, required this.over, required this.loud, required this.laughs, required this.children});
  final Store s;
  final List<Mate> folk;
  final bool here, muted, over; // here: main bhi andar hoon (ghanti baj rahi ho to mera dhaaga abhi nahi bandha)
  final double Function(String who) loud;
  final ValueListenable<({String who, int at})> laughs;
  final List<Widget> Function(BuildContext context, CallSky sky) children;
  @override
  State<CircleStage> createState() => _CircleStageState();
}

class _CircleStageState extends State<CircleStage> with SingleTickerProviderStateMixin, _Beat {
  final _bodies = <String, _One>{};
  Seats? _seats;
  final _glad = <String, Timer>{};
  List<Mate> get _all => [(who: widget.s.username, stage: widget.here ? MateStage.on : MateStage.apart, hushed: widget.muted, rough: false), ...widget.folk];
  static bool tied(Mate m) => m.stage != MateStage.ringing && m.stage != MateStage.apart;
  int tintOf(String who) => widget.s.people[who]?.look?.colour ?? (who == widget.s.username ? widget.s.myTint : hue(Store.directId(widget.s.username, who)));

  @override
  void initState() { super.initState(); widget.laughs.addListener(_laugh); }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); still = calm(context); begin(); }
  @override
  void dispose() { widget.laughs.removeListener(_laugh); for (final t in _glad.values) { t.cancel(); } for (final b in _bodies.values) { b.v.dispose(); } super.dispose(); }
  void _laugh() {
    final who = widget.laughs.value.who;
    if (!_bodies.containsKey(who)) return;
    _glad[who]?.cancel();
    setState(() => _glad[who] = Timer(const Duration(milliseconds: 1500), () { if (mounted) setState(() => _glad.remove(who)); }));
    if (!still) { _bodies[who]!.vy = -300; wake(); }
  }
  @override
  bool hear() {
    var any = false;
    for (final m in _all) {
      final b = _bodies[m.who], v = tied(m) ? widget.loud(m.who) : 0.0;
      if (b == null) continue;
      b.want = v > _hush ? v : 0;
      any = any || b.want > 0;
    }
    return any;
  }
  @override
  bool draw(double dt) {
    final seats = _seats;
    if (seats == null) return false;
    var busy = false;
    for (final (i, m) in _all.indexed) {
      final b = _bodies[m.who], to = seats.spots[min(i, seats.spots.length - 1)];
      if (b == null) continue;
      if (dt == 0) { b..x = to.x..y = to.y..s = to.s..vx = b.vy = 0..v.value = 0; continue; }
      var moving = 0.0;
      for (var k = 0; k < 2; k++) { moving = b.pull(to.x, to.y, to.s, dt / 2, 130, 18); }
      b.v.value = _soften(b.v.value, b.want, dt);
      if (b.v.value < .004 && b.want == 0) b.v.value = 0;
      busy = busy || moving > .4 || b.v.value > .012 || b.want > 0;
    }
    return busy;
  }

  void _sit(Seats seats, List<Mate> all) {
    final first = _bodies.isEmpty, here = {for (final m in all) m.who};
    _bodies.removeWhere((who, _) => !here.contains(who));
    for (final (i, m) in all.indexed) { final to = seats.spots[i]; _bodies[m.who] ??= _One(to.x, still ? to.y : to.y + (first ? 26 : 60), to.s); }
    final same = _seats != null && listEquals(_seats!.spots, seats.spots);
    _seats = seats;
    if (still) { draw(0); } else if (!same || first) { WidgetsBinding.instance.addPostFrameCallback((_) => wake()); }
  }

  @override
  Widget build(BuildContext context) {
    final k = CallSky.of(context), p = Palette.of(context), all = _all, pad = MediaQuery.paddingOf(context);
    return LayoutBuilder(builder: (context, box) {
      final w = box.maxWidth, h = box.maxHeight, row = h < 460, big = w > 760;
      _sit(seatsFor(all.length, row ? Rect.fromLTRB(w * .36, max(12, pad.top), w - 62, h - 122 - pad.bottom) : Rect.fromLTRB(0, min((big ? 178.0 : 150.0) + max(0, pad.top - 14), h * .26), w, h - (big ? 148 : 134) - max(0, pad.bottom - 10)), row: row), all);
      final order = [for (final (i, m) in all.indexed) (i, m)]..sort((a, b) => _seats!.spots[a.$1].y.compareTo(_seats!.spots[b.$1].y));
      return ColoredBox(color: k.low, child: Stack(fit: StackFit.expand, clipBehavior: Clip.hardEdge, children: [
        RepaintBoundary(child: CustomPaint(painter: _Backdrop(k, p.isDark))),
        TweenAnimationBuilder(tween: Tween(end: _seats!.ground), duration: Duration(milliseconds: still ? 0 : 400), curve: Curves.easeOutCubic, builder: (_, y, _) => CustomPaint(painter: _Yard(this, k, p, y, row))),
        for (final (_, m) in order) AnimatedBuilder(key: ValueKey(m.who), animation: frame, child: _Seat(this, m, k), builder: (_, child) { final b = _bodies[m.who]!; return Positioned(left: b.x - 110, top: b.y - 90, width: 220, height: 200, child: child!); }),
        IgnorePointer(child: CustomPaint(painter: _Strings(this, k, p, all, row))),
        ...widget.children(context, k),
      ]));
    });
  }
}

class _Seat extends StatelessWidget {
  const _Seat(this.o, this.m, this.k);
  final _CircleStageState o;
  final Mate m;
  final CallSky k;
  @override
  Widget build(BuildContext context) {
    final s = o.widget.s, me = m.who == s.username, b = o._bodies[m.who]!, at = o._all.indexWhere((x) => x.who == m.who), size = o._seats!.spots[max(0, at)].s;
    final name = me ? 'You' : s.nameOf(m.who).split(' ').first, waits = m.stage == MateStage.ringing || m.stage == MateStage.joining, faded = m.stage == MateStage.ringing || (m.stage == MateStage.apart && !me);
    final says = [name, switch (m.stage) { MateStage.ringing => 'ringing', MateStage.joining => 'connecting', MateStage.again => 'reconnecting', MateStage.apart when !me => 'not connected', _ => '' }, if (m.hushed) 'muted'].where((x) => x.isNotEmpty).join(', ');
    return Semantics(label: says, excludeSemantics: true, child: TweenAnimationBuilder(
      tween: Tween(begin: o.still ? 1.0 : 0.0, end: 1.0), duration: const Duration(milliseconds: 420), curve: Curves.easeOut,
      builder: (_, a, child) => Opacity(opacity: a, child: child),
      child: Stack(clipBehavior: Clip.none, children: [
        Positioned(left: 110 - size * .38, top: 90 + size * _tall * .455, width: size * .76, height: size * .133, child: const DecoratedBox(decoration: ShapeDecoration(shape: OvalBorder(), color: Color(0x330a1230)))),
        Positioned(left: 110 - size / 2, top: 90 - size * .4755, child: ValueListenableBuilder(valueListenable: b.v,
          builder: (_, v, child) => Transform(alignment: const Alignment(0, .8), transform: Matrix4.identity()..scaleByDouble(1 + v * .07, 1 + v * .07, 1, 1)..rotateZ(v * (b.x > o._seats!.lamp.x ? -2 : 2) * pi / 180), child: child),
          child: AnimatedOpacity(opacity: faded ? .5 : m.stage == MateStage.again ? .72 : 1, duration: const Duration(milliseconds: 300), child: CallHead(s, m.who, size: size, tint: o.tintOf(m.who), asleep: m.stage == MateStage.ringing, glad: o._glad.containsKey(m.who), talk: b.v, zzz: k.on)))),
        Positioned(left: 0, right: 0, top: 90 + size * .476 + 5, child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          if (m.hushed) Padding(padding: const EdgeInsets.only(right: 4, bottom: 2), child: Ico('micOff', size: 16, colour: k.on)),
          if (!me && (m.rough || m.stage == MateStage.again || m.stage == MateStage.apart)) Padding(padding: const EdgeInsets.only(right: 4, bottom: 2), child: Ico('weak', size: 16, colour: k.on)),
          ConstrainedBox(constraints: BoxConstraints(maxWidth: size * (size < 60 ? 1.3 : 1.05)), child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.15), style: type(context, size < 60 ? 13.5 : 15, weight: FontWeight.w700, colour: k.on))),
          if (waits) Padding(padding: const EdgeInsets.only(left: 5), child: Dots(colour: k.on, size: 5)),
        ])),
      ]),
    ));
  }
}

class _Yard extends CustomPainter {
  _Yard(this.o, this.k, this.p, this.ground, this.row) : seats = o._seats!, super(repaint: o.frame);
  final _CircleStageState o;
  final CallSky k;
  final Palette p;
  final double ground;
  final bool row;
  final Seats seats;
  @override
  void paint(Canvas c, Size s) {
    void hill(double left, double top, double wide, double high, Color colour) => c.drawPath(Path()..addOval(Rect.fromLTWH(left, top, wide, high * 2))..addRect(Rect.fromLTWH(left, top + high, wide, 1500)), Paint()..color = colour);
    hill(s.width * .46, ground - (row ? 26 : 64), max(560, s.width * .78), 198, k.far);
    final wide = max(1180.0, s.width * 1.7);
    hill(s.width / 2 - wide / 2, ground, wide, 210, k.near);
    final loud = o._bodies.values.fold(0.0, (n, b) => max(n, b.v.value)), l = seats.lamp, at = Rect.fromCenter(center: Offset(l.x, l.y + (row ? 0 : l.s * .9)), width: min(620, s.width * 1.18), height: min(620, s.width * 1.18) / 1.7);
    final shine = k.dark ? Color.lerp(k.near, const Color(0xff8fa4ff), .52)! : Color.lerp(k.near, Colors.white, .34)!;
    c.save(); c.translate(at.center.dx, at.center.dy); c.scale(1, at.height / at.width);
    final r = at.width / 2;
    c.drawCircle(Offset.zero, r, Paint()..shader = RadialGradient(colors: [for (final a in const [1.0, .38, 0.0]) shine.withValues(alpha: a * (.55 + loud * .4))], stops: const [0, .52, 1]).createShader(Rect.fromCircle(center: Offset.zero, radius: r)));
    c.restore();
  }
  @override
  bool shouldRepaint(_Yard x) => x.k != k || x.ground != ground || x.seats != seats;
}

class _Strings extends CustomPainter {
  _Strings(this.o, this.k, this.p, this.all, this.row) : super(repaint: o.frame);
  final _CircleStageState o;
  final CallSky k;
  final Palette p;
  final List<Mate> all;
  final bool row;
  static const _n = 18;
  @override
  void paint(Canvas c, Size s) {
    final lamp = o._seats!.lamp;
    if (!row) c.drawLine(Offset(lamp.x, lamp.y), Offset(lamp.x, lamp.y + lamp.s * 1.15), _line(Color.lerp(k.near, Colors.black, .32)!, 7));
    var loud = 0.0, who = '';
    for (final m in all) {
      final b = o._bodies[m.who];
      if (b == null) continue;
      if (b.v.value > loud) { loud = b.v.value; who = m.who; }
      if (_CircleStageState.tied(m)) _tie(c, b, lamp, m);
    }
    final body = loud > .012 ? Palette.friends[o.tintOf(who)] : null;
    c.save(); c.translate(lamp.x, lamp.y); c.scale(lamp.s / 100);
    final halo = Paint()..color = (body ?? p.lamp).withValues(alpha: body == null ? .24 : .4), big = 1 + loud * .3;
    c.drawCircle(Offset.zero, 82 * big, halo); c.drawCircle(Offset.zero, 66 * big, halo);
    c.scale(1 + loud * .09);
    c.drawPath(svgPath('M-13 -51Q0 -60 13 -51L43 -29Q56 -20 51 -5L40 30Q35 45 19 45H-19Q-35 45 -40 30L-51 -5Q-56 -20 -43 -29z'), Paint()..color = p.isDark || p.paint != 'enclave' ? p.button : Palette.blue);
    c.drawPath(svgPath('M-8 -33Q0 -39 8 -33L27 -19Q35 -13 32 -4L25 18Q22 27 13 27H-13Q-22 27 -25 18L-32 -4Q-35 -13 -27 -19z'), Paint()..color = p.lamp);
    c.restore();
  }
  /// Dabba munh ke paas, dhaaga us se batti tak. Awaz batti ki taraf chalti hai.
  void _tie(Canvas c, _One b, Spot lamp, Mate m) {
    final size = b.s, v = b.v.value, gap = lamp.x - b.x, under = gap.abs() < size * .2; // batti ke bilkul aage ya peeche: dhaaga bahar se ghoom kar jaye, apne chehre aur naam ke upar se nahi
    final side = under ? (b.y > lamp.y ? 1.0 : -1.0) : gap.sign, by = max(.24, size / 150);
    final from = Offset(b.x + side * size * (under ? .5 : .43), b.y + size * .17), end = Offset(lamp.x + (-gap / 60).clamp(-1, 1) * lamp.s * .3, lamp.y + (b.y > lamp.y ? lamp.s * .2 : -lamp.s * .1)), way = end - from, long = max(1.0, way.distance);
    final sag = min(34, long * .17) * (1 - v * .5), mid = Offset(under ? from.dx + side * size * .24 : (from.dx + end.dx) / 2 + side * min(10, long * .05), (from.dy + end.dy) / 2 + (under ? 0 : sag));
    final lean = (mid - from).direction, tail = from + Offset.fromDirection(lean, 13 * by), pts = <Offset>[];
    for (var i = 0; i <= _n; i++) {
      final u = i / _n, w = 1 - u, wave = v * sin(u * min(26, long / 7) - o.t * 21) * min(11, long * .07) * pow(sin(pi * u).abs(), .8);
      pts.add(tail * (w * w) + mid * (2 * w * u) + end * (u * u) + Offset(-way.dy / long * wave, way.dx / long * wave));
    }
    final d = _curve(pts), tint = o.tintOf(m.who), loose = m.stage != MateStage.on;
    if (v > .01) c.drawPath(d, _line(Palette.friends[tint].withValues(alpha: v * .6), 12));
    c.drawPath(loose ? _dashed(d, 9, 9) : m.rough ? _dashed(d, 20, 7) : d, _line(k.cord.withValues(alpha: loose ? .5 : o.widget.over ? .45 : 1), 3));
    _cup(c, from, lean * 57.3 - 90, tint, by: by, lift: 0);
  }
  @override
  bool shouldRepaint(_Strings x) => true;
}
