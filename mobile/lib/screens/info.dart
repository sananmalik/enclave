// Chat ki maloomat: shakhs ya group, us ke log, aur is chat ki settings. Aur naya group banana.
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../crypto/crypt.dart' show safetyNumber;
import '../look/character.dart';
import '../look/face.dart';
import '../look/parts.dart';
import '../look/mood.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/models.dart';
import '../state/read.dart' show picture;
import '../state/store.dart';
import 'account.dart';
import 'chat_menu.dart' show editNick;
import 'export.dart';
import 'home.dart' show openChat, openWall;
import 'later.dart';
import 'library.dart';
import 'search.dart';
import 'wallpaper.dart';
import '../look/buzz.dart';

const _timers = {0: 'Off', 3600: '1 hour', 86400: '1 day', 604800: '7 days'};
const _slows = {0: 'Off', 10: '10 seconds', 30: '30 seconds', 60: '1 minute', 300: '5 minutes', 900: '15 minutes'};

Future<T?> sheet<T>(BuildContext context, List<Widget> children) => showModalBottomSheet<T>(
      context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))),
      builder: (_) => SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(24, 0, 24, 16), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: children))));

/// "Pakka?": wapas na hone wale kaam se pehle.
Future<bool> sure(BuildContext context, String title, String text, String yes) async => await sheet<bool>(context, [
      Text(title, textAlign: TextAlign.center, style: type(context, 24, weight: FontWeight.w800, height: 1.2)), const SizedBox(height: 4),
      Text(text, textAlign: TextAlign.center, style: type(context, 16.5, colour: Palette.of(context).soft)), const SizedBox(height: 20),
      Builder(builder: (context) => Big(yes, onTap: () => Navigator.pop(context, true))), const SizedBox(height: 10),
      Builder(builder: (context) => Big('Cancel', quiet: true, onTap: () => Navigator.pop(context, false))),
    ]) ?? false;

/// Chand me se aik.
Future<int?> choose(BuildContext context, String title, Map<int, String> from, int now, [String? sub]) => sheet<int>(context, [
      Text(title, style: type(context, 24, weight: FontWeight.w800)),
      if (sub != null) Text(sub, style: type(context, 16, colour: Palette.of(context).soft)),
      const SizedBox(height: 6),
      for (final MapEntry(key: v, value: label) in from.entries) Builder(builder: (context) => Line(label, onTap: () => Navigator.pop(context, v), end: v == now ? Icon(Icons.check_rounded, color: Palette.of(context).ink) : const SizedBox())),
    ]);

class ChatInfo extends StatefulWidget {
  const ChatInfo(this.c, {super.key});
  final Chat c;
  @override
  State<ChatInfo> createState() => _ChatInfoState();
}

class _ChatInfoState extends State<ChatInfo> with Work {
  Chat get c => widget.c;
  late final _s = Home.of(context);
  bool get _gone => !_s.chats.containsKey(c.id);
  /// Chat hi khatam: list par wapas.
  void _home() { if (mounted) Navigator.of(context).popUntil((r) => r.isFirst); }

  Future<void> _member(String who) async {
    final s = _s, owner = c.group?.owner == s.username, admin = c.group?.admins.contains(who) ?? false;
    final may = who != s.username && who != c.group?.owner && s.runs(c) && (owner || !admin), chat = s.chats[Store.directId(s.username, who)];
    if (who == s.username) return;
    final what = await sheet<String>(context, [
      Center(child: Face.person(s, who, size: 92)), const SizedBox(height: 8),
      Text(s.nameOf(who), textAlign: TextAlign.center, style: type(context, 24, weight: FontWeight.w800)),
      Text('@$who', textAlign: TextAlign.center, style: type(context, 16, colour: Palette.of(context).soft)), const SizedBox(height: 8),
      for (final (id, label) in [
        if (chat != null) ('open', 'Message') else ('request', 'Add as a contact'),
        if (owner) ('admin', admin ? 'Remove as admin' : 'Make admin'),
        if (may) ('out', 'Remove from group'),
      ]) Builder(builder: (context) => Line(label, loud: id == 'out', onTap: () => Navigator.pop(context, id))),
    ]);
    if (what == null || !mounted) return;
    if (what == 'open') { _home(); openChat(context, chat!); return; }
    await work(() async {
      switch (what) {
        case 'request': await s.relate('request', who); if (mounted) say(context, 'Request sent.');
        case 'admin': await s.setAdmin(c, who, !admin);
        case 'out': if (await sure(context, 'Remove ${s.nameOf(who)}?', 'They no longer get new messages of this group.', 'Remove')) await s.saveGroup(c, remove: [who]);
      }
    });
  }

