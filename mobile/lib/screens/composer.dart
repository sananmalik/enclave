// Likhne ki patti: emoji, likhai, clip, camera, aur peela paanch-kona jo bhejta ya bolta hai. (web: Composer.tsx)
import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../look/character.dart' show PentagonBorder;
import '../look/emoji.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/sheets.dart';
import '../look/sticker.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/store.dart';
import '../state/words.dart';
import 'later.dart';
import 'send.dart';
import 'voice.dart';
import '../look/buzz.dart';

class Composer extends StatefulWidget {
  const Composer(this.c, {super.key, this.onSent, this.tints = const {}});
  final Chat c;
  final VoidCallback? onSent;
  final Map<String, int> tints;
  @override
  State<Composer> createState() => _ComposerState();
}

class _ComposerState extends State<Composer> {
  late final _text = TextEditingController(text: widget.c.draft), _at = FocusNode();
  late final _voice = Recording(Home.of(context), widget.c);
  late final AppLifecycleListener _life;
  var _full = false, _tray = false, _seeking = false;
  String? _to, _word; // _word: cursor se pehle adhoora @naam
  Offset _from = Offset.zero;
  Timer? _shut;
  @override
  void initState() {
    super.initState();
    _full = _text.text.trim().isNotEmpty;
    _text.addListener(_typed);
    _at.addListener(_focused);
    // Peeche ki app ko Android mic nahi deta: awaz wahin ruk jati hai, zaya nahi hoti.
    _life = AppLifecycleListener(onHide: () { if (_voice.on && !_voice.paused) { _voice.locked = true; _voice.pauseOrGo(); } });
  }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); _voice.removeListener(_heard); _voice.addListener(_heard); }
  void _heard() { if (!mounted) return; if (_voice.wrong case final why?) say(context, why); setState(() {}); }
  @override
  void dispose() { _shut?.cancel(); widget.c.editing = null; _life.dispose(); _voice.removeListener(_heard); _voice.dispose(); _text.dispose(); _at.dispose(); super.dispose(); }

  /// Keyboard aa raha hai: emoji us ke neeche tab tak rehte hain, warna patti neeche gir kar upar aati.
  void _focused() {
    _shut?.cancel();
    if (_at.hasFocus && _tray) _shut = Timer(const Duration(milliseconds: 420), () { if (mounted) setState(() => _tray = false); });
    if (mounted) setState(() {});
  }
  void _emoji() {
    Buzz.selectionClick();
    if (_tray) { setState(() => _tray = false); _at.requestFocus(); return; }
    _shut?.cancel();
    _at.unfocus();
    setState(() { _tray = true; _word = null; });
  }
  void _insert(String e) {
    final v = _text.value, at = v.selection.isValid ? v.selection : TextSelection.collapsed(offset: v.text.length);
    _text.value = TextEditingValue(text: v.text.replaceRange(at.start, at.end, e), selection: TextSelection.collapsed(offset: at.start + e.length));
  }
  void _rub() {
    final v = _text.value, at = v.selection.isValid ? v.selection : TextSelection.collapsed(offset: v.text.length);
    if (at.end == 0) return;
    final before = at.isCollapsed ? v.text.substring(0, at.start).characters.skipLast(1).toString() : v.text.substring(0, at.start);
    Buzz.selectionClick();
    _text.value = TextEditingValue(text: before + v.text.substring(at.end), selection: TextSelection.collapsed(offset: before.length));
  }

  void _typed() {
    if (widget.c.editing == null) {
      if (_text.text != widget.c.draft && _text.text.isNotEmpty) Home.of(context).typing(widget.c);
      widget.c.draft = _text.text;
    }
    final full = _text.text.trim().isNotEmpty, at = _text.selection;
    final word = widget.c.isGroup && _at.hasFocus && at.isValid && at.isCollapsed ? halfWritten(_text.text.substring(0, at.start)) : null;
    if (full != _full || word != _word) setState(() { _full = full; _word = word; });
  }
  void _call(Named who) {
    final v = _text.value, at = v.selection.start, from = at - _word!.length, all = Home.of(context).namedIn(widget.c);
    final name = '${who.username == everyone ? everyone : handleOf(who, all)} ';
    Buzz.selectionClick();
    _text.value = TextEditingValue(text: v.text.replaceRange(from, at, name), selection: TextSelection.collapsed(offset: from + name.length));
    setState(() => _word = null);
  }

  /// Bhejne wala button daba kar rakho.
  Future<void> _how() async {
    Buzz.mediumImpact();
    final c = widget.c, own = Home.of(context).isOwn(c), what = await menuSheet<String>(context, (context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (!own && !c.hush) Act('mute', 'Send without sound', () => Navigator.pop(context, 'quiet')),
      Act('clock', 'Schedule message', () => Navigator.pop(context, 'later')),
    ]));
    if (!mounted) return;
    if (what == 'quiet') await _send(silent: true);
    if (what == 'later' && mounted) await scheduleIn(context, c);
  }

  Future<void> _send({bool silent = false}) async {
    if (!_full) return;
    Buzz.lightImpact();
    final s = Home.of(context), c = widget.c, was = c.editing, text = c.isGroup ? toUsernames(_text.text, s.namedIn(c)) : _text.text;
    if (was != null) {
      _endEdit();
      try { await s.edit(was, text); } catch (e) { if (mounted) say(context, errorText(e)); }
      return;
    }
    s.sendText(c, text, silent: silent);
    _text.clear();
    widget.onSent?.call();
  }
  void _endEdit() { widget.c.editing = null; _text.text = widget.c.draft; _text.selection = TextSelection.collapsed(offset: _text.text.length); widget.c.changed(); }
  void _drop() { final c = widget.c; if (c.editing != null) { _endEdit(); } else { c.reply = null; c.changed(); } }
  Future<void> _attach([String? what]) async { _at.unfocus(); setState(() => _tray = false); if (what == null) { await showAttach(context, widget.c); } else { await attach(context, widget.c, what); } }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), c = widget.c, why = s.cannotWrite(c), edit = c.editing, r = edit ?? c.reply, tint = s.tintOf(c);
    if (r != null && '${edit != null}${r.cid}' != _to) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        if (edit != null) { _text.text = c.isGroup ? toNames(edit.content?.text ?? '', (u) => u == everyone ? everyone : s.namedIn(c).where((n) => n.username == u).map((n) => handleOf(n, s.namedIn(c))).firstOrNull) : edit.content?.text ?? ''; _text.selection = TextSelection.collapsed(offset: _text.text.length); }
        _at.requestFocus();
      });
    }
    _to = r == null ? null : '${edit != null}${r.cid}';
    // Likha hua schedule ho gaya: khana khaali.
    if (edit == null && _text.text != c.draft) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && c.editing == null && _text.text != c.draft) _text.text = c.draft; });
    if (why != null) {
      return SafeArea(top: false, child: Container(width: double.infinity, color: p.deepRoom(tint), padding: const EdgeInsets.fromLTRB(24, 16, 24, 14), child: Text('$why.', textAlign: TextAlign.center, style: type(context, 16, weight: FontWeight.w600, colour: p.soft))));
    }
    final mic = !_full && edit == null, held = _voice.on && !_voice.locked, say_ = p.say(tint), lit = Color.lerp(p.sheet, Palette.friends[tint], .46)!;
    final near = _word == null || _voice.on ? const <Named>[] : choicesFor(s.namedIn(c), s.username, _word!);
    Widget icon(String name, String label, VoidCallback onTap, {bool on = false}) => Press(label: label, by: .86, chosen: on ? true : null, onTap: onTap, child: Container(width: 40, height: 42, alignment: Alignment.center, child: Ico(name, size: 25, colour: on ? say_ : p.soft, lit: lit)));
    return PopScope(
      canPop: !_tray, onPopInvokedWithResult: (did, _) { if (!did) setState(() => _tray = false); },
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 180), curve: Curves.easeOutCubic, alignment: Alignment.bottomLeft, child: !c.hush ? const SizedBox(width: double.infinity) : Align(alignment: Alignment.centerLeft, child: Press(label: 'Sending without sound. Turn sound on again', by: .95, onTap: () { Buzz.selectionClick(); c.hush = false; c.changed(); }, child: Container(
          margin: const EdgeInsets.fromLTRB(14, 6, 14, 0), padding: const EdgeInsets.fromLTRB(12, 7, 10, 5), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(17), boxShadow: p.lift),
          child: Row(mainAxisSize: MainAxisSize.min, children: [Ico('mute', size: 18, colour: say_), const SizedBox(width: 8), Flexible(child: Text('Sending without sound', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15, weight: FontWeight.w600))), const SizedBox(width: 8), Ico('close', size: 17, colour: p.soft)]),
        )))),
        if (near.isNotEmpty) _Callers(near, widget.tints, onPick: _call),
        Padding(padding: const EdgeInsets.fromLTRB(10, 6, 10, 10), child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Expanded(child: AnimatedContainer(
            duration: const Duration(milliseconds: 160),
            decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(27), boxShadow: p.lift, border: Border.all(width: 2, color: _at.hasFocus ? Color.lerp(p.sheet, say_, .55)! : p.sheet)),
            padding: const EdgeInsets.all(4),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              AnimatedSize(duration: const Duration(milliseconds: 190), curve: Curves.easeOutCubic, alignment: Alignment.bottomCenter, child: r == null ? const SizedBox(width: double.infinity) : Padding(padding: const EdgeInsets.fromLTRB(2, 2, 2, 5), child: Container(
                padding: const EdgeInsets.fromLTRB(10, 6, 2, 6), decoration: BoxDecoration(color: p.room(tint), borderRadius: BorderRadius.circular(20)),
                child: Row(children: [
                  if (edit != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 7), child: Ico('edit', size: 22, colour: say_)) else Face.person(s, r.from, size: 36, tint: widget.tints[r.from]), const SizedBox(width: 10),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(edit != null ? 'Edit message' : r.from == s.username ? 'Reply to yourself' : 'Reply to ${s.nameOf(r.from)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15, weight: FontWeight.w700, colour: say_, height: 1.2)),
                    Text((edit != null ? s.previewIn(c, r) : s.saidIn(r)).replaceAll('\n', ' '), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, colour: Color.lerp(p.soft, p.ink, .32), height: 1.25)),
                  ])),
                  Press(label: edit != null ? 'Stop editing' : 'Cancel reply', by: .85, onTap: _drop, child: SizedBox(width: 42, height: 40, child: Center(child: Ico('close', size: 21, colour: p.soft)))),
                ]),
              ))),
              if (_voice.on) RecordingBar(_voice) else Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                icon('smile', 'Emoji and stickers', _emoji, on: _tray),
                Expanded(child: TextField(
                  controller: _text, focusNode: _at, minLines: 1, maxLines: 6, maxLength: 8000, cursorColor: say_, textCapitalization: TextCapitalization.sentences, keyboardType: TextInputType.multiline,
                  style: type(context, 18, weight: FontWeight.w600, colour: say_, height: 1.4),
                  decoration: InputDecoration(hintText: r != null && edit == null ? 'Reply' : 'Message', hintStyle: type(context, 18, colour: p.soft, height: 1.4), border: InputBorder.none, isDense: true, counterText: '', contentPadding: const EdgeInsets.fromLTRB(4, 10, 4, 6)),
                )),
                if (edit == null) icon('clip', 'Attach a photo or file', _attach),
                AnimatedSize(duration: const Duration(milliseconds: 160), child: mic ? icon('camera', 'Take a photo', () => _attach('camera')) : const SizedBox(height: 42)),
              ]),
            ]),
          )),
          const SizedBox(width: 8),
          Stack(clipBehavior: Clip.none, alignment: Alignment.bottomCenter, children: [
            if (held) Positioned(bottom: 78, child: _Lock(_voice.up / Recording.lockAt)),
            Listener(
              onPointerDown: mic && !_voice.on ? (e) { _from = e.position; _voice.press(); } : null,
              onPointerMove: (e) => _voice.move(e.position - _from), onPointerUp: (_) => _voice.release(), onPointerCancel: (_) => _voice.release(),
              child: Semantics(button: true, label: _voice.on || !mic ? 'Send' : 'Record a voice note', child: GestureDetector(
                onTap: _voice.on && _voice.locked ? () => _voice.finish(true) : mic ? null : _send, onLongPress: mic || _voice.on || edit != null ? null : _how,
                child: Transform.translate(offset: Offset(0, held ? -min(_voice.up, 80) * .6 : 0), child: AnimatedScale(scale: held ? 1.35 : 1, duration: const Duration(milliseconds: 180), curve: Curves.easeOutBack, child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180), width: 56, height: 53, margin: const EdgeInsets.only(bottom: .5), alignment: const Alignment(0, .16),
                  decoration: ShapeDecoration(shape: const PentagonBorder(), color: held ? p.wrong : p.lamp),
                  child: AnimatedSwitcher(duration: const Duration(milliseconds: 160), transitionBuilder: (child, a) => ScaleTransition(scale: a, child: child),
                      child: Ico(mic && !(_voice.on && _voice.locked) ? 'voice' : edit != null ? 'one' : 'send', key: ValueKey('$mic${_voice.locked}${edit != null}'), size: 27, colour: held ? p.sheet : p.onLamp, lit: held ? p.sheet : p.onLamp, cut: held ? p.wrong : p.lamp, width: edit != null ? 3 : 2.1)),
                ))),
              )),
            ),
          ]),
        ])),
        _Floor(tray: _tray, seeking: _seeking, child: _Tray(tint: tint, onPick: _insert, onRub: _rub, onSeek: (on) => setState(() => _seeking = on), onSticker: (id) { Buzz.lightImpact(); setState(() => _tray = false); s.sendSticker(c, id); widget.onSent?.call(); })),
      ]),
    );
  }
}

