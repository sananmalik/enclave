// Andar ke safhon ka mushtarka dhancha, aur password badalna.

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import 'door.dart';
import 'forgot.dart';
import '../look/buzz.dart';

Future<void> openPage(BuildContext context, Widget page) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page));

/// Andar ki har screen: wapsi, bara naam, phir cheezein.
class Leaf extends StatelessWidget {
  const Leaf({super.key, required this.title, required this.children, this.foot});
  final String title;
  final List<Widget> children;
  final Widget? foot;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: Scaffold(body: SafeArea(child: Column(children: [
      Expanded(child: ListView(keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, padding: const EdgeInsets.fromLTRB(24, 8, 24, 24), children: [
        Align(alignment: Alignment.centerLeft, child: Transform.translate(offset: const Offset(-14, 0), child: IconButton(onPressed: () => Navigator.maybePop(context), tooltip: 'Back', icon: Icon(Icons.arrow_back_rounded, color: p.ink)))),
        Text(title, style: type(context, 34, weight: FontWeight.w800, height: 1.15)), const SizedBox(height: 14),
        ...children,
      ])),
      if (foot != null) Padding(padding: const EdgeInsets.fromLTRB(24, 6, 24, 14), child: foot),
    ]))));
  }
}

/// Aik satar: naam, neeche abhi kya hai, aur dayein koi cheez.
class Line extends StatelessWidget {
  const Line(this.label, {super.key, this.sub, this.onTap, this.end, this.loud = false});
  final String label;
  final String? sub;
  final VoidCallback? onTap;
  final Widget? end;
  final bool loud;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return InkWell(onTap: onTap, borderRadius: BorderRadius.circular(18), child: Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Row(children: [
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, style: type(context, 19, weight: FontWeight.w600, colour: loud ? p.wrong : null, height: 1.25)),
        if (sub != null) Text(sub!, style: type(context, 16, colour: p.soft)),
      ])),
      if (end != null) Padding(padding: const EdgeInsets.only(left: 12), child: end) else if (onTap != null && !loud) Icon(Icons.chevron_right_rounded, color: p.soft),
    ])));
  }
}

class Toggle extends StatelessWidget {
  const Toggle(this.label, {super.key, this.sub, required this.on, required this.onTap});
  final String label;
  final String? sub;
  final bool on;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return MergeSemantics(child: Semantics(toggled: on, child: Line(label, sub: sub, onTap: () { Buzz.selectionClick(); onTap(); }, end: AnimatedContainer(
      duration: const Duration(milliseconds: 180), curve: Curves.easeOut, width: 54, height: 32, padding: const EdgeInsets.all(4), alignment: on ? Alignment.centerRight : Alignment.centerLeft,
      decoration: BoxDecoration(color: on ? p.button : p.field, borderRadius: BorderRadius.circular(16), border: on ? null : Border.all(color: p.soft, width: 1.5)),
      child: AnimatedContainer(duration: const Duration(milliseconds: 180), width: on ? 24 : 18, height: on ? 24 : 18, decoration: BoxDecoration(color: on ? Colors.white : p.soft, shape: BoxShape.circle)),
    ))));
  }
}

/// Kaam ke dauran dobara nahi dabta, aur ghalti neeche likhi aati hai.
mixin Work<T extends StatefulWidget> on State<T> {
  var busy = false;
  Future<void> work(Future<void> Function() job) async {
    if (busy) return;
    setState(() => busy = true);
    try { await job(); } catch (e) { if (mounted) say(context, errorText(e)); }
    if (mounted) setState(() => busy = false);
  }
}

class NewPassword extends StatefulWidget {
  const NewPassword({super.key});
  @override
  State<NewPassword> createState() => _NewPasswordState();
}

class _NewPasswordState extends State<NewPassword> {
  final _now = TextEditingController(), _next = TextEditingController(), _at = FocusNode();
  var _busy = false, _turn = 0;
  String? _wrong;
  @override
  void dispose() { _now.dispose(); _next.dispose(); _at.dispose(); super.dispose(); }
  Future<void> _go() async {
    if (_busy) return;
    setState(() { _busy = true; _wrong = null; });
    try {
      final out = await Home.of(context).changePassword(_now.text, _next.text);
      if (!mounted) return;
      say(context, out == 0 ? 'Password changed.' : 'Password changed. Your other devices were logged out.');
      Navigator.pop(context);
    } catch (e) { if (mounted) setState(() { _busy = false; _wrong = errorText(e); _turn++; }); }
  }
  @override
  Widget build(BuildContext context) => Leaf(title: 'Change password', foot: Big('Change password', busy: _busy, onTap: _go), children: [
        AutofillGroup(child: Shake(turn: _turn, child: Column(children: [
          Field(label: 'Current password', controller: _now, secret: true, autofill: const [AutofillHints.password], onDone: _at.requestFocus), const SizedBox(height: 12),
          Field(label: 'New password', controller: _next, focus: _at, secret: true, wrong: _wrong, hint: 'At least 10 characters. Your other devices are logged out.', autofill: const [AutofillHints.newPassword], action: TextInputAction.done, onDone: _go),
        ]))),
        const SizedBox(height: 10),
        Center(child: TextButton(onPressed: () => openPage(context, Forgot(start: Home.of(context).username)), child: Text('I forgot the current one', style: type(context, 16.5, weight: FontWeight.w600)))),
      ]);
}