  Future<void> _link() async {
    await work(() async {
      final link = await _s.groupLink(c);
      if (!mounted) return;
      final off = await sheet<bool>(context, [
        Text('Group link', style: type(context, 24, weight: FontWeight.w800)),
        Text('It works for 7 days. People who open it ask to join, and an admin lets them in. The link before this one no longer works.', style: type(context, 16.5, colour: Palette.of(context).soft)), const SizedBox(height: 14),
        Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: Palette.of(context).field, borderRadius: BorderRadius.circular(20)), child: Text(link, style: type(context, 16, weight: FontWeight.w600))), const SizedBox(height: 14),
        Builder(builder: (context) => Big('Copy link', onTap: () { Clipboard.setData(ClipboardData(text: link)); Navigator.pop(context, false); })), const SizedBox(height: 10),
        Builder(builder: (context) => Big('Stop this link', quiet: true, onTap: () => Navigator.pop(context, true))),
      ]);
      if (off == true) await _s.stopGroupLink(c);
      if (mounted && off != null) say(context, off ? 'The link no longer works.' : 'Link copied.');
    });
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: Listenable.merge([_s, c]), builder: (context, _) {
        final p = Palette.of(context), s = _s, person = s.personOf(c), runs = s.runs(c), own = s.isOwn(c), about = c.group?.about ?? person?.about ?? '';
        if (_gone) { WidgetsBinding.instance.addPostFrameCallback((_) => _home()); return const Scaffold(); }
        final order = c.members.keys.toList()..sort((a, b) { int rank(String u) => u == c.group?.owner ? 0 : c.group?.admins.contains(u) == true ? 1 : 2; final by = rank(a) - rank(b); return by != 0 ? by : s.nameOf(a).toLowerCase().compareTo(s.nameOf(b).toLowerCase()); });
        return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: Scaffold(body: SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(24, 8, 24, 30), children: [
          Row(children: [
            Transform.translate(offset: const Offset(-14, 0), child: IconButton(onPressed: () => Navigator.maybePop(context), tooltip: 'Back', icon: Icon(Icons.arrow_back_rounded, color: p.ink))), const Spacer(),
            if (c.isGroup && runs) TextButton(onPressed: () => openPage(context, GroupForm(c: c)), child: Text('Edit', style: type(context, 17.5, weight: FontWeight.w700))),
          ]),
          Center(child: Face.chat(s, c, size: 132)), const SizedBox(height: 12),
          Text(s.titleOf(c), textAlign: TextAlign.center, style: type(context, 29, weight: FontWeight.w800, height: 1.15)),
          Text(c.isGroup ? '${c.members.length} people' : '@${s.peerOf(c)}', textAlign: TextAlign.center, style: type(context, 16.5, colour: p.soft)),
          if (!c.isGroup) Center(child: MoodSign(s, s.peerOf(c), words: true, pad: const EdgeInsets.only(top: 6))),
          if (about.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(about, textAlign: TextAlign.center, style: type(context, 17))),
          const SizedBox(height: 18),

          for (final who in c.asking) Padding(padding: const EdgeInsets.symmetric(vertical: 7), child: Row(children: [
            Face.person(s, who, size: 44), const SizedBox(width: 14),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(s.nameOf(who), style: type(context, 18, weight: FontWeight.w600, height: 1.25)), Text('wants to join', style: type(context, 15.5, colour: p.soft))])),
            IconButton(onPressed: busy ? null : () => work(() => s.keepOut(c, who)), tooltip: 'Decline ${s.nameOf(who)}', icon: Icon(Icons.close_rounded, color: p.soft)),
            FilledButton(onPressed: busy ? null : () => work(() => s.saveGroup(c, add: [who])), style: FilledButton.styleFrom(backgroundColor: p.button, foregroundColor: p.onButton, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))), child: Text('Let in', style: type(context, 16, weight: FontWeight.w700, colour: p.onButton))),
          ])),
          if (person != null) Line('Nickname', sub: s.keep.nickname(person.username) == null ? 'Only you will see it' : 'Their own name is ${person.realName}', onTap: () => editNick(context, person.username)),
          if (!own) Toggle('Mute', on: s.keep.isQuiet(c.id), onTap: () => s.keep.quiet(c.id, !s.keep.isQuiet(c.id))),
          if (!(own && c.unused)) Line('Wall', sub: 'Notes, photos and lists you keep together', onTap: () => openWall(context, c)),
          if (!c.unused) Line('Photos, files and links', onTap: () async { final i = await openLibrary(context, c); if (i != null && context.mounted) Navigator.pop(context, i); }),
          Line('Wallpaper', sub: wallpaperName(s, c), onTap: () => wallpaperOf(context, c)),
          if (!c.unused) Line('Scheduled messages', sub: 'Write now, send later', onTap: () => waitingIn(context, c)),
          Line('Search', onTap: () async { final i = await Navigator.of(context).push(MaterialPageRoute<Item>(builder: (_) => SearchPage(c))); if (i != null && context.mounted) Navigator.pop(context, i); }),
          if (c.isGroup) ...[
            if (runs) Line('Add people', onTap: () => openPage(context, AddPeople(c))),
            if (runs) Line('Group link', onTap: busy ? null : _link),
            for (final who in order) InkWell(borderRadius: BorderRadius.circular(18), onTap: who == s.username ? null : () => _member(who), child: Padding(padding: const EdgeInsets.symmetric(vertical: 7), child: Row(children: [
              Face.person(s, who, size: 44), const SizedBox(width: 14), Expanded(child: Text(s.nameOf(who), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600))),
              if (who == c.group?.owner) Text('Owner', style: type(context, 15.5, colour: p.soft)) else if (c.group?.admins.contains(who) == true) Text('Admin', style: type(context, 15.5, colour: p.soft)),
            ]))),
            const SizedBox(height: 18),
            if (runs) Toggle('Only admins can write', on: c.announce, onTap: () => work(() => s.setRules(c, announce: !c.announce))),
            if (runs) Line('Slow mode', sub: c.slow == 0 ? 'Off' : 'One message every ${_slows[c.slow] ?? '${c.slow} seconds'}', onTap: () async { final v = await choose(context, 'Slow mode', _slows, c.slow, 'How long each person waits between messages.'); if (v != null) await work(() => s.setRules(c, slow: v)); }),
          ],
          if (!c.isGroup || runs) Line('Disappearing messages', sub: _timers[c.ttl] ?? 'On', onTap: () async { final v = await choose(context, 'Disappearing messages', _timers, c.ttl, 'New messages are deleted for everyone after this time.'); if (v != null) await work(() => s.setTimer(c, v)); }),
          if (!c.unused) Line('Export chat', sub: 'Save the messages as a text file', onTap: () => exportChat(context, c)),
          Line('Clear chat', onTap: () async { if (await sure(context, 'Clear this chat?', own ? 'Your notes are deleted for good.' : 'Its messages are removed for you, on all your devices. Others keep theirs.', 'Clear chat')) await work(() => s.clearChat(c)); }),
          if (c.isGroup) Line(c.group?.owner == s.username ? 'Delete group' : 'Leave group', loud: true, onTap: () async {
            final mine = c.group?.owner == s.username;
            if (await sure(context, mine ? 'Delete this group?' : 'Leave this group?', mine ? 'The group and its messages are deleted for everyone.' : 'You no longer get its messages.', mine ? 'Delete for everyone' : 'Leave')) await work(() => s.leaveGroup(c));
          }),
          if (person != null) ...[
            if (person.friend) Line('Remove contact', loud: true, onTap: () async { if (await sure(context, 'Remove ${person.name}?', 'You can no longer write to each other until one of you adds the other again.', 'Remove')) await work(() async { await s.relate('unlink', person.username); if (_gone) _home(); }); }),
            Line('Block', loud: true, onTap: () async { if (await sure(context, 'Block ${person.name}?', 'They can no longer write to you or see when you are online. They are not told.', 'Block')) await work(() async { await s.relate('block', person.username); _home(); }); }),
            const SizedBox(height: 22),
            Text('Safety number', style: type(context, 18, weight: FontWeight.w700)),
            Text('The same numbers on ${person.name.split(' ').first}’s phone mean nobody is in between.', style: type(context, 15.5, colour: p.soft)),
            const SizedBox(height: 12),
            Container(padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 10), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(22)), child: Wrap(alignment: WrapAlignment.center, spacing: 20, runSpacing: 6, children: [
              for (final n in safetyNumber((username: s.username, publicKey: s.publicKey), (username: person.username, publicKey: person.publicKey))) Text(n, style: type(context, 19, weight: FontWeight.w600).copyWith(fontFeatures: const [FontFeature.tabularFigures()])),
            ])),
          ],
        ]))));
      });
}

