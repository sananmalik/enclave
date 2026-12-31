// Bhejne se pehle photo badalna: katna, banana, chhupana, likhna aur emoji. Sab isi phone par. (web: PhotoEdit.tsx)
import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/character.dart' show PentagonBorder;
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/paint.dart';
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../state/edit.dart';
import '../state/format.dart' show isRtl;
import 'info.dart' show sure;

enum Tool {
  crop('Crop', 'crop'), draw('Draw', 'brush'), hide('Hide', 'hide'), text('Text', 'text'), emoji('Emoji', 'smile');
  const Tool(this.label, this.icon);
  final String label, icon;
}

const _ground = Color(0xff131a33), _field = Color(0xff232c4e), _faint = Color(0xffa5afd0), _white = Colors.white;
const _faces = ['😂', '❤️', '😍', '🔥', '👍', '🎉', '😎', '🥳', '😢', '🙏', '⭐', '☕', '😮', '👀'];
const _pens = [(Stroke.pen, 'brush', 'Pen'), (Stroke.marker, 'marker', 'Marker'), (Stroke.arrow, 'arrow', 'Arrow')];
const _shapes = [('Free', null), ('Square', 1.0), ('4:5', 4 / 5), ('16:9', 16 / 9)];
const _widths = {Stroke.pen: [.006, .012, .024], Stroke.marker: [.028, .048, .08], Stroke.arrow: [.008, .014, .026], Stroke.hide: [.05, .1, .17]};
const _textSize = .085, _faceSize = .17, _edge = 28.0;

/// path null: kuch nahi badla, asal photo hi jaye.
typedef Edited = ({String? path, Edit edit});

class EditPage extends StatefulWidget {
  const EditPage(this.path, {super.key, this.tool = Tool.crop, this.edit = const Edit(), this.most = 2560});
  final String path; // asal photo
  final Tool tool;
  final Edit edit; // pehle ki hui tabdeeliyan
  final int most;
  @override
  State<EditPage> createState() => _EditPageState();
}

/// Ungli kya kar rahi hai.
enum _Doing { nothing, draw, crop, label, grip, zoom }

class _EditPageState extends State<EditPage> {
  Photo? _photo;
  late final _h = History(widget.edit);
  late var _tool = widget.tool;
  var _stroke = Stroke.pen, _thick = 1, _hideThick = 1, _colour = paintColours[2].$1, _plate = false, _busy = false;
  double? _shape; // katne ki shakal, asal chaurai / unchai
  Edit? _live; // ungli chalte waqt ki haalat
  LineMark? _pen;
  int? _on; // chuna hua label
  LabelMark? _writing; // abhi likha ja raha hai
  int? _writingAt; // null: naya
  Zoom _zoom = noZoom;
  Size _box = Size.zero;
  final _frame = ValueNotifier(0); // sirf canvas dobara bane

  Edit get _now => _live ?? _h.now;
  Rect get _region => _tool == Tool.crop ? wholePhoto : _now.crop;
  /// Tasveer ka nazar aane wala hissa screen par kahan hai.
  Rect get _view {
    final s = turnedSize(_photo!.size, _now.turns), r = _region, pad = _tool == Tool.crop ? _edge : 10.0;
    final base = fitIn(Size(s.width * r.width, s.height * r.height), Rect.fromLTRB(pad, pad, max(pad + 1, _box.width - pad), max(pad + 1, _box.height - pad)));
    if (_tool == Tool.crop) return base;
    final mid = _box.center(Offset.zero) + _zoom.at;
    return Rect.fromCenter(center: mid, width: base.width * _zoom.s, height: base.height * _zoom.s);
  }
  Offset _in(Offset at) { final v = _view, r = _region; return Offset(r.left + (at.dx - v.left) / v.width * r.width, r.top + (at.dy - v.top) / v.height * r.height); }
  Offset _out(Offset p) { final v = _view, r = _region; return Offset(v.left + (p.dx - r.left) / r.width * v.width, v.top + (p.dy - r.top) / r.height * v.height); }
  double get _unit { final s = turnedSize(_photo!.size, _now.turns); return _view.width / (_region.width * s.width) * s.shortestSide; } // chhoti taraf, screen ke nuqton mein

