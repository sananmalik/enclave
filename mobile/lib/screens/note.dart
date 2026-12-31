// Deewar ka kaghaz: banana, badalna, aur bara kar ke dekhna. (web: dialogs/Note.tsx)
import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart' hide Form;

import '../crypto/crypt.dart' show randomId;
import '../look/burst.dart';
import '../look/character.dart' show PentagonBorder;
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/paper.dart';
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/board.dart';
import '../state/format.dart';
import '../state/models.dart' show FileInfo;
import '../state/store.dart';
import 'info.dart' show sure;
import 'letter.dart';
import 'photo.dart' show saveToPhone;
import '../look/buzz.dart';

/// List ki aakhri cheez bhi ho gayi: chhota sa jashn.
void ticked(BuildContext at, Note n, ListLine l) {
  final lines = linesOf(n), on = l.done == null;
  Home.of(at).walls.tick(n, l.id, on);
  if (on && lines.length > 1 && lines.every((x) => x.done != null || x.id == l.id)) { Buzz.mediumImpact(); burst(at, '🎉✨👏'); } else { Buzz.selectionClick(); }
}

Future<void> _open(BuildContext context, Widget child, {bool drag = true}) => showModalBottomSheet<void>(
      context: context, isScrollControlled: true, useSafeArea: true, enableDrag: drag, backgroundColor: Palette.of(context).sheet, clipBehavior: Clip.antiAlias,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(30))), builder: (_) => child);
Future<void> openNote(BuildContext context, Note n) => _open(context, NoteView(n));
Future<void> makeNote(BuildContext context, Chat c, {NoteBody start = const NoteBody(Form.note), bool colour = false, Note? note}) => _open(context, NoteMaker(c, start: start, note: note, colour: colour), drag: false);

/// Dabbe ka sir: naam ya shakhs, aur band karne ka nishan.
class _Head extends StatelessWidget {
  const _Head({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.only(bottom: 14), child: Row(children: [Expanded(child: child), Press(label: 'Close', by: .85, onTap: () => Navigator.maybePop(context), child: SizedBox(width: 44, height: 44, child: Center(child: Ico('close', size: 25, colour: Palette.of(context).ink))))]));
}

class _Body extends StatelessWidget {
  const _Body({required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom), child: SafeArea(top: false, child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(20, 18, 20, 16), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: children))));
}

/// Kinare wala chhota button.
class _Do extends StatelessWidget {
  const _Do(this.label, this.onTap, {this.icon, this.loud = false, this.on = false, this.grow = false});
  final String label;
  final String? icon;
  final VoidCallback? onTap;
  final bool loud, on, grow;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), ink = loud ? p.wrong : p.ink;
    return Press(label: label, chosen: on ? true : null, by: .96, onTap: onTap ?? () {}, child: AnimatedContainer(
      duration: const Duration(milliseconds: 160), constraints: const BoxConstraints(minHeight: 48), padding: const EdgeInsets.fromLTRB(14, 9, 14, 7), alignment: grow ? Alignment.center : null,
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(17), border: Border.all(width: 2.2, color: on ? p.accent : p.line)),
      child: Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [if (icon != null) ...[Ico(icon!, size: 20, colour: ink), const SizedBox(width: 8)], Flexible(child: Padding(padding: const EdgeInsets.only(top: 1), child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w600, colour: ink))))]),
    ));
  }
}

// ---------- dekhna ----------
class NoteView extends StatefulWidget {
  const NoteView(this.note, {super.key});
  final Note note;
  static const quick = ['❤️', '👍', '😂', '😮', '🙏', '🔥'];
  @override
  State<NoteView> createState() => _NoteViewState();
}

class _NoteViewState extends State<NoteView> {
  late final _s = Home.of(context);
  final _more = TextEditingController(), _at = FocusNode(), _paper = GlobalKey();
  @override
  void dispose() { _more.dispose(); _at.dispose(); super.dispose(); }

