// Chhote hisse jo har screen par aate hain: button, khana, nishan.
import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'character.dart';
import 'theme.dart';
import 'buzz.dart';

/// Bara button. Dabane par halka sa dabta hai; kaam ke dauran teen nuqte.
class Big extends StatefulWidget {
  const Big(this.label, {super.key, this.onTap, this.quiet = false, this.busy = false});
  final String label;
  final VoidCallback? onTap;
  final bool quiet, busy;
  @override
  State<Big> createState() => _BigState();
}

class _BigState extends State<Big> {
  var _down = false;
  void _set(bool v) { if (_down != v) setState(() => _down = v); }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final on = widget.quiet ? p.ink : p.onButton;
    final able = widget.onTap != null && !widget.busy;
    return Semantics(
      button: true, enabled: able, label: widget.busy ? '${widget.label}, working' : widget.label, excludeSemantics: true, onTap: able ? widget.onTap : null,
      child: GestureDetector(
        onTapDown: able ? (_) => _set(true) : null,
        onTapUp: (_) => _set(false),
        onTapCancel: () => _set(false),
        onTap: able ? () { Buzz.lightImpact(); widget.onTap!(); } : null,
        child: AnimatedScale(
          scale: _down ? .97 : 1, duration: const Duration(milliseconds: 110), curve: Curves.easeOut,
          child: Container(
            height: 58, alignment: Alignment.center,
            decoration: BoxDecoration(color: widget.quiet ? p.field : p.button, borderRadius: BorderRadius.circular(22)),
            child: AnimatedSwitcher(duration: const Duration(milliseconds: 180), child: widget.busy ? Dots(colour: on) : Text(widget.label, key: ValueKey(widget.label), style: type(context, 19, weight: FontWeight.w700, colour: on))),
          ),
        ),
      ),
    );
  }
}

/// Teen nuqte jo bari bari uchhalte hain: button par "kaam ho raha hai", chat mein "likh rahe hain".
class Dots extends StatefulWidget {
  const Dots({super.key, required this.colour, this.size = 7});
  final Color colour;
  final double size;
  @override
  State<Dots> createState() => _DotsState();
}

class _DotsState extends State<Dots> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (calm(context)) { _t.stop(); } else if (!_t.isAnimating) { _t.repeat(); } }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _t,
        builder: (context, _) => Row(mainAxisSize: MainAxisSize.min, children: [
          for (var i = 0; i < 3; i++)
            Transform.translate(
              offset: Offset(0, -widget.size * .7 * _hop((_t.value - i * .14) % 1)),
              child: Container(margin: EdgeInsets.symmetric(horizontal: widget.size * .32), width: widget.size, height: widget.size, decoration: BoxDecoration(color: widget.colour, shape: BoxShape.circle)),
            ),
        ]),
      );
  static double _hop(double t) => t > .5 ? 0 : 4 * (t * 2) * (1 - t * 2) / 1;
}

class Field extends StatefulWidget {
  const Field({super.key, required this.label, required this.controller, this.focus, this.secret = false, this.wrong, this.hint, this.side, this.keyboard, this.action = TextInputAction.next, this.autofill, this.onDone, this.max, this.name = false, this.enabled = true, this.onPeek});
  final String label;
  final TextEditingController controller;
  final FocusNode? focus;
  final bool secret, name, enabled;
  final String? wrong, hint;
  final Widget? side;
  final TextInputType? keyboard;
  final TextInputAction action;
  final Iterable<String>? autofill;
  final VoidCallback? onDone;
  final ValueChanged<bool>? onPeek;
  final int? max;
  @override
  State<Field> createState() => _FieldState();
}

class _FieldState extends State<Field> {
  late final FocusNode _focus = widget.focus ?? FocusNode();
  var _peek = false;
  @override
  void initState() { super.initState(); _focus.addListener(_again); }
  void _again() => setState(() {});
  @override
  void dispose() { _focus.removeListener(_again); if (widget.focus == null) _focus.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final wrong = widget.wrong != null;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      AnimatedContainer(
        duration: const Duration(milliseconds: 140),
        padding: const EdgeInsets.only(left: 18, right: 8),
        decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(22), border: Border.all(width: 2.5, color: wrong ? p.wrong : _focus.hasFocus ? p.ink : p.field)),
        child: Row(children: [
          Expanded(
            child: TextField(
              controller: widget.controller, focusNode: _focus, enabled: widget.enabled,
              obscureText: widget.secret && !_peek, obscuringCharacter: '•',
              autocorrect: false, enableSuggestions: widget.name && !widget.secret,
              textCapitalization: widget.name ? TextCapitalization.words : TextCapitalization.none,
              keyboardType: widget.keyboard ?? (widget.secret ? TextInputType.visiblePassword : TextInputType.text),
              textInputAction: widget.action, autofillHints: widget.autofill, maxLength: widget.max,
              onSubmitted: (_) => widget.onDone?.call(),
              style: type(context, 19, weight: FontWeight.w600),
              decoration: InputDecoration(
                labelText: widget.label, labelStyle: type(context, 18, colour: p.soft), floatingLabelStyle: type(context, 17, weight: FontWeight.w600, colour: p.soft),
                border: InputBorder.none, counterText: '', contentPadding: const EdgeInsets.fromLTRB(0, 7, 0, 5), isDense: true,
              ),
            ),
          ),
          if (widget.secret)
            IconButton(onPressed: () { setState(() => _peek = !_peek); widget.onPeek?.call(_peek); }, tooltip: _peek ? 'Hide password' : 'Show password', icon: Icon(_peek ? Icons.visibility_off_outlined : Icons.visibility_outlined, color: p.soft)),
          if (widget.side != null) Padding(padding: const EdgeInsets.only(right: 8), child: widget.side),
        ]),
      ),
      AnimatedSize(
        duration: const Duration(milliseconds: 160), alignment: Alignment.topLeft, curve: Curves.easeOut,
        child: wrong || widget.hint != null
            ? Padding(padding: const EdgeInsets.fromLTRB(20, 6, 16, 0), child: Semantics(liveRegion: wrong, child: Text(widget.wrong ?? widget.hint!, style: type(context, 15, weight: wrong ? FontWeight.w600 : FontWeight.w500, colour: wrong ? p.wrong : p.soft))))
            : const SizedBox(width: double.infinity),
      ),
    ]);
  }
}