  @override
  void initState() { super.initState(); unawaited(Phone.edges(true)); unawaited(_read()); }
  Future<void> _read() async {
    try {
      final made = await Photo.open(await File(widget.path).readAsBytes(), widget.most);
      if (mounted) { setState(() => _photo = made); } else { made.dispose(); }
    } catch (_) { if (mounted) { say(context, 'This photo cannot be edited.'); Navigator.pop(context); } }
  }
  @override
  void dispose() { unawaited(Phone.edges(false)); _photo?.dispose(); _frame.dispose(); _words.dispose(); super.dispose(); }

  void _tick() => _frame.value++;
  void _keep(Edit e) => setState(() { _live = null; _h.keep(e); });
  void _step(void Function() how) { Buzz.selectionClick(); setState(() { how(); _on = null; _live = null; }); }
  void _pick(Tool t) { if (t == _tool) return; Buzz.selectionClick(); setState(() { _tool = t; _on = null; _live = null; _zoom = noZoom; }); }
  LabelMark? get _label => switch (_on) { final n? when n < _now.marks.length && _now.marks[n] is LabelMark => _now.marks[n] as LabelMark, _ => null };
  Edit _with(int n, LabelMark m) => _now.copy(marks: [for (final (i, x) in _now.marks.indexed) i == n ? m : x]);

  // ---------- ungliyan ----------
  final _fingers = <int, Offset>{};
  var _doing = _Doing.nothing;
  var _gripX = 0, _gripY = 0, _far = false;
  late Offset _from; // jahan ungli rakhi
  late Edit _base;
  late LabelMark _was;
  late double _span, _turn;
  late Zoom _zoomWas;

  /// Label ke char kone, ghume hue. Naap screen ka.
  ({Offset mid, Size size}) _spot(LabelMark m) => (mid: _out(m.at), size: labelSize(m, _unit));
  Offset _corner(LabelMark m, int x, int y) { final (:mid, :size) = _spot(m); final v = Offset(x * (size.width / 2 + 4), y * (size.height / 2 + 4)), c = cos(m.angle), s = sin(m.angle); return mid + Offset(v.dx * c - v.dy * s, v.dx * s + v.dy * c); }
  bool _hit(LabelMark m, Offset at) { final (:mid, :size) = _spot(m); final v = at - mid, c = cos(-m.angle), s = sin(-m.angle), x = v.dx * c - v.dy * s, y = v.dx * s + v.dy * c; return x.abs() < max(24, size.width / 2 + 8) && y.abs() < max(24, size.height / 2 + 8); }

  void _down(PointerDownEvent e) {
    if (_photo == null || _busy || _writing != null) return;
    _fingers[e.pointer] = e.localPosition;
    if (_fingers.length == 2) return _pinch();
    if (_fingers.length > 1) return;
    final at = _from = e.localPosition;
    _base = _now; _far = false;
    switch (_tool) {
      case Tool.crop:
        final r = Rect.fromPoints(_out(_now.crop.topLeft), _out(_now.crop.bottomRight));
        if (!r.inflate(30).contains(at)) return;
        // Chhote dabbe mein kinare ungli ko saara na gher lein: beech hamesha khiskane ke liye.
        final nearX = min(30.0, r.width / 3), nearY = min(30.0, r.height / 3);
        _gripX = at.dx < r.left + nearX ? -1 : at.dx > r.right - nearX ? 1 : 0;
        _gripY = at.dy < r.top + nearY ? -1 : at.dy > r.bottom - nearY ? 1 : 0;
        if (_shape != null && (_gripX == 0) != (_gripY == 0)) { _gripX = _gripY = 0; } // shakal qaim: sirf kone
        _doing = _Doing.crop;
      case Tool.draw || Tool.hide:
        final stroke = _tool == Tool.hide ? Stroke.hide : _stroke;
        _pen = LineMark(stroke, _colour, _widths[stroke]![_tool == Tool.hide ? _hideThick : _thick] * _now.crop.size.shortestSide, [_in(at)]);
        _doing = _Doing.draw;
      case Tool.text || Tool.emoji:
        if (_label case final m?) {
          if ((at - _corner(m, -1, -1)).distance < 26) { Buzz.selectionClick(); final left = [for (final (i, x) in _now.marks.indexed) if (i != _on) x]; _on = null; return _keep(_now.copy(marks: left)); }
          if ((at - _corner(m, 1, 1)).distance < 28) { _was = m; final v = at - _out(m.at); _span = max(1, v.distance); _turn = v.direction; _doing = _Doing.grip; return; }
        }
        for (var n = _now.marks.length - 1; n >= 0; n--) {
          if (_now.marks[n] case final LabelMark m when _hit(m, at)) {
            final again = _on == n;
            _was = m; _doing = _Doing.label;
            setState(() => _on = n);
            _again = again;
            return;
          }
        }
        _doing = _Doing.nothing;
        if (_on != null) setState(() => _on = null);
    }
    _tick();
  }
  var _again = false;