  void _react(Note n, String e) {
    final on = n.marks[_s.username]?.emoji != e;
    Buzz.lightImpact();
    _s.walls.mark(n, (m) => m.but(emoji: on ? e : ''));
    if (on && _paper.currentContext != null) burst(_paper.currentContext!, e);
  }
  void _add(Note n) { if (_more.text.trim().isEmpty) return; _s.walls.addItem(n, _more.text); _more.clear(); _at.requestFocus(); }
  Future<void> _down(Note n) async {
    final own = _s.chats[n.chat] is Chat && _s.isOwn(_s.chats[n.chat]!), nav = Navigator.of(context);
    if (!await sure(context, 'Take this down?', own ? 'It disappears from your wall.' : 'It disappears from everyone’s wall.', 'Take down') || !mounted) return;
    try {
      nav.pop(); // pehle dabba band, phir kaghaz deewar se girta nazar aaye
      await Future<void>.delayed(const Duration(milliseconds: 260));
      await _s.walls.takeDown(n);
    } catch (e) { _s.walls.onWrong?.call(errorText(e)); }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: Listenable.merge([_s, _s.walls]), builder: (context, _) {
        final n = _s.walls.notes[widget.note.chat]?.where((x) => x.id == widget.note.id).firstOrNull, p = Palette.of(context), me = _s.username;
        if (n == null) { WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && (ModalRoute.of(context)?.isCurrent ?? false)) Navigator.pop(context); }); return const SizedBox(height: 200); }
        final b = n.body, c = _s.chats[n.chat], mine = n.marks[me], emoji = reactionsOf(n), first = arranged(_s.walls.notes[n.chat]!).first.id == n.id;
        return _Body(children: [
          _Head(child: Row(children: [
            Face.person(_s, n.from, size: 52), const SizedBox(width: 13),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(_s.nameOf(n.from), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600, height: 1.25)),
              Text('${dayName(n.ts)}, ${clock(n.ts)}${n.edited ? ', edited' : ''}', style: type(context, 15.5, colour: p.soft)),
            ])),
          ])),
          Builder(key: _paper, builder: (at) => b.form == Form.letter ? Letter(n) : Paper(
            tint: b.tint, form: b.form, pad: switch (b.form) { Form.photo => const EdgeInsets.fromLTRB(11, 11, 11, 18), Form.days => const EdgeInsets.only(bottom: 20), _ => const EdgeInsets.fromLTRB(18, 24, 18, 18) },
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Inside(n, all: true, onTick: (l) => ticked(at, n, l)),
              if (b.form == Form.days) Text(longDay(dayOf(b.day!)!), textAlign: TextAlign.center, style: ink(context, 17)),
              if (b.form == Form.list && (mine?.more.length ?? 0) < maxItems) Container(margin: const EdgeInsets.only(top: 6), decoration: const BoxDecoration(border: Border(top: BorderSide(color: Color(0x1f182046), width: 1.5))), child: Row(children: [
                const SizedBox(width: 34),
                Expanded(child: _Bare(controller: _more, focus: _at, hint: 'Add an item', max: maxItem, size: 18, action: TextInputAction.done, onDone: () => _add(n))),
                ListenableBuilder(listenable: _more, builder: (context, _) => AnimatedScale(scale: _more.text.trim().isEmpty ? 0 : 1, duration: const Duration(milliseconds: 180), curve: Curves.easeOutBack, child: Press(label: 'Add', by: .85, onTap: () => _add(n), child: const SizedBox(width: 44, height: 44, child: Center(child: Ico('add', size: 24, colour: Palette.dark)))))),
              ])),
            ]),
          )),
          if (emoji.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 16), child: Wrap(spacing: 8, runSpacing: 6, children: [for (final r in emoji) Container(
            key: ValueKey(r.from), padding: const EdgeInsets.fromLTRB(5, 4, 10, 3), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(14)),
            child: Row(mainAxisSize: MainAxisSize.min, children: [Face.person(_s, r.from, size: 22), const SizedBox(width: 6), ConstrainedBox(constraints: const BoxConstraints(maxWidth: 150), child: Text(_s.nameOf(r.from), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14.5, weight: FontWeight.w600))), const SizedBox(width: 5), Pop(key: ValueKey(r.emoji), child: Text(r.emoji, style: const TextStyle(fontSize: 16, height: 1.2)))]),
          )])),
          const SizedBox(height: 14),
          Row(children: [for (final e in NoteView.quick) Expanded(child: Press(label: 'React with $e', chosen: mine?.emoji == e, by: .8, onTap: () => _react(n, e), child: Center(child: AnimatedContainer(
            duration: const Duration(milliseconds: 180), width: 50, height: 47, alignment: Alignment.center, decoration: BoxDecoration(color: mine?.emoji == e ? p.own : p.own.withValues(alpha: 0), borderRadius: BorderRadius.circular(15)),
            child: Text(e, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 28, height: 1.15)))))) ]),
          const SizedBox(height: 14),
          _Grow([
            if (b.file != null) _Do('Save', () => saveToPhone(context, _s, FileInfo(id: b.file!.id, key: b.file!.key, name: 'photo.${b.file!.type.split('/').last.replaceFirst('jpeg', 'jpg')}', type: b.file!.type, size: b.file!.size), () => _s.files.open(b.file!)), icon: 'save', grow: true),
            if (n.from == me && c != null && !(b.form == Form.letter && canOpen(n, me, Store.now()))) _Do('Change', () { final nav = Navigator.of(context); nav.pop(); unawaited(makeNote(nav.context, c, start: b, colour: true, note: n)); }, icon: 'edit', grow: true),
            if (!first) _Do('Move to top', () { Buzz.lightImpact(); Navigator.pop(context); _s.walls.toTop(n); }, icon: 'pin', grow: true),
            if (n.from == me || (c != null && c.isGroup && _s.runs(c))) _Do('Take down', () => _down(n), icon: 'bin', loud: true, grow: true),
          ]),
        ]);
      });
}

