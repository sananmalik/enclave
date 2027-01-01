// "+" ka panel: photos, camera, file, poll. Aur bhejne se pehle photo dekhna.
import 'dart:async';
import 'dart:io';

import 'package:file_selector/file_selector.dart' as pick;
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../crypto/crypt.dart' show randomId;
import '../look/character.dart' show PentagonBorder;
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/sheets.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/edit.dart' show Edit;
import '../state/share.dart' show SharedFile;
import '../state/store.dart';
import 'edit.dart';
import 'film.dart';
import 'home.dart' show openChat;
import 'info.dart' show sure;
import 'later.dart';
import 'poll.dart';
import '../look/buzz.dart';

Future<void> _sheet(BuildContext context, Widget child) => showModalBottomSheet<void>(
      context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))), builder: (_) => child);

Future<void> showAttach(BuildContext context, Chat c) async {
  final what = await menuSheet<String>(context, (_) => Attach(group: c.isGroup, hush: Home.of(context).isOwn(c) ? null : c.hush));
  if (what != null && context.mounted) await attach(context, c, what);
}

Future<void> attach(BuildContext context, Chat c, String what) async {
  try {
    switch (what) {
      case 'photos':
        final got = (await ImagePicker().pickMultipleMedia(limit: 10)).take(10).toList();
        final photos = [for (final f in got) if (!isFilm(f.path, f.mimeType)) f.path];
        if (photos.isNotEmpty && context.mounted) await _look(context, c, photos);
        for (final f in got) { if (isFilm(f.path, f.mimeType) && context.mounted) await _film(context, c, f.path); }
      case 'camera':
        final got = await ImagePicker().pickImage(source: ImageSource.camera);
        if (got != null && context.mounted) await _look(context, c, [got.path]);
      case 'film':
        final got = await ImagePicker().pickVideo(source: ImageSource.camera, maxDuration: const Duration(minutes: 5));
        if (got != null && context.mounted) await _film(context, c, got.path);
      case 'file':
        final got = await pick.openFile();
        if (got != null && context.mounted) await _file(context, c, got);
      case 'poll':
        await _sheet(context, PollForm(c));
      case 'later': await scheduleIn(context, c);
      case 'hush': c.hush = !c.hush; c.changed();
    }
  } catch (e) {
    if (context.mounted) say(context, e is PlatformException ? 'This phone did not allow it.' : errorText(e));
  }
}

Future<void> _file(BuildContext context, Chat c, pick.XFile f) async {
  final s = Home.of(context), mime = f.mimeType ?? '';
  if (_isPhoto(f.name, mime)) { await _look(context, c, [f.path]); return; }
  final film = await _filmed(f.path, f.name, f.mimeType);
  if (!context.mounted) return;
  if (film) { await _film(context, c, f.path); return; }
  if (await f.length() > s.maxFile) { if (context.mounted) say(context, 'Files can be up to ${s.maxFile ~/ 1048576} MB.'); return; }
  await s.sendFile(c, kind: 'file', bytes: await f.readAsBytes(), name: f.name, mime: mime);
}

bool _isPhoto(String name, String mime) => (mime.startsWith('image/') && !mime.contains('svg')) || RegExp(r'\.(jpe?g|png|webp|gif|heic|heif|avif)$', caseSensitive: false).hasMatch(name);
bool looksPhoto(SharedFile f) => _isPhoto(f.name, f.type);
/// Video ke andar jagah (GPS) likhi ho sakti hai: hamesha usi raste se jo usay nikalta hai.
/// Naam aur qism jhoot bol sakte hain, is liye file ke shuru ke bytes bhi.
Future<bool> _filmed(String path, String name, String? mime) async {
  final head = await File(path).openRead(0, 12).first, brand = head.length < 12 || String.fromCharCodes(head, 4, 8) != 'ftyp' ? '' : String.fromCharCodes(head, 8, 12);
  return isFilm(path, mime) || isFilm(name) || (brand.isNotEmpty && !(mime?.startsWith('audio/') ?? false) && !brand.startsWith('M4A'));
}

