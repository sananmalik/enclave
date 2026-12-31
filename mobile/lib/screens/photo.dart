// Photo aur video: pehle dhundli jhalak, phir phone ke andar khol kar asal. Dabane par poori screen.
import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../look/character.dart' show PentagonBorder;
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/files.dart';
import '../state/format.dart';
import '../state/models.dart';
import '../state/store.dart';
import '../look/buzz.dart';

/// Kitna gaya ya aaya: paanch-kone ki lakeer, beech mein X. Kuch nahi ja raha to [child].
class Moving extends StatelessWidget {
  const Moving(this.files, this.id, {super.key, this.child = const SizedBox(), this.onStop, this.size = 62});
  final Files files;
  final String id;
  final Widget child;
  final VoidCallback? onStop;
  final double size;
  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: files, builder: (context, _) {
        final now = files.moving[id];
        if (now == null) return child;
        return Semantics(button: onStop != null, label: onStop == null ? 'Loading' : 'Stop', child: GestureDetector(onTap: onStop, child: SizedBox(width: size, height: size * .951, child: DecoratedBox(
          decoration: const ShapeDecoration(shape: PentagonBorder(), color: Color(0xb3131a33)),
          child: Stack(alignment: const Alignment(0, .12), children: [
            Positioned.fill(child: Padding(padding: EdgeInsets.all(size * .11), child: ValueListenableBuilder(valueListenable: now, builder: (_, v, _) => TweenAnimationBuilder(tween: Tween(end: v < .04 ? .04 : v), duration: const Duration(milliseconds: 220), builder: (_, t, _) => CustomPaint(painter: _Ring(t)))))),
            if (onStop != null) Ico('close', size: size * .34, colour: Colors.white, width: 2.8),
          ]),
        ))));
      });
}

class _Ring extends CustomPainter {
  const _Ring(this.t);
  final double t;
  @override
  void paint(Canvas c, Size s) {
    final path = const PentagonBorder().getOuterPath(Offset.zero & s), pen = Paint()..style = PaintingStyle.stroke..strokeWidth = 3.4..strokeCap = StrokeCap.round;
    c.drawPath(path, pen..color = Colors.white24);
    for (final m in path.computeMetrics()) { c.drawPath(m.extractPath(0, m.length * t.clamp(0, 1)), pen..color = Palette.yellow); }
  }
  @override
  bool shouldRepaint(_Ring o) => o.t != t;
}

double shapeOf(FileInfo f) => f.w > 0 && f.h > 0 ? (f.w / f.h).clamp(.62, 1.9).toDouble() : 1.0;

/// Nazar aate hi band nakal phone par utar aati hai, agar Settings mein is qism ki ijazat ho. what: videos, voice, files.
class Ahead extends StatefulWidget {
  const Ahead(this.i, this.what, {super.key, required this.child});
  final Item i;
  final String what;
  final Widget child;
  @override
  State<Ahead> createState() => _AheadState();
}

class _AheadState extends State<Ahead> {
  Files? _files;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final f = widget.i.content?.file;
    if (_files != null || widget.i.id == null || f == null || !Home.skinOf(context).autoOn(widget.what)) return;
    _files = Home.of(context).files..ahead(f);
  }
  @override
  void dispose() { if (widget.i.content?.file?.id case final id?) _files?.notAhead(id); super.dispose(); }
  @override
  Widget build(BuildContext context) => widget.child;
}

class PhotoBubble extends StatefulWidget {
  const PhotoBubble(this.i, {super.key, this.fill = false, this.wide = 280, this.under = false});
  final Item i;
  final bool fill, under; // album ka khana: jitni jagah mile. under: upar "+2" likha hai, apna nishan nahi
  final double wide;
  @override
  State<PhotoBubble> createState() => _PhotoBubbleState();
}