/// Do do button aik qatar mein; akela reh jaye to poori qatar.
class _Grow extends StatelessWidget {
  const _Grow(this.all);
  final List<Widget> all;
  @override
  Widget build(BuildContext context) => Column(children: [for (var i = 0; i < all.length; i += 2) Padding(padding: EdgeInsets.only(top: i > 0 ? 8 : 0), child: Row(children: [Expanded(child: all[i]), if (i + 1 < all.length) ...[const SizedBox(width: 8), Expanded(child: all[i + 1])]]))]);
}

/// Kaghaz par seedhi likhai: na khana, na kinara.
class _Bare extends StatelessWidget {
  const _Bare({required this.controller, this.focus, required this.hint, required this.max, required this.size, this.weight = FontWeight.w600, this.lines = 1, this.least = 1, this.center = false, this.first = false, this.action, this.onDone, this.onChange, this.enabled = true, this.label});
  final TextEditingController controller;
  final FocusNode? focus;
  final String hint;
  final String? label;
  final int max, lines, least;
  final double size;
  final FontWeight weight;
  final bool center, first, enabled;
  final TextInputAction? action;
  final VoidCallback? onDone;
  final ValueChanged<String>? onChange;
  @override
  Widget build(BuildContext context) => Semantics(label: label, child: TextField(
        controller: controller, focusNode: focus, maxLength: max, minLines: least, maxLines: lines, autofocus: first, enabled: enabled, textAlign: center ? TextAlign.center : TextAlign.start, cursorColor: Palette.dark, textCapitalization: TextCapitalization.sentences,
        textInputAction: action, onEditingComplete: onDone, onChanged: onChange, style: ink(context, size, weight, 1.3),
        decoration: InputDecoration(hintText: hint, hintMaxLines: 3, hintStyle: ink(context, size, weight, 1.3).copyWith(color: Palette.dark.withValues(alpha: .62)), border: InputBorder.none, counterText: '', isDense: true, contentPadding: const EdgeInsets.symmetric(vertical: 8)),
      ));
}

// ---------- banana ----------
const _names = {Form.list: ('List name', 'Name this list', 60), Form.days: ('What are you counting down to?', 'What is it?', 60), Form.photo: ('Caption', 'Write a caption', 120), Form.letter: ('Words on the envelope', 'Who is it for?', 60)};

class _Item {
  _Item(this.id, String text) : text = TextEditingController(text: text);
  final String id;
  final TextEditingController text;
  final at = FocusNode();
  void dispose() { text.dispose(); at.dispose(); }
}

