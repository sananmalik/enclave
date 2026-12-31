// "Naya version aa gaya": chats ke upar aur About mein. Yahin download, yahin install.
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/ico.dart';
import '../look/logo.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/fresh.dart';

String sizeOf(int bytes) => '${(bytes / 1000000).clamp(1, 9999).round()} MB';

class NewVersion extends StatefulWidget {
  const NewVersion({super.key, this.always = false});
  final bool always; // About: "baad mein" kehne ke baad bhi
  @override
  State<NewVersion> createState() => _NewVersionState();
}

class _NewVersionState extends State<NewVersion> {
  late var _open = widget.always; // kya naya hai
  @override
  void initState() { super.initState(); WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && !widget.always) Home.of(context).update.check(); }); }

  void _press(Fresh f) {
    if (f.step == Stage.offered) { f.load(); return; }
    if (Home.of(context).calls.busy) { say(context, 'Finish your call first. Installing closes the app.'); return; }
    f.install();
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), f = Home.of(context).update;
    return ListenableBuilder(listenable: f, builder: (context, _) {
      final o = f.offer, on = o != null && (widget.always || f.shown), loading = f.step == Stage.loading, still = calm(context);
      return AnimatedSize(duration: Duration(milliseconds: still ? 0 : 260), curve: Curves.easeOutCubic, alignment: Alignment.topCenter, child: !on ? const SizedBox(width: double.infinity) : Padding(
        padding: widget.always ? const EdgeInsets.only(top: 18) : const EdgeInsets.fromLTRB(8, 12, 8, 0),
        child: Container(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 14), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(28)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              if (widget.always) const SizedBox(width: 4) else ...const [Logo(size: 50, lively: false), SizedBox(width: 12)], // About mein bara nishan pehle se upar hai
              Expanded(child: MergeSemantics(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Semantics(header: true, child: Text('A new version is here', style: type(context, 18, weight: FontWeight.w700, height: 1.2))),
                Text(loading ? '${sizeOf((o.size * f.moved).round())} of ${sizeOf(o.size)}' : f.step == Stage.offered ? 'Version ${o.version}, ${sizeOf(o.size)}' : 'Version ${o.version} is on your phone', style: type(context, 15.5, colour: p.soft)),
              ]))),
              if (loading) _Corner('Stop the download', f.stop) else if (!widget.always && f.step == Stage.offered) _Corner('Not now', () { Buzz.selectionClick(); f.later(); }),
            ]),
            if (o.notes.isNotEmpty && !widget.always) Align(alignment: Alignment.centerLeft, child: Press(label: _open ? 'Hide what is new' : 'See what is new', onTap: () => setState(() => _open = !_open), child: Padding(padding: const EdgeInsets.fromLTRB(4, 9, 12, 5), child: Row(mainAxisSize: MainAxisSize.min, children: [
              Text('What is new', style: type(context, 16, weight: FontWeight.w600)), const SizedBox(width: 5),
              AnimatedRotation(turns: _open ? .5 : 0, duration: Duration(milliseconds: still ? 0 : 200), child: Ico('down', size: 17, colour: p.soft)),
            ])))),
            if (_open && o.notes.isNotEmpty) Padding(padding: EdgeInsets.fromLTRB(4, widget.always ? 10 : 0, 4, 2), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              for (final n in o.notes.take(5)) Padding(padding: const EdgeInsets.only(bottom: 5), child: Text(n, maxLines: 3, overflow: TextOverflow.ellipsis, style: type(context, 15.5, colour: p.soft, height: 1.32))),
            ])),
            if (f.error case final e?) Padding(padding: const EdgeInsets.fromLTRB(4, 8, 4, 0), child: Semantics(liveRegion: true, child: Text(e, style: type(context, 15.5, weight: FontWeight.w600, colour: p.wrong, height: 1.3)))),
            const SizedBox(height: 11),
            _Bar(f, onTap: loading ? null : () => _press(f)),
          ]),
        ),
      ));
    });
  }
}

class _Corner extends StatelessWidget {
  const _Corner(this.label, this.onTap);
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Tooltip(message: label, excludeFromSemantics: true, child: Press(label: label, by: .86, onTap: onTap, child: SizedBox(width: 44, height: 44, child: Center(child: Ico('close', size: 20, colour: Palette.of(context).soft)))));
}

/// Button khud hi bharta jata hai: alag patti ki zaroorat nahi.
class _Bar extends StatelessWidget {
  const _Bar(this.f, {this.onTap});
  final Fresh f;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), loading = f.step == Stage.loading, percent = (f.moved * 100).floor();
    final label = switch (f.step) { Stage.offered => 'Download latest version', Stage.loading => 'Downloading $percent%', _ => 'Install' };
    Widget words(Color c) => Center(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: FittedBox(fit: BoxFit.scaleDown, child: Text(label, maxLines: 1, style: type(context, 17.5, weight: FontWeight.w700, colour: c)))));
    final face = ClipRRect(borderRadius: BorderRadius.circular(20), child: SizedBox(height: 52, child: Stack(fit: StackFit.expand, children: [
      ColoredBox(color: loading ? p.field : p.button, child: words(loading ? p.ink : p.onButton)),
      // Bhara hua hissa: usi likhai ka doosra rang, taake har jagah saaf parhi jaye.
      if (loading) TweenAnimationBuilder(tween: Tween(end: f.moved), duration: Duration(milliseconds: calm(context) ? 0 : 250), builder: (_, t, child) => ClipRect(clipper: _Part(t), child: child), child: ColoredBox(color: p.button, child: words(p.onButton))),
    ])));
    if (loading) return Semantics(label: 'Downloading', value: '${percent ~/ 10 * 10}%', liveRegion: true, excludeSemantics: true, child: face);
    return Press(label: label, by: .975, onTap: () { Buzz.lightImpact(); onTap?.call(); }, child: face);
  }
}

class _Part extends CustomClipper<Rect> {
  const _Part(this.t);
  final double t;
  @override
  Rect getClip(Size size) => Rect.fromLTWH(0, 0, size.width * t, size.height);
  @override
  bool shouldReclip(_Part old) => old.t != t;
}
