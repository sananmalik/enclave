// Calls ka safha: kaun jaag raha hai, kis ki call reh gayi, aur is hafte kis se kitni baat hui. (web: Calls.tsx)
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../look/character.dart' show PentagonBorder;
import '../look/buzz.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart';
import '../state/calls.dart' as talk show Room;
import '../look/sky.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/format.dart';
import '../state/store.dart';
import '../state/talks.dart';
import 'call.dart' show CallPill, Pile, callLater, roomNames;
import 'home.dart';

class CallsPage extends StatefulWidget {
  const CallsPage({super.key, required this.shown});
  final bool shown;
  @override
  State<CallsPage> createState() => _CallsPageState();
}

class _CallsPageState extends State<CallsPage> {
  @override
  void initState() { super.initState(); if (widget.shown) _soon(); }
  @override
  void didUpdateWidget(CallsPage o) { super.didUpdateWidget(o); if (widget.shown && !o.shown) _soon(); }
  // Safha bante waqt store ko nahi chhedna: pehle yeh tasveer poori ho
  void _soon() => WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) _open(); });
  Future<void> _open() async {
    final s = Home.of(context);
    await s.loadWeek();
    if (!mounted || !widget.shown) return;
    await s.sawCalls(talksOf(s.chats.values, s.username).fold(0, (n, t) => max(n, t.missed)));
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return ListenableBuilder(listenable: Listenable.merge([s, s.calls]), builder: (context, _) {
      final sky = Sky.of(context), near = s.near, talks = talksOf(s.chats.values, s.username), wide = min(62.0, (MediaQuery.sizeOf(context).width - 76) / 5);
      final knocks = talks.where((t) => t.missed > 0 && s.people[t.who]?.friend == true).toList(), week = talks.where((t) => t.count > 0 || !knocks.contains(t)).toList();
      final said = {for (final t in talks) t.who}, others = near.where((f) => !said.contains(f.username)).toList();
      final awake = [for (final f in near) if (f.online) f.name.split(' ').first], calls = talks.fold(0, (n, t) => n + t.count), seconds = talks.fold(0, (n, t) => n + t.seconds);
      void chat(String who) { final c = s.chats[Store.directId(s.username, who)]; if (c != null) openChat(context, c); }
      Chat? chatWith(String who) => s.chats[Store.directId(s.username, who)];
      bool can(String who) { final c = chatWith(who); return c != null && s.calls.can(c); }
      void call(String who) { Buzz.lightImpact(); final c = chatWith(who); if (c != null) s.calls.start(c); }
      final rooms = [for (final r in s.calls.rooms.values) if (s.chats.containsKey(r.chat) && r.folk.isNotEmpty) r];
      final groups = [for (final c in s.chats.values) if (c.isGroup && c.members.length > 1) c]..sort((a, b) => (b.last?.ts ?? 0).compareTo(a.last?.ts ?? 0));
      return TabPage(sky: true, slivers: [
        SliverToBoxAdapter(child: Yard(tall: true,
          top: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Semantics(header: true, child: Text('Calls', style: type(context, 26, weight: FontWeight.w800, height: 1.12, colour: sky.ink))),
              const SizedBox(height: 3),
              Text(underOr(s, awake.isEmpty ? 'No one is awake right now' : '${someNames(awake)} can talk now'), style: type(context, 15.5, colour: Color.lerp(sky.low, sky.ink, .84))),
            ])),
            const SizedBox(width: 12), const MyDoor(),
          ]),
          folk: [for (final f in near.take(5)) (face: Face.person(s, f.username, size: wide), awake: f.online, tag: f.online ? f.name.split(' ').first : null, label: f.online && can(f.username) ? 'Call ${f.name}' : 'Open chat with ${f.name}', onTap: () => f.online && can(f.username) ? call(f.username) : chat(f.username))],
        )),
        SliverList.list(children: [
          for (final r in rooms) _Now(r),
          for (final t in knocks) _Knock(t.who, 'Missed, ${_when(t.missed)}', onTap: () => chat(t.who), onLater: () => callLater(context, t.chat), onCall: can(t.who) ? () => call(t.who) : null),
          if (week.isNotEmpty) ...[
            Heading('This week', end: calls > 0 ? '$calls ${calls == 1 ? 'call' : 'calls'}, ${spanText(seconds)}' : null),
            Box(children: [for (final t in week) _Line(t.who, s.nameOf(t.who), t.count > 0 ? '${t.count} ${t.count == 1 ? 'call' : 'calls'}, ${spanText(t.seconds)}' : '${t.mine ? 'No answer' : 'Missed call'}, ${_when(t.at)}', onTap: () => chat(t.who), end: t.count > 0 ? _Week(t.days, s.tintOf(t.chat)) : null, onCall: can(t.who) ? () => call(t.who) : null)]),
          ],
          if (others.isNotEmpty) ...[
            Heading(week.isEmpty ? 'Friends' : 'Other friends'),
            Box(children: [for (final f in others) _Line(f.username, f.name, f.online ? 'Awake now' : 'Asleep', onTap: () => chat(f.username), onCall: can(f.username) ? () => call(f.username) : null)]),
          ],
          if (groups.isNotEmpty) ...[
            const Heading('Groups'),
            Box(children: [for (final c in groups.take(12)) () {
              final awake = c.members.keys.where((u) => u != s.username && s.people[u]?.online == true).length;
              return _Line.group(c, '${c.members.length} people${awake > 0 ? ', $awake awake' : ''}', onTap: () => openChat(context, c), onCall: s.calls.can(c) ? () { Buzz.lightImpact(); s.calls.start(c); } : null);
            }()]),
          ],
          if (near.isEmpty && talks.isEmpty && groups.isEmpty) Padding(padding: const EdgeInsets.fromLTRB(26, 22, 26, 0), child: Text('Add a friend to call them here.', textAlign: TextAlign.center, style: type(context, 16, colour: p.soft))),
        ]),
      ]);
    });
  }
}