class _PhotoBubbleState extends State<PhotoBubble> {
  Future<Uint8List>? _open;
  FileInfo get f => widget.i.content!.file!;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final s = Home.of(context);
    // Photos khud nahi utarni: dabane ka intezar, siwaye us ke jo pehle se phone par ho ya abhi main ne bheji ho.
    if (_open == null && (widget.i.id == null || Home.skinOf(context).autoOn('photos') || s.files.here(f.id))) _open = s.bytesOf(widget.i);
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), i = widget.i;
    final wide = widget.wide;
    return _framed(widget.fill, wide, shapeOf(f), Stack(fit: StackFit.expand, children: [
      if (f.thumb != null) Image.memory(f.thumb!, fit: BoxFit.cover, gaplessPlayback: true, filterQuality: FilterQuality.low, errorBuilder: (_, _, _) => ColoredBox(color: p.line)) else ColoredBox(color: p.line),
      FutureBuilder(future: _open, builder: (context, got) {
        if (got.hasError) {
          return Center(child: GestureDetector(onTap: () => setState(() => _open = s.bytesOf(i)), child: Container(padding: const EdgeInsets.fromLTRB(16, 9, 16, 7), decoration: BoxDecoration(color: p.ground, borderRadius: BorderRadius.circular(16)), child: Text(got.error is Failure && (got.error! as Failure).code == 'no_file' ? 'No longer on the server' : 'Try again', style: type(context, 15.5, weight: FontWeight.w600)))));
        }
        final data = got.data;
        if (data == null) return const SizedBox();
        return Semantics(image: true, button: true, label: 'Photo', child: GestureDetector(
          onTap: () => showGallery(context, i),
          child: Hero(tag: i.cid, child: Image.memory(data, fit: BoxFit.cover, gaplessPlayback: true, cacheWidth: (wide * MediaQuery.devicePixelRatioOf(context)).round(),
              frameBuilder: (_, child, frame, now) => AnimatedOpacity(opacity: frame == null && !now ? 0 : 1, duration: const Duration(milliseconds: 200), child: child),
              errorBuilder: (_, _, _) => const SizedBox())),
        ));
      }),
      if (_open == null) widget.under ? const SizedBox() : Semantics(button: true, label: 'Load photo, ${sizeText(f.size)}', excludeSemantics: true, child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () { Buzz.selectionClick(); setState(() => _open = s.bytesOf(i)); }, child: Center(child: FittedBox(fit: BoxFit.scaleDown, child: Column(mainAxisSize: MainAxisSize.min, children: [
        Container(width: widget.fill ? 50 : 58, height: (widget.fill ? 50 : 58) * .951, alignment: const Alignment(0, .14), decoration: const ShapeDecoration(shape: PentagonBorder(), color: Color(0xb3131a33)), child: Ico('save', size: widget.fill ? 23 : 27, colour: Colors.white)), const SizedBox(height: 6),
        Container(padding: const EdgeInsets.fromLTRB(9, 4, 9, 2), decoration: BoxDecoration(color: const Color(0x99131a33), borderRadius: BorderRadius.circular(11)), child: Text(sizeText(f.size), style: type(context, 13.5, weight: FontWeight.w600, colour: Colors.white))),
      ])))))
      else Center(child: Moving(s.files, i.id == null ? i.cid : f.id, size: widget.fill ? 54 : 62, onStop: i.id == null ? () => s.drop(i) : null)),
    ]));
  }
}

Widget _framed(bool fill, double wide, double shape, Widget child) => fill ? child : ClipRRect(borderRadius: BorderRadius.circular(16), child: SizedBox(width: wide, child: AspectRatio(aspectRatio: shape, child: child)));

Route<void> _dark(Widget page) => PageRouteBuilder<void>(opaque: false, barrierColor: Colors.black, transitionDuration: const Duration(milliseconds: 260), reverseTransitionDuration: const Duration(milliseconds: 220),
    pageBuilder: (_, _, _) => page, transitionsBuilder: (_, a, _, child) => FadeTransition(opacity: a, child: child));
/// Aik dafa wali: na save, na screenshot.
Future<void> showPhoto(BuildContext context, Uint8List data) => Navigator.of(context).push(_dark(_Viewer(data)));

/// Chat ki saari photos aur videos, aik se doosri par khisak kar.
/// among: kisi aur fehrist ki (library). from: us screen ke hero ka nishan, taake photo usi khane se uray.
Future<void> showGallery(BuildContext context, Item i, {List<Item>? among, String from = ''}) {
  final c = Home.of(context).chats[i.chat];
  final all = among ?? [for (final x in c?.sorted.reversed ?? const <Item>[]) if (x.content case final m? when !m.deleted && !m.once && m.file != null && (m.kind == 'image' || m.kind == 'video')) x], at = all.indexWhere((x) => x.cid == i.cid);
  return Navigator.of(context).push(_dark(_Gallery(at < 0 ? [i] : all, max(0, at), from)));
}