class NoteMaker extends StatefulWidget {
  const NoteMaker(this.c, {super.key, required this.start, this.note, this.colour = false});
  final Chat c;
  final NoteBody start;
  final Note? note;
  final bool colour; // rang shuru se tay hai, warna koi bhi
  @override
  State<NoteMaker> createState() => _NoteMakerState();
}

class _NoteMakerState extends State<NoteMaker> {
  late final _s = Home.of(context);
  late var _form = widget.start.form;
  late var _tint = widget.colour ? widget.start.tint : Random().nextInt(8);
  late final _text = TextEditingController(text: widget.start.text), _letter = TextEditingController(text: widget.note?.letter ?? '');
  late final List<_Item> _items = [for (final i in widget.start.items) _Item(i.id, i.text), _new()];
  late String? _day = widget.start.day;
  late int? _opens = widget.start.opens;
  late final String _cid = widget.note?.cid ?? randomId(); // dobara koshish par do na lagein
  String? _path, _wrong, _doing;
  ({String path, FileInfo file, Uint8List? preview})? _sent; // ja chuki photo dobara na bheji jaye
  var _dirty = false;
  static _Item _new() => _Item(randomId().substring(0, 10), '');
  FileInfo? get _old => widget.note?.body.file; // badalte waqt pehle wali photo

  @override
  void initState() {
    super.initState();
    _text.addListener(_touch); _letter.addListener(_touch);
    if (_form == Form.photo && _old == null) WidgetsBinding.instance.addPostFrameCallback((_) => _pick());
  }
  @override
  void dispose() { _text.dispose(); _letter.dispose(); for (final i in _items) { i.dispose(); } _clean(); super.dispose(); }
  void _clean() { final p = _path; if (p != null && p.contains('/cache/')) File(p).delete().ignore(); }
  void _touch() { if (mounted) setState(() { _dirty = _text.text != widget.start.text || _letter.text != (widget.note?.letter ?? '') || _items.any((i) => i.text.text.isNotEmpty && !widget.start.items.any((o) => o.id == i.id && o.text == i.text.text)) || _path != null; _wrong = null; }); }

  List<NoteItem> get _filled => [for (final i in _items) if (i.text.text.trim() case final t when t.isNotEmpty) (id: i.id, text: t)];
  bool get _ready => switch (_form) { Form.days => _day != null, Form.list => _filled.isNotEmpty, Form.photo => _path != null || _old != null, Form.letter => _letter.text.trim().isNotEmpty && _opens != null, Form.note => _text.text.trim().isNotEmpty };

  Future<void> _pick() async {
    try {
      final got = await ImagePicker().pickImage(source: ImageSource.gallery);
      if (got == null || !mounted) return;
      _clean();
      _path = got.path;
      _touch();
    } catch (e) { if (mounted) setState(() => _wrong = e is PlatformException ? 'This phone did not allow it.' : errorText(e)); }
  }
  /// Aakhri khaana bharte hi naya khaali khaana.
  void _typed(_Item i) { if (i == _items.last && i.text.text.isNotEmpty && _items.length < maxItems) _items.add(_new()); _touch(); }
  void _next(_Item i) {
    if (i.text.text.trim().isEmpty) return FocusScope.of(context).unfocus();
    final at = _items.indexOf(i) + 1;
    if (at < _items.length) _items[at].at.requestFocus();
  }
  void _drop(_Item i) {
    final at = _items.indexOf(i);
    setState(() => _items.removeAt(at));
    if (_items.isEmpty || _items.last.text.text.isNotEmpty) _items.add(_new());
    WidgetsBinding.instance.addPostFrameCallback((_) => i.dispose());
    _touch();
  }

