// Neeche se aane wale menu ke tukre: upar chaar khane, neeche qataarein. (web: Menu.tsx)
import 'package:material_ui/material_ui.dart';

import 'character.dart' show PentagonBorder;
import 'ico.dart';
import 'page.dart' show Press;
import 'theme.dart';
import 'buzz.dart';

Future<T?> menuSheet<T>(BuildContext context, WidgetBuilder builder) => showModalBottomSheet<T>(
      context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (context) => SafeArea(top: false, child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(14, 0, 14, 12), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [builder(context)]))));

class Tiles extends StatelessWidget {
  const Tiles(this.all, {super.key});
  final List<(String icon, String label, bool loud, VoidCallback onTap)> all;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(padding: const EdgeInsets.only(bottom: 6), child: Row(children: [
      for (final (n, (icon, label, loud, onTap)) in all.indexed) Expanded(child: Padding(padding: EdgeInsets.only(left: n > 0 ? 6 : 0), child: Press(label: label, onTap: onTap, child: Container(
        padding: const EdgeInsets.fromLTRB(2, 12, 2, 8), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(16)),
        child: Column(children: [Ico(icon, size: 23, colour: loud ? p.wrong : p.ink), const SizedBox(height: 5), Text(label, maxLines: 1, style: type(context, 15, weight: FontWeight.w600, colour: loud ? p.wrong : p.ink))]),
      )))),
    ]));
  }
}

class Act extends StatelessWidget {
  const Act(this.icon, this.label, this.onTap, {super.key, this.loud = false, this.end});
  final String icon, label;
  final VoidCallback onTap;
  final bool loud;
  final Widget? end;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), ink = loud ? p.wrong : p.ink;
    return Material(type: MaterialType.transparency, borderRadius: BorderRadius.circular(14), clipBehavior: Clip.antiAlias, child: InkWell(onTap: onTap, child: Padding(padding: const EdgeInsets.fromLTRB(12, 12, 12, 10), child: Row(children: [
      Ico(icon, size: 23, colour: ink), const SizedBox(width: 15), Expanded(child: Text(label, style: type(context, 18, weight: FontWeight.w600, colour: ink))), ?end,
    ]))));
  }
}

/// Chhe tayar reactions, aur "+" se saare emoji.
class QuickReact extends StatelessWidget {
  const QuickReact({super.key, required this.given, required this.onPick, this.onMore});
  final String? given;
  final ValueChanged<String> onPick;
  final VoidCallback? onMore;
  static const quick = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), g = given, list = g != null && !quick.contains(g) ? [g, ...quick.take(5)] : quick; // apna reaction hamesha samne, taake hat sake
    return Container(margin: const EdgeInsets.only(bottom: 10), padding: const EdgeInsets.only(bottom: 10), decoration: BoxDecoration(border: Border(bottom: BorderSide(color: p.line, width: 2))), child: Row(children: [
      for (final e in list) Expanded(child: Press(label: 'React with $e', chosen: e == g, by: .8, onTap: () { Buzz.selectionClick(); onPick(e); }, child: Container(height: 48, alignment: Alignment.center, decoration: BoxDecoration(color: e == g ? p.own : null, borderRadius: BorderRadius.circular(14)), child: Text(e, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 28, height: 1.15))))),
      if (onMore != null) Expanded(child: Press(label: 'More reactions', by: .85, onTap: onMore!, child: Container(height: 48, alignment: Alignment.center, decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(14)), child: Ico('plus', size: 23, colour: p.soft)))),
    ]));
  }
}

/// Haan ya na wala paanch-kona.
class Pick extends StatelessWidget {
  const Pick(this.on, {super.key, required this.colour, this.ink = Colors.white, this.size = 28});
  final bool on;
  final Color colour, ink;
  final double size;
  @override
  Widget build(BuildContext context) => AnimatedContainer(duration: const Duration(milliseconds: 150), width: size, height: size * .95, alignment: const Alignment(0, .2),
      decoration: ShapeDecoration(shape: const PentagonBorder(), color: on ? colour : Color.lerp(Palette.of(context).soft, Palette.of(context).sheet, .6)!), child: on ? Ico('one', size: size * .6, colour: ink, width: 3.2) : null);
}
