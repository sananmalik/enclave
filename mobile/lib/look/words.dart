// Message ki likhai: mota, tircha, link, @naam aur chhupi baat. (web: Message.tsx ka Linked, Mention.tsx)
import 'package:flutter/gestures.dart';
import 'package:material_ui/material_ui.dart';

import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../screens/remind.dart' show openMessage;
import '../state/format.dart';
import '../state/links.dart' show readMessageLink;
import '../state/store.dart';
import '../state/words.dart';
import 'look.dart' show hue;
import 'parts.dart' show say;
import 'theme.dart';
import 'buzz.dart';

Future<void> openLink(BuildContext context, String link) async {
  // Hamare message ka link app ke andar hi khulta hai.
  if (readMessageLink(link, Home.of(context).server.base.origin) case final to?) return openMessage(context, to.chat, to.cid);
  try { await Phone.open(link); } catch (e) { if (context.mounted) say(context, e is Failure ? 'This link could not be opened.' : errorText(e)); }
}

class Words extends StatefulWidget {
  const Words(this.text, {super.key, required this.style, this.group = false, this.tail, this.onPerson});
  final String text;
  final TextStyle style;
  final bool group;
  final Widget? tail; // aakhri satar mein waqt ki khali jagah
  final void Function(String username)? onPerson;
  @override
  State<Words> createState() => _WordsState();
}

class _WordsState extends State<Words> {
  final _taps = <GestureRecognizer>[];
  var _open = <int>{}; // khuli hui chhupi baatein
  var _n = 0;
  void _drop() { for (final t in _taps) { t.dispose(); } _taps.clear(); }
  @override
  void didUpdateWidget(Words o) { super.didUpdateWidget(o); if (o.text != widget.text) _open = {}; }
  @override
  void dispose() { _drop(); super.dispose(); }
  TapGestureRecognizer _tap(VoidCallback on) { final t = TapGestureRecognizer()..onTap = on; _taps.add(t); return t; }

  static String _flat(List<Piece> all) => [for (final p in all) switch (p) { Plain(:final text) => text, Styled(:final inside) => _flat(inside) }].join();
  List<InlineSpan> _some(List<Piece> all, bool names) => [for (final p in all) switch (p) {
        Plain(:final text) => names && text.contains('@') ? TextSpan(children: [for (final (t, who) in splitMentions(text)) who ? _name(t) : TextSpan(text: t)]) : TextSpan(text: text),
        Styled(sign: '|', :final inside) => _secret(inside, names),
        Styled(:final sign, :final inside) => TextSpan(style: switch (sign) {
            '*' => const TextStyle(fontWeight: FontWeight.w800), '_' => const TextStyle(fontStyle: FontStyle.italic), '~' => const TextStyle(decoration: TextDecoration.lineThrough),
            _ => TextStyle(fontFamily: 'monospace', fontSize: widget.style.fontSize! * .88, backgroundColor: Palette.of(context).ink.withValues(alpha: .1)),
          }, children: _some(inside, names && sign != '`')),
      }];
  InlineSpan _secret(List<Piece> inside, bool names) {
    final n = _n++;
    if (_open.contains(n)) return TextSpan(children: _some(inside, names));
    final ink = widget.style.color!;
    return TextSpan(text: _flat(inside), semanticsLabel: 'Hidden text, tap to show', style: TextStyle(color: ink, backgroundColor: ink), recognizer: _tap(() { Buzz.selectionClick(); setState(() => _open.add(n)); }));
  }
  InlineSpan _name(String who) {
    final s = Home.of(context), p = Palette.of(context), me = who == everyone || who == s.username, person = s.people[who];
    if (!me && person == null) return TextSpan(text: '@$who');
    final tint = me ? 0 : person!.look?.colour ?? hue(Store.directId(s.username, who));
    return WidgetSpan(alignment: PlaceholderAlignment.baseline, baseline: TextBaseline.alphabetic, child: GestureDetector(onTap: me || widget.onPerson == null ? null : () => widget.onPerson!(who), child: Container(
      padding: const EdgeInsets.fromLTRB(6, 1, 6, 0), decoration: BoxDecoration(color: me ? p.lamp : Palette.friends[tint].withValues(alpha: .34), borderRadius: BorderRadius.circular(7)),
      child: Text('@${who == everyone ? 'everyone' : me ? s.name : person!.name}', textScaler: TextScaler.noScaling, style: widget.style.copyWith(fontWeight: FontWeight.w700, height: 1.16, color: me ? p.onLamp : p.ink)))));
  }

  @override
  Widget build(BuildContext context) {
    _drop();
    _n = 0;
    final t = widget.text, rtl = isRtl(t);
    return Text.rich(TextSpan(children: [
      for (final (part, link) in splitLinks(t))
        if (link) TextSpan(text: part, style: const TextStyle(decoration: TextDecoration.underline), recognizer: _tap(() => openLink(context, part))) else ..._some(styledText(part), widget.group),
      if (widget.tail case final w?) WidgetSpan(alignment: PlaceholderAlignment.bottom, child: w),
    ]), textAlign: rtl ? TextAlign.right : TextAlign.left, textDirection: rtl ? TextDirection.rtl : TextDirection.ltr, style: widget.style);
  }
}
