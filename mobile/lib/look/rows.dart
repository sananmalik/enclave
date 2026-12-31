// Settings ke mushtarka hisse: safha, dabba, qatar, switch, aur upar ka bara card. (web: Settings.tsx Group/Opt, style.css .set-*)
import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'buzz.dart';
import 'character.dart' show PentagonBorder;
import 'ico.dart';
import 'page.dart' show Press;
import 'theme.dart';

final _tones = <(int, bool), (Color, Color)>{};
/// Nishan ke paanch-kone ka rang aur us par siyahi. `tone` rang ka zaviya hai (0 se 360).
(Color back, Color ink) toned(int tone, bool dark) => _tones[(tone, dark)] ??= dark ? (oklch(.44, .08, tone * 1.0), oklch(.93, .05, tone * 1.0)) : (oklch(.9, .055, tone * 1.0), oklch(.42, .11, tone * 1.0));

const _goodDay = Color(0xff24764b), _goodNight = Color(0xff8fdcae), _todoDay = Color(0xffa84d08), _todoNight = Color(0xffffb27d);
Color goodInk(Palette p) => p.isDark ? _goodNight : _goodDay;
Color todoInk(Palette p) => p.isDark ? _todoNight : _todoDay;

class Toned extends StatelessWidget {
  const Toned(this.icon, this.tone, {super.key, this.size = 40});
  final String icon;
  final int tone;
  final double size;
  @override
  Widget build(BuildContext context) {
    final (back, ink) = toned(tone, Palette.of(context).isDark);
    return Container(width: size, height: size * .95, alignment: const Alignment(0, .12), decoration: ShapeDecoration(shape: const PentagonBorder(), color: back), child: Ico(icon, size: size / 2, colour: ink));
  }
}

/// Settings ke andar ka har safha: wapsi, naam, phir dabbe. Sab qatarein maujood rehti hain, taake talash door wali tak bhi pohanch sake.
class SetPage extends StatelessWidget {
  const SetPage({super.key, required this.title, required this.children, this.foot, this.scroll, this.onBack});
  final String title;
  final List<Widget> children;
  final Widget? foot;
  final ScrollController? scroll;
  final VoidCallback? onBack;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), pad = MediaQuery.paddingOf(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: Scaffold(body: Stack(children: [
      Column(children: [
        PageHead(title, onBack: onBack),
        Expanded(child: _Soft(child: SingleChildScrollView(controller: scroll, keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, padding: EdgeInsets.fromLTRB(14, 6, 14, pad.bottom + (foot == null ? 28 : 110)), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)))),
      ]),
      if (foot != null) Positioned(left: 14, right: 14, bottom: MediaQuery.viewInsetsOf(context).bottom > 0 ? 10 : pad.bottom + 12, child: foot!),
    ])));
  }
}

/// Safhe ka upar wala hissa: wapsi, naam, aur dayein koi button.
class PageHead extends StatelessWidget {
  const PageHead(this.title, {super.key, this.onBack, this.end});
  final String title;
  final VoidCallback? onBack;
  final Widget? end;
  @override
  Widget build(BuildContext context) => Padding(padding: EdgeInsets.fromLTRB(8, MediaQuery.paddingOf(context).top + 6, end == null ? 18 : 14, 6), child: Row(children: [
        Press(label: 'Back', by: .86, onTap: onBack ?? () => Navigator.maybePop(context), child: SizedBox(width: 46, height: 46, child: Center(child: Ico('back', size: 22, colour: Palette.of(context).ink)))),
        const SizedBox(width: 4),
        Expanded(child: Semantics(header: true, child: Padding(padding: const EdgeInsets.only(top: 3), child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 23, weight: FontWeight.w700, height: 1.2))))),
        ?end,
      ]));
}

/// Khaali safha: nishan, aik satar, aur us ka matlab.
class Nothing extends StatelessWidget {
  const Nothing(this.icon, this.tone, this.title, this.text, {super.key});
  final String icon, title, text;
  final int tone;
  @override
  Widget build(BuildContext context) => Center(child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(40, 0, 40, 80), child: Column(mainAxisSize: MainAxisSize.min, children: [
        Toned(icon, tone, size: 84), const SizedBox(height: 16),
        Text(title, textAlign: TextAlign.center, style: type(context, 20, weight: FontWeight.w700, height: 1.25)), const SizedBox(height: 3),
        Text(text, textAlign: TextAlign.center, style: type(context, 16.5, colour: Palette.of(context).soft, height: 1.35)),
      ])));
}

/// Scroll karte waqt upar ka kinara narmi se dhundla: cheezein naam ke neeche saaf kati hui nahi lagtin.
class _Soft extends StatelessWidget {
  const _Soft({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final ground = Palette.of(context).ground;
    return Stack(children: [
      child,
      Positioned(left: 0, right: 0, top: 0, height: 8, child: IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [ground, ground.withValues(alpha: 0)]))))),
    ]);
  }
}

