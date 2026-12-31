// Screenshot mein naam ya chehra chhupana: ungli pheri aur wahan pakka dabba. Dhundla nahi karte, dhundla wapas parha ja sakta hai.
import 'dart:async';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';

class HidePage extends StatefulWidget {
  const HidePage(this.path, {super.key});
  final String path;
  @override
  State<HidePage> createState() => _HidePageState();
}

class _HidePageState extends State<HidePage> {
  ui.Image? _img;
  final _boxes = <Rect>[]; // tasveer ke apne naap mein
  Offset? _from;
  var _busy = false;
  @override
  void initState() { super.initState(); unawaited(_read()); }
  Future<void> _read() async {
    try {
      final made = await ui.instantiateImageCodec(await File(widget.path).readAsBytes()), one = await made.getNextFrame();
      made.dispose();
      if (mounted) { setState(() => _img = one.image); } else { one.image.dispose(); }
    } catch (_) { if (mounted) { say(context, 'This picture cannot be opened here. Try another one.'); Navigator.pop(context); } }
  }
  @override
  void dispose() { _img?.dispose(); super.dispose(); }

  Future<void> _done() async {
    final img = _img;
    if (img == null || _busy) return;
    if (_boxes.isEmpty) return Navigator.pop(context);
    setState(() => _busy = true);
    final files = Home.of(context).files, pen = ui.PictureRecorder();
    _Hidden(img, _boxes).paint(Canvas(pen), Size(img.width * 1.0, img.height * 1.0));
    final drawn = pen.endRecording();
    try {
      final whole = await drawn.toImage(img.width, img.height), data = await whole.toByteData(format: ui.ImageByteFormat.png), to = await files.empty('png');
      whole.dispose();
      await to.writeAsBytes(data!.buffer.asUint8List(), flush: true);
      if (mounted) Navigator.pop(context, to.path);
    } catch (_) { if (mounted) { setState(() => _busy = false); say(context, 'That did not work. Try again.'); } } finally { drawn.dispose(); }
  }

  @override
  Widget build(BuildContext context) {
    final img = _img, p = Palette.of(context);
    Widget round(String icon, String label, VoidCallback? onTap) => Opacity(opacity: onTap == null ? .35 : 1, child: Press(label: label, by: .86, onTap: onTap ?? () {}, child: SizedBox(width: 48, height: 48, child: Center(child: Ico(icon, size: 24, colour: Colors.white)))));
    return AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: Scaffold(backgroundColor: const Color(0xff131a33), body: SafeArea(child: Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(8, 6, 8, 6), child: Row(children: [
        round('close', 'Close', () => Navigator.pop(context)),
        Expanded(child: Text('Rub over what you want to hide', textAlign: TextAlign.center, style: type(context, 16.5, weight: FontWeight.w600, colour: Colors.white))),
        round('undo', 'Undo', _boxes.isEmpty ? null : () { Buzz.selectionClick(); setState(_boxes.removeLast); }),
      ])),
      Expanded(child: Padding(padding: const EdgeInsets.all(12), child: Center(child: img == null ? const Dots(colour: Colors.white) : AspectRatio(aspectRatio: img.width / img.height, child: LayoutBuilder(builder: (context, box) {
        final by = img.width / box.maxWidth, all = Offset.zero & Size(img.width * 1.0, img.height * 1.0);
        void to(Offset at) => setState(() => _boxes[_boxes.length - 1] = Rect.fromPoints(_from!, at * by).inflate(5 * by).intersect(all));
        return GestureDetector(
          onPanStart: (d) { _from = d.localPosition * by; _boxes.add(Rect.zero); to(d.localPosition); }, onPanUpdate: (d) => to(d.localPosition), onPanEnd: (_) => Buzz.lightImpact(),
          child: ClipRRect(borderRadius: BorderRadius.circular(14), child: CustomPaint(size: Size.infinite, painter: _Hidden(img, [..._boxes]))),
        );
      }))))),
      Padding(padding: const EdgeInsets.fromLTRB(20, 4, 20, 14), child: Press(label: 'Done', by: .97, onTap: _done, child: Container(height: 54, alignment: Alignment.center, decoration: BoxDecoration(color: p.lamp, borderRadius: BorderRadius.circular(22)), child: _busy ? Dots(colour: p.onLamp) : Text('Done', style: type(context, 18.5, weight: FontWeight.w700, colour: p.onLamp))))),
    ]))));
  }
}

class _Hidden extends CustomPainter {
  const _Hidden(this.img, this.boxes);
  final ui.Image img;
  final List<Rect> boxes;
  @override
  void paint(Canvas c, Size s) {
    final by = s.width / img.width;
    c.scale(by, s.height / img.height);
    c.drawImage(img, Offset.zero, Paint()..filterQuality = FilterQuality.medium);
    for (final b in boxes) { c.drawRRect(RRect.fromRectAndRadius(b, Radius.circular(b.shortestSide * .18)), Paint()..color = const Color(0xff1e2547)); }
  }
  @override
  bool shouldRepaint(_Hidden o) => true;
}