  void _pinch() {
    final [a, b] = _fingers.values.toList();
    _span = max(1, (a - b).distance); _turn = (a - b).direction; _from = (a + b) / 2;
    _pen = null; _live = null;
    if (_tool == Tool.crop) { _doing = _Doing.nothing; _tick(); return; }
    if (_label case final m? when _hit(m, a) || _hit(m, b) || _hit(m, _from)) { _was = m; _doing = _Doing.grip; } else { _zoomWas = _zoom; _doing = _Doing.zoom; }
    _tick();
  }

  void _move(PointerMoveEvent e) {
    if (!_fingers.containsKey(e.pointer)) return;
    _fingers[e.pointer] = e.localPosition;
    final at = e.localPosition;
    if (!_far && (at - _from).distance > 6) _far = true;
    if (_fingers.length > 2) return;
    switch (_doing) {
      case _Doing.nothing: return;
      case _Doing.crop:
        final v = _view, by = Offset((at.dx - _from.dx) / v.width, (at.dy - _from.dy) / v.height), s = turnedSize(_photo!.size, _now.turns);
        final r = _gripX == 0 && _gripY == 0 ? moveCrop(_base.crop, by) : dragCrop(_base.crop, _gripX, _gripY, by, _shape == null ? null : _shape! * s.height / s.width);
        _live = _base.copy(crop: r);
      case _Doing.draw:
        final p = _pen!, to = _in(at);
        if ((_out(p.points.last) - at).distance < 2.5) return;
        if (p.stroke == Stroke.arrow && p.points.length > 1) { p.points.last = to; } else { p.points.add(to); }
      case _Doing.label:
        if (!_far) return;
        final to = _was.at + (_in(at) - _in(_from)), r = _now.crop;
        _live = _with(_on!, _was.copy(at: Offset(to.dx.clamp(r.left, r.right), to.dy.clamp(r.top, r.bottom))));
      case _Doing.grip:
        final Offset v;
        if (_fingers.length == 2) { final [a, b] = _fingers.values.toList(); v = a - b; } else { v = at - _out(_was.at); }
        _live = _with(_on!, _was.copy(size: (_was.size * v.distance / _span).clamp(.03, 1.2), angle: straight(_was.angle + v.direction - _turn)));
      case _Doing.zoom:
        if (_fingers.length != 2) return;
        final [a, b] = _fingers.values.toList();
        final mid = (a + b) / 2, next = zoomAt(_zoomWas, (a - b).distance / _span, _from - _box.center(Offset.zero), _box);
        _zoom = withinZoom((s: next.s, at: next.at + (mid - _from)), _box);
    }
    _tick();
  }

  void _up(PointerEvent e) {
    if (_fingers.remove(e.pointer) == null) return;
    final did = _doing;
    if (_fingers.isNotEmpty) { if (did == _Doing.zoom) setState(() {}); if (did == _Doing.grip && _live != null) _keep(_live!); _doing = _Doing.nothing; return; }
    _doing = _Doing.nothing;
    switch (did) {
      case _Doing.draw when _pen != null:
        final p = _pen!;
        _pen = null;
        if (p.stroke == Stroke.arrow && (p.points.length < 2 || (_out(p.points.first) - _out(p.points.last)).distance < 14)) { _tick(); return; }
        _keep(_now.copy(marks: [..._now.marks, p]));
      case _Doing.label when !_far && _again && !_was.emoji: _write(_was, _on);
      case _ when _live != null: _keep(_live!);
      case _: _tick();
    }
  }
  void _cancel(PointerCancelEvent e) { _fingers.remove(e.pointer); setState(() { _doing = _Doing.nothing; _pen = null; _live = null; }); }

