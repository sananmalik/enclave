// Ghar ke charon safhon ka dhancha: upar aasman ya naam, neeche menu ke liye jagah, aur scroll par upar ki patti.
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../main.dart';
import '../net/failure.dart';
import '../screens/account.dart' show openPage;
import '../screens/you.dart';
import '../state/store.dart';
import 'face.dart';
import 'ico.dart';
import 'parts.dart';
import 'theme.dart';
import 'buzz.dart';

/// Menu kitni jagah leta hai: 66 menu, 12 neeche.
const dockHigh = 66.0;
double dockGap(BuildContext context) { final low = MediaQuery.viewPaddingOf(context).bottom; return low > 12 ? low : 12; }

/// Dabane par halka sa dabta hai aur wapas uchhalta hai.
class Press extends StatefulWidget {
  const Press({super.key, required this.label, required this.onTap, required this.child, this.by = .95, this.chosen, this.onHold});
  final String label;
  final VoidCallback onTap;
  final Widget child;
  final double by;
  final bool? chosen;
  final VoidCallback? onHold;
  @override
  State<Press> createState() => _PressState();
}

class _PressState extends State<Press> {
  var _down = false;
  void _set(bool v) { if (_down != v) setState(() => _down = v); }
  @override
  Widget build(BuildContext context) => Semantics(button: true, selected: widget.chosen, label: widget.label, excludeSemantics: true, onTap: widget.onTap, onLongPress: widget.onHold, child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => _set(true), onTapUp: (_) => _set(false), onTapCancel: () => _set(false), onTap: widget.onTap, onLongPress: widget.onHold,
        child: AnimatedScale(scale: _down ? widget.by : 1, duration: Duration(milliseconds: calm(context) ? 0 : _down ? 90 : 320), curve: _down ? Curves.easeOut : Curves.easeOutBack, child: widget.child),
      ));
}

/// Apna kirdaar: Settings ka darwaza.
class MyDoor extends StatelessWidget {
  const MyDoor({super.key});
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return Press(label: 'Settings', by: .92, onTap: () { Buzz.selectionClick(); openPage(context, const You()); }, child: SizedBox(width: 54, height: 52, child: Stack(clipBehavior: Clip.none, children: [
      Positioned(left: 2, top: 2, child: Face.person(s, s.username, size: 50)),
      Positioned(right: -2, bottom: -1, child: Container(width: 22, height: 22, alignment: Alignment.center, decoration: BoxDecoration(color: p.sheet, shape: BoxShape.circle), child: Ico('settings', size: 15, colour: p.ink))),
    ])));
  }
}

/// Aasman na ho to safhe ka naam seedha deewar par.
class PlainHead extends StatelessWidget {
  const PlainHead(this.title, this.under, {super.key, this.end});
  final String title, under;
  final Widget? end;
  @override
  Widget build(BuildContext context) => Padding(padding: EdgeInsets.fromLTRB(18, MediaQuery.paddingOf(context).top + 14, 18, 0), child: Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Semantics(header: true, child: Text(title, style: type(context, 26, weight: FontWeight.w800, height: 1.12))),
          const SizedBox(height: 3),
          Text(under, style: type(context, 15.5, colour: Palette.of(context).soft)),
        ])),
        ?end, const SizedBox(width: 12), const MyDoor(),
      ]));
}

/// Hisse ka naam: "This week", "Say hello".
class Heading extends StatelessWidget {
  const Heading(this.label, {super.key, this.end, this.pad = const EdgeInsets.fromLTRB(26, 18, 26, 8)});
  final String label;
  final String? end;
  final EdgeInsets pad;
  @override
  Widget build(BuildContext context) => Padding(padding: pad, child: Row(children: [
        Expanded(child: Semantics(header: true, child: Text(label, style: type(context, 19, weight: FontWeight.w700, height: 1.2)))),
        if (end != null) Text(end!, style: type(context, 15, weight: FontWeight.w700)),
      ]));
}

/// Gol konon wala dabba jis mein qataarein hoti hain.
class Box extends StatelessWidget {
  const Box({super.key, required this.children, this.margin = const EdgeInsets.symmetric(horizontal: 12)});
  final List<Widget> children;
  final EdgeInsets margin;
  @override
  Widget build(BuildContext context) => Container(margin: margin, padding: const EdgeInsets.all(5), decoration: BoxDecoration(color: Palette.of(context).box, borderRadius: BorderRadius.circular(28)), child: Column(children: children));
}

class TabPage extends StatefulWidget {
  const TabPage({super.key, required this.slivers, this.scroll, this.sky = false});
  final List<Widget> slivers;
  final ScrollController? scroll;
  final bool sky; // upar aasman hai: patti tab aati hai jab woh guzar jaye
  @override
  State<TabPage> createState() => _TabPageState();
}

class _TabPageState extends State<TabPage> with AutomaticKeepAliveClientMixin {
  late final _own = widget.scroll ?? ScrollController();
  final _past = ValueNotifier(false);
  @override
  bool get wantKeepAlive => true;
  @override
  void initState() { super.initState(); _own.addListener(_look); }
  void _look() => _past.value = _own.hasClients && _own.offset > (widget.sky ? 128 : 6);
  @override
  void dispose() { _own.removeListener(_look); if (widget.scroll == null) _own.dispose(); _past.dispose(); super.dispose(); }

  Future<void> _again() async {
    final s = Home.of(context);
    try { await s.resync(); Buzz.lightImpact(); } on Failure { /* neeche batate hain */ }
    if (mounted) say(context, s.offline ? 'Could not refresh. Check your internet connection.' : 'Up to date');
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final p = Palette.of(context), top = MediaQuery.paddingOf(context).top;
    return Stack(children: [
      RefreshIndicator(
        onRefresh: _again, edgeOffset: top, color: p.onLamp, backgroundColor: p.lamp,
        child: CustomScrollView(controller: _own, physics: const AlwaysScrollableScrollPhysics(), slivers: [...widget.slivers, SliverToBoxAdapter(child: SizedBox(height: dockHigh + dockGap(context) + 22))]),
      ),
      Positioned(left: 0, right: 0, top: 0, height: top, child: IgnorePointer(child: ValueListenableBuilder(valueListenable: _past, builder: (context, on, _) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: barsOf(p), sized: on, child: AnimatedOpacity(opacity: on ? 1 : 0, duration: const Duration(milliseconds: 160), child: ColoredBox(color: p.ground.withValues(alpha: .94))),
      )))),
    ]);
  }
}

/// Internet nahi: sab safhon par aik hi jumla.
String underOr(Store s, String words) => s.offline ? 'Connection lost. Reconnecting…' : words;
