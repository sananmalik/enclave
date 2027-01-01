// Chat ke kaam: list par daba kar, ya chat ke andar teen nuqton se. Aur folders, apna rakha hua naam. (web: Menu.tsx ka ChatMenu, Folders.tsx)
import 'package:material_ui/material_ui.dart';

import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/sheets.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/keep.dart' show maxFolders;
import '../state/store.dart';
import '../state/things.dart';
import 'info.dart';
import 'wallpaper.dart';
import '../look/buzz.dart';

/// Nateeja: woh kaam jo bulane wali screen ko karna hai ('seek', 'pick', 'info', 'files', 'open'); baqi sab yahin ho jata hai.
Future<String?> chatMenu(BuildContext context, Chat c, {bool inside = false}) async {
  final s = Home.of(context), nav = Navigator.of(context), did = await menuSheet<String>(context, (_) => _ChatMenu(c, inside: inside));
  if (did == null || !context.mounted) return null;
  final k = s.keep, id = c.id;
  void home() { if (inside) nav.popUntil((r) => r.isFirst); }
  try {
    switch (did) {
      case 'front': k.front(id, !k.isFront(id));
      case 'mute': final on = !k.isQuiet(id); k.quiet(id, on); say(context, on ? 'Muted on this phone' : 'Not muted any more');
      case 'store': final on = !k.isStored(id); k.store(id, on); say(context, on ? 'Moved to Archived' : 'Back in your chats'); if (on) home();
      case 'mark':
        if (s.fresh(c) || c.unread > 0) { k.mark(id, false); if (c.unread > 0) await s.readAll(c); } else { k.mark(id, true); home(); }
      case 'folder': if (k.folders.isEmpty) { await editFolder(context, chat: id); } else { await fileChat(context, c); }
      case 'paper': await wallpaperOf(context, c);
      case 'name': await editNick(context, s.peerOf(c));
      case 'clear': if (await sure(context, 'Clear this chat?', s.isOwn(c) ? 'Your notes are deleted for good.' : 'Its messages are removed for you, on all your devices. Others keep theirs.', 'Clear chat')) await s.clearChat(c);
      case 'drop': if (await sure(context, 'Delete this chat?', 'Its messages are removed for you, on all your devices, and it leaves your list until someone writes again.', 'Delete chat')) { home(); await s.dropChat(c); }
      case 'leave':
        final mine = c.group?.owner == s.username;
        if (await sure(context, mine ? 'Delete this group?' : 'Leave this group?', mine ? 'The group and its messages are deleted for everyone.' : 'You no longer get its messages.', mine ? 'Delete for everyone' : 'Leave')) { home(); await s.leaveGroup(c); }
      default: return did;
    }
  } catch (e) { if (nav.mounted) say(nav.context, errorText(e)); }
  return null;
}

class _ChatMenu extends StatefulWidget {
  const _ChatMenu(this.c, {required this.inside});
  final Chat c;
  final bool inside;
  @override
  State<_ChatMenu> createState() => _ChatMenuState();
}

class _ChatMenuState extends State<_ChatMenu> {
  var _all = false;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), c = widget.c, k = s.keep, own = s.isOwn(c), quiet = k.isQuiet(c.id), stored = k.isStored(c.id), marked = s.fresh(c) || c.unread > 0, bare = c.unused && c.last == null, inside = widget.inside;
    void go(String id) => Navigator.pop(context, id);
    final store = Act('inbox', stored ? 'Unarchive chat' : 'Archive chat', () => go('store')), mark = Act('chats', marked ? 'Mark as read' : 'Mark as unread', () => go('mark'));
    return AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 200), curve: Curves.easeOutCubic, alignment: Alignment.topCenter, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (!inside) Padding(padding: const EdgeInsets.fromLTRB(10, 0, 10, 12), child: Row(children: [Face.chat(s, c, size: 46), const SizedBox(width: 13), Expanded(child: Text(s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 21, weight: FontWeight.w700)))])),
      Tiles([
        if (!inside) ('forward', 'Open', false, () => go('open')),
        ('eye', 'Info', false, () => go('info')),
        if (inside) ('search', 'Search', false, () => go('seek')),
        if (!bare) ('photo', 'Files', false, () => go('files')),
        if (!own) (quiet ? 'bell' : 'mute', quiet ? 'Unmute' : 'Mute', false, () => go('mute')),
      ]),
      if (inside && !bare) Act('one', 'Select messages', () => go('pick')),
      Act('pin', k.isFront(c.id) ? 'Remove from front' : 'Keep at the front', () => go('front')),
      if (!inside) ...[mark, store],
      if (!_all) Act('dots', 'More', () => setState(() => _all = true), end: Ico('down', size: 20, colour: p.soft))
      else ...[
        if (inside) ...[store, mark],
        if (!c.isGroup && !own) Act('edit', 'Nickname', () => go('name')),
        Act('folder', 'Add to folder', () => go('folder')),
        if (inside) Act('brush', 'Wallpaper', () => go('paper')),
        if (!bare) Act('bin', 'Clear chat', () => go('clear'), loud: true),
        if (!c.isGroup && !bare) Act('bin', 'Delete chat', () => go('drop'), loud: true),
        if (c.isGroup) Act(c.group?.owner == s.username ? 'bin' : 'exit', c.group?.owner == s.username ? 'Delete group' : 'Leave group', () => go('leave'), loud: true),
      ],
    ]));
  }
}

/// 'me': sirf mere liye, 'all': sab ke liye.
Future<String?> deleteHow(BuildContext context, int count, {required bool all, required bool own}) => menuSheet<String>(context, (context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 4), child: Text(count == 1 ? 'Delete message' : 'Delete $count messages', style: type(context, 21, weight: FontWeight.w700))),
      if (!own) Act('bin', 'Delete for me', () => Navigator.pop(context, 'me'), loud: true),
      if (all) Act('bin', own ? 'Delete' : 'Delete for everyone', () => Navigator.pop(context, 'all'), loud: true),
    ]));

