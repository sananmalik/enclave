// Baad mein bhejna: abhi likho aur band karo, server waqt par bhejta hai. (web: Schedule.tsx)
import 'package:material_ui/material_ui.dart';

import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../look/times.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/store.dart';
import '../state/words.dart';
import 'account.dart' show Work;
import 'info.dart' show sheet;

Future<void> _rise(BuildContext context, Widget child) => showModalBottomSheet<void>(
      context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet, shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))),
      builder: (context) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom), child: SafeArea(top: false, child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(22, 0, 22, 14), child: child))));

Future<void> scheduleIn(BuildContext context, Chat c) => _rise(context, _Write(c));

class _Write extends StatefulWidget {
  const _Write(this.c);
  final Chat c;
  @override
  State<_Write> createState() => _WriteState();
}

class _WriteState extends State<_Write> with Work {
  late final _s = Home.of(context);
  late final _draft = widget.c.editing == null ? widget.c.draft : '', _text = TextEditingController(text: _draft);
  final _quick = quickTimes();
  late var _pick = _quick.indexWhere((q) => DateTime.fromMillisecondsSinceEpoch(q.at).hour == 9);
  int? _own;
  String? _wrong;
  var _waiting = 0;
  @override
  void initState() { super.initState(); _s.scheduled(widget.c).then((all) { if (mounted) setState(() => _waiting = all.length); }, onError: (_) {}); }
  @override
  void dispose() { _text.dispose(); super.dispose(); }

  int get _due => _pick < _quick.length ? _quick[_pick].at : _own!;
  Future<void> _choose(int n) async {
    if (n < _quick.length) return setState(() { _pick = n; _wrong = null; });
    final at = await pickTime(context, _own ?? inAnHour());
    if (at != null && mounted) setState(() { _own = at; _pick = n; _wrong = null; });
  }
  Future<void> _send() => work(() async {
        final c = widget.c, text = _text.text.trim(), due = _due, nav = Navigator.of(context);
        if (text.isEmpty) return setState(() => _wrong = 'Write the message.');
        if (due < Store.now() + 60000) return setState(() => _wrong = 'Choose a time at least one minute from now.');
        try { await _s.schedule(c, c.isGroup ? toUsernames(text, _s.namedIn(c)) : text, due); } catch (e) { if (mounted) setState(() => _wrong = errorText(e)); return; }
        // Khane mein jo likha tha wohi gaya: ab khane mein na rahe, warna dobara bhej diya jata.
        if (c.editing == null && c.draft == _draft) { c.draft = ''; c.changed(); }
        if (!nav.mounted) return;
        nav.pop();
        say(nav.context, 'Scheduled for ${whenText(due)}');
      });

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), own = _own;
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Semantics(header: true, child: Text('Schedule a message', style: type(context, 24, weight: FontWeight.w800))), const SizedBox(height: 12),
      Container(padding: const EdgeInsets.fromLTRB(16, 4, 16, 4), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(20)), child: Semantics(label: 'Message', child: TextField(
        controller: _text, minLines: 2, maxLines: 5, maxLength: 4000, cursorColor: p.ink, textCapitalization: TextCapitalization.sentences, keyboardType: TextInputType.multiline, style: type(context, 18, height: 1.4),
        onChanged: (_) { if (_wrong != null) setState(() => _wrong = null); },
        decoration: InputDecoration(hintText: 'Write a message', hintStyle: type(context, 18, colour: p.soft, height: 1.4), border: InputBorder.none, isDense: true, counterText: '', contentPadding: const EdgeInsets.symmetric(vertical: 10)),
      ))), const SizedBox(height: 14),
      TimeChips([for (final q in _quick) (q.name, q.note), ('Another time', own == null ? 'Pick a day' : () { final t = whenText(own); return '${t[0].toUpperCase()}${t.substring(1)}'; }())], pick: _pick, onPick: _choose),
      if (_wrong case final why?) Padding(padding: const EdgeInsets.only(top: 2), child: Semantics(liveRegion: true, child: Text(why, style: type(context, 16, weight: FontWeight.w600, colour: p.wrong)))),
      const SizedBox(height: 8),
      Big('Send ${_pick < _quick.length ? _quick[_pick].words : whenText(own!)}', busy: busy, onTap: _send),
      Padding(padding: const EdgeInsets.fromLTRB(2, 10, 2, 0), child: Text('${widget.c.hush ? 'It arrives without sound. ' : ''}It is locked now and sent even if this phone is off.${widget.c.isGroup ? ' People who join the group after now cannot read it.' : ''}', style: type(context, 15, colour: p.soft))),
      if (_waiting > 0) Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () { final nav = Navigator.of(context); nav.pop(); waitingIn(nav.context, widget.c); }, style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 2)),
          child: Text(_waiting == 1 ? 'See the one that is waiting' : 'See the $_waiting that are waiting', style: type(context, 16, weight: FontWeight.w700)))),
    ]);
  }
}

/// Is chat ke mere intezar karte messages, rokne ke button ke sath.
Future<void> waitingIn(BuildContext context, Chat c) => sheet<void>(context, [_Waiting(c)]);

class _Waiting extends StatefulWidget {
  const _Waiting(this.c);
  final Chat c;
  @override
  State<_Waiting> createState() => _WaitingState();
}

class _WaitingState extends State<_Waiting> with Work {
  late final _s = Home.of(context);
  List<Later>? _all;
  String? _wrong;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final all = await _s.scheduled(widget.c); if (mounted) setState(() { _all = all; _wrong = null; }); } catch (e) { if (mounted) setState(() => _wrong = errorText(e)); }
  }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), all = _all;
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Semantics(header: true, child: Text('Scheduled messages', style: type(context, 24, weight: FontWeight.w800))), const SizedBox(height: 6),
      if (_wrong case final why?) Text(why, style: type(context, 16.5, weight: FontWeight.w600, colour: p.wrong))
      else if (all == null) Padding(padding: const EdgeInsets.symmetric(vertical: 18), child: Center(child: Dots(colour: p.soft)))
      else if (all.isEmpty) Text('Nothing is waiting to be sent in this chat.', style: type(context, 16.5, colour: p.soft))
      else ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .5), child: ListView(shrinkWrap: true, children: [
        for (final m in all) Padding(padding: const EdgeInsets.symmetric(vertical: 7), child: Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(_s.previewRaw(widget.c, previewOf(m.content)), maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w600, height: 1.3)),
            Text(() { final t = whenText(m.due); return '${t[0].toUpperCase()}${t.substring(1)}'; }(), style: type(context, 15, colour: p.soft)),
          ])),
          Press(label: 'Cancel scheduled message', by: .85, onTap: () => work(() async { await _s.unschedule(m.id); await _load(); if (context.mounted) say(context, 'Scheduled message cancelled'); }), child: SizedBox(width: 46, height: 46, child: Center(child: Ico('close', size: 21, colour: p.soft)))),
        ])),
      ])),
      if (_s.cannotWrite(widget.c) == null) Padding(padding: const EdgeInsets.only(top: 14), child: Big('Schedule a message', quiet: all != null && all.isNotEmpty, onTap: () { final nav = Navigator.of(context); nav.pop(); scheduleIn(nav.context, widget.c); })),
    ]);
  }
}