Future<void> keepOnPhone(Store s, FileInfo f, Future<Uint8List> Function() bytes) async {
  final at = await s.files.plain(f, bytes: await bytes());
  try { await Phone.save(at.path, saveName(f), f.type); } finally { await Files.dropPlain(at); }
}
Future<void> saveToPhone(BuildContext context, Store s, FileInfo f, Future<Uint8List> Function() bytes) async {
  try {
    await keepOnPhone(s, f, bytes);
    if (context.mounted) say(context, f.type.startsWith('image/') ? 'Saved to your photos' : f.type.startsWith('video/') ? 'Saved to your videos' : 'Saved in Downloads, folder Enclave');
  } catch (e) { if (context.mounted) say(context, errorText(e)); }
}

/// Dost ka diya hua naam phone ki kisi aur jagah na likh sake.
String saveName(FileInfo f) {
  final clean = f.name.replaceAll(RegExp(r'[\\/:*?"<>|\x00-\x1f]'), '_').replaceFirst(RegExp(r'^\.+'), '');
  return clean.isEmpty ? 'Enclave file' : clean;
}

class _Gallery extends StatefulWidget {
  const _Gallery(this.all, this.at, this.from);
  final List<Item> all;
  final int at;
  final String from;
  @override
  State<_Gallery> createState() => _GalleryState();
}

class _GalleryState extends State<_Gallery> {
  late final _pages = PageController(initialPage: widget.at);
  late var _at = widget.at;
  var _down = 0.0, _flat = true, _bars = true;
  @override
  void dispose() { _pages.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), i = widget.all[_at], edge = MediaQuery.paddingOf(context), f = i.content!.file!, words = i.content!.text, part = (_down.abs() / 300).clamp(0.0, .7);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: Material(type: MaterialType.transparency, child: Stack(fit: StackFit.expand, children: [
      GestureDetector(
        onTap: () => setState(() => _bars = !_bars),
        // Neeche kheenchne se band. Bari ki hui photo mein yeh harkat photo ko hilati hai.
        onVerticalDragUpdate: _flat ? (d) => setState(() => _down += d.delta.dy) : null,
        onVerticalDragEnd: _flat ? (d) { if (_down.abs() > 110 || d.velocity.pixelsPerSecond.dy.abs() > 900) { Navigator.pop(context); } else { setState(() => _down = 0); } } : null,
        child: Transform.translate(offset: Offset(0, _down), child: Transform.scale(scale: 1 - part * .25, child: PageView.builder(
          controller: _pages, itemCount: widget.all.length, physics: _flat ? const PageScrollPhysics() : const NeverScrollableScrollPhysics(), onPageChanged: (n) => setState(() => _at = n),
          itemBuilder: (context, n) => _Slide(widget.all[n], key: ValueKey(widget.all[n].cid), from: widget.from, onFlat: (v) { if (v != _flat) setState(() => _flat = v); }),
        ))),
      ),
      IgnorePointer(ignoring: !_bars, child: AnimatedOpacity(opacity: _bars && _down == 0 ? 1 : 0, duration: const Duration(milliseconds: 180), child: Stack(children: [
        Positioned(left: 0, right: 0, top: 0, child: Container(
          padding: EdgeInsets.fromLTRB(6, edge.top + 4, 6, 18), decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xb3000000), Color(0x00000000)])),
          child: Row(children: [
            IconButton(onPressed: () => Navigator.pop(context), tooltip: 'Close', icon: const Ico('back', size: 26, colour: Colors.white)),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(s.nameOf(i.from), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w700, colour: Colors.white, height: 1.2)),
              Text('${dayName(i.ts)}, ${clock(i.ts)}${widget.all.length > 1 ? '  ·  ${_at + 1} of ${widget.all.length}' : ''}', style: type(context, 14.5, colour: Colors.white70, height: 1.25)),
            ])),
            if (i.id != null) IconButton(onPressed: () => saveToPhone(context, s, f, () => s.bytesOf(i)), tooltip: 'Save', icon: const Ico('save', size: 25, colour: Colors.white)),
          ]),
        )),
        if (words.isNotEmpty) Positioned(left: 0, right: 0, bottom: 0, child: Container(padding: EdgeInsets.fromLTRB(22, 26, 22, edge.bottom + 18), decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xb3000000), Color(0x00000000)])), child: Text(plain(words), maxLines: 6, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: type(context, 17, colour: Colors.white)))),
      ]))),
    ])));
  }
}