/// Doosri app se aayi cheezein, chuni hui chat mein. Photo aur video apne dekhne wale safhe par, baqi files aik "Send" ke baad: khud kuch nahi jata.
Future<void> giveShared(NavigatorState nav, Chat c, List<SharedFile> files, String text) async {
  final s = Home.of(nav.context), photos = [for (final f in files) if (looksPhoto(f)) f], films = <SharedFile>[], rest = <SharedFile>[];
  for (final f in files) { if (!looksPhoto(f)) (await _filmed(f.path, f.name, f.type.isEmpty ? null : f.type) ? films : rest).add(f); }
  // Lambi likhai, ya jis ke sath koi photo ya video nahi: likhne wali jagah mein, taake pehle dekhi ja sake.
  final caption = text.length <= 2000 && (photos.isNotEmpty || films.isNotEmpty) ? text : '';
  if (text.isNotEmpty && caption.isEmpty) c.draft = c.draft.trim().isEmpty ? text : '${c.draft}\n$text';
  if (!nav.mounted) return;
  openChat(nav.context, c);
  var going = true;
  try {
    if (photos.isNotEmpty) going = await _look(nav.context, c, [for (final f in photos) f.path], text: caption);
    for (final (n, f) in films.indexed) { if (going && nav.mounted) going = await _film(nav.context, c, f.path, text: n == 0 && photos.isEmpty ? caption : ''); }
    if (rest.isEmpty || !going || !nav.mounted) return;
    final big = [for (final f in rest) if (f.size > s.maxFile) f], fine = [for (final f in rest) if (f.size <= s.maxFile) f];
    if (big.isNotEmpty) say(nav.context, 'Files can be up to ${s.maxFile ~/ 1048576} MB.');
    if (fine.isEmpty || !await sure(nav.context, fine.length == 1 ? 'Send this file?' : 'Send ${fine.length} files?', '${fine.length == 1 ? fine.first.name : fine.take(3).map((f) => f.name).join(', ') + (fine.length > 3 ? ' and ${fine.length - 3} more' : '')}\nTo ${s.titleOf(c)}', 'Send')) return;
    for (final f in fine) { await s.sendFile(c, kind: 'file', bytes: await File(f.path).readAsBytes(), name: f.name, mime: f.type); }
  } catch (e) { if (nav.mounted) say(nav.context, errorText(e)); }
  finally { for (final f in [if (!going) ...films, ...rest]) { File(f.path).delete().ignore(); } }
}

/// Jawab: bheji gayi?
Future<bool> _look(BuildContext context, Chat c, List<String> paths, {String text = ''}) async => await Navigator.of(context).push(MaterialPageRoute<bool>(fullscreenDialog: true, builder: (_) => PhotosPage(c, paths, text: text))) ?? false;

Future<bool> _film(BuildContext context, Chat c, String path, {String text = ''}) async => await Navigator.of(context).push(MaterialPageRoute<bool>(fullscreenDialog: true, builder: (_) => FilmPage(c, path, text: text))) ?? false;

/// Clip dabane par: har raasta apne rang ke paanch-kone mein.
class Attach extends StatelessWidget {
  const Attach({super.key, this.group = true, this.hush});
  final bool group;
  final bool? hush; // null: apni chat, awaz ki baat hi nahi
  @override
  Widget build(BuildContext context) {
    final all = [('photos', 'photo', 'Photos', 4), ('camera', 'camera', 'Camera', 6), ('film', 'video', 'Video', 0), ('file', 'file', 'File', 3), if (group) ('poll', 'poll', 'Poll', 5)];
    final row = Padding(padding: const EdgeInsets.fromLTRB(0, 4, 0, 10), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final (n, (id, icon, label, tint)) in all.indexed) Expanded(child: Press(label: label, by: .9, onTap: () { Buzz.selectionClick(); Navigator.pop(context, id); }, child: Column(children: [
        TweenAnimationBuilder(tween: Tween(begin: calm(context) ? 1.0 : 0.0, end: 1.0), duration: Duration(milliseconds: 300 + n * 45), curve: Interval(n * .08, 1, curve: Curves.easeOutBack), builder: (_, t, child) => Transform.scale(scale: .5 + .5 * t, child: child),
            child: Container(width: 60, height: 57, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.friends[tint]), child: Ico(icon, size: 27, colour: Palette.dark))),
        const SizedBox(height: 6),
        Text(label, maxLines: 1, style: type(context, 15.5, weight: FontWeight.w600)),
      ]))),
    ]));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      row,
      Act('clock', 'Schedule a message', () => Navigator.pop(context, 'later')),
      if (hush case final on?) Act(on ? 'bell' : 'mute', on ? 'Send with sound again' : 'Send without sound', () => Navigator.pop(context, 'hush')),
    ]);
  }
}

