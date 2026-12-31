// "+" : contacts, naya contact username se, aur aayi hui darkhwastein.
import 'package:material_ui/material_ui.dart';

import '../look/character.dart';
import '../look/face.dart';
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/store.dart';
import 'home.dart';
import 'info.dart';
import 'story.dart';

Future<void> showPeople(BuildContext context) => showModalBottomSheet<void>(
      context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))), builder: (_) => const People());

class People extends StatefulWidget {
  const People({super.key});
  @override
  State<People> createState() => _PeopleState();
}

class _PeopleState extends State<People> {
  final _word = TextEditingController();
  ({String who, String name, String state})? _found;
  String? _wrong;
  var _busy = false;
  @override
  void initState() { super.initState(); _word.addListener(() => setState(() { _found = null; _wrong = null; })); }
  @override
  void dispose() { _word.dispose(); super.dispose(); }

  Future<void> _do(Future<void> Function() work) async {
    if (_busy) return;
    setState(() { _busy = true; _wrong = null; });
    try { await work(); } catch (e) { if (mounted) _wrong = errorText(e); }
    if (mounted) setState(() => _busy = false);
  }
  Future<void> _find(Store s, String who) => _do(() async { final r = await s.find(who); _found = (who: who, name: r.name, state: r.state); });
  Future<void> _relate(Store s, String how, String who) => _do(() async { await s.relate(how, who); if (_found?.who == who) _found = (who: who, name: _found!.name, state: how == 'request' ? 'sent' : 'friends'); });
  void _open(BuildContext context, Store s, String who) { final c = s.chats[Store.directId(s.username, who)]; if (c == null) return; Navigator.pop(context); openChat(context, c); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return ListenableBuilder(listenable: s, builder: (context, _) {
      final word = _word.text.trim().toLowerCase().replaceFirst('@', '');
      final known = s.contacts.where((c) => word.isEmpty || c.name.toLowerCase().contains(word) || c.username.contains(word)).toList();
      // Poora link chipka diya: group ka, ya kisi ka invite.
      final group = RegExp(r'[#?&]group=([\w-]+)').firstMatch(_word.text)?[1], invite = RegExp(r'[#?&]invite=([\w-]+)').firstMatch(_word.text)?[1];
      final canFind = isUsername(word) && word != s.username && !known.any((c) => c.username == word);
      Widget row({required Widget face, required String name, required String under, Widget? end, VoidCallback? onTap}) => InkWell(onTap: onTap, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 9), child: Row(children: [
        face, const SizedBox(width: 14),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600, height: 1.25)), Text(under, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, colour: p.soft))])),
        ?end,
      ])));
      Widget small(String label, VoidCallback onTap) => FilledButton(onPressed: _busy ? null : onTap, style: FilledButton.styleFrom(backgroundColor: p.button, foregroundColor: p.onButton, padding: const EdgeInsets.fromLTRB(18, 10, 18, 8), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))), child: Text(label, style: type(context, 16, weight: FontWeight.w700, colour: p.onButton)));
      final f = _found;
      return Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.only(bottom: 28), children: [
          Padding(padding: const EdgeInsets.fromLTRB(24, 0, 24, 14), child: Text('New', style: type(context, 28, weight: FontWeight.w800, height: 1.1))),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: Field(label: 'Name or username', controller: _word, action: TextInputAction.search, wrong: _wrong, onDone: canFind ? () => _find(s, word) : null)),
          const SizedBox(height: 10),
          for (final r in s.requests) row(face: Alive(r.username, size: 48), name: r.name, under: '@${r.username} wants to add you', end: Row(mainAxisSize: MainAxisSize.min, children: [
            IconButton(onPressed: _busy ? null : () => _relate(s, 'unlink', r.username), tooltip: 'Decline ${r.name}', icon: Icon(Icons.close_rounded, color: p.soft)), small('Accept', () => _relate(s, 'accept', r.username)),
          ])),
          if (group != null) row(face: Alive(group, size: 48), name: 'Group link', under: 'An admin has to let you in', end: small('Ask to join', () => _do(() async { final inside = await s.joinGroup(group); if (!context.mounted) return; say(context, inside ? 'You are already in this group.' : 'Asked. The group appears here once an admin lets you in.'); Navigator.pop(context); }))),
          if (invite != null) row(face: Alive(invite, size: 48), name: 'Invite link', under: 'You both become contacts', end: small('Add', () => _do(() async { final who = await s.connectTo(invite); if (context.mounted) _open(context, s, who); }))),
          if (canFind && f == null) row(face: Alive(word, size: 48, shut: true), name: 'Add @$word', under: 'Look for this username', end: small('Find', () => _find(s, word)), onTap: () => _find(s, word)),
          if (f != null && f.who == word) row(face: Alive(f.who, size: 48), name: f.name, under: '@${f.who}', end: switch (f.state) {
            'none' => small('Add', () => _relate(s, 'request', f.who)),
            'received' => small('Accept', () => _relate(s, 'accept', f.who)),
            'friends' => small('Open', () => _open(context, s, f.who)),
            'sent' => Text('Request sent', style: type(context, 15.5, weight: FontWeight.w600, colour: p.soft)),
            _ => Text('Blocked', style: type(context, 15.5, weight: FontWeight.w600, colour: p.soft)),
          }),
          if (word.isEmpty && known.isNotEmpty) row(face: Container(width: 48, height: 46, decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.field), child: Icon(Icons.group_add_outlined, color: p.ink, size: 24)), name: 'New group', under: 'Up to 64 people', onTap: () { final nav = Navigator.of(context); nav.pop(); nav.push(MaterialPageRoute<void>(builder: (_) => const GroupForm())); }),
          if (word.isEmpty && known.isNotEmpty) row(face: Container(width: 48, height: 46, decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.field), child: Icon(Icons.auto_awesome_outlined, color: p.ink, size: 23)), name: 'New story', under: 'Your contacts see it for 24 hours', onTap: () { final nav = Navigator.of(context); nav.pop(); nav.push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => const StoryMaker())); }),
          if (word.isEmpty) row(face: Face.person(s, s.username, size: 48), name: 'Message yourself', under: 'Notes only you can see', onTap: () => _open(context, s, s.username)),
          for (final c in known) row(face: Face.person(s, c.username, size: 48), name: c.name, under: c.about.isEmpty ? '@${c.username}' : c.about, onTap: () => _open(context, s, c.username)),
          if (word.isEmpty && known.isEmpty) Padding(padding: const EdgeInsets.fromLTRB(26, 14, 26, 0), child: Text('Write a friend’s username above to add them.', style: type(context, 16.5, colour: p.soft))),
        ]),
      );
    });
  }
}