class _Slide extends StatefulWidget {
  const _Slide(this.i, {super.key, required this.onFlat, required this.from});
  final String from;
  final Item i;
  final ValueChanged<bool> onFlat;
  @override
  State<_Slide> createState() => _SlideState();
}

class _SlideState extends State<_Slide> {
  final _zoom = TransformationController();
  Future<Uint8List>? _open;
  Offset _spot = Offset.zero;
  @override
  void initState() { super.initState(); _zoom.addListener(() => widget.onFlat(_zoom.value.getMaxScaleOnAxis() < 1.02)); }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (widget.i.content!.kind == 'image') _open ??= Home.of(context).bytesOf(widget.i); }
  @override
  void dispose() { _zoom.dispose(); super.dispose(); }
  /// Do dafa dabane par wahin se bara, phir wapas.
  void _twice() {
    Buzz.selectionClick();
    _zoom.value = _zoom.value.getMaxScaleOnAxis() > 1.02 ? Matrix4.identity() : (Matrix4.identity()..translateByDouble(-_spot.dx * 1.5, -_spot.dy * 1.5, 0, 1)..scaleByDouble(2.5, 2.5, 1, 1));
  }
  @override
  Widget build(BuildContext context) {
    final i = widget.i, f = i.content!.file!, s = Home.of(context);
    final faint = f.thumb == null ? const SizedBox() : AspectRatio(aspectRatio: f.w > 0 && f.h > 0 ? f.w / f.h : 1, child: Image.memory(f.thumb!, fit: BoxFit.cover, gaplessPlayback: true, errorBuilder: (_, _, _) => const SizedBox()));
    if (i.content!.kind == 'video') return Center(child: Stack(alignment: Alignment.center, children: [faint, Moving(s.files, f.id, child: Press(label: 'Play video', by: .9, onTap: () => playFilm(context, i), child: const _Play(size: 78)))]));
    return GestureDetector(onDoubleTapDown: (d) => _spot = d.localPosition, onDoubleTap: _twice, child: InteractiveViewer(transformationController: _zoom, maxScale: 6, panEnabled: true, child: Center(child: FutureBuilder(future: _open, builder: (context, got) => Stack(alignment: Alignment.center, children: [
      if (got.hasData) Hero(tag: '${widget.from}${i.cid}', child: Image.memory(got.data!, fit: BoxFit.contain, cacheWidth: 2400, gaplessPlayback: true)) else faint,
      if (got.hasError) Text('This photo could not be opened.', style: type(context, 17, colour: Colors.white)) else Moving(s.files, f.id),
    ])))));
  }
}

class _Play extends StatelessWidget {
  const _Play({this.size = 62});
  final double size;
  @override
  Widget build(BuildContext context) => Container(width: size, height: size * .951, alignment: const Alignment(.1, .14), decoration: const ShapeDecoration(shape: PentagonBorder(), color: Color(0xb3131a33)), child: Ico('play', size: size * .44, colour: Colors.white, lit: Colors.white));
}

class _Viewer extends StatefulWidget {
  const _Viewer(this.data);
  final Uint8List data;
  @override
  State<_Viewer> createState() => _ViewerState();
}

