// Nayi story lagana: neeche se uthta dabba. (web: dialogs/Story.tsx ka StoryMaker)
import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../crypto/crypt.dart' show randomId;
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/paper.dart' show Tints;
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/files.dart';
import '../state/models.dart' show Person;
import 'film.dart' show isFilm;
import 'note.dart' show Go;
import '../look/buzz.dart';

typedef Picked = ({String path, bool film});

/// Photo ya video chunna. null: kuch nahi chuna.
Future<Picked?> pickForStory(BuildContext context, {bool camera = false}) async {
  try {
    final got = camera ? await ImagePicker().pickImage(source: ImageSource.camera) : await ImagePicker().pickMedia();
    return got == null ? null : (path: got.path, film: isFilm(got.path, got.mimeType));
  } catch (e) { if (context.mounted) say(context, e is PlatformException ? 'This phone did not allow it.' : errorText(e)); return null; }
}
void _forget(String path) { if (path.contains('/cache/')) File(path).delete().ignore(); }

Future<void> openMaker(BuildContext context, {String? ask, bool photo = false}) async {
  final start = photo ? await pickForStory(context) : null;
  if (!context.mounted || (photo && start == null)) return;
  await showModalBottomSheet<void>(context: context, isScrollControlled: true, useSafeArea: true, backgroundColor: Palette.of(context).sheet, clipBehavior: Clip.antiAlias,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(30))), builder: (_) => StoryMaker(ask: ask, start: start));
}

class StoryMaker extends StatefulWidget {
  const StoryMaker({super.key, this.ask, this.start});
  final String? ask; // aaj ka sawal: khali khane mein halka likha hua
  final Picked? start;
  @override
  State<StoryMaker> createState() => _StoryMakerState();
}

class _StoryMakerState extends State<StoryMaker> {
  late final s = Home.of(context);
  final _text = TextEditingController();
  late var _tint = s.myTint;
  Picked? _file;
  VideoPlayerController? _film;
  String? _doing, _wrong; // _doing null: khali; warna button par likhai
  var _who = false;
  var _cid = randomId(); // wohi story dobara jaye to server par do na hon; badle to nayi

  @override
  void initState() { super.initState(); _text.addListener(_touch); if (widget.start case final f?) unawaited(_use(f)); }
  @override
  void dispose() { unawaited(_film?.dispose()); _text.dispose(); if (_doing == null && _file != null) _forget(_file!.path); super.dispose(); }
  void _touch() { if (mounted) setState(() { _cid = randomId(); _wrong = null; }); }

  Future<void> _use(Picked? f) async {
    final old = _film, was = _file;
    _file = f;
    final film = _film = f != null && f.film ? VideoPlayerController.file(File(f.path)) : null;
    _touch();
    if (was != null) _forget(was.path);
    await old?.dispose();
    try { await film?.initialize(); } catch (_) { if (mounted && _film == film) _wrong = 'This video cannot be played here.'; }
    if (mounted) setState(() {});
  }
  Future<void> _pick({bool camera = false}) async { final f = await pickForStory(context, camera: camera); if (f == null) return; if (mounted) { await _use(f); } else { _forget(f.path); } }