class PhotosPage extends StatefulWidget {
  const PhotosPage(this.c, this.paths, {super.key, this.text = ''});
  final Chat c;
  final List<String> paths;
  final String text; // doosri app se sath aayi likhai
  @override
  State<PhotosPage> createState() => _PhotosPageState();
}

/// Aik photo: asal, aur agar badli to us ka naya roop.
class _Shot {
  _Shot(this.path);
  final String path;
  String? made;
  Edit edit = const Edit();
  bool still = true; // GIF nahi: us ki harkat editor mein khatam ho jati
  String get now => made ?? path;
}

/// Camera, picker, share aur editor apni nakal cache mein chhorte hain.
void _sweep(List<_Shot> all) { for (final x in all) { for (final path in [x.path, ?x.made]) { if (path.contains('/cache/') || path == x.made) File(path).delete().ignore(); } } }

class _PhotosPageState extends State<PhotosPage> {
  late final _all = [for (final path in widget.paths) _Shot(path)];
  late final _text = TextEditingController(text: widget.text);
  var _at = 0, _once = false, _sent = false;
  late final _usual = Home.skinOf(context).quality; // Settings mein chuni hui
  late var _sharp = _usual.index >= Quality.high.index;
  @override
  void initState() { super.initState(); for (final x in _all) { unawaited(_look(x)); } }
  Future<void> _look(_Shot x) async { try { final b = await File(x.path).openRead(0, 3).first; if (b.length >= 3 && b[0] == 0x47 && b[1] == 0x49 && b[2] == 0x46 && mounted) setState(() => x.still = false); } catch (_) { /* aage pata chal jayega */ } }
  @override
  void dispose() { _text.dispose(); if (!_sent) _sweep(_all); super.dispose(); }

  Future<void> _edit(Tool tool) async {
    final x = _all[_at];
    Buzz.selectionClick();
    FocusScope.of(context).unfocus();
    final got = await Navigator.of(context).push(MaterialPageRoute<Edited>(fullscreenDialog: true, builder: (_) => EditPage(x.path, tool: tool, edit: x.edit, most: _sharp && _usual == Quality.original ? 4096 : 2560)));
    if (got == null || !mounted) return;
    final old = x.made;
    setState(() => x..made = got.path..edit = got.edit);
    if (old != null) File(old).delete().ignore();
  }

  void _send() {
    final s = Home.of(context), c = widget.c, words = _text.text.trim(), once = _once, quality = _sharp ? (_usual == Quality.original ? _usual : Quality.high) : (_usual == Quality.saver ? _usual : Quality.standard), all = _all;
    final album = !once && all.length > 1 ? randomId() : null, nav = Navigator.of(context);
    Buzz.lightImpact();
    _sent = true;
    nav.pop(true);
    () async {
      var text = words;
      for (final x in all) {
        try {
          final r = await Phone.photo(x.now, quality: quality, most: s.maxFile, made: x.made != null);
          // Aik dafa wali ki dhundli jhalak bhi nahi jati.
          await s.sendFile(c, kind: 'image', bytes: r.bytes, name: Phone.photoName(r.mime), mime: r.mime, text: text, shape: {...r.shape, if (once) 'thumb': ''}, once: once, album: album);
          text = ''; // caption sirf pehli ke sath
        } catch (e) {
          if (nav.mounted) say(nav.context, errorText(e));
        }
      }
      _sweep(all);
    }();
  }