class _ViewerState extends State<_Viewer> {
  final _zoom = TransformationController();
  var _down = 0.0;
  @override
  void initState() { super.initState(); Phone.secret(true); }
  @override
  void dispose() { Phone.secret(false); _zoom.dispose(); super.dispose(); }
  bool get _flat => _zoom.value.getMaxScaleOnAxis() < 1.02;
  @override
  Widget build(BuildContext context) {
    final img = Image.memory(widget.data, fit: BoxFit.contain, cacheWidth: 2400, gaplessPlayback: true), top = MediaQuery.paddingOf(context).top + 4;
    return AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: Material(type: MaterialType.transparency, child: Stack(fit: StackFit.expand, children: [
      ListenableBuilder(listenable: _zoom, builder: (context, child) => GestureDetector(
        // Neeche kheenchne se band. Bari ki hui photo mein yeh harkat photo ko hilati hai.
        onVerticalDragUpdate: _flat ? (d) => setState(() => _down += d.delta.dy) : null,
        onVerticalDragEnd: _flat ? (d) { if (_down.abs() > 110 || d.velocity.pixelsPerSecond.dy.abs() > 900) { Navigator.pop(context); } else { setState(() => _down = 0); } } : null,
        child: Transform.translate(offset: Offset(0, _down), child: child),
      ), child: InteractiveViewer(transformationController: _zoom, maxScale: 6, child: Center(child: img))),
      Positioned(top: top, left: 6, child: IconButton(onPressed: () => Navigator.pop(context), tooltip: 'Close', icon: const Icon(Icons.close_rounded, color: Colors.white, size: 28))),
    ])));
  }
}

/// Aik dafa wali photo. Kholte hi server se mit jati hai.
class OnceBubble extends StatefulWidget {
  const OnceBubble(this.i, {super.key, required this.tint});
  final Item i;
  final int tint;
  @override
  State<OnceBubble> createState() => _OnceBubbleState();
}

class _OnceBubbleState extends State<OnceBubble> {
  var _busy = false;
  Future<void> _open(Store s) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final data = await s.openOnce(widget.i);
      if (mounted) await showPhoto(context, data);
    } catch (e) { if (mounted) say(context, errorText(e)); }
    if (mounted) setState(() => _busy = false);
  }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), i = widget.i, mine = i.from == s.username, ink = p.say(widget.tint);
    final seen = mine ? i.opened.isNotEmpty : i.opened.contains(s.username);
    return GestureDetector(behavior: HitTestBehavior.opaque, onTap: mine || seen || i.id == null ? null : () => _open(s), child: Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(mainAxisSize: MainAxisSize.min, children: [
      Container(width: 46, height: 44, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: mine || seen ? ink.withValues(alpha: .16) : ink), child: _busy ? Dots(colour: p.sheet, size: 5) : Moving(s.files, i.cid, size: 46, onStop: () => s.drop(i), child: Ico(seen ? 'one' : 'once', size: 23, colour: mine || seen ? ink : p.sheet))),
      const SizedBox(width: 12),
      Flexible(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(seen ? 'Opened' : 'Photo', style: type(context, 17, weight: FontWeight.w600)),
        Text(mine ? 'Can be seen once' : seen ? 'It is gone now' : 'Tap to see it once', style: type(context, 14, colour: p.soft)),
      ])),
    ])));
  }
}

class VideoBubble extends StatefulWidget {
  const VideoBubble(this.i, {super.key, this.fill = false, this.wide = 280});
  final Item i;
  final bool fill;
  final double wide;
  @override
  State<VideoBubble> createState() => _VideoBubbleState();
}

var _opening = false;
Future<void> playFilm(BuildContext context, Item i) async {
  if (_opening || i.content?.file == null) return;
  _opening = true;
  final s = Home.of(context), f = i.content!.file!;
  try {
    await s.player.stop();
    final at = await s.files.plain(f, bytes: await s.bytesOf(i));
    if (!context.mounted) return await Files.dropPlain(at);
    await Navigator.of(context).push(_dark(VideoPage(at, onSave: () => saveToPhone(context, s, f, () => s.bytesOf(i)))));
    await Files.dropPlain(at);
  } catch (e) { if (context.mounted) say(context, errorText(e)); } finally { _opening = false; }
}