  Future<DateTime?> _askDay(DateTime from) {
    final now = DateTime.now(), today = DateTime(now.year, now.month, now.day);
    return showDatePicker(context: context, initialDate: from.isBefore(today) ? today : from, firstDate: today, lastDate: DateTime(2099, 12, 31));
  }
  Future<void> _chooseDay() async { final d = await _askDay(dayOf(_day) ?? DateTime.now()); if (d != null) { _day = dayText(d); _touch(); } }
  Future<void> _chooseTime() async {
    final from = _opens == null ? DateTime.now().add(const Duration(days: 1)) : DateTime.fromMillisecondsSinceEpoch(_opens!), d = await _askDay(from);
    if (d == null || !mounted) return;
    final t = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(from));
    if (t != null) { _opens = DateTime(d.year, d.month, d.day, t.hour, t.minute).millisecondsSinceEpoch; _touch(); }
  }
  List<(String, String)> get _soon { final n = DateTime.now(), by = (6 - n.weekday + 7) % 7; return [('Saturday', dayText(DateTime(n.year, n.month, n.day + (by == 0 ? 7 : by)))), ('New Year', '${n.year + 1}-01-01')]; }
  List<(String, int)> get _later { final n = DateTime.now(); return [('Tomorrow', DateTime(n.year, n.month, n.day + 1, 9).millisecondsSinceEpoch), ('In a week', DateTime(n.year, n.month, n.day + 7, n.hour, n.minute).millisecondsSinceEpoch), ('New Year', DateTime(n.year + 1).millisecondsSinceEpoch)]; }

  Future<void> _send() async {
    if (_doing != null || !_ready) return;
    final opens = _opens, now = Store.now(), nav = Navigator.of(context), most = _names[_form]?.$3 ?? maxNote;
    if (_form == Form.letter && opens! < now + 30000) return setState(() => _wrong = 'Choose a time that is still ahead.');
    if (_form == Form.letter && opens! > now + maxSealed) return setState(() => _wrong = 'Choose a time within the next 10 years.');
    FocusScope.of(context).unfocus();
    setState(() { _doing = 'Putting it up'; _wrong = null; });
    try {
      FileInfo? file = _form == Form.photo ? _old : null;
      Uint8List? preview = _form == Form.photo ? widget.note?.body.preview : null;
      if (_form == Form.photo && _path != null) {
        if (_sent?.path != _path) {
          final path = _path!, r = await Phone.photo(path), small = await Phone.small(path, maxPreview);
          final made = await _s.walls.putPhoto(widget.c.id, bytes: r.bytes, mime: r.mime, w: r.shape['w'] as num, h: r.shape['h'] as num, preview: small, moved: (n) { if (mounted && n < 1) setState(() => _doing = 'Uploading ${(n * 100).floor()}%'); });
          _sent = (path: path, file: made.file, preview: made.preview);
        }
        file = _sent!.file; preview = _sent!.preview;
      }
      final text = _text.text.trim();
      await _s.walls.stick(widget.c.id, _cid, NoteBody(_form, text: text.length > most ? text.substring(0, most) : text, tint: _tint, items: _form == Form.list ? _filled : const [], day: _form == Form.days ? _day : null, file: file, preview: preview, opens: _form == Form.letter ? opens : null), edit: widget.note != null, letter: _form == Form.letter ? _letter.text.trim() : '');
      _dirty = false;
      if (mounted) { unawaited(Buzz.lightImpact()); setState(() {}); nav.pop(); }
    } catch (e) { if (mounted) setState(() { _doing = null; _wrong = errorText(e); }); }
  }
  Future<void> _leave() async { if (_doing == null && await sure(context, 'Leave without putting this up?', 'What you wrote here is lost.', 'Leave') && mounted) { setState(() => _dirty = false); WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) Navigator.pop(context); }); } }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), busy = _doing != null, name = _names[_form];
    Widget line(Widget child) => Container(decoration: const BoxDecoration(border: Border(top: BorderSide(color: Color(0x1a182046), width: 1.5))), child: child);
    return PopScope(canPop: !_dirty && !busy, onPopInvokedWithResult: (did, _) { if (!did) unawaited(_leave()); }, child: _Body(children: [
      _Head(child: Semantics(header: true, child: Text(widget.note != null ? 'Change it' : 'Put something up', style: type(context, 25, weight: FontWeight.w700, height: 1.2)))),
      if (widget.note == null) Padding(padding: const EdgeInsets.only(bottom: 22), child: Row(children: [for (final (i, (f, label, icon)) in forms.indexed) Expanded(child: Padding(padding: EdgeInsets.only(left: i > 0 ? 6 : 0), child: Press(
        label: label, chosen: f == _form, onTap: () { if (busy || f == _form) return; Buzz.selectionClick(); setState(() { _form = f; _wrong = null; }); if (f == Form.photo && _path == null) unawaited(_pick()); },
        child: AnimatedContainer(duration: Duration(milliseconds: calm(context) ? 0 : 200), height: 64, alignment: Alignment.center, decoration: BoxDecoration(color: f == _form ? p.button : p.field, borderRadius: BorderRadius.circular(20)), child: Column(mainAxisSize: MainAxisSize.min, children: [
          Ico(icon, size: 24, colour: f == _form ? p.onButton : p.accent), const SizedBox(height: 4),
          Text(label, maxLines: 1, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.1), style: type(context, 15, weight: FontWeight.w600, height: 1.1, colour: f == _form ? p.onButton : p.ink)),
        ])),
      )))])) else const SizedBox(height: 10),
      Center(child: ConstrainedBox(constraints: BoxConstraints(maxWidth: _form == Form.photo ? 320 : double.infinity), child: AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 240), curve: Curves.easeOutCubic, alignment: Alignment.topCenter, clipBehavior: Clip.none, child: Paper(
        tint: _tint, form: _form, pad: switch (_form) { Form.photo => const EdgeInsets.fromLTRB(13, 13, 13, 8), Form.days => const EdgeInsets.fromLTRB(18, 14, 18, 12), _ => const EdgeInsets.fromLTRB(18, 24, 18, 14) },
        child: Column(key: ValueKey(_form), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_form == Form.photo) Press(label: _path != null || _old != null ? 'Choose another photo' : 'Choose a photo', by: .98, onTap: busy ? () {} : _pick, child: AspectRatio(aspectRatio: 1.12, child: Container(
            clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: Color.lerp(const Color(0xffdfe3ee), Palette.friends[_tint], .3), borderRadius: BorderRadius.circular(13)),
            child: _path == null && _old == null
                ? Column(mainAxisAlignment: MainAxisAlignment.center, children: [const Ico('photo', size: 40, colour: Palette.dark), const SizedBox(height: 6), Text('Choose a photo', style: ink(context, 18))])
                : Stack(fit: StackFit.expand, children: [
                    if (_path != null) Image.file(File(_path!), fit: BoxFit.cover, cacheWidth: 900, errorBuilder: (_, _, _) => Center(child: Text('This photo could not be opened.', style: ink(context, 16)))) else if (widget.note!.body.preview case final d?) Image.memory(d, fit: BoxFit.cover),
                    Positioned(right: 9, bottom: 9, child: Container(padding: const EdgeInsets.fromLTRB(10, 6, 12, 5), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(13)), child: Row(children: [const Ico('photo', size: 19, colour: Palette.dark), const SizedBox(width: 6), Text('Change', style: ink(context, 15.5))]))),
                  ]),
          ))),
          if (_form == Form.days && _day != null) DayCount(_day!, ''),
          if (name == null) _Bare(controller: _text, hint: 'Write something worth keeping', label: 'Note', max: maxNote, size: 22, lines: 8, least: 4, first: true, enabled: !busy)
          else _Bare(controller: _text, hint: name.$2, label: name.$1, max: name.$3, size: _form == Form.photo ? 21 : 24, weight: FontWeight.w700, center: _form == Form.days || _form == Form.photo, first: _form != Form.photo, enabled: !busy, action: _form == Form.list ? TextInputAction.next : TextInputAction.done, onDone: _form == Form.list ? () => _items.first.at.requestFocus() : null),
          if (_form == Form.letter) Container(margin: const EdgeInsets.only(top: 6), padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5), decoration: BoxDecoration(color: p.dimmed(const Color(0xfffffdf8)), borderRadius: BorderRadius.circular(6)),
              child: _Bare(controller: _letter, hint: 'Write the letter. No one can read it until it opens.', label: 'Letter', max: maxLetter, size: 18, weight: FontWeight.w500, lines: 9, least: 5, enabled: !busy)),
          if (_form == Form.list) for (final (n, i) in _items.indexed) line(Row(key: ValueKey(i.id), children: [
            Container(width: 23, height: 22, decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.dimmed(Colors.white))), const SizedBox(width: 10),
            Expanded(child: _Bare(controller: i.text, focus: i.at, hint: n > 0 ? 'Next item' : 'First item', label: 'Item ${n + 1}', max: maxItem, size: 18, enabled: !busy, action: TextInputAction.next, onChange: (_) => _typed(i), onDone: () => _next(i))),
            if (i.text.text.isNotEmpty) Press(label: 'Remove item ${n + 1}', by: .8, onTap: busy ? () {} : () => _drop(i), child: SizedBox(width: 38, height: 40, child: Center(child: Ico('close', size: 17, colour: Palette.dark.withValues(alpha: .55))))),
          ])),
        ]),
      )))),
      if (_form == Form.days) ...[const SizedBox(height: 16), _When(_day == null ? 'Choose a day' : dayAndYear(dayOf(_day)!), busy ? null : _chooseDay), const SizedBox(height: 8), Row(children: [for (final (i, (l, d)) in _soon.indexed) Expanded(child: Padding(padding: EdgeInsets.only(left: i > 0 ? 8 : 0), child: _Do(l, busy ? null : () { Buzz.selectionClick(); _day = d; _touch(); }, on: _day == d, grow: true)))])],
      if (_form == Form.letter) ...[const SizedBox(height: 16), _When(_opens == null ? 'Choose when it opens' : 'Opens ${dueText(_opens!)}', busy ? null : _chooseTime), const SizedBox(height: 8), Row(children: [for (final (i, (l, at)) in _later.indexed) Expanded(child: Padding(padding: EdgeInsets.only(left: i > 0 ? 8 : 0), child: _Do(l, busy ? null : () { Buzz.selectionClick(); _opens = at; _touch(); }, on: _opens != null && (_opens! - at).abs() < 60000, grow: true)))])],
      const SizedBox(height: 12),
      Tints(_tint, (i) => setState(() => _tint = i)),
      AnimatedSize(duration: const Duration(milliseconds: 160), child: _wrong == null ? const SizedBox(width: double.infinity, height: 12) : Padding(padding: const EdgeInsets.fromLTRB(4, 10, 4, 10), child: Semantics(liveRegion: true, child: Text(_wrong!, style: type(context, 16, weight: FontWeight.w600, colour: p.wrong))))),
      Go(_doing ?? (widget.note != null ? 'Save' : _form == Form.letter ? 'Seal it' : 'Put it on the wall'), onTap: _ready && !busy ? _send : null, busy: busy),
    ]));
  }
}

