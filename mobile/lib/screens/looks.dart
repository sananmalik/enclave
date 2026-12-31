// Settings > Appearance: har chunao ki tasveer samne, taake dabane se pehle pata ho kya milega. Sab isi phone par. (web: dialogs/SetLook.tsx)
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/buzz.dart';
import '../look/character.dart' show PentagonBorder;
import '../look/page.dart' show Press;
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/skin.dart';

const _names = {'enclave': 'Enclave', 'ocean': 'Ocean', 'forest': 'Forest', 'grape': 'Grape', 'rose': 'Rose', 'clay': 'Clay'};
String paintName(String paint) => _names[paint] ?? 'Enclave';
const _sizes = {'small': 'Small', 'normal': 'Normal', 'large': 'Large', 'huge': 'Largest'};

class Looks extends StatelessWidget {
  const Looks({super.key});
  @override
  Widget build(BuildContext context) {
    final skin = Home.skinOf(context), s = Home.of(context);
    return SetPage(title: 'Appearance', children: [ListenableBuilder(listenable: skin, builder: (context, _) {
      final day = skin.mode == ThemeMode.light;
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Spot('mode', child: Group(first: true, title: 'Light or dark', children: [_Cards(columns: 3, gap: 8, children: [
          for (final (mode, name) in const [(ThemeMode.light, 'Light'), (ThemeMode.dark, 'Dark'), (ThemeMode.system, 'Same as phone')])
            _Card(name, on: skin.mode == mode, onTap: () => skin.set(mode: mode), child: SizedBox(height: 82, width: double.infinity, child: CustomPaint(painter: _Room(mode)))),
        ])])),
        Spot('paints', child: Group(title: 'Colours', children: [_Cards(columns: 3, gap: 4, children: [
          for (final MapEntry(:key, value: name) in _names.entries) _Card(name, on: skin.paint == key, onTap: () => skin.set(paint: key), child: Padding(padding: const EdgeInsets.only(top: 3), child: SizedBox(width: 50, height: 48, child: CustomPaint(painter: _Split(key))))),
        ])])),
        Spot('size', child: Group(title: 'Text size', children: [_Size(skin, tint: s.myTint)])),
        Group(title: 'Home screen', hint: 'Appearance is saved on this phone only.', children: [
          Spot('list', child: _Cards(columns: 2, gap: 8, children: [
            for (final (large, name) in const [(true, 'Large'), (false, 'List')]) _Card(name, on: skin.large == large, onTap: () => skin.set(large: large), child: SizedBox(height: 78, width: double.infinity, child: CustomPaint(painter: _Plan(large, Palette.of(context).soft)))),
          ])),
          Spot('stars', child: Turn('star', 60, 'Stars at night', note: day ? 'Only when it is dark' : null, on: skin.stars, able: !day, onTap: () => skin.set(stars: !skin.stars))),
          Spot('black', child: Turn('sun', 255, 'Pure black when dark', note: 'Easier on the eyes, and saves battery on AMOLED screens', on: skin.black, able: !day, onTap: () => skin.set(black: !skin.black))),
          Spot('buzz', child: Turn('bell', 155, 'Vibrate on touch', on: skin.buzz, onTap: () { skin.set(buzz: !skin.buzz); Buzz.mediumImpact(); })),
        ]),
      ]);
    })]);
  }
}

class _Cards extends StatelessWidget {
  const _Cards({required this.columns, required this.gap, required this.children});
  final int columns;
  final double gap;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.all(6), child: Column(children: [for (var i = 0; i < children.length; i += columns) Padding(padding: EdgeInsets.only(top: i > 0 ? gap : 0), child: IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (var j = i; j < i + columns; j++) ...[if (j > i) SizedBox(width: gap), Expanded(child: children[j])],
      ])))]));
}