class Group extends StatelessWidget {
  const Group({super.key, this.title, required this.children, this.hint, this.first = false});
  final String? title, hint;
  final List<Widget> children;
  final bool first;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(padding: EdgeInsets.only(top: first ? 0 : 17), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (title != null) Padding(padding: const EdgeInsets.fromLTRB(14, 0, 14, 7), child: Semantics(header: true, child: Text(title!, style: type(context, 15, weight: FontWeight.w600, colour: p.soft)))),
      if (children.isNotEmpty) Container(padding: const EdgeInsets.all(5), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)),
      if (hint != null) Padding(padding: const EdgeInsets.fromLTRB(14, 8, 14, 0), child: Text(hint!, style: type(context, 15, colour: p.soft, height: 1.35))),
    ]));
  }
}

enum Say { plain, good, todo }

/// Aik qatar.
class Opt extends StatelessWidget {
  const Opt(this.icon, this.tone, this.title, {super.key, this.note, this.how = Say.plain, this.danger = false, this.onTap, this.end, this.arrow, this.toggled, this.big = false, this.mark});
  final String icon, title;
  final int tone;
  final String? note, mark;
  final Say how;
  final bool danger, big;
  final VoidCallback? onTap;
  final Widget? end;
  final bool? arrow, toggled;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final body = Padding(padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7), child: ConstrainedBox(constraints: const BoxConstraints(minHeight: 42), child: Row(children: [
      Toned(icon, tone), const SizedBox(width: 13),
      Expanded(child: Padding(padding: const EdgeInsets.only(top: 2), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        _marked(title, mark, type(context, 17, weight: FontWeight.w600, height: 1.25, colour: danger ? p.wrong : p.ink), p),
        if (note != null) Text(note!, style: type(context, 14.5, height: 1.3, weight: how == Say.plain ? FontWeight.w500 : FontWeight.w600, colour: switch (how) { Say.good => goodInk(p), Say.todo => todoInk(p), _ => p.soft })),
      ]))),
      if (end != null) Padding(padding: const EdgeInsets.only(left: 10), child: end) else if (arrow ?? (onTap != null && !danger)) Padding(padding: const EdgeInsets.only(left: 8), child: Transform.flip(flipX: true, child: Ico('back', size: 17, colour: p.soft))),
    ])));
    if (onTap == null) return body;
    return MergeSemantics(child: Semantics(button: toggled == null, toggled: toggled, child: Material(type: MaterialType.transparency, child: InkWell(borderRadius: BorderRadius.circular(19), onTap: onTap, child: body))));
  }
}

Widget _marked(String text, String? word, TextStyle style, Palette p) {
  final at = word == null || word.isEmpty ? -1 : text.toLowerCase().indexOf(word);
  if (at < 0) return Text(text, style: style);
  return Text.rich(TextSpan(style: style, children: [TextSpan(text: text.substring(0, at)), TextSpan(text: text.substring(at, at + word!.length), style: TextStyle(backgroundColor: p.lamp.withValues(alpha: p.isDark ? .35 : .55))), TextSpan(text: text.substring(at + word.length))]));
}

/// Switch: paanch-kona sarakta hai.
class Flip extends StatelessWidget {
  const Flip(this.on, {super.key, this.able = true});
  final bool on, able;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), t = Duration(milliseconds: calm(context) ? 0 : 220);
    return Opacity(opacity: able ? 1 : .45, child: AnimatedContainer(duration: t, width: 48, height: 28, padding: const EdgeInsets.symmetric(horizontal: 4), decoration: BoxDecoration(color: on ? p.button : p.soft.withValues(alpha: .38), borderRadius: BorderRadius.circular(14)),
        child: AnimatedAlign(duration: t, curve: Curves.easeOutBack, alignment: on ? Alignment.centerRight : Alignment.centerLeft, child: const SizedBox(width: 21, height: 20, child: DecoratedBox(decoration: ShapeDecoration(shape: PentagonBorder(), color: Colors.white))))));
  }
}

class Turn extends StatelessWidget {
  const Turn(this.icon, this.tone, this.title, {super.key, this.note, required this.on, required this.onTap, this.able = true});
  final String icon, title;
  final int tone;
  final String? note;
  final bool on, able;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Opt(icon, tone, title, note: note, toggled: on, arrow: false, onTap: able ? () { Buzz.selectionClick(); onTap(); } : null, end: Flip(on, able: able));
}

