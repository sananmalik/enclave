// Bhejne se pehle video: dekho, chaho to kuch likho, phir yahin chhoti hoti hai aur chali jati hai.
import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../look/character.dart' show PentagonBorder;
import '../look/ico.dart';
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/files.dart';
import '../state/store.dart';
import '../look/buzz.dart';

final _film = RegExp(r'\.(mp4|mov|m4v|3gp|mkv|webm|avi|ts)$', caseSensitive: false);
bool isFilm(String path, [String? mime]) => mime?.startsWith('video/') ?? _film.hasMatch(path);

class FilmPage extends StatefulWidget {
  const FilmPage(this.c, this.path, {super.key, this.text = ''});
  final String text;
  final Chat c;
  final String path;
  @override
  State<FilmPage> createState() => _FilmPageState();
}

class _FilmPageState extends State<FilmPage> {
  late final _v = VideoPlayerController.file(File(widget.path));
  late final _text = TextEditingController(text: widget.text);
  int? _at; // tayyari ka feesad; null: abhi shuru nahi
  @override
  void initState() { super.initState(); _v.initialize().then((_) { if (mounted) setState(() {}); }, onError: (_) {}); }
  @override
  void dispose() {
    if (_at != null) unawaited(Phone.stopFilm().then((_) {}, onError: (_) {}));
    _v.dispose(); _text.dispose();
    if (widget.path.contains('/cache/')) File(widget.path).delete().ignore();
    super.dispose();
  }

  Future<void> _send() async {
    if (_at != null) return;
    final s = Home.of(context), sharp = Home.skinOf(context).quality.index >= Quality.high.index;
    Buzz.lightImpact();
    FocusScope.of(context).unfocus();
    unawaited(_v.pause());
    setState(() => _at = 0);
    final to = await s.files.empty('mp4');
    try {
      await Phone.film(widget.path, to.path, s.maxFile, (n) { if (mounted && _at != null) setState(() => _at = n); }, sharp: sharp);
      final about = await Phone.video(to.path);
      await s.sendFile(widget.c, kind: 'video', bytes: await to.readAsBytes(), name: 'video.mp4', mime: 'video/mp4', text: _text.text.trim(), shape: about.shape);
      _at = null;
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      _at = null;
      if (mounted) { setState(() {}); if (e is! Failure || e.code != 'stopped') say(context, errorText(e)); }
    } finally { await Files.dropPlain(to); }
  }

  @override
  Widget build(BuildContext context) {
    const white = Colors.white, field = Color(0xff232c4e);
    final at = _at;
    return AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: Scaffold(backgroundColor: const Color(0xff131a33), body: SafeArea(child: Column(children: [
      Align(alignment: Alignment.centerLeft, child: IconButton(onPressed: () => Navigator.pop(context), tooltip: 'Close', icon: const Icon(Icons.close_rounded, color: white, size: 28))),
      Expanded(child: Padding(padding: const EdgeInsets.all(10), child: Center(child: !_v.value.isInitialized ? const Dots(colour: white) : AspectRatio(aspectRatio: _v.value.aspectRatio, child: ClipRRect(borderRadius: BorderRadius.circular(22), child: GestureDetector(
        onTap: () => _v.value.isPlaying ? _v.pause() : _v.play(),
        child: ValueListenableBuilder(valueListenable: _v, builder: (context, now, child) => Stack(fit: StackFit.expand, children: [child!, if (!now.isPlaying && at == null) Center(child: Container(width: 66, height: 66, decoration: const BoxDecoration(color: Color(0x99131a33), shape: BoxShape.circle), child: const Icon(Icons.play_arrow_rounded, color: white, size: 42)))]), child: VideoPlayer(_v)),
      )))))),
      Padding(padding: const EdgeInsets.fromLTRB(14, 0, 14, 12), child: at != null
          ? Semantics(liveRegion: true, child: ClipRRect(borderRadius: BorderRadius.circular(26), child: SizedBox(height: 52, child: Stack(fit: StackFit.expand, children: [
              const ColoredBox(color: field),
              Align(alignment: Alignment.centerLeft, child: AnimatedFractionallySizedBox(duration: const Duration(milliseconds: 320), widthFactor: (at / 100).clamp(0, 1), heightFactor: 1, child: ColoredBox(color: Palette.of(context).button))),
              Center(child: Text(at < 1 ? 'Getting ready' : 'Getting ready, $at%', style: type(context, 17, weight: FontWeight.w700, colour: white))),
            ]))))
          : Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Expanded(child: Container(decoration: BoxDecoration(color: field, borderRadius: BorderRadius.circular(26)), child: TextField(controller: _text, minLines: 1, maxLines: 4, cursorColor: white, textCapitalization: TextCapitalization.sentences, style: type(context, 17.5, colour: white), decoration: InputDecoration(hintText: 'Add a caption', hintStyle: type(context, 17.5, colour: const Color(0xffa5afd0)), border: InputBorder.none, isDense: true, contentPadding: const EdgeInsets.fromLTRB(20, 15, 16, 12))))),
              const SizedBox(width: 8),
              Semantics(button: true, label: 'Send', child: GestureDetector(onTap: _send, child: Container(width: 56, height: 53, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.of(context).lamp), child: Ico('send', size: 27, colour: Palette.of(context).onLamp, lit: Palette.of(context).onLamp, cut: Palette.of(context).lamp)))),
            ])),
    ]))));
  }
}