/// Naye messages ki ginti: paanch-kone mein.
class Count extends StatelessWidget {
  const Count(this.n, {super.key, this.size = 32, this.back, this.ink});
  final int n;
  final double size;
  final Color? back, ink;
  @override
  Widget build(BuildContext context) => Container(
        width: size, height: size * .95, alignment: Alignment.center, padding: EdgeInsets.only(top: size * .1),
        decoration: ShapeDecoration(shape: const PentagonBorder(), color: back ?? Palette.of(context).lamp),
        child: Text(n > 99 ? '99' : '$n', semanticsLabel: '$n unread', textScaler: TextScaler.noScaling, style: type(context, size * (n > 9 ? .42 : .47), weight: FontWeight.w700, colour: ink ?? Palette.of(context).onLamp, height: 1)),
      );
}

/// Aate hi halka sa uchhal kar apne naap par.
class Pop extends StatelessWidget {
  const Pop({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(tween: Tween(begin: calm(context) ? 1.0 : .3, end: 1.0), duration: const Duration(milliseconds: 360), curve: Curves.easeOutBack, builder: (_, t, child) => Transform.scale(scale: t, child: child), child: child);
}

OverlayEntry? _saying;
void say(BuildContext context, String text) {
  final over = Overlay.maybeOf(context, rootOverlay: true);
  if (over == null) return;
  _saying?.remove();
  late final OverlayEntry one;
  void done() { if (!identical(_saying, one)) return; _saying = null; one.remove(); }
  one = OverlayEntry(builder: (_) => _Said(text, done, key: ObjectKey(one)));
  _saying = one;
  over.insert(one);
}

/// Peeli choti patti: menu aur likhne ke khane ke upar, aur neeche ke button dabte rehte hain. (web: .toast)
class _Said extends StatefulWidget {
  const _Said(this.text, this.done, {super.key});
  final String text;
  final VoidCallback done;
  @override
  State<_Said> createState() => _SaidState();
}
class _SaidState extends State<_Said> with SingleTickerProviderStateMixin {
  late final _in = AnimationController(vsync: this, duration: const Duration(milliseconds: 260), reverseDuration: const Duration(milliseconds: 160))..forward();
  late final Timer _end = Timer(Duration(milliseconds: 2200 + min(2600, widget.text.length * 32)), () => _in.reverse().whenComplete(widget.done));
  @override
  void initState() { super.initState(); _end.isActive; }
  @override
  void dispose() { _end.cancel(); _in.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final keys = MediaQuery.viewInsetsOf(context).bottom, low = keys > 0 ? keys + 86 : MediaQuery.viewPaddingOf(context).bottom + 112;
    return Positioned(left: 20, right: 20, bottom: low, child: IgnorePointer(child: Center(heightFactor: 1, child: FadeTransition(opacity: _in, child: AnimatedBuilder(animation: _in, builder: (_, child) => Transform.scale(scale: calm(context) ? 1 : .86 + .14 * Curves.easeOutBack.transform(_in.value), child: child), child: Material(type: MaterialType.transparency, child: Semantics(liveRegion: true, child: Container(
      constraints: const BoxConstraints(maxWidth: 420), padding: const EdgeInsets.fromLTRB(18, 12, 18, 10), decoration: BoxDecoration(color: Palette.of(context).lamp, borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 26, offset: Offset(0, 9))]),
      child: Text(widget.text, textAlign: TextAlign.center, style: type(context, 17, weight: FontWeight.w600, colour: Palette.of(context).onLamp)),
    ))))))));
  }
}

/// Darmiyan ki likhai jis ki satrein barabar barabar hon: aakhri satar mein akela lafz na reh jaye. (web: text-wrap: balance)
class Even extends StatelessWidget {
  const Even(this.text, {super.key, required this.style});
  final String text;
  final TextStyle style;
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final pen = TextPainter(text: TextSpan(text: text, style: DefaultTextStyle.of(context).style.merge(style)), textAlign: TextAlign.center, textDirection: Directionality.of(context), textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.3));
        pen.layout(maxWidth: box.maxWidth);
        final high = pen.height, lines = pen.computeLineMetrics().length;
        var low = pen.width / 2, up = box.maxWidth;
        if (lines > 1 && lines < 7) { for (var i = 0; i < 7; i++) { final mid = (low + up) / 2; pen.layout(maxWidth: mid); if (pen.height > high || pen.didExceedMaxLines || pen.minIntrinsicWidth > mid) { low = mid; } else { up = mid; } } }
        pen.dispose();
        return SizedBox(width: lines > 1 ? min(box.maxWidth, up.ceilToDouble() + 1) : null, child: Text(text, textAlign: TextAlign.center, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.3), style: style));
      });
}