  // ---------- likhai ----------
  final _words = TextEditingController();
  Offset get _middle { final r = _region, p = _in(_box.center(Offset.zero)); return Offset(p.dx.clamp(r.left, r.right), p.dy.clamp(r.top, r.bottom)); }
  /// Naye label ki jagah: beech mein, aur wahan kuch rakha ho to us ke neeche.
  Offset get _spare {
    final step = _now.crop.height * .15, to = _middle;
    for (var at = to; at.dy < _now.crop.bottom - step / 2; at += Offset(0, step)) { if (!_now.marks.any((m) => m is LabelMark && (m.at.dy - at.dy).abs() < step * .8 && (m.at.dx - at.dx).abs() < _now.crop.width * .3)) return at; }
    return to;
  }
  void _write(LabelMark? m, [int? at]) => setState(() { _words.text = m?.text ?? ''; _writing = m ?? LabelMark('', _colour, _textSize * _now.crop.size.shortestSide, _spare, plate: _plate); _writingAt = at; });
  void _wrote() {
    final m = _writing!, text = _words.text.trim(), at = _writingAt;
    setState(() => _writing = null);
    if (at != null) {
      if (text == _was.text && m.colour == _was.colour && m.plate == _was.plate) return;
      if (text.isEmpty) { _on = null; return _keep(_now.copy(marks: [for (final (i, x) in _now.marks.indexed) if (i != at) x])); }
      return _keep(_with(at, m.copy(text: text)));
    }
    if (text.isEmpty) return;
    _on = _now.marks.length;
    _keep(_now.copy(marks: [..._now.marks, m.copy(text: text)]));
  }
  void _face(String e) { Buzz.selectionClick(); _on = _now.marks.length; _keep(_now.copy(marks: [..._now.marks, LabelMark(e, _white, _faceSize * _now.crop.size.shortestSide, _spare, emoji: true)])); }
  void _paint(Color c) {
    Buzz.selectionClick();
    if (_writing case final m?) { setState(() { _colour = c; _writing = m.copy(colour: c); }); return; }
    setState(() => _colour = c);
    if (_tool == Tool.text) { if (_label case final m? when m.colour != c) _keep(_with(_on!, m.copy(colour: c))); }
  }
  void _back() {
    Buzz.selectionClick();
    final on = !(_writing?.plate ?? _label?.plate ?? _plate);
    if (_writing case final m?) { setState(() { _plate = on; _writing = m.copy(plate: on); }); return; }
    setState(() => _plate = on);
    if (_label case final m? when !m.emoji) _keep(_with(_on!, m.copy(plate: on)));
  }

