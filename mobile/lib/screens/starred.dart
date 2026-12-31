// Sitara lage messages: sab chats ke aik jagah, naya pehle. (web: Starred.tsx)
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/format.dart';
import '../state/models.dart';
import '../state/store.dart';
import 'home.dart' show openChat;

class Starred extends StatefulWidget {
  const Starred({super.key});
  @override
  State<Starred> createState() => _StarredState();
}

class _StarredState extends State<Starred> {
  late final Store _s = Home.of(context);
  late List<Item> _list = _s.stars.open();
  @override
  void initState() { super.initState(); _s.addListener(_told); }
  @override
  void dispose() { _s.removeListener(_told); super.dispose(); }
  void _told() { if (_s.stars.count != _list.length || _list.any((i) => !_s.stars.has(i.cid))) setState(() => _list = _s.stars.open()); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), pad = MediaQuery.paddingOf(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: Scaffold(body: Column(children: [
      const PageHead('Starred messages'),
      Expanded(child: _list.isEmpty
          ? const Nothing('star', 80, 'No stars yet', 'Star a message from its menu to keep it here. Stars stay on this phone only.')
          : ListView.builder(padding: EdgeInsets.fromLTRB(14, 6, 14, pad.bottom + 28), itemCount: _list.length, itemBuilder: (context, n) => _Row(_s, _list[n], key: ValueKey(_list[n].cid)))),
    ])));
  }
}

class _Row extends StatelessWidget {
  const _Row(this.s, this.i, {super.key});
  final Store s;
  final Item i;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), c = s.chats[i.chat], mine = i.from == s.username, f = i.content?.file, thumb = f?.thumb;
    final where = c == null ? '' : s.titleOf(c), who = mine ? (c == null || s.isOwn(c) ? 'You' : c.isGroup ? 'You in $where' : 'You to $where') : c != null && c.isGroup ? '${s.nameOf(i.from)} in $where' : s.nameOf(i.from);
    final words = c == null ? preview(i) : s.previewIn(c, i);
    return Container(margin: const EdgeInsets.only(bottom: 8), clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)), child: Material(type: MaterialType.transparency, child: InkWell(
      onTap: () => c == null ? say(context, 'This chat is no longer in your list.') : openChat(context, c, at: i),
      child: Padding(padding: const EdgeInsets.fromLTRB(13, 11, 4, 11), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Face.person(s, i.from, size: 42), const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(who, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w700, height: 1.25)),
          const SizedBox(height: 1),
          Text(plain(words), maxLines: 4, overflow: TextOverflow.ellipsis, textDirection: isRtl(words) ? TextDirection.rtl : null, style: type(context, 16, height: 1.35, colour: Color.lerp(p.soft, p.ink, .6))),
          const SizedBox(height: 3),
          Text('${dayName(i.ts)}, ${clock(i.ts)}', style: type(context, 14, colour: p.soft)),
        ])),
        if (thumb != null) Padding(padding: const EdgeInsets.only(left: 10, top: 2), child: ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(thumb, width: 52, height: 52, fit: BoxFit.cover, errorBuilder: (_, _, _) => const SizedBox()))),
        Press(label: 'Unstar this message', by: .82, onTap: () { Buzz.selectionClick(); s.stars.drop([i.cid]); }, child: SizedBox(width: 46, height: 46, child: Center(child: Ico('star', size: 22, colour: p.ink, lit: p.ink)))),
      ])),
    )));
  }
}
