// Yaad dihani: message ke menu se waqt chunna, aur Settings mein sab ki fehrist. Aur aik message seedha kholna: notification, fehrist ya link se. (web: Menu.tsx "Remind me", sync.ts)
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/sheets.dart';
import '../look/theme.dart';
import '../look/times.dart';
import '../main.dart';
import '../state/format.dart';
import '../state/models.dart';
import '../state/reminders.dart';
import '../state/store.dart';
import 'chat.dart';
import 'home.dart' show openChat;

/// Notification, yaad dihani ya link: us chat mein seedha us message par.
void openMessage(BuildContext context, String chat, String cid, [int? id]) {
  final c = Home.of(context).chats[chat];
  if (c == null) return say(context, 'You do not have access to that chat.');
  if (!ChatScreen.goIn(context, c, cid, id)) openChat(context, c, at: Item(id: id, chat: chat, cid: cid, from: '', ts: 0));
}

var _asked = false; // notification ki ijazat aik hi dafa poochte hain
Future<void> remindMe(BuildContext context, Item i) async {
  final s = Home.of(context), exact = await s.reminders.exact();
  if (!context.mounted) return;
  final at = await menuSheet<int>(context, (_) => _When(s, i, exact: exact));
  if (at == null || !context.mounted) return;
  if (at == 0) { s.reminders.drop([i.cid]); return say(context, 'Reminder cancelled'); }
  var allowed = s.notices.health?.allowed ?? true;
  if (!allowed && !_asked) { _asked = true; allowed = await s.notices.ask(); }
  s.reminders.set(i, at, plain(s.saidIn(i)));
  if (context.mounted) say(context, allowed ? 'Reminder set for ${whenText(at)}' : 'Reminder set. Notifications are off, so you see it when you open Enclave.');
}

/// Jawab: kab. 0: hata do.
class _When extends StatefulWidget {
  const _When(this.s, this.i, {required this.exact});
  final Store s;
  final Item i;
  final bool exact;
  @override
  State<_When> createState() => _WhenState();
}

class _WhenState extends State<_When> {
  final _now = Store.now();
  late final _all = [
    for (final (name, ms) in const [('In 20 minutes', 1200000), ('In 1 hour', 3600000), ('In 3 hours', 10800000)]) (name, _now + ms),
    ('Tomorrow', () { final d = DateTime.fromMillisecondsSinceEpoch(_now); return DateTime(d.year, d.month, d.day + 1, 9).millisecondsSinceEpoch; }()),
  ];
  String? _wrong;
  Future<void> _own() async {
    final at = await pickTime(context, inAnHour());
    if (at == null || !mounted) return;
    if (at <= Store.now()) return setState(() => _wrong = 'Choose a time that is still ahead.');
    Navigator.pop(context, at);
  }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = widget.s, i = widget.i, due = s.reminders.dueOf(i.cid);
    return Padding(padding: const EdgeInsets.fromLTRB(8, 0, 8, 6), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Semantics(header: true, child: Text('Remind me', style: type(context, 23, weight: FontWeight.w700))),
      Text(due == null ? '${s.nameOf(i.from)}: ${plain(s.saidIn(i)).replaceAll('\n', ' ')}' : 'Set for ${whenText(due)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16, colour: p.soft)),
      const SizedBox(height: 14),
      TimeChips([for (final (name, at) in _all) (name, clock(at)), ('Another time', 'Pick a day')], onPick: (n) => n < _all.length ? Navigator.pop(context, _all[n].$2) : _own()),
      if (_wrong case final why?) Semantics(liveRegion: true, child: Text(why, style: type(context, 16, weight: FontWeight.w600, colour: p.wrong))),
      if (due != null) Padding(padding: const EdgeInsets.only(top: 4), child: Big('Cancel reminder', quiet: true, onTap: () => Navigator.pop(context, 0))),
      const SizedBox(height: 8),
      Text('The notification says which chat, never what the message says.', style: type(context, 15, colour: p.soft)),
      if (!widget.exact) Press(label: 'Allow exact times', by: .98, onTap: () { Navigator.pop(context); s.reminders.allowExact(); }, child: Padding(padding: const EdgeInsets.only(top: 6, bottom: 4), child: Text.rich(TextSpan(children: [
        const TextSpan(text: 'Your phone may show it late, or only when you open Enclave. '), TextSpan(text: 'Allow exact times', style: TextStyle(fontWeight: FontWeight.w700, color: p.ink, decoration: TextDecoration.underline)),
      ]), style: type(context, 15, colour: p.soft)))),
    ]));
  }
}

class RemindersPage extends StatefulWidget {
  const RemindersPage({super.key});
  @override
  State<RemindersPage> createState() => _RemindersPageState();
}

class _RemindersPageState extends State<RemindersPage> {
  late final Store _s = Home.of(context);
  late List<Reminder> _list = _s.reminders.open();
  @override
  void initState() { super.initState(); _s.addListener(_told); }
  @override
  void dispose() { _s.removeListener(_told); super.dispose(); }
  void _told() { if (_s.reminders.count != _list.length || _list.any((r) => _s.reminders.dueOf(r.cid) != r.at)) setState(() => _list = _s.reminders.open()); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), pad = MediaQuery.paddingOf(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: Scaffold(body: Column(children: [
      const PageHead('Reminders'),
      Expanded(child: _list.isEmpty
          ? const Nothing('bell', 80, 'No reminders', 'Hold a message, then choose Remind me. Your phone tells you at that time, even with Enclave closed.')
          : ListView.builder(padding: EdgeInsets.fromLTRB(14, 6, 14, pad.bottom + 28), itemCount: _list.length, itemBuilder: (context, n) => _Row(_s, _list[n], key: ValueKey(_list[n].cid)))),
    ])));
  }
}

class _Row extends StatelessWidget {
  const _Row(this.s, this.r, {super.key});
  final Store s;
  final Reminder r;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), c = s.chats[r.chat], due = whenText(r.at);
    return Container(margin: const EdgeInsets.only(bottom: 8), clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)), child: Material(type: MaterialType.transparency, child: InkWell(
      onTap: () => openMessage(context, r.chat, r.cid, r.id),
      child: Padding(padding: const EdgeInsets.fromLTRB(13, 11, 4, 11), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (c != null) Face.chat(s, c, size: 42) else Face.person(s, r.from, size: 42), const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${due[0].toUpperCase()}${due.substring(1)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w700, height: 1.25)),
          const SizedBox(height: 1),
          Text(r.text.isEmpty ? 'A disappearing message' : r.text, maxLines: 3, overflow: TextOverflow.ellipsis, textDirection: isRtl(r.text) ? TextDirection.rtl : null, style: type(context, 16, height: 1.35, colour: Color.lerp(p.soft, p.ink, .6))),
          const SizedBox(height: 3),
          Text('${s.nameOf(r.from)}${c == null || !c.isGroup ? '' : ' in ${s.titleOf(c)}'}', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14, colour: p.soft)),
        ])),
        Press(label: 'Cancel this reminder', by: .82, onTap: () { Buzz.selectionClick(); s.reminders.drop([r.cid]); }, child: SizedBox(width: 46, height: 46, child: Center(child: Ico('close', size: 21, colour: p.soft)))),
      ])),
    )));
  }
}