/// Tareekh wala khana: dabane par calendar.
class _When extends StatelessWidget {
  const _When(this.label, this.onTap);
  final String label;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Press(label: label, by: .98, onTap: onTap ?? () {}, child: Container(constraints: const BoxConstraints(minHeight: 54), padding: const EdgeInsets.fromLTRB(18, 10, 16, 8), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(18)), child: Row(children: [Expanded(child: Text(label, style: type(context, 18, weight: FontWeight.w600))), Ico('days', size: 23, colour: p.ink)])));
  }
}

/// Neeche ka bara button: tayar na ho to halka. Kaam ke dauran likhta hai ke kya ho raha hai.
class Go extends StatelessWidget {
  const Go(this.label, {super.key, this.onTap, this.busy = false});
  final String label;
  final VoidCallback? onTap;
  final bool busy;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), on = onTap != null;
    return IgnorePointer(ignoring: !on, child: AnimatedOpacity(opacity: on || busy ? 1 : .45, duration: const Duration(milliseconds: 160), child: Semantics(enabled: on, child: Press(label: label, by: .975, onTap: () { Buzz.lightImpact(); onTap?.call(); }, child: Container(
      height: 56, alignment: Alignment.center, decoration: BoxDecoration(color: p.button, borderRadius: BorderRadius.circular(20)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [Padding(padding: const EdgeInsets.only(top: 2), child: Text(label, style: type(context, 18.5, weight: FontWeight.w700, colour: p.onButton))), if (busy) Padding(padding: const EdgeInsets.only(left: 10, top: 4), child: Dots(colour: p.onButton, size: 6))]),
    )))));
  }
}