/// Aik mein se aik: khane barabar barabar.
class Seg<T> extends StatelessWidget {
  const Seg({super.key, required this.all, required this.now, required this.onTap, this.lamp = false, this.columns});
  final List<(T, String)> all;
  final T? now;
  final ValueChanged<T> onTap;
  final bool lamp;
  final int? columns;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), n = columns ?? all.length;
    Widget one((T, String) x) {
      final on = x.$1 == now;
      final back = on ? (lamp ? p.lamp : p.isDark ? Color.lerp(p.box, Colors.white, .22)! : Colors.white) : (lamp ? p.field : p.field.withValues(alpha: 0));
      return Expanded(child: Press(label: x.$2, chosen: on, by: .96, onTap: () { if (on) return; Buzz.selectionClick(); onTap(x.$1); }, child: AnimatedContainer(
        duration: Duration(milliseconds: calm(context) ? 0 : 180), constraints: const BoxConstraints(minHeight: 40), alignment: Alignment.center, padding: const EdgeInsets.fromLTRB(4, 3, 4, 1),
        decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(lamp ? 17 : 16)),
        child: Text(x.$2, textAlign: TextAlign.center, maxLines: 2, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.2), style: type(context, 16, weight: FontWeight.w600, height: 1.15, colour: on && lamp ? p.onLamp : on || lamp ? p.ink : p.soft)))));
    }
    final rows = [for (var i = 0; i < all.length; i += n) all.sublist(i, i + n > all.length ? all.length : i + n)];
    final inner = Column(mainAxisSize: MainAxisSize.min, children: [for (final (i, r) in rows.indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : 7), child: IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final (j, x) in r.indexed) ...[if (j > 0) SizedBox(width: lamp ? 7 : 2), one(x)]])))]);
    return lamp ? inner : Container(padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(20)), child: inner);
  }
}

/// Chhota button: peela (main) ya halka.
class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, this.icon, required this.onTap, this.main = false, this.high = 42, this.wide = false, this.ground, this.ink, this.wrong = false});
  final Color? ink;
  final String label;
  final String? icon;
  final VoidCallback? onTap;
  final bool main, wide, wrong;
  final double high;
  final Color? ground;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), ink = this.ink ?? (main ? p.onLamp : wrong ? p.wrong : p.ink);
    return Opacity(opacity: onTap == null ? .45 : 1, child: Press(label: label, by: .94, onTap: onTap == null ? () {} : () { Buzz.selectionClick(); onTap!(); }, child: Container(
      constraints: BoxConstraints(minHeight: high), padding: EdgeInsets.fromLTRB(icon == null ? high * .42 : high * .34, 4, high * .42, 2), decoration: BoxDecoration(color: main ? p.lamp : ground ?? p.field, borderRadius: BorderRadius.circular(high / 2)),
      child: Row(mainAxisSize: wide ? MainAxisSize.max : MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
        if (icon != null) Padding(padding: const EdgeInsets.only(right: 7, bottom: 2), child: Ico(icon!, size: 19, colour: ink)),
        Flexible(child: Text(label, textAlign: TextAlign.center, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.25), style: type(context, high > 40 ? 16.5 : 15.5, weight: FontWeight.w600, height: 1.2, colour: ink))),
      ]),
    )));
  }
}

/// Upar ka bara card, kisi rang mein.
class Top extends StatelessWidget {
  const Top({super.key, required this.tint, required this.child, this.pad = const EdgeInsets.fromLTRB(18, 18, 18, 18)});
  final int tint;
  final Widget child;
  final EdgeInsets pad;
  static Color colour(Palette p, int tint, [double by = .3]) => Color.lerp(p.box, Palette.friends[tint], by)!;
  @override
  Widget build(BuildContext context) => AnimatedContainer(duration: const Duration(milliseconds: 300), padding: pad, decoration: BoxDecoration(color: colour(Palette.of(context), tint), borderRadius: BorderRadius.circular(28)), child: child);
}

/// Aik lamba kaam waqt le to upar kuch na ho; bas pehla jawab aane tak khaali dabba halka sa saans leta hai.
class Waiting extends StatefulWidget {
  const Waiting({super.key, this.rows = 2});
  final int rows;
  @override
  State<Waiting> createState() => _WaitingState();
}

class _WaitingState extends State<Waiting> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));
  Timer? _later;
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (!calm(context)) _later ??= Timer(const Duration(milliseconds: 150), () { if (mounted) _t.repeat(reverse: true); }); }
  @override
  void dispose() { _later?.cancel(); _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    Widget bar(double w, double h, double r) => Container(width: w, height: h, decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(r)));
    return Semantics(label: 'Loading', child: FadeTransition(opacity: Tween(begin: 1.0, end: .45).animate(_t), child: Column(children: [for (var i = 0; i < widget.rows; i++) Padding(padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9), child: Row(children: [
      Container(width: 40, height: 38, decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.field)), const SizedBox(width: 13),
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [bar(130.0 - i * 18, 13, 7), const SizedBox(height: 8), bar(190.0 - i * 24, 10, 5)]),
    ]))])));
  }
}
