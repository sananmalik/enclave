// "Report a problem": kahan masla hai, kya hua, chaho to screenshot. Doosri taraf apni bheji hui reports aur team ka jawab. (web: dialogs/Report.tsx)
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/buzz.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/trouble.dart';
import '../state/fresh.dart' show appVersion;
import 'door.dart' show Shake;
import 'hide.dart';
import 'info.dart' show sure;

const _most = 2000;
const _places = {
  'chats': ('Chats', 'chats', 'For example: the list jumps when I scroll up'), 'calls': ('Calls', 'call', 'For example: the call connects, but I hear nothing'),
  'stories': ('Stories', 'ring', 'For example: my photo stays grey after posting'), 'wall': ('Wall', 'board', 'For example: my note went to the wrong place'),
  'notifications': ('Notifications', 'bell', 'For example: nothing arrives while the phone is locked'), 'login': ('Login', 'key', 'For example: the code never came to my email'),
  'other': ('Something else', 'dots', 'What did you do, and what happened then?'),
};
const _states = {'new': ('Sent', 'one'), 'doing': ('Being fixed', 'clock'), 'fixed': ('Fixed', 'two'), 'closed': ('Closed', 'close')};

/// Adhoori report: safha band karne se zaya na ho. Sirf memory mein.
class _Draft { String? place, shot; var text = '', device = true; }
var _draft = _Draft();
/// Kahin se seedha: jagah pehle se chuni hui.
void reportOn(String place) => _draft.place = place;

class Report extends StatefulWidget {
  const Report({super.key});
  @override
  State<Report> createState() => _ReportState();
}

class _ReportState extends State<Report> {
  late var _mine = Home.of(context).bugNews;
  void _side(bool mine) { FocusManager.instance.primaryFocus?.unfocus(); setState(() => _mine = mine); }
  @override
  Widget build(BuildContext context) => SetPage(title: 'Report a problem', children: [
        Seg<bool>(all: const [(false, 'New report'), (true, 'My reports')], now: _mine, onTap: _side),
        AnimatedSwitcher(
          duration: Duration(milliseconds: calm(context) ? 0 : 220), switchInCurve: Curves.easeOutCubic, switchOutCurve: const Threshold(1), layoutBuilder: (now, _) => now ?? const SizedBox(),
          transitionBuilder: (child, t) => FadeTransition(opacity: t, child: SlideTransition(position: Tween(begin: const Offset(0, .02), end: Offset.zero).animate(t), child: child)),
          child: _mine ? _Mine(onWrite: () => _side(false)) : _New(onSent: () => _side(true)),
        ),
      ]);
}

class _New extends StatefulWidget {
  const _New({required this.onSent});
  final VoidCallback onSent;
  @override
  State<_New> createState() => _NewState();
}

class _NewState extends State<_New> {
  final _d = _draft, _at = FocusNode();
  late final _text = TextEditingController(text: _d.text);
  void _typed() { _d.text = _text.text; setState(() => _error = ''); }
  @override
  void initState() { super.initState(); _text.addListener(_typed); }
  var _busy = false, _picking = false, _turn = 0, _error = '';
  var _facts = <(String, String, String)>[];
  @override
  void didChangeDependencies() { super.didChangeDependencies(); if (_facts.isEmpty) unawaited(_look()); }
  Future<void> _look() async {
    final s = MediaQuery.sizeOf(context), phone = await Phone.about(), error = lastError();
    if (mounted) setState(() => _facts = [('version', 'Enclave version', '$appVersion app'), ('app', 'Phone', phone), ('screen', 'Screen size', '${s.width.round()} × ${s.height.round()}'), if (error.isNotEmpty) ('error', 'Last error', error)]);
  }
  @override
  void dispose() { _text.dispose(); _at.dispose(); super.dispose(); }

  void _change(VoidCallback how) => setState(() { how(); _error = ''; });
  void _wrong(String text) { Buzz.heavyImpact(); setState(() { _error = text; _turn++; _busy = false; }); }