String _when(int ts) { final d = dayName(ts); return d == 'Today' ? clock(ts) : '${d == 'Yesterday' ? 'yesterday' : d}, ${clock(ts)}'; }

/// Group ki chalti call.
class _Now extends StatelessWidget {
  const _Now(this.r);
  final talk.Room r;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), c = s.chats[r.chat]!, here = s.calls.now?.chat == r.chat && s.calls.talking;
    return Container(margin: const EdgeInsets.fromLTRB(12, 12, 12, 0), padding: const EdgeInsets.fromLTRB(15, 12, 11, 12), decoration: BoxDecoration(color: Color.lerp(p.box, Palette.green, p.isDark ? .3 : .13), borderRadius: BorderRadius.circular(26)), child: Row(children: [
      Pile(r, size: 42, most: 2), const SizedBox(width: 13),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w700, height: 1.2)),
        Text(roomNames(s, r), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, colour: Color.lerp(p.soft, p.ink, .3))),
      ])),
      const SizedBox(width: 8), CallPill(here ? 'Open' : 'Join', now: true, label: here ? 'Open the call' : 'Join the call in ${s.titleOf(c)}', onTap: () => s.calls.start(c)),
    ]));
  }
}

/// Dost ne khatkhataya, jawab nahi diya.
class _Knock extends StatelessWidget {
  const _Knock(this.who, this.under, {required this.onTap, required this.onLater, required this.onCall});
  final String who, under;
  final VoidCallback onTap, onLater;
  final VoidCallback? onCall;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), name = s.nameOf(who).split(' ').first, tint = s.tintOf(s.chats[Store.directId(s.username, who)]!);
    return Container(margin: const EdgeInsets.fromLTRB(12, 12, 12, 0), clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(26)), child: IntrinsicHeight(child: Row(children: [
      Expanded(child: Press(label: '$name called. $under', by: .985, onTap: onTap, child: Row(children: [
        Container(width: 70, constraints: const BoxConstraints(minHeight: 72), alignment: Alignment.bottomCenter, color: Color.lerp(p.sheet, Palette.friends[tint], .32), child: Face.person(s, who, size: 54, awake: true)), const SizedBox(width: 12),
        Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('$name called', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w700, height: 1.2)),
          Text(under, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, weight: FontWeight.w600, colour: p.wrong)),
        ])),
      ]))),
      const SizedBox(width: 6), CallPill('Later', label: 'Call $name later', onTap: onLater),
      if (onCall != null) Padding(padding: const EdgeInsets.only(left: 6), child: CallPill('Call', now: true, label: 'Call $name', onTap: onCall!)),
      const SizedBox(width: 9),
    ])));
  }
}

class _Line extends StatelessWidget {
  const _Line(this.who, this.title, this.under, {required this.onTap, this.end, this.onCall}) : group = null;
  const _Line.group(Chat this.group, this.under, {required this.onTap, this.onCall}) : who = '', title = '', end = null;
  final String who, title, under;
  final Chat? group;
  final VoidCallback onTap;
  final VoidCallback? onCall;
  final Widget? end;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), g = group, name = g == null ? title : s.titleOf(g);
    return Row(children: [
      Expanded(child: Semantics(button: true, label: '$name. $under', excludeSemantics: true, onTap: onTap, child: Material(type: MaterialType.transparency, borderRadius: BorderRadius.circular(22), clipBehavior: Clip.antiAlias, child: InkWell(onTap: onTap, child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 66), child: Padding(padding: EdgeInsets.fromLTRB(10, 6, onCall == null ? 14 : 4, 6), child: Row(children: [
          g == null ? Face.person(s, who, size: 50) : Face.chat(s, g, size: 50), const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w700, height: 1.2)),
            Text(under, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, weight: FontWeight.w500, colour: p.soft)),
          ])),
          if (end != null && MediaQuery.textScalerOf(context).scale(10) < 12.5) Padding(padding: const EdgeInsets.only(left: 8), child: end),
        ])),
      ))))),
      if (onCall != null) Press(label: 'Call $name', by: .86, onTap: onCall!, child: SizedBox(width: 48, height: 52, child: Center(child: Ico('call', size: 24, colour: p.soft)))),
    ]);
  }
}

/// Aakhri saat din: har din aik chhota paanch-kona, jitni baat utna gehra.
class _Week extends StatelessWidget {
  const _Week(this.days, this.tint);
  final List<int> days;
  final int tint;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Row(mainAxisSize: MainAxisSize.min, children: [for (final n in days) Container(width: 13, height: 12.4, margin: const EdgeInsets.only(left: 3), decoration: ShapeDecoration(shape: const PentagonBorder(), color: Color.lerp(p.field, Palette.friends[tint], n == 0 ? .18 : n == 1 ? .62 : 1)))]);
  }
}