/// Keyboard ya emoji, jo bhi neeche hai us ki jagah. Sirf yehi hissa har frame badalta hai, poori chat nahi.
class _Floor extends StatelessWidget {
  const _Floor({required this.tray, required this.seeking, required this.child});
  final bool tray, seeking;
  final Widget child;
  static double _keys = 292; // is phone ke keyboard ki lambai: emoji utne hi unche
  @override
  Widget build(BuildContext context) {
    final up = MediaQuery.viewInsetsOf(context).bottom, low = MediaQuery.viewPaddingOf(context).bottom, all = MediaQuery.sizeOf(context).height;
    if (up > 180 && up < all * .6) _keys = up;
    final box = min(_keys, all * .46);
    final high = tray ? (seeking && up > 0 ? up + min(230, (all - up) * .4) : max(up, box)) : max(up, low);
    // Keyboard ke sath chalte hue apni harkat nahi: do harkatein lar parti hain.
    return AnimatedContainer(duration: Duration(milliseconds: up > 0 || calm(context) ? 0 : 200), curve: Curves.easeOutCubic, height: high, clipBehavior: Clip.hardEdge, decoration: const BoxDecoration(),
        child: tray ? OverflowBox(alignment: Alignment.topCenter, minHeight: 0, maxHeight: seeking && up > 0 ? high - up : box, child: child) : null);
  }
}