/// Contacts mein se chunna.
class _Picks extends StatelessWidget {
  const _Picks({required this.from, required this.chosen, required this.onTap});
  final List<String> from;
  final Set<String> chosen;
  final ValueChanged<String> onTap;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return Column(children: [for (final who in from) Semantics(button: true, selected: chosen.contains(who), child: InkWell(borderRadius: BorderRadius.circular(18), onTap: () { Buzz.selectionClick(); onTap(who); }, child: Padding(padding: const EdgeInsets.symmetric(vertical: 7), child: Row(children: [
      Face.person(s, who, size: 46), const SizedBox(width: 14), Expanded(child: Text(s.nameOf(who), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600))),
      AnimatedContainer(duration: const Duration(milliseconds: 160), width: 30, height: 29, decoration: ShapeDecoration(shape: const PentagonBorder(), color: chosen.contains(who) ? p.button : p.field), child: chosen.contains(who) ? const Icon(Icons.check_rounded, size: 19, color: Colors.white) : null),
    ]))))]);
  }
}

class AddPeople extends StatefulWidget {
  const AddPeople(this.c, {super.key});
  final Chat c;
  @override
  State<AddPeople> createState() => _AddPeopleState();
}

class _AddPeopleState extends State<AddPeople> with Work {
  final _chosen = <String>{};
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), from = [for (final p in s.contacts) if (!widget.c.members.containsKey(p.username)) p.username];
    return Leaf(title: 'Add people', foot: from.isEmpty ? null : Big(_chosen.isEmpty ? 'Add' : 'Add ${_chosen.length}', busy: busy, onTap: _chosen.isEmpty ? null : () => work(() async { await s.saveGroup(widget.c, add: _chosen); if (context.mounted) Navigator.pop(context); })), children: [
      Text(from.isEmpty ? 'All your contacts are already here.' : 'They see messages from now on, not the older ones.', style: type(context, 16.5, colour: Palette.of(context).soft)), const SizedBox(height: 10),
      _Picks(from: from, chosen: _chosen, onTap: (u) => setState(() { if (!_chosen.remove(u)) _chosen.add(u); })),
    ]);
  }
}

