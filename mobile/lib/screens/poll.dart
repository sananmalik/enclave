// Poll: dekhna, vote dena, aur naya banana. Vote bhi band jata hai: server ko pata nahi kis ne kya chuna.
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../look/character.dart' show PentagonBorder;
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/models.dart';
import '../state/store.dart';
import '../look/buzz.dart';

/// Har jawab ki patti utni bhari jitne logon ne use chuna. Apna jawab dobara dabane se vote wapas. (web: Message.tsx ka Poll)
class PollBubble extends StatelessWidget {
  const PollBubble(this.i, {super.key, required this.tint, required this.wide, this.tints = const {}, this.shut = false});
  final Item i;
  final int tint;
  final double wide;
  final Map<String, int> tints;
  final bool shut; // likh hi nahi sakta
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), m = i.content!, body = Palette.friends[tint], votes = [for (final v in i.votes) if (v.choice < m.options.length) v];
    final voters = {for (final v in votes) v.from}.length, over = m.closes != null && m.closes! <= DateTime.now().millisecondsSinceEpoch;
    final counts = [for (var n = 0; n < m.options.length; n++) votes.where((v) => v.choice == n).length], most = counts.fold(0, max);
    final roomy = wide > 250 && MediaQuery.textScalerOf(context).scale(10) < 13;
    final still = shut || over || i.id == null;
    return Container(width: wide, padding: const EdgeInsets.fromLTRB(12, 16, 12, 12), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Text(m.text, style: type(context, 23, weight: FontWeight.w700, height: 1.2))),
      const SizedBox(height: 3),
      Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Row(children: [Ico(m.multi ? 'two' : 'one', size: 17, colour: p.soft, width: 2.6), const SizedBox(width: 6), Expanded(child: Text(over ? 'Final result' : i.id == null ? 'Sending…' : m.multi ? 'Choose one or more' : 'Choose one', style: type(context, 15, colour: p.soft)))])),
      const SizedBox(height: 14),
      for (final (n, option) in m.options.indexed) (() {
        final who = [for (final v in votes) if (v.choice == n) v.from], mine = who.contains(s.username), part = voters == 0 ? 0.0 : who.length / voters, won = over && most > 0 && who.length == most;
        return Padding(padding: const EdgeInsets.only(bottom: 8), child: Press(
          label: '$option, ${who.length} ${who.length == 1 ? 'vote' : 'votes'}, ${(part * 100).round()} percent', chosen: mine, by: .975,
          onTap: still ? () {} : () async { Buzz.selectionClick(); try { await s.vote(i, n); } catch (e) { if (context.mounted) say(context, errorText(e)); } },
          child: Opacity(opacity: over && !won ? .72 : 1, child: Container(
            constraints: const BoxConstraints(minHeight: 52), clipBehavior: Clip.antiAlias, foregroundDecoration: won ? BoxDecoration(borderRadius: BorderRadius.circular(16), border: Border.all(color: p.lamp, width: 2)) : null,
            decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(16)),
            child: Stack(alignment: Alignment.center, children: [
              Positioned.fill(child: TweenAnimationBuilder(tween: Tween(end: part), duration: Duration(milliseconds: calm(context) ? 0 : 600), curve: Curves.easeOutCubic, builder: (_, t, _) => FractionallySizedBox(alignment: Alignment.centerLeft, widthFactor: t, child: DecoratedBox(decoration: BoxDecoration(color: mine ? p.own : Color.lerp(p.field, body, .42), borderRadius: const BorderRadius.horizontal(right: Radius.circular(12))))))),
              Padding(padding: const EdgeInsets.fromLTRB(10, 9, 11, 7), child: Row(children: [
                AnimatedContainer(duration: const Duration(milliseconds: 200), width: m.multi ? 26 : 28, height: 26.5, alignment: const Alignment(0, .1),
                    decoration: ShapeDecoration(shape: m.multi ? const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(8))) : const PentagonBorder(), color: mine ? p.button : Color.lerp(p.sheet, p.soft, .45)),
                    child: mine ? const Pop(child: Ico('one', size: 17, colour: Colors.white, width: 3.2)) : null),
                const SizedBox(width: 9),
                Expanded(child: Text(option, style: type(context, 17, weight: FontWeight.w600, height: 1.25))),
                for (final u in who.take(roomy ? 3 : 1)) Align(widthFactor: .78, child: Face.person(s, u, size: 26, tint: tints[u])),
                if (voters > 0) Padding(padding: const EdgeInsets.only(left: 8), child: Text('${(part * 100).round()}%', style: type(context, 17, weight: FontWeight.w700).copyWith(fontFeatures: const [FontFeature.tabularFigures()]))),
              ])),
            ]),
          )),
        ));
      })(),
      const SizedBox(height: 4),
      Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Text(voters == 0 ? 'No votes yet' : '$voters ${voters == 1 ? 'person' : 'people'} voted', style: type(context, 15, colour: p.soft))),
    ]));
  }
}

class PollForm extends StatefulWidget {
  const PollForm(this.c, {super.key});
  final Chat c;
  @override
  State<PollForm> createState() => _PollFormState();
}

class _PollFormState extends State<PollForm> {
  final _ask = TextEditingController();
  final _options = [TextEditingController(), TextEditingController()];
  var _multi = false;
  String? _wrong;
  @override
  void dispose() { _ask.dispose(); for (final o in _options) { o.dispose(); } super.dispose(); }
  void _send() {
    final options = {for (final o in _options) if (o.text.trim().isNotEmpty) o.text.trim()}.toList();
    if (_ask.text.trim().isEmpty) return setState(() => _wrong = 'Write a question first.');
    if (options.length < 2) return setState(() => _wrong = 'Give at least two different answers.');
    Home.of(context).sendPoll(widget.c, _ask.text.trim(), options, multi: _multi);
    Navigator.pop(context);
  }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom), child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(24, 0, 24, 24), children: [
      Text('New poll', style: type(context, 27, weight: FontWeight.w800)), const SizedBox(height: 14),
      Field(label: 'Question', controller: _ask, max: 300, wrong: _wrong), const SizedBox(height: 12),
      for (final (n, o) in _options.indexed) Padding(padding: const EdgeInsets.only(bottom: 10), child: Field(label: 'Answer ${n + 1}', controller: o, max: 100)),
      if (_options.length < 10) Align(alignment: Alignment.centerLeft, child: TextButton.icon(onPressed: () => setState(() => _options.add(TextEditingController())), icon: Icon(Icons.add_rounded, color: p.ink), label: Text('Add an answer', style: type(context, 16.5, weight: FontWeight.w600)))),
      SwitchListTile(value: _multi, onChanged: (v) => setState(() => _multi = v), contentPadding: const EdgeInsets.symmetric(horizontal: 8), activeTrackColor: p.button, activeThumbColor: p.onButton, title: Text('More than one answer', style: type(context, 17, weight: FontWeight.w600))),
      const SizedBox(height: 12),
      Big('Send poll', onTap: _send),
    ]));
  }
}