  /// Dabba band kar do to bhi story jati rehti hai, aur aakhir mein batati hai.
  Future<void> _share() async {
    final nav = Navigator.of(context), f = _file, words = _text.text, tint = _tint, cid = _cid;
    if (_doing != null || (f == null && words.trim().isEmpty)) return;
    Buzz.lightImpact();
    FocusScope.of(context).unfocus();
    unawaited(_film?.pause());
    void step(String now) { if (mounted) setState(() => _doing = now); }
    void moved(double n) { if (n > 0 && n < 1) step('Sharing, ${(n * 100).round()}%'); }
    setState(() { _doing = 'Sharing'; _wrong = null; });
    File? made;
    var done = false;
    try {
      if (f == null) {
        await s.shareStory(cid: cid, kind: 'text', text: words, tint: tint);
      } else if (f.film) {
        made = await s.files.empty('mp4');
        await Phone.film(f.path, made.path, s.maxFile, (n) => step('Making it smaller, $n%'));
        final about = await Phone.video(made.path), still = await s.files.empty('jpg');
        var preview = '';
        if (about.first != null) { await still.writeAsBytes(about.first!); preview = await Phone.glimpse(still.path); await Files.dropPlain(still); }
        step('Sharing');
        await s.shareStory(cid: cid, kind: 'video', text: words, tint: tint, bytes: await made.readAsBytes(), mime: 'video/mp4', shape: about.shape, preview: preview, moved: moved);
      } else {
        final r = await Phone.photo(f.path);
        await s.shareStory(cid: cid, kind: 'image', text: words, tint: tint, bytes: r.bytes, mime: r.mime, shape: r.shape, preview: await Phone.glimpse(f.path), moved: moved);
      }
      done = true;
      if (mounted) nav.pop();
      if (nav.mounted) say(nav.context, 'Story shared');
    } catch (e) {
      if (e is Failure && e.code == 'stopped') return;
      if (mounted) { setState(() => _wrong = errorText(e)); } else if (nav.mounted) { say(nav.context, errorText(e)); }
    } finally {
      if (made != null) await Files.dropPlain(made);
      if (!mounted && f != null) _forget(f.path);
      if (mounted && !done) setState(() => _doing = null);
      if (mounted && done) _doing = null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), f = _file, busy = _doing != null, film = _film, n = _text.text.length, soon = Duration(milliseconds: calm(context) ? 0 : 240);
    final field = Semantics(label: f != null ? 'Caption' : 'Story text', child: TextField(
      controller: _text, enabled: !busy, maxLength: 300, minLines: 1, maxLines: f != null ? 4 : 7, autofocus: f == null, textAlign: f == null ? TextAlign.center : TextAlign.start, cursorColor: f == null ? Palette.dark : p.ink, textCapitalization: TextCapitalization.sentences,
      style: f == null ? type(context, n > 140 ? 20 : n > 60 ? 23 : 27, weight: FontWeight.w800, colour: Palette.dark, height: 1.18) : type(context, 21, weight: FontWeight.w600),
      decoration: InputDecoration(hintText: f != null ? 'Add a caption' : widget.ask ?? 'What is happening?', hintMaxLines: 3, hintStyle: f == null ? type(context, 27, weight: FontWeight.w800, colour: Palette.dark.withValues(alpha: .62), height: 1.18) : type(context, 21, colour: p.soft), counterText: '', isDense: true,
          border: InputBorder.none, enabledBorder: f == null ? InputBorder.none : UnderlineInputBorder(borderSide: BorderSide(color: p.line, width: 2)), focusedBorder: f == null ? InputBorder.none : UnderlineInputBorder(borderSide: BorderSide(color: p.accent, width: 2)), contentPadding: f == null ? const EdgeInsets.symmetric(horizontal: 20, vertical: 14) : const EdgeInsets.fromLTRB(2, 8, 2, 8)),
    ));
    return Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom), child: SafeArea(top: false, child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(20, 18, 20, 16), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Expanded(child: Semantics(header: true, child: Text('New story', style: type(context, 25, weight: FontWeight.w700, height: 1.2)))),
        Press(label: 'Cancel', by: .85, onTap: () => Navigator.maybePop(context), child: SizedBox(width: 44, height: 44, child: Center(child: Ico('close', size: 25, colour: p.ink)))),
      ]),
      const SizedBox(height: 10),
      AnimatedContainer(
        duration: soon, height: (MediaQuery.sizeOf(context).height * .42).clamp(180, 320), clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: f == null ? Palette.friends[_tint] : const Color(0xff0b0d16), borderRadius: BorderRadius.circular(24)),
        child: f == null
            ? Column(children: [
                Expanded(child: Center(child: SingleChildScrollView(child: field))),
                SizedBox(height: 97, child: OverflowBox(alignment: Alignment.topCenter, maxHeight: 118, child: s.photo != null ? Face(seed: s.username, photo: s.photo, size: 124) : Alive.of(s, s.username, size: 124, white: true))),
              ])
            : Stack(fit: StackFit.expand, children: [
                if (!f.film) Image.file(File(f.path), fit: BoxFit.contain, cacheWidth: 1200, errorBuilder: (_, _, _) => Center(child: Text('This photo could not be opened.', style: type(context, 17, colour: Colors.white))))
                else if (film == null || !film.value.isInitialized) Center(child: _wrong != null ? null : const Dots(colour: Colors.white))
                else Press(label: 'Play or pause', by: .99, onTap: () => unawaited(film.value.isPlaying ? film.pause() : film.play()), child: Stack(alignment: Alignment.center, children: [
                  AspectRatio(aspectRatio: film.value.aspectRatio, child: VideoPlayer(film)),
                  ValueListenableBuilder(valueListenable: film, builder: (_, v, _) => AnimatedOpacity(opacity: v.isPlaying ? 0 : 1, duration: const Duration(milliseconds: 160), child: Container(width: 66, height: 63, padding: const EdgeInsets.only(left: 3), alignment: Alignment.center, decoration: const BoxDecoration(color: Color(0xb808090d), shape: BoxShape.circle), child: const Ico('play', size: 30, colour: Colors.white)))),
                ])),
                if (!busy) Positioned(top: 10, right: 10, child: Press(label: 'Remove photo or video', by: .85, onTap: () => _use(null), child: Container(width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: const Color(0xb808090d), borderRadius: BorderRadius.circular(14)), child: const Ico('close', size: 22, colour: Colors.white)))),
              ]),
      ),
      const SizedBox(height: 10),
      if (f == null) Tints(_tint, (i) { if (busy) return; _tint = i; _touch(); }) else field,
      const SizedBox(height: 8),
      Row(children: [
        Expanded(child: _Line('photo', f != null ? 'Choose another photo or video' : 'Use a photo or video', onTap: busy ? null : _pick)),
        if (!busy) Press(label: 'Take a photo', by: .88, onTap: () => _pick(camera: true), child: Container(width: 46, height: 46, alignment: Alignment.center, decoration: BoxDecoration(color: p.field, shape: BoxShape.circle), child: Ico('camera', size: 22, colour: p.ink))),
      ]),
      ListenableBuilder(listenable: s, builder: (context, _) {
        final friends = [...s.contacts]..sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase())), readers = friends.where((c) => !s.hidden.contains(c.username)).length;
        return Column(children: [
          _Line('eye', 'Who can see it', end: friends.isEmpty ? 'No contacts yet' : readers == friends.length ? 'All contacts' : '$readers of ${friends.length} contacts', open: _who, onTap: busy || friends.isEmpty ? null : () { Buzz.selectionClick(); FocusScope.of(context).unfocus(); setState(() => _who = !_who); }),
          AnimatedSize(duration: soon, curve: Curves.easeOutCubic, alignment: Alignment.topCenter, child: !_who ? const SizedBox(width: double.infinity) : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Padding(padding: const EdgeInsets.fromLTRB(6, 8, 6, 4), child: Text('Contacts who will see your stories', style: type(context, 15.5, weight: FontWeight.w600, colour: p.soft))),
            for (final c in friends) _Reader(c, on: !s.hidden.contains(c.username), onTap: busy ? null : () { Buzz.selectionClick(); unawaited(s.hideStories(c.username, !s.hidden.contains(c.username))); _cid = randomId(); }),
          ])),
        ]);
      }),
      AnimatedSize(duration: const Duration(milliseconds: 160), child: _wrong == null ? const SizedBox(width: double.infinity, height: 12) : Padding(padding: const EdgeInsets.fromLTRB(4, 8, 4, 10), child: Semantics(liveRegion: true, child: Text(_wrong!, style: type(context, 16, weight: FontWeight.w600, colour: p.wrong))))),
      Go(_doing ?? 'Share', onTap: !busy && (f != null || _text.text.trim().isNotEmpty) ? _share : null, busy: busy),
    ]))));
  }
}