  Future<void> _pick() async {
    if (_picking) return;
    _picking = true;
    try { final f = await ImagePicker().pickImage(source: ImageSource.gallery); if (f != null && mounted) _change(() => _d.shot = f.path); }
    catch (_) { if (mounted) say(context, 'The photos could not be opened.'); } finally { _picking = false; }
  }
  Future<void> _hide() async {
    final to = await Navigator.of(context).push(MaterialPageRoute<String>(builder: (_) => HidePage(_d.shot!)));
    if (to != null && mounted) _change(() => _d.shot = to);
  }
  Future<void> _send() async {
    if (_busy) return;
    final server = Home.of(context).server, text = _text.text.trim();
    if (_d.place == null) return _wrong('Choose where the problem is.');
    if (text.isEmpty) { _at.requestFocus(); return _wrong('Write what went wrong.'); }
    _at.unfocus();
    setState(() => _busy = true);
    try {
      await server.post('bug', {'place': _d.place, 'text': text, 'device': _d.device ? {for (final (id, _, value) in _facts) id: value} : null, 'picture': _d.shot == null ? null : await Phone.shot(_d.shot!)});
      _draft = _Draft();
      if (!mounted) return;
      Buzz.mediumImpact();
      say(context, 'Sent. Thank you for telling us.');
      widget.onSent();
    } catch (e) { if (mounted) _wrong(e is Failure && e.code == 'too_many' ? 'You have sent 10 reports in one day. Try again tomorrow.' : errorText(e)); }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), left = _most - _text.text.length;
    Widget label(String text) => Padding(padding: const EdgeInsets.fromLTRB(5, 20, 5, 8), child: Semantics(header: true, child: Text(text, style: type(context, 17, weight: FontWeight.w600, colour: p.soft))));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      label('Where is the problem?'),
      Spot('form', child: Wrap(spacing: 8, runSpacing: 8, children: [for (final MapEntry(:key, value: (name, icon, _)) in _places.entries) () {
        final on = _d.place == key;
        return Press(label: name, chosen: on, by: .94, onTap: () { Buzz.selectionClick(); _change(() => _d.place = key); }, child: AnimatedContainer(
          duration: Duration(milliseconds: calm(context) ? 0 : 160), constraints: const BoxConstraints(minHeight: 45), padding: const EdgeInsets.fromLTRB(14, 6, 17, 4), decoration: BoxDecoration(color: on ? p.button : p.box, borderRadius: BorderRadius.circular(17)),
          child: Row(mainAxisSize: MainAxisSize.min, children: [Padding(padding: const EdgeInsets.only(bottom: 2), child: Ico(icon, size: 20, colour: on ? p.onButton : p.soft)), const SizedBox(width: 9), Text(name, style: type(context, 16, weight: FontWeight.w600, height: 1.2, colour: on ? p.onButton : p.ink))]),
        ));
      }()])),
      label('What went wrong?'),
      Container(decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)), child: TextField(
        controller: _text, focusNode: _at, minLines: 4, maxLines: 10, inputFormatters: [LengthLimitingTextInputFormatter(_most)], textCapitalization: TextCapitalization.sentences, style: type(context, 17.5, height: 1.4),
        decoration: InputDecoration(border: InputBorder.none, contentPadding: const EdgeInsets.fromLTRB(18, 16, 18, 12), hintText: _places[_d.place ?? 'other']!.$3, hintMaxLines: 3, hintStyle: type(context, 17.5, colour: p.soft, height: 1.4)),
      )),
      if (left < 200) Padding(padding: const EdgeInsets.fromLTRB(6, 6, 6, 0), child: Text('$left letters left', textAlign: TextAlign.end, style: type(context, 15, colour: p.soft))),
      Group(children: [
        if (_d.shot case final shot?) Padding(padding: const EdgeInsets.fromLTRB(11, 9, 7, 9), child: Row(children: [
          Press(label: 'Hide something', by: .94, onTap: _hide, child: ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.file(File(shot), width: 62, height: 74, cacheWidth: 200, fit: BoxFit.cover, errorBuilder: (_, _, _) => Container(width: 62, height: 74, color: p.field)))),
          const SizedBox(width: 13),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Screenshot', style: type(context, 17, weight: FontWeight.w600, height: 1.25)), Text('Look for names and messages in it', style: type(context, 14.5, colour: p.soft, height: 1.3)), const SizedBox(height: 7),
            Pill('Hide something', icon: 'hide', high: 36, onTap: _hide),
          ])),
          Press(label: 'Remove the screenshot', by: .85, onTap: () => _change(() => _d.shot = null), child: SizedBox(width: 44, height: 44, child: Center(child: Ico('close', size: 20, colour: p.soft)))),
        ])) else Opt('photo', 300, 'Add a screenshot', note: 'You can hide names and faces before you send it', onTap: _pick),
        Turn('phone', 220, 'Device details', note: _d.device ? 'Exactly this is sent with your report' : 'Nothing about this phone is sent', on: _d.device, onTap: () => _change(() => _d.device = !_d.device)),
        AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 220), curve: Curves.easeOutCubic, alignment: Alignment.topCenter, child: !_d.device ? const SizedBox(width: double.infinity) : Padding(padding: const EdgeInsets.fromLTRB(16, 2, 16, 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          for (final (_, name, value) in _facts) ...[Text(name, style: type(context, 14.5, colour: p.soft)), Text(value, style: type(context, 15.5)), const SizedBox(height: 5)],
        ]))),
      ]),
      Padding(padding: const EdgeInsets.fromLTRB(7, 16, 7, 0), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Ico('info', size: 20, colour: p.soft), const SizedBox(width: 11),
        Expanded(child: Text('A report is not an encrypted chat: the people who run this server can read it. Your messages and contacts are never added to it.', style: type(context, 15, height: 1.4))),
      ])),
      if (_error.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(7, 12, 7, 0), child: Semantics(liveRegion: true, child: Text(_error, style: type(context, 16, weight: FontWeight.w600, colour: p.wrong)))),
      const SizedBox(height: 16),
      Shake(turn: _turn, child: Big('Send report', busy: _busy, onTap: _send)),
    ]);
  }
}