// ---------- apna rakha hua naam ----------
Future<void> editNick(BuildContext context, String who) => _form(context, _NickForm(who));
Future<void> _form(BuildContext context, Widget child) => showModalBottomSheet<void>(context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet, shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    builder: (context) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom), child: SafeArea(top: false, child: child)));

class _NickForm extends StatefulWidget {
  const _NickForm(this.who);
  final String who;
  @override
  State<_NickForm> createState() => _NickFormState();
}

class _NickFormState extends State<_NickForm> {
  late final _s = Home.of(context), _name = TextEditingController(text: _s.keep.nickname(widget.who));
  @override
  void dispose() { _name.dispose(); super.dispose(); }
  void _save(String to) { _s.keep.name(widget.who, to); Navigator.pop(context); }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), real = _s.people[widget.who]?.realName ?? widget.who, had = _s.keep.nickname(widget.who) != null;
    return SingleChildScrollView(padding: const EdgeInsets.fromLTRB(24, 0, 24, 18), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('Nickname', style: type(context, 24, weight: FontWeight.w800)),
      Text('Only you see it, on all your devices. Their own name is $real.', style: type(context, 16, colour: p.soft)), const SizedBox(height: 14),
      Field(label: 'Nickname', controller: _name, name: true, max: 40, action: TextInputAction.done, onDone: () => _save(_name.text)), const SizedBox(height: 14),
      Big('Save', onTap: () => _save(_name.text)),
      if (had) ...[const SizedBox(height: 10), Big('Remove nickname', quiet: true, onTap: () => _save(''))],
    ]));
  }
}

// ---------- folders ----------
/// Yeh chat kis kis folder mein: dabate hi lagti ya hatti hai.
Future<void> fileChat(BuildContext context, Chat c) async {
  final more = await menuSheet<bool>(context, (context) {
    final s = Home.of(context);
    return ListenableBuilder(listenable: s, builder: (context, _) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 6), child: Text('Add to folder', style: type(context, 21, weight: FontWeight.w700))),
      for (final (id, f) in s.keep.folders) Semantics(selected: f.chats.contains(c.id), child: Act('folder', f.name, () { Buzz.selectionClick(); s.keep.flip(id, c.id); }, end: Pick(f.chats.contains(c.id), colour: Palette.of(context).button))),
      if (s.keep.folders.length < maxFolders) Act('plus', 'New folder', () => Navigator.pop(context, true)),
    ]));
  });
  if (more == true && context.mounted) await editFolder(context, chat: c.id);
}

Future<void> editFolder(BuildContext context, {String? id, String? chat}) => _form(context, _FolderForm(id: id, chat: chat));

class _FolderForm extends StatefulWidget {
  const _FolderForm({this.id, this.chat});
  final String? id, chat;
  @override
  State<_FolderForm> createState() => _FolderFormState();
}

class _FolderFormState extends State<_FolderForm> {
  late final Store _s = Home.of(context);
  late final Folder? _was = _s.keep.folders.where((f) => f.$1 == widget.id).firstOrNull?.$2;
  late final _name = TextEditingController(text: _was?.name), _in = {...?_was?.chats, ?widget.chat};
  String? _wrong;
  @override
  void dispose() { _name.dispose(); super.dispose(); }
  void _save() {
    if (_name.text.trim().isEmpty) return setState(() => _wrong = 'Give the folder a name.');
    try { _s.keep.saveFolder(widget.id, _name.text.trim(), _in.toList()); Navigator.pop(context); } catch (e) { setState(() => _wrong = errorText(e)); }
  }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), all = _s.listed('');
    return ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .72), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.fromLTRB(24, 0, 24, 10), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(_was == null ? 'New folder' : 'Edit folder', style: type(context, 24, weight: FontWeight.w800)), const SizedBox(height: 10),
        Field(label: 'Folder name', controller: _name, name: true, max: 24, wrong: _wrong, action: TextInputAction.done),
        if (_was == null) Padding(padding: const EdgeInsets.only(top: 10), child: Wrap(spacing: 8, runSpacing: 8, children: [
          for (final idea in const ['Family', 'Uni', 'Work', 'Friends']) Press(label: idea, onTap: () => setState(() { _name.text = idea; _wrong = null; }), child: Container(padding: const EdgeInsets.fromLTRB(15, 8, 15, 6), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(18)), child: Text(idea, style: type(context, 16, weight: FontWeight.w600)))),
        ])),
      ])),
      Flexible(child: ListView(shrinkWrap: true, padding: const EdgeInsets.symmetric(horizontal: 14), children: [
        for (final c in all) Semantics(button: true, selected: _in.contains(c.id), child: InkWell(borderRadius: BorderRadius.circular(18), onTap: () { Buzz.selectionClick(); setState(() { if (!_in.remove(c.id)) _in.add(c.id); }); }, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7), child: Row(children: [
          Face.chat(_s, c, size: 42), const SizedBox(width: 13), Expanded(child: Text(_s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17.5, weight: FontWeight.w600))), Pick(_in.contains(c.id), colour: Palette.of(context).button),
        ])))),
      ])),
      Padding(padding: const EdgeInsets.fromLTRB(24, 12, 24, 18), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Big('Save folder', onTap: _save),
        if (_was != null) ...[const SizedBox(height: 10), Big('Delete folder', quiet: true, onTap: () { _s.keep.dropFolder(widget.id!); Navigator.pop(context); })],
      ])),
    ]));
  }
}