class _Line extends StatelessWidget {
  const _Line(this.icon, this.label, {this.end, this.open, this.onTap});
  final String icon, label;
  final String? end;
  final bool? open;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return IgnorePointer(ignoring: onTap == null, child: Press(label: end == null ? label : '$label. $end', chosen: open, by: .98, onTap: onTap ?? () {}, child: Container(constraints: const BoxConstraints(minHeight: 54), padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8), child: Row(children: [
      SizedBox(width: 44, child: Center(child: Ico(icon, size: 24, colour: p.ink))), const SizedBox(width: 8),
      Expanded(child: Text(label, style: type(context, 18))),
      if (end != null) Padding(padding: const EdgeInsets.only(left: 10), child: Text(end!, style: type(context, 16, colour: p.soft))),
    ]))));
  }
}

class _Reader extends StatelessWidget {
  const _Reader(this.c, {required this.on, this.onTap});
  final Person c;
  final bool on;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), soon = Duration(milliseconds: calm(context) ? 0 : 180);
    return Semantics(checked: on, child: Press(label: c.name, by: .98, onTap: onTap ?? () {}, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7), child: Row(children: [
      Face.person(Home.of(context), c.username, size: 46), const SizedBox(width: 14),
      Expanded(child: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600))),
      AnimatedContainer(duration: soon, width: 27, height: 27, decoration: BoxDecoration(color: on ? p.button : Colors.transparent, borderRadius: BorderRadius.circular(9), border: Border.all(width: 2.2, color: on ? p.button : p.soft)),
          child: AnimatedScale(scale: on ? 1 : 0, duration: soon, curve: Curves.easeOutBack, child: Icon(Icons.check_rounded, size: 21, color: p.onButton))),
    ]))));
  }
}