  @override
  Widget build(BuildContext context) {
    const white = Colors.white;
    Widget chip(String label, bool on, VoidCallback onTap, String hint) => Semantics(button: true, toggled: on, label: hint, excludeSemantics: true, child: GestureDetector(onTap: () { Buzz.selectionClick(); onTap(); }, child: AnimatedContainer(duration: const Duration(milliseconds: 160), height: 40, padding: const EdgeInsets.symmetric(horizontal: 14), alignment: Alignment.center, decoration: BoxDecoration(color: on ? white : const Color(0xff232c4e), borderRadius: BorderRadius.circular(15)), child: Text(label, style: type(context, 15.5, weight: FontWeight.w700, colour: on ? Palette.dark : white)))));
    final typing = MediaQuery.viewInsetsOf(context).bottom > 0, still = _all[_at].still;
    return AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: Scaffold(backgroundColor: const Color(0xff131a33), body: SafeArea(child: Column(children: [
      Row(children: [
        IconButton(onPressed: () => Navigator.pop(context), tooltip: 'Close', icon: const Icon(Icons.close_rounded, color: white, size: 28)),
        const Spacer(),
        chip('HD', _sharp, () => setState(() => _sharp = !_sharp), 'High quality'), const SizedBox(width: 8),
        chip('Once', _once, () => setState(() => _once = !_once), 'Can be seen once'), const SizedBox(width: 12),
      ]),
      Expanded(child: PageView(onPageChanged: (n) => setState(() => _at = n), children: [for (final x in _all) Padding(padding: const EdgeInsets.all(10), child: Center(child: ClipRRect(borderRadius: BorderRadius.circular(22), child: Image.file(File(x.now), key: ValueKey(x.now), cacheWidth: 1400, gaplessPlayback: true, errorBuilder: (_, _, _) => Text('This photo could not be opened.', style: type(context, 17, colour: white))))))])),
      if (_all.length > 1) Padding(padding: const EdgeInsets.only(bottom: 8), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [for (var n = 0; n < _all.length; n++) AnimatedContainer(duration: const Duration(milliseconds: 180), margin: const EdgeInsets.symmetric(horizontal: 3), width: n == _at ? 18 : 7, height: 7, decoration: BoxDecoration(color: n == _at ? white : Colors.white38, borderRadius: BorderRadius.circular(4)))])),
      // Likhte waqt yeh jagah photo ko milti hai.
      if (!typing) AnimatedOpacity(opacity: still ? 1 : 0, duration: const Duration(milliseconds: 160), child: IgnorePointer(ignoring: !still, child: Padding(padding: const EdgeInsets.fromLTRB(10, 0, 10, 8), child: Row(children: [
        for (final t in Tool.values) Expanded(child: Press(label: '${t.label} this photo', by: .9, onTap: () => _edit(t), child: Column(children: [
          Container(width: 46, height: 46, alignment: Alignment.center, decoration: const BoxDecoration(color: Color(0xff232c4e), shape: BoxShape.circle), child: Ico(t.icon, size: 22, colour: white)), const SizedBox(height: 4),
          Text(t.label, maxLines: 1, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.15), style: type(context, 13, weight: FontWeight.w600, height: 1.2, colour: const Color(0xffa5afd0))),
        ]))),
      ])))),
      Padding(padding: const EdgeInsets.fromLTRB(14, 0, 14, 12), child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(child: Container(decoration: BoxDecoration(color: const Color(0xff232c4e), borderRadius: BorderRadius.circular(26)), child: TextField(controller: _text, minLines: 1, maxLines: 4, cursorColor: white, textCapitalization: TextCapitalization.sentences, style: type(context, 17.5, colour: white), decoration: InputDecoration(hintText: 'Add a caption', hintStyle: type(context, 17.5, colour: const Color(0xffa5afd0)), border: InputBorder.none, isDense: true, contentPadding: const EdgeInsets.fromLTRB(20, 15, 16, 12))))),
        const SizedBox(width: 8),
        Semantics(button: true, label: 'Send', child: GestureDetector(onTap: _send, child: Container(width: 56, height: 53, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.of(context).lamp), child: Ico('send', size: 27, colour: Palette.of(context).onLamp, lit: Palette.of(context).onLamp, cut: Palette.of(context).lamp)))),
      ])),
    ]))));
  }
}

/// Kis chat mein bhejna hai.
class PickChat extends StatelessWidget {
  const PickChat({super.key, required this.row});
  final Widget Function(BuildContext context, Chat c) row;
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context);
    return ListView(shrinkWrap: true, padding: const EdgeInsets.only(bottom: 24), children: [
      Padding(padding: const EdgeInsets.fromLTRB(24, 0, 24, 8), child: Text('Forward to', style: type(context, 27, weight: FontWeight.w800))),
      for (final c in s.chats.values.toList()..sort((a, b) => (b.last?.ts ?? 0).compareTo(a.last?.ts ?? 0))) if (s.cannotWrite(c) == null) row(context, c),
    ]);
  }
}