  // ---------- jana ----------
  Future<void> _close() async {
    if (_writing != null) return setState(() => _writing = null);
    if (!identical(_h.now, widget.edit) && !await sure(context, 'Leave without keeping your changes?', 'The photo stays as it was before you opened it here.', 'Leave')) return;
    if (mounted) Navigator.pop(context);
  }
  Future<void> _done() async {
    final photo = _photo;
    if (photo == null || _busy) return;
    if (_writing != null) return _wrote();
    final e = _h.now;
    if (!e.changed) return Navigator.pop<Edited>(context, (path: null, edit: e));
    setState(() { _busy = true; _on = null; });
    final files = Home.of(context).files;
    try {
      final bytes = await makePhoto(photo, e, most: widget.most * 1.0), to = await files.empty('png');
      await to.writeAsBytes(bytes, flush: true);
      if (mounted) { Navigator.pop<Edited>(context, (path: to.path, edit: e)); } else { to.delete().ignore(); }
    } catch (_) { if (mounted) { setState(() => _busy = false); say(context, 'That did not work. Try again.'); } }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), photo = _photo, writing = _writing;
    Widget round(String icon, String label, VoidCallback? onTap) => Opacity(opacity: onTap == null ? .35 : 1, child: Press(label: label, by: .86, onTap: onTap ?? () {}, child: SizedBox(width: 48, height: 48, child: Center(child: Ico(icon, size: 24, colour: _white)))));
    return PopScope(canPop: false, onPopInvokedWithResult: (did, _) { if (!did && !_busy) unawaited(_close()); }, child: AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: Scaffold(backgroundColor: _ground, resizeToAvoidBottomInset: false, body: SafeArea(minimum: const EdgeInsets.only(bottom: 16), child: Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(6, 4, 12, 4), child: Row(children: [
        round('close', 'Close', _busy ? null : _close), const Spacer(),
        round('undo', 'Undo', _h.canUndo && !_busy && writing == null ? () => _step(_h.undo) : null), round('redo', 'Redo', _h.canRedo && !_busy && writing == null ? () => _step(_h.redo) : null), const SizedBox(width: 8),
        Press(label: 'Done', by: .94, onTap: _done, child: Container(height: 42, constraints: const BoxConstraints(minWidth: 82), alignment: Alignment.center, padding: const EdgeInsets.fromLTRB(20, 3, 20, 0), decoration: BoxDecoration(color: p.lamp, borderRadius: BorderRadius.circular(21)),
            child: _busy ? Dots(colour: p.onLamp, size: 6) : Text('Done', style: type(context, 17, weight: FontWeight.w700, colour: p.onLamp)))),
      ])),
      Expanded(child: LayoutBuilder(builder: (context, box) {
        _box = box.biggest;
        if (photo == null) return const Center(child: Dots(colour: _white));
        return Listener(behavior: HitTestBehavior.opaque, onPointerDown: _down, onPointerMove: _move, onPointerUp: _up, onPointerCancel: _cancel,
            // Pichhle safhe ki "wapas" wali harkat lakeer ke beech na aaye.
            child: GestureDetector(onHorizontalDragStart: (_) {}, onVerticalDragStart: (_) {}, child: ClipRect(child: Opacity(opacity: writing == null ? 1 : .35, child: CustomPaint(size: Size.infinite, painter: _Canvas(this))))));
      })),
      if (writing != null) _writer(context, writing) else ...[
        SizedBox(height: 108, child: AnimatedSwitcher(duration: Duration(milliseconds: calm(context) ? 0 : 160), child: KeyedSubtree(key: ValueKey(_tool), child: _options(context)))),
        Padding(padding: const EdgeInsets.fromLTRB(10, 0, 10, 8), child: Row(children: [for (final t in Tool.values) Expanded(child: Press(label: t.label, chosen: t == _tool, by: .92, onTap: () => _pick(t), child: AnimatedContainer(
          duration: const Duration(milliseconds: 160), height: 58, decoration: BoxDecoration(color: t == _tool ? _field : _field.withValues(alpha: 0), borderRadius: BorderRadius.circular(20)),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Ico(t.icon, size: 23, colour: t == _tool ? _white : _faint), const SizedBox(height: 3), Text(t.label, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.15), style: type(context, 13.5, weight: FontWeight.w600, height: 1.2, colour: t == _tool ? _white : _faint))]),
        )))])),
      ],
    ])))));
  }

  Widget _chip(String label, bool on, VoidCallback onTap, {String? icon, bool bare = false}) => Press(label: label, chosen: on, by: .94, onTap: onTap, child: AnimatedContainer(
        duration: const Duration(milliseconds: 160), height: 42, padding: EdgeInsets.symmetric(horizontal: icon == null ? 15 : 13), alignment: Alignment.center, decoration: BoxDecoration(color: on ? _white : _field, borderRadius: BorderRadius.circular(21)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) Padding(padding: EdgeInsets.only(right: bare ? 0 : 7), child: Ico(icon, size: bare ? 21 : 19, colour: on ? _ground : _white)),
          if (!bare) Padding(padding: const EdgeInsets.only(top: 3), child: Text(label, style: type(context, 15.5, weight: FontWeight.w600, height: 1.2, colour: on ? _ground : _white))),
        ])));
  Widget _row(List<Widget> all) => SizedBox(height: 50, child: Center(child: SingleChildScrollView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 14), child: Row(children: [for (final (n, w) in all.indexed) Padding(padding: EdgeInsets.only(left: n > 0 ? 7 : 0), child: w)]))));
  Widget _colours(Color now) => _row([for (final (c, name) in paintColours) Press(label: name, chosen: c == now, by: .85, onTap: () => _paint(c), child: SizedBox(width: 42, height: 44, child: Center(child: AnimatedScale(scale: c == now ? 1 : .74, duration: Duration(milliseconds: calm(context) ? 0 : 160), curve: Curves.easeOutCubic, child: Container(
      width: 42, height: 40, alignment: Alignment.center, decoration: ShapeDecoration(shape: const PentagonBorder(), color: c == now ? _white : c == paintColours[1].$1 ? const Color(0xff6b769e) : _field),
      child: Container(width: c == now ? 35 : 38, height: c == now ? 33.3 : 36, alignment: Alignment.center, decoration: ShapeDecoration(shape: const PentagonBorder(), color: c == now ? _ground : c), child: c == now ? Container(width: 28, height: 26.6, decoration: ShapeDecoration(shape: const PentagonBorder(), color: c)) : null))))))]);
  Widget _sizes(int now, ValueChanged<int> on) => Row(mainAxisSize: MainAxisSize.min, children: [for (final (n, label) in const ['Thin', 'Medium', 'Thick'].indexed) Press(label: label, chosen: n == now, by: .88, onTap: () { Buzz.selectionClick(); setState(() => on(n)); }, child: AnimatedContainer(
        duration: const Duration(milliseconds: 160), width: 42, height: 42, margin: EdgeInsets.only(left: n > 0 ? 3 : 0), alignment: Alignment.center, decoration: BoxDecoration(color: n == now ? _white : _field, shape: BoxShape.circle), child: Container(width: 7.0 + n * 6, height: 7.0 + n * 6, decoration: BoxDecoration(color: n == now ? _ground : _white, shape: BoxShape.circle))))]);

  Widget _options(BuildContext context) => switch (_tool) {
        Tool.crop => Column(children: [
          _row([for (final (label, shape) in _shapes) _chip(label, _shape == shape, () { Buzz.selectionClick(); setState(() => _shape = shape); if (shape != null) { final s = turnedSize(_photo!.size, _now.turns); _keep(_now.copy(crop: cropTo(shape * s.height / s.width))); } })]),
          const SizedBox(height: 4),
          _row([
            _chip('Rotate', false, () => _step(() { if (_shape != null) _shape = 1 / _shape!; if (!_shapes.any((x) => x.$2 == _shape)) _shape = null; _h.keep(_h.now.turned()); }), icon: 'rotate'), _chip('Flip', false, () => _step(() => _h.keep(_h.now.mirrored())), icon: 'mirror'),
            if (_h.now.changed) _chip('Reset', false, () => _step(() { _shape = null; _h.keep(const Edit()); })),
          ]),
        ]),
        Tool.draw => Column(children: [
          _row([for (final (s, icon, label) in _pens) _chip(label, _stroke == s, () { Buzz.selectionClick(); setState(() => _stroke = s); }, icon: icon, bare: _stroke != s), _sizes(_thick, (n) => _thick = n)]), const SizedBox(height: 4), _colours(_colour),
        ]),
        Tool.hide => Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: Text('Rub over a face, name or number to hide it', textAlign: TextAlign.center, style: type(context, 16, colour: _faint))), const SizedBox(height: 8), _sizes(_hideThick, (n) => _hideThick = n),
        ]),
        Tool.text => Column(children: [
          _row([_chip('Add text', false, () { Buzz.selectionClick(); _on = null; _write(null); }, icon: 'plus'), _chip('Background', _label?.plate ?? _plate, _back, icon: 'plate'), if (_label case final m? when !m.emoji) _chip('Edit', false, () { _was = m; _write(m, _on); }, icon: 'edit')]),
          const SizedBox(height: 4), _colours(_label?.colour ?? _colour),
        ]),
        Tool.emoji => Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          SizedBox(height: 58, child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [for (final e in _faces) Press(label: 'Add $e', by: .8, onTap: () => _face(e), child: SizedBox(width: 54, child: Center(child: Text(e, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 34, height: 1.2)))))])),
          Text('Drag to move, use the corner to resize and turn', textAlign: TextAlign.center, style: type(context, 14.5, colour: _faint)),
        ]),
      };

  Widget _writer(BuildContext context, LabelMark m) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom), child: Column(children: [
        Container(margin: const EdgeInsets.fromLTRB(14, 0, 14, 8), padding: const EdgeInsets.fromLTRB(20, 13, 20, 9), decoration: BoxDecoration(color: m.plate ? m.colour : _field, borderRadius: BorderRadius.circular(24)), child: TextField(
          controller: _words, autofocus: true, minLines: 1, maxLines: 4, maxLength: 200, textAlign: TextAlign.center, textCapitalization: TextCapitalization.sentences, cursorColor: _white, textDirection: isRtl(_words.text) ? TextDirection.rtl : null, onChanged: (_) => setState(() {}),
          style: type(context, 24, weight: FontWeight.w700, colour: !m.plate ? (m.colour == paintColours[1].$1 ? _white : m.colour) : m.colour == _white || m.colour == paintColours[3].$1 ? _ground : _white),
          decoration: InputDecoration.collapsed(hintText: 'Write on the photo', hintStyle: type(context, 24, weight: FontWeight.w600, colour: m.plate ? _faint : const Color(0xff7f8ab3))).copyWith(counterText: ''),
        )),
        _row([_chip('Background', m.plate, _back, icon: 'plate')]), _colours(m.colour), const SizedBox(height: 6),
      ]));
}