class _Tray extends StatefulWidget {
  const _Tray({required this.tint, required this.onPick, required this.onRub, required this.onSticker, required this.onSeek});
  final int tint;
  final ValueChanged<String> onPick, onSticker;
  final VoidCallback onRub;
  final ValueChanged<bool> onSeek;
  @override
  State<_Tray> createState() => _TrayState();
}

class _TrayState extends State<_Tray> {
  static var _stickers = false; // agli dafa wohi khule
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), low = MediaQuery.viewPaddingOf(context).bottom;
    Widget tab(String label, bool on, VoidCallback onTap) => Press(label: label, chosen: on, onTap: onTap, child: AnimatedContainer(duration: const Duration(milliseconds: 150), padding: const EdgeInsets.fromLTRB(13, 7, 13, 5), decoration: BoxDecoration(color: on ? p.sheet : p.sheet.withValues(alpha: 0), borderRadius: BorderRadius.circular(17)), child: Text(label, style: type(context, 16, weight: FontWeight.w600, colour: on ? p.ink : p.soft))));
    return Material(color: p.deepRoom(widget.tint), borderRadius: const BorderRadius.vertical(top: Radius.circular(22)), clipBehavior: Clip.antiAlias, child: Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(12, 8, 8, 6), child: Row(children: [
        tab('Emoji', !_stickers, () => setState(() => _stickers = false)), tab('Stickers', _stickers, () { widget.onSeek(false); setState(() => _stickers = true); }), const Spacer(),
        if (!_stickers) Press(label: 'Delete', by: .86, onTap: widget.onRub, child: SizedBox(width: 44, height: 38, child: Center(child: Ico('erase', size: 23, colour: p.soft)))),
      ])),
      Expanded(child: _stickers
          ? GridView.count(crossAxisCount: 4, padding: EdgeInsets.fromLTRB(12, 4, 12, 12 + low), mainAxisSpacing: 6, crossAxisSpacing: 6, children: [for (final id in stickerNames.keys) Press(label: '${stickerNames[id]} sticker', by: .88, onTap: () => widget.onSticker(id), child: Center(child: Sticker(id, size: 78)))])
          : EmojiBox(onPick: widget.onPick, onSeek: widget.onSeek)),
    ]));
  }
}

