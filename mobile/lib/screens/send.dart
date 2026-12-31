// "+" ka panel: photos, camera, file, poll. Aur bhejne se pehle photo dekhna.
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
import '../state/store.dart';
import 'film.dart';
import 'poll.dart';
import '../look/buzz.dart';

Future<void> _sheet(BuildContext context, Widget child) => showModalBottomSheet<void>(
      context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))), builder: (_) => child);

Future<void> showAttach(BuildContext context, Chat c) async {
  final what = await menuSheet<String>(context, (_) => Attach(group: c.isGroup));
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
    }
  } catch (e) {
    if (context.mounted) say(context, e is PlatformException ? 'This phone did not allow it.' : errorText(e));
  }
}

Future<void> _file(BuildContext context, Chat c, pick.XFile f) async {
  final s = Home.of(context), mime = f.mimeType ?? '';
  if (mime.startsWith('image/') || RegExp(r'\.(jpe?g|png|webp|gif|heic|heif|avif)$', caseSensitive: false).hasMatch(f.name)) return _look(context, c, [f.path]);
  // Video ke andar jagah (GPS) likhi ho sakti hai: hamesha usi raste se jo usay nikalta hai.
  // Naam aur qism jhoot bol sakte hain, is liye file ke shuru ke bytes bhi.
  final head = await f.openRead(0, 12).first, brand = head.length < 12 || String.fromCharCodes(head, 4, 8) != 'ftyp' ? '' : String.fromCharCodes(head, 8, 12);
  if (!context.mounted) return;
  if (isFilm(f.path, f.mimeType) || isFilm(f.name) || (brand.isNotEmpty && !mime.startsWith('audio/') && !brand.startsWith('M4A'))) return _film(context, c, f.path);
  if (await f.length() > s.maxFile) { if (context.mounted) say(context, 'Files can be up to ${s.maxFile ~/ 1048576} MB.'); return; }
  await s.sendFile(c, kind: 'file', bytes: await f.readAsBytes(), name: f.name, mime: mime);
}

Future<void> _look(BuildContext context, Chat c, List<String> paths) => Navigator.of(context).push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => PhotosPage(c, paths)));

Future<void> _film(BuildContext context, Chat c, String path) => Navigator.of(context).push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => FilmPage(c, path)));

/// Clip dabane par: har raasta apne rang ke paanch-kone mein.
class Attach extends StatelessWidget {
  const Attach({super.key, this.group = true});
  final bool group;
  @override
  Widget build(BuildContext context) {
    final all = [('photos', 'photo', 'Photos', 4), ('camera', 'camera', 'Camera', 6), ('film', 'video', 'Video', 0), ('file', 'file', 'File', 3), if (group) ('poll', 'poll', 'Poll', 5)];
    return Padding(padding: const EdgeInsets.fromLTRB(0, 4, 0, 14), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final (n, (id, icon, label, tint)) in all.indexed) Expanded(child: Press(label: label, by: .9, onTap: () { Buzz.selectionClick(); Navigator.pop(context, id); }, child: Column(children: [
        TweenAnimationBuilder(tween: Tween(begin: calm(context) ? 1.0 : 0.0, end: 1.0), duration: Duration(milliseconds: 300 + n * 45), curve: Interval(n * .08, 1, curve: Curves.easeOutBack), builder: (_, t, child) => Transform.scale(scale: .5 + .5 * t, child: child),
            child: Container(width: 60, height: 57, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.friends[tint]), child: Ico(icon, size: 27, colour: Palette.dark))),
        const SizedBox(height: 6),
        Text(label, maxLines: 1, style: type(context, 15.5, weight: FontWeight.w600)),
      ]))),
    ]));
  }
}

class PhotosPage extends StatefulWidget {
  const PhotosPage(this.c, this.paths, {super.key});
  final Chat c;
  final List<String> paths;
  @override
  State<PhotosPage> createState() => _PhotosPageState();
}

class _PhotosPageState extends State<PhotosPage> {
  late final _paths = [...widget.paths];
  final _text = TextEditingController();
  var _at = 0, _once = false;
  late final _usual = Home.skinOf(context).quality; // Settings mein chuni hui
  late var _sharp = _usual.index >= Quality.high.index;
  @override
  void dispose() { _text.dispose(); super.dispose(); }

  void _send() {
    final s = Home.of(context), c = widget.c, words = _text.text.trim(), once = _once, quality = _sharp ? (_usual == Quality.original ? _usual : Quality.high) : (_usual == Quality.saver ? _usual : Quality.standard), paths = [..._paths];
    final album = !once && paths.length > 1 ? randomId() : null, nav = Navigator.of(context);
    Buzz.lightImpact();
    nav.pop();
    () async {
      var text = words;
      for (final path in paths) {
        try {
          final r = await Phone.photo(path, quality: quality, most: s.maxFile);
          // Aik dafa wali ki dhundli jhalak bhi nahi jati.
          await s.sendFile(c, kind: 'image', bytes: r.bytes, name: Phone.photoName(r.mime), mime: r.mime, text: text, shape: {...r.shape, if (once) 'thumb': ''}, once: once, album: album);
          text = ''; // caption sirf pehli ke sath
        } catch (e) {
          if (nav.mounted) say(nav.context, errorText(e));
        }
      }
      // Camera aur picker apni nakal cache mein chhorte hain.
      for (final path in paths) { if (path.contains('/cache/')) File(path).delete().ignore(); }
    }();
  }

  @override
  Widget build(BuildContext context) {
    const white = Colors.white;
    Widget chip(String label, bool on, VoidCallback onTap, String hint) => Semantics(button: true, toggled: on, label: hint, excludeSemantics: true, child: GestureDetector(onTap: () { Buzz.selectionClick(); onTap(); }, child: AnimatedContainer(duration: const Duration(milliseconds: 160), height: 40, padding: const EdgeInsets.symmetric(horizontal: 14), alignment: Alignment.center, decoration: BoxDecoration(color: on ? white : const Color(0xff232c4e), borderRadius: BorderRadius.circular(15)), child: Text(label, style: type(context, 15.5, weight: FontWeight.w700, colour: on ? Palette.dark : white)))));
    return AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: Scaffold(backgroundColor: const Color(0xff131a33), body: SafeArea(child: Column(children: [
      Row(children: [
        IconButton(onPressed: () => Navigator.pop(context), tooltip: 'Close', icon: const Icon(Icons.close_rounded, color: white, size: 28)),
        const Spacer(),
        chip('HD', _sharp, () => setState(() => _sharp = !_sharp), 'High quality'), const SizedBox(width: 8),
        chip('Once', _once, () => setState(() => _once = !_once), 'Can be seen once'), const SizedBox(width: 12),
      ]),
      Expanded(child: PageView(onPageChanged: (n) => setState(() => _at = n), children: [for (final path in _paths) Padding(padding: const EdgeInsets.all(10), child: Center(child: ClipRRect(borderRadius: BorderRadius.circular(22), child: Image.file(File(path), cacheWidth: 1400, errorBuilder: (_, _, _) => Text('This photo could not be opened.', style: type(context, 17, colour: white))))))])),
      if (_paths.length > 1) Padding(padding: const EdgeInsets.only(bottom: 8), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [for (var n = 0; n < _paths.length; n++) AnimatedContainer(duration: const Duration(milliseconds: 180), margin: const EdgeInsets.symmetric(horizontal: 3), width: n == _at ? 18 : 7, height: 7, decoration: BoxDecoration(color: n == _at ? white : Colors.white38, borderRadius: BorderRadius.circular(4)))])),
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