/// Naya group, ya purane ka naam, photo aur baat.
class GroupForm extends StatefulWidget {
  const GroupForm({super.key, this.c});
  final Chat? c;
  @override
  State<GroupForm> createState() => _GroupFormState();
}

class _GroupFormState extends State<GroupForm> with Work {
  late final _name = TextEditingController(text: widget.c?.group?.name), _about = TextEditingController(text: widget.c?.group?.about);
  final _chosen = <String>{};
  String? _photo; // null: jaisi thi, '': hata do
  @override
  void dispose() { _name.dispose(); _about.dispose(); super.dispose(); }

  Future<void> _pick() async {
    final got = await ImagePicker().pickImage(source: ImageSource.gallery);
    if (got == null) return;
    await work(() async { try { _photo = await Phone.face(got.path); } finally { if (got.path.contains('/cache/')) File(got.path).delete().ignore(); } });
  }
  Future<void> _save() => work(() async {
    final s = Home.of(context), nav = Navigator.of(context), old = widget.c?.group;
    if (_name.text.trim().isEmpty) throw const Failure('local', text: 'Enter a group name.');
    // Sirf jo yahan badla: is dauran doosre admin ka badla hua wahi rehta hai.
    final made = await s.saveGroup(widget.c, newName: _name.text.trim() == old?.name ? null : _name.text, about: _about.text.trim() == old?.about ? null : _about.text, photo: _photo, add: _chosen);
    if (!mounted) return;
    nav.pop();
    if (widget.c == null && made != null) openChat(nav.context, made);
  });

  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), c = widget.c, shown = _photo == null ? c?.photo : picture(_photo), seed = c?.id ?? 'g:new';
    return Leaf(title: c == null ? 'New group' : 'Edit group', foot: Big(c == null ? 'Create group' : 'Save', busy: busy, onTap: _save), children: [
      Center(child: Semantics(button: true, label: 'Group photo', child: GestureDetector(onTap: busy ? null : _pick, child: Stack(clipBehavior: Clip.none, children: [
        Face(seed: seed, group: true, photo: shown, size: 116),
        Positioned(right: -6, bottom: -4, child: Container(width: 42, height: 42, decoration: BoxDecoration(color: Palette.of(context).button, shape: BoxShape.circle, border: Border.all(color: Palette.of(context).ground, width: 3)), child: Icon(Icons.photo_camera_rounded, size: 19, color: Palette.of(context).onButton))),
      ])))),
      if (shown != null) Center(child: TextButton(onPressed: () => setState(() => _photo = ''), child: Text('Remove photo', style: type(context, 16, weight: FontWeight.w600, colour: Palette.of(context).soft)))),
      const SizedBox(height: 18),
      Field(label: 'Group name', controller: _name, name: true, max: 40), const SizedBox(height: 12),
      Field(label: 'About', controller: _about, max: 300, action: TextInputAction.done),
      if (c == null) ...[
        const SizedBox(height: 22), Text('People', style: type(context, 22, weight: FontWeight.w800)), const SizedBox(height: 4),
        _Picks(from: [for (final p in s.contacts) p.username], chosen: _chosen, onTap: (u) => setState(() { if (!_chosen.remove(u)) _chosen.add(u); })),
      ],
    ]);
  }
}