class _Card extends StatelessWidget {
  const _Card(this.name, {required this.on, required this.onTap, required this.child});
  final String name;
  final bool on;
  final VoidCallback onTap;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Press(label: name, chosen: on, by: .96, onTap: () { if (on) return; Buzz.selectionClick(); onTap(); }, child: AnimatedContainer(
      duration: Duration(milliseconds: calm(context) ? 0 : 180), padding: const EdgeInsets.fromLTRB(8, 8, 8, 5),
      decoration: BoxDecoration(color: on ? p.field : p.field.withValues(alpha: 0), borderRadius: BorderRadius.circular(20), border: Border.all(width: 2.5, color: on ? p.lamp : p.lamp.withValues(alpha: 0))),
      child: Column(children: [child, const SizedBox(height: 7), Text(name, textAlign: TextAlign.center, style: type(context, 15.5, weight: FontWeight.w600, height: 1.2, colour: on ? p.ink : p.soft))]),
    ));
  }
}

/// Aik chhoti si chat, din ki ya raat ki.
class _Room extends CustomPainter {
  const _Room(this.mode);
  final ThemeMode mode;
  @override
  void paint(Canvas c, Size s) {
    c.clipRRect(RRect.fromRectAndRadius(Offset.zero & s, const Radius.circular(14)));
    void half(bool dark) {
      c.drawColor(Color(dark ? 0xff0e1429 : 0xffe6edf7), BlendMode.src);
      final wide = (s.width - 20) * .6, top = (s.height - 57) / 2;
      for (var i = 0; i < 3; i++) {
        final box = Rect.fromLTWH(i == 1 ? s.width - 10 - wide : 10, top + i * 21, wide, 15);
        c.drawRRect(RRect.fromRectAndRadius(box, const Radius.circular(8)), Paint()..color = Color(i == 1 ? (dark ? 0xff7a4d73 : 0xfff9c9dd) : dark ? 0xff2a345d : 0xffffffff));
      }
    }
    if (mode != ThemeMode.dark) half(false);
    if (mode == ThemeMode.light) return;
    if (mode == ThemeMode.system) c.clipPath(Path()..moveTo(s.width * .5 + 11, 0)..lineTo(s.width, 0)..lineTo(s.width, s.height)..lineTo(s.width * .5 - 11, s.height)..close());
    half(true);
  }
  @override
  bool shouldRepaint(_Room o) => o.mode != mode;
}

class _Split extends CustomPainter {
  const _Split(this.name);
  final String name;
  @override
  void paint(Canvas c, Size s) {
    final (tone, glow) = paints[name] ?? (262.0, 88.0);
    final box = Offset.zero & s;
    c.clipPath(const PentagonBorder().getOuterPath(box));
    c.drawRect(box, Paint()..color = oklch(.55, .16, tone));
    // 125 darje ka kata hua kinara, jaisa web mein.
    final way = Offset(sin(125 * pi / 180), -cos(125 * pi / 180)), side = Offset(-way.dy, way.dx), mid = box.center;
    c.drawPath(Path()..addPolygon([mid + side * 80, mid - side * 80, mid - side * 80 + way * 80, mid + side * 80 + way * 80], true), Paint()..color = oklch(.86, .13, glow));
  }
  @override
  bool shouldRepaint(_Split o) => o.name != name;
}

/// Ghar ki fehrist ka naqsha: bare chehre, ya qataarein.
class _Plan extends CustomPainter {
  const _Plan(this.large, this.ink);
  final bool large;
  final Color ink;
  @override
  void paint(Canvas c, Size s) {
    final pen = Paint()..color = ink.withValues(alpha: large ? .55 : .42);
    if (!large) { for (var i = 0; i < 4; i++) { c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(s.width * .16, (s.height - 58) / 2 + i * 16, s.width * .68, 10), const Radius.circular(5)), pen); } return; }
    final gap = min(16.0, (s.width - 90) / 2), left = (s.width - 90 - gap * 2) / 2;
    for (var i = 0; i < 6; i++) { c.drawPath(const PentagonBorder().getOuterPath(Rect.fromLTWH(left + i % 3 * (30 + gap), (s.height - 63) / 2 + i ~/ 3 * 35, 30, 28)), pen); }
  }
  @override
  bool shouldRepaint(_Plan o) => o.large != large || o.ink != ink;
}