class _Canvas extends CustomPainter {
  _Canvas(this.at) : super(repaint: at._frame);
  final _EditPageState at;
  @override
  void paint(Canvas c, Size size) {
    final photo = at._photo!, e = at._now, view = at._view;
    paintPhoto(c, photo, e, at._region, view, live: at._pen, skip: at._writing == null || at._writingAt == null ? null : e.marks[at._writingAt!]);
    if (at._tool == Tool.crop) {
      final r = Rect.fromPoints(at._out(e.crop.topLeft), at._out(e.crop.bottomRight)), thin = Paint()..color = const Color(0x73ffffff)..strokeWidth = 1;
      c.drawPath(Path.combine(PathOperation.difference, Path()..addRect(view.inflate(1)), Path()..addRect(r)), Paint()..color = const Color(0xa6131a33));
      for (final n in const [1, 2]) {
        c.drawLine(Offset(r.left + r.width * n / 3, r.top), Offset(r.left + r.width * n / 3, r.bottom), thin);
        c.drawLine(Offset(r.left, r.top + r.height * n / 3), Offset(r.right, r.top + r.height * n / 3), thin);
      }
      c.drawRect(r, Paint()..color = _white..style = PaintingStyle.stroke..strokeWidth = 1.5);
      final thick = Paint()..color = _white..strokeWidth = 4.5..strokeCap = StrokeCap.round, long = min(22.0, min(r.width, r.height) / 3);
      for (final (corner, x, y) in [(r.topLeft, 1, 1), (r.topRight, -1, 1), (r.bottomLeft, 1, -1), (r.bottomRight, -1, -1)]) { c.drawLine(corner, corner + Offset(long * x, 0), thick); c.drawLine(corner, corner + Offset(0, long * y), thick); }
      if (at._shape == null) {
        for (final (mid, x) in [(r.topCenter, 1), (r.bottomCenter, 1), (r.centerLeft, 0), (r.centerRight, 0)]) { final half = Offset(x * long / 2, (1 - x) * long / 2); c.drawLine(mid - half, mid + half, thick); }
      }
      return;
    }
    if (at._label case final m? when at._writing == null) {
      final corners = [at._corner(m, -1, -1), at._corner(m, 1, -1), at._corner(m, 1, 1), at._corner(m, -1, 1)], line = Path()..addPolygon(corners, true);
      c.drawPath(line, Paint()..color = const Color(0x59000000)..style = PaintingStyle.stroke..strokeWidth = 3.5);
      c.drawPath(line, Paint()..color = _white..style = PaintingStyle.stroke..strokeWidth = 1.6);
      _knob(c, corners[0], const Color(0xffe5484d), (pen) { for (final s in const [1.0, -1.0]) { c.drawLine(corners[0] + Offset(-4.5, -4.5 * s), corners[0] + Offset(4.5, 4.5 * s), pen); } });
      _knob(c, corners[2], const Color(0xff3e63dd), (pen) => c.drawArc(Rect.fromCircle(center: corners[2], radius: 5.5), -.6, 4.6, false, pen));
    }
  }
  void _knob(Canvas c, Offset at, Color colour, void Function(Paint pen) sign) {
    c.drawCircle(at, 14.5, Paint()..color = _white);
    c.drawCircle(at, 12.5, Paint()..color = colour);
    sign(Paint()..color = _white..style = PaintingStyle.stroke..strokeWidth = 2.4..strokeCap = StrokeCap.round);
  }
  @override
  bool shouldRepaint(_Canvas old) => true;
}