class _Mine extends StatefulWidget {
  const _Mine({required this.onWrite});
  final VoidCallback onWrite;
  @override
  State<_Mine> createState() => _MineState();
}

class _MineState extends State<_Mine> {
  List<Map<String, dynamic>>? _all;
  final _fresh = <Object?>{}, _pictures = <Object?, Uint8List?>{}; // null: abhi aa rahi hai
  var _error = '';
  late final _s = Home.of(context);
  @override
  void initState() { super.initState(); scheduleMicrotask(_load); }
  Future<void> _load() async {
    if (!mounted) return;
    setState(() => _error = '');
    try {
      final all = ((await _s.server.get('bugs'))['bugs'] as List).cast<Map<String, dynamic>>();
      final news = [for (final b in all) if (b['news'] == true || b['news'] == 1) b['id']];
      if (!mounted) return;
      setState(() { _all = all; _fresh.addAll(news); });
      if (news.isNotEmpty) { await _s.server.post('bugs-seen', {}); await _s.resync(); }
    } catch (e) { if (mounted && _all == null) setState(() => _error = errorText(e)); }
  }
  Future<void> _drop(Map<String, dynamic> b) async {
    if (!await sure(context, 'Delete this report?', 'The report, its picture and the answer are deleted for the team too.', 'Delete')) return;
    try { await _s.server.post('bug-delete', {'id': b['id']}); if (mounted) setState(() => _all!.remove(b)); } catch (e) { if (mounted) say(context, errorText(e)); }
  }
  Future<void> _show(Object? id) async {
    setState(() => _pictures[id] = null);
    try { final r = await _s.server.get('bug-picture?id=$id'), data = base64Decode(r['data'] as String); if (mounted) setState(() => _pictures[id] = data); }
    catch (e) { if (mounted) { setState(() => _pictures.remove(id)); say(context, errorText(e)); } }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), all = _all;
    if (all == null) return _error.isEmpty ? const Group(children: [Waiting()]) : Group(children: [Opt('info', 25, _error, end: Pill('Try again', high: 36, onTap: _load))]);
    if (all.isEmpty) {
      return Padding(padding: const EdgeInsets.fromLTRB(7, 26, 7, 0), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('You have not reported anything yet. When you do, the answer appears here.', style: type(context, 17, height: 1.45)), const SizedBox(height: 14), Pill('Write a report', main: true, onTap: widget.onWrite),
      ]));
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final (n, b) in all.indexed) Padding(padding: EdgeInsets.only(top: n == 0 ? 16 : 10), child: _card(p, b)),
      Padding(padding: const EdgeInsets.fromLTRB(7, 12, 7, 0), child: Text('Finished reports delete themselves after 90 days.', style: type(context, 15, colour: p.soft))),
    ]);
  }

  Widget _card(Palette p, Map<String, dynamic> b) {
    final (state, icon) = _states[b['state']] ?? _states['new']!;
    final id = b['id'], ts = (b['ts'] as num).toInt(), reply = b['reply'] as String? ?? (b['state'] == 'fixed' ? 'This is fixed. Thank you for telling us.' : null);
    final ink = switch (b['state']) { 'doing' => todoInk(p), 'fixed' => goodInk(p), _ => p.ink }, data = _pictures[id];
    return Container(padding: const EdgeInsets.fromLTRB(17, 12, 10, 15), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Container(padding: const EdgeInsets.fromLTRB(9, 5, 12, 3), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(13)), child: Row(mainAxisSize: MainAxisSize.min, children: [Padding(padding: const EdgeInsets.only(bottom: 2), child: Ico(icon, size: 17, colour: ink)), const SizedBox(width: 6), Text(state, style: type(context, 14.5, weight: FontWeight.w700, colour: ink))])),
        const SizedBox(width: 10),
        Expanded(child: Text('${(_places[b['place']] ?? _places['other']!).$1}, ${dayName(ts)} ${clock(ts)}', style: type(context, 14.5, colour: p.soft, height: 1.25))),
        Press(label: 'Delete this report', by: .85, onTap: () => _drop(b), child: SizedBox(width: 42, height: 42, child: Center(child: Ico('bin', size: 20, colour: p.soft)))),
      ]),
      Padding(padding: const EdgeInsets.fromLTRB(0, 6, 8, 0), child: Text('${b['text']}', style: type(context, 16.5, height: 1.42))),
      if (b['picture'] == true || b['picture'] == 1) Padding(padding: const EdgeInsets.fromLTRB(0, 11, 7, 0), child: data != null
          ? ClipRRect(borderRadius: BorderRadius.circular(16), child: ConstrainedBox(constraints: const BoxConstraints(maxHeight: 420), child: Image.memory(data, fit: BoxFit.contain)))
          : Pill(_pictures.containsKey(id) ? 'Loading' : 'Show screenshot', icon: 'photo', high: 36, onTap: _pictures.containsKey(id) ? null : () => _show(id))),
      if (reply != null) Container(width: double.infinity, margin: const EdgeInsets.fromLTRB(0, 12, 7, 0), padding: const EdgeInsets.fromLTRB(15, 11, 15, 9), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(17)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Text('The team', style: type(context, 15, weight: FontWeight.w700)),
          if (_fresh.contains(id)) Container(margin: const EdgeInsets.only(left: 8), padding: const EdgeInsets.fromLTRB(8, 3, 8, 1), decoration: BoxDecoration(color: p.button, borderRadius: BorderRadius.circular(9)), child: Text('New', style: type(context, 12.5, weight: FontWeight.w700, colour: p.onButton))),
        ]),
        const SizedBox(height: 2), Text(reply, style: type(context, 16.5, height: 1.42)),
      ])),
    ]));
  }
}