/// Ungli ke sath paanch-kona sarakta hai aur namoona usi waqt badalta hai; poori app tab badalti hai jab chhoro, warna sarakna atakta hai.
class _Size extends StatefulWidget {
  const _Size(this.skin, {required this.tint});
  final Skin skin;
  final int tint;
  @override
  State<_Size> createState() => _SizeState();
}

class _SizeState extends State<_Size> {
  static final _all = Skin.sizes.keys.toList();
  double? _drag; // 0 se 3
  int get _now => _drag?.round() ?? _all.indexOf(widget.skin.size);
  void _to(double x, double wide) {
    final next = ((x - 18) / (wide - 36) * 3).clamp(0.0, 3.0), was = _now;
    setState(() => _drag = next);
    if (_now != was) Buzz.selectionClick();
  }
  void _set(int i) { setState(() => _drag = null); if (_all[i] != widget.skin.size) widget.skin.set(size: _all[i]); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), at = _now, name = _sizes[_all[at]]!, plain = MediaQuery.textScalerOf(context).scale(1) / widget.skin.text;
    return Padding(padding: const EdgeInsets.fromLTRB(16, 14, 16, 10), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      ExcludeSemantics(child: Align(alignment: Alignment.centerRight, child: Container(
        padding: const EdgeInsets.fromLTRB(15, 9, 15, 7), decoration: BoxDecoration(color: p.mine(widget.tint), borderRadius: const BorderRadius.only(topLeft: Radius.circular(18), topRight: Radius.circular(18), bottomLeft: Radius.circular(18), bottomRight: Radius.circular(6))),
        child: AnimatedDefaultTextStyle(duration: Duration(milliseconds: calm(context) ? 0 : 140), style: DefaultTextStyle.of(context).style.merge(type(context, 18, height: 1.35)).copyWith(fontSize: 18 * plain * Skin.sizes[_all[at]]!), child: const Text('See you all on Saturday', textScaler: TextScaler.noScaling)),
      ))),
      const SizedBox(height: 12),
      Row(children: [
        Text('A', textScaler: TextScaler.noScaling, style: type(context, 15, weight: FontWeight.w600)), const SizedBox(width: 12),
        Expanded(child: LayoutBuilder(builder: (context, box) {
          final wide = box.maxWidth, spot = _drag ?? at.toDouble();
          return Semantics(
            slider: true, label: 'Text size', value: name, increasedValue: _sizes[_all[min(3, at + 1)]], decreasedValue: _sizes[_all[max(0, at - 1)]], onIncrease: () => _set(min(3, at + 1)), onDecrease: () => _set(max(0, at - 1)),
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTapUp: (d) { _to(d.localPosition.dx, wide); _set(_now); },
              onHorizontalDragStart: (d) => _to(d.localPosition.dx, wide), onHorizontalDragUpdate: (d) => _to(d.localPosition.dx, wide), onHorizontalDragEnd: (_) => _set(_now), onHorizontalDragCancel: () { if (_drag != null) _set(_now); },
              child: SizedBox(height: 44, child: Stack(alignment: Alignment.centerLeft, children: [
                Container(height: 6, margin: const EdgeInsets.symmetric(horizontal: 6), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(3))),
                for (var i = 0; i < 4; i++) Positioned(left: 18 + i * (wide - 36) / 3 - 2, child: Container(width: 4, height: 4, decoration: BoxDecoration(color: p.soft.withValues(alpha: .4), shape: BoxShape.circle))),
                AnimatedPositioned(duration: Duration(milliseconds: _drag != null || calm(context) ? 0 : 260), curve: Curves.easeOutBack, left: spot / 3 * (wide - 36), child: AnimatedScale(scale: _drag != null ? 1.14 : 1, duration: const Duration(milliseconds: 140), child: Container(width: 36, height: 34, decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.lamp)))),
              ])),
            ),
          );
        })),
        const SizedBox(width: 12), Text('A', textScaler: TextScaler.noScaling, style: type(context, 25, weight: FontWeight.w700)),
      ]),
      Center(child: Text(name, style: type(context, 15, colour: p.soft))),
    ]));
  }
}