/// @ likhte hi: kis ko bulana hai.
class _Callers extends StatelessWidget {
  const _Callers(this.list, this.tints, {required this.onPick});
  final List<Named> list;
  final Map<String, int> tints;
  final ValueChanged<Named> onPick;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return Align(alignment: Alignment.centerLeft, child: Container(
      height: 74 + MediaQuery.textScalerOf(context).scale(24), margin: const EdgeInsets.fromLTRB(10, 4, 10, 0), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(24), boxShadow: p.lift), clipBehavior: Clip.antiAlias,
      child: ListView(scrollDirection: Axis.horizontal, shrinkWrap: true, padding: const EdgeInsets.all(8), children: [
        for (final n in list) Press(label: 'Mention ${n.name}', onTap: () => onPick(n), child: SizedBox(width: 88, child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
          if (n.username == everyone) Container(width: 54, height: 51, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.lamp), child: Ico('group', size: 27, colour: p.onLamp)) else Face.person(s, n.username, size: 54, tint: tints[n.username]),
          const SizedBox(height: 4),
          Text(n.name.split(' ').first, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14.5, weight: FontWeight.w600, height: 1.2)),
        ]))),
      ]),
    ));
  }
}

/// Bolte waqt upar khenchne par taala: phir ungli hata kar bhi bol sakte hain.
class _Lock extends StatelessWidget {
  const _Lock(this.near);
  final double near;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), t = near.clamp(0.0, 1.0);
    return ExcludeSemantics(child: Container(width: 42, height: 78 - 22 * t, padding: const EdgeInsets.only(top: 11), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(21), boxShadow: p.lift), clipBehavior: Clip.antiAlias, child: OverflowBox(alignment: Alignment.topCenter, maxHeight: 80, child: Column(children: [Ico('lock', size: 21, colour: Color.lerp(p.soft, p.ink, t)), const SizedBox(height: 5), Opacity(opacity: 1 - t, child: RotatedBox(quarterTurns: 2, child: Ico('down', size: 18, colour: p.soft)))]))));
  }
}