class _VideoBubbleState extends State<VideoBubble> {
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), i = widget.i, f = i.content!.file!;
    return _framed(widget.fill, widget.wide, f.w > 0 ? shapeOf(f) : 1.6, GestureDetector(onTap: () => playFilm(context, i), child: Stack(fit: StackFit.expand, children: [
      if (f.thumb != null) Image.memory(f.thumb!, fit: BoxFit.cover, gaplessPlayback: true, errorBuilder: (_, _, _) => ColoredBox(color: p.line)) else ColoredBox(color: Color.lerp(p.line, p.ink, .25)!),
      Center(child: Moving(s.files, i.id == null ? i.cid : f.id, size: widget.fill ? 54 : 62, onStop: i.id == null ? () => s.drop(i) : null, child: Semantics(button: true, label: 'Play video', child: _Play(size: widget.fill ? 54 : 62)))),
      Positioned(left: 8, top: 8, child: Container(padding: const EdgeInsets.fromLTRB(9, 4, 9, 2), decoration: BoxDecoration(color: const Color(0x99131a33), borderRadius: BorderRadius.circular(11)), child: Text(f.seconds > 0 ? spoken(f.seconds) : sizeText(f.size), style: type(context, 13.5, weight: FontWeight.w600, colour: Colors.white)))),
    ])));
  }
}

class VideoPage extends StatefulWidget {
  const VideoPage(this.file, {super.key, this.onSave});
  final File file;
  final VoidCallback? onSave;
  @override
  State<VideoPage> createState() => _VideoPageState();
}

class _VideoPageState extends State<VideoPage> {
  late final _v = VideoPlayerController.file(widget.file);
  var _bars = true, _bad = false;
  Timer? _hide;
  @override
  void initState() {
    super.initState();
    _v.initialize().then((_) { if (!mounted) return; setState(() {}); _v.play(); _later(); }, onError: (_) { if (mounted) setState(() => _bad = true); });
  }
  void _later() { _hide?.cancel(); _hide = Timer(const Duration(seconds: 3), () { if (mounted && _v.value.isPlaying) setState(() => _bars = false); }); }
  @override
  void dispose() { _hide?.cancel(); _v.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final edge = MediaQuery.paddingOf(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: Material(color: Colors.black, child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () { setState(() => _bars = !_bars); if (_bars) _later(); },
      onVerticalDragEnd: (d) { if (d.velocity.pixelsPerSecond.dy > 900) Navigator.pop(context); },
      child: ValueListenableBuilder(valueListenable: _v, builder: (context, now, _) => Stack(fit: StackFit.expand, children: [
        Center(child: _bad ? Text('This video could not be played.', style: type(context, 17, colour: Colors.white)) : now.isInitialized ? AspectRatio(aspectRatio: now.aspectRatio, child: VideoPlayer(_v)) : const Dots(colour: Colors.white)),
        IgnorePointer(ignoring: !_bars, child: AnimatedOpacity(opacity: _bars ? 1 : 0, duration: const Duration(milliseconds: 180), child: Stack(fit: StackFit.expand, children: [
          if (now.isInitialized) Center(child: IconButton(onPressed: () { now.isPlaying ? _v.pause() : _v.play(); _later(); }, tooltip: now.isPlaying ? 'Pause' : 'Play', style: IconButton.styleFrom(backgroundColor: const Color(0x99131a33), fixedSize: const Size(72, 72)), icon: Icon(now.isPlaying ? Icons.pause_rounded : Icons.play_arrow_rounded, color: Colors.white, size: 44))),
          Positioned(top: edge.top + 4, left: 6, child: IconButton(onPressed: () => Navigator.pop(context), tooltip: 'Close', icon: const Icon(Icons.close_rounded, color: Colors.white, size: 28))),
          if (widget.onSave != null) Positioned(top: edge.top + 4, right: 6, child: IconButton(onPressed: widget.onSave, tooltip: 'Save', icon: const Icon(Icons.download_rounded, color: Colors.white, size: 28))),
          if (now.isInitialized) Positioned(left: 14, right: 14, bottom: edge.bottom + 12, child: Row(children: [
            Text(spoken(now.position.inSeconds), style: type(context, 14, colour: Colors.white)),
            Expanded(child: Slider(value: now.duration.inMilliseconds == 0 ? 0 : (now.position.inMilliseconds / now.duration.inMilliseconds).clamp(0, 1), activeColor: Colors.white, inactiveColor: Colors.white30, onChanged: (t) { _v.seekTo(now.duration * t); _later(); })),
            Text(spoken(now.duration.inSeconds), style: type(context, 14, colour: Colors.white)),
          ])),
        ]))),
      ])),
    )));
  }
}
