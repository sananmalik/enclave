// Edit profile: upar main jaisa sab ko dikhta hoon, neeche baqi maloomat. (web: SetProfile.tsx, Account.tsx)
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/buzz.dart';
import '../look/character.dart' show PentagonBorder;
import '../look/face.dart';
import '../look/ico.dart';
import '../look/look.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/mood.dart';
import 'account.dart';
import 'info.dart' show sheet, sure;
import 'maker.dart';
import 'signup.dart' show CodeStep;

const _abouts = ['Available', 'Busy', 'At work', 'Studying', 'In a meeting', 'Sleeping', 'Urgent messages only'];

class EditProfile extends StatefulWidget {
  const EditProfile({super.key});
  @override
  State<EditProfile> createState() => _EditProfileState();
}

class _EditProfileState extends State<EditProfile> with Work {
  late final _s = Home.of(context), _name = TextEditingController(text: _s.name), _about = TextEditingController(text: _s.about);
  final _nameAt = FocusNode(), _aboutAt = FocusNode();
  var _touched = false; // photo chheri gayi
  String? _picked; // nayi photo, base64; null: hatani hai
  Uint8List? _shown;
  int? _tint; // dabaya hua rang foran, server ke jawab se pehle
  late var _wasName = _s.name, _wasAbout = _s.about;
  bool get _changed => _touched || _name.text != _wasName || _about.text != _wasAbout;

  @override
  void initState() { super.initState(); for (final x in [_name, _about]) { x.addListener(() => setState(() {})); } _s.addListener(_fresh); }
  @override
  void dispose() { _s.removeListener(_fresh); _name.dispose(); _about.dispose(); _nameAt.dispose(); _aboutAt.dispose(); super.dispose(); }
  /// Naam kisi aur device par badla, aur yahan chhera nahi gaya: naya dikhao.
  void _fresh() {
    if (!mounted) return;
    final (n, a) = (_wasName, _wasAbout);
    _wasName = _s.name; _wasAbout = _s.about;
    if (_name.text == n && n != _wasName) _name.text = _wasName;
    if (_about.text == a && a != _wasAbout) _about.text = _wasAbout;
  }

  Future<void> _photo(ImageSource from) async {
    final got = await ImagePicker().pickImage(source: from, preferredCameraDevice: CameraDevice.front);
    if (got == null) return;
    await work(() async {
      try { _picked = await Phone.face(got.path); _shown = base64Decode(_picked!); _touched = true; } finally { if (got.path.contains('/cache/')) File(got.path).delete().ignore(); }
    });
  }
  Future<void> _wear(int i) async {
    final look = _s.look ?? Look.born(_s.username);
    if (i == (_tint ?? _s.myTint)) return;
    Buzz.selectionClick();
    setState(() => _tint = i);
    try { await _s.saveProfile({'look': look.but(colour: i).toJson()}); } catch (e) { if (mounted) say(context, errorText(e)); }
    if (mounted && _tint == i) setState(() => _tint = null);
  }
  Future<void> _save() => work(() async {
    final name = _name.text.trim(), about = _about.text.trim();
    if (name.isEmpty) throw const Failure('local', text: 'Enter your name.');
    await _s.saveProfile({'about': about, if (_touched) 'photo': _picked}, newName: name);
    if (!mounted) return;
    _touched = false; _wasName = name; _wasAbout = about; _name.text = name; _about.text = about;
    FocusManager.instance.primaryFocus?.unfocus();
    Navigator.of(context).pop();
    say(context, 'Your profile is saved.');
  });
  void _undo() { FocusManager.instance.primaryFocus?.unfocus(); setState(() { _touched = false; _name.text = _wasName; _about.text = _wasAbout; }); }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_changed,
    onPopInvokedWithResult: (did, _) async {
      if (did || busy) return;
      final nav = Navigator.of(context);
      if (await sure(context, 'Leave without saving?', 'Your changes are not saved yet.', 'Leave') && mounted) { _undo(); WidgetsBinding.instance.addPostFrameCallback((_) => nav.pop()); }
    },
    child: ListenableBuilder(listenable: _s, builder: (context, _) {
      final p = Palette.of(context), s = _s, tint = _tint ?? s.myTint, look = _tint == null ? s.look : (s.look ?? Look.born(s.username)).but(colour: _tint);
      final photo = _touched ? (_picked == null ? null : _shown) : s.photo, about = _about.text.trim(), name = _name.text.trim(), on = Color.lerp(p.box, p.sheet, .5)!;
      return SetPage(title: 'Edit profile', foot: AnimatedSwitcher(
        duration: Duration(milliseconds: calm(context) ? 0 : 260), switchInCurve: Curves.easeOutCubic, switchOutCurve: Curves.easeIn,
        transitionBuilder: (child, t) => SlideTransition(position: Tween(begin: const Offset(0, 1.4), end: Offset.zero).animate(t), child: child),
        child: _changed ? _SaveBar(busy: busy, onUndo: _undo, onSave: _save) : const SizedBox(width: double.infinity),
      ), children: [
        AnimatedContainer(duration: const Duration(milliseconds: 300), padding: const EdgeInsets.fromLTRB(14, 16, 14, 14), decoration: BoxDecoration(color: Top.colour(p, tint, .32), borderRadius: BorderRadius.circular(30)), child: Column(children: [
          Press(label: 'Change your photo', by: .96, onTap: busy ? () {} : () => _photo(ImageSource.gallery), child: photo != null ? Face(seed: s.username, photo: photo, size: 128) : Alive(s.username, look: look, size: 128, mood: s.moodOf(s.username), party: s.hasBirthday(s.username))),
          const SizedBox(height: 7),
          Text(name.isEmpty ? s.name : name, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 23, weight: FontWeight.w800, height: 1.2)),
          Text('@${s.username}', style: type(context, 16, colour: Color.lerp(p.soft, p.ink, .35))),
          if (about.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(12, 3, 12, 0), child: Text('“$about”', textAlign: TextAlign.center, style: type(context, 16, colour: p.ink))),
          const SizedBox(height: 13),
          Spot('photo', round: 22, child: Row(mainAxisSize: MainAxisSize.min, children: [
            Flexible(child: Pill(photo == null ? 'Edit character' : 'Use a character', icon: 'smile', main: true, onTap: busy ? null : () => showMaker(context))), const SizedBox(width: 8),
            Pill('Photo', icon: 'photo', ground: on, onTap: busy ? null : () => _photo(ImageSource.gallery)), const SizedBox(width: 8),
            Press(label: 'Take a photo', by: .9, onTap: busy ? () {} : () => _photo(ImageSource.camera), child: Container(width: 44, height: 42, alignment: Alignment.center, decoration: BoxDecoration(color: on, borderRadius: BorderRadius.circular(21)), child: Ico('camera', size: 20, colour: p.ink))),
          ])),
          if (photo != null) Press(label: 'Remove photo', onTap: () { Buzz.selectionClick(); setState(() { _touched = true; _picked = null; _shown = null; }); }, child: Padding(padding: const EdgeInsets.fromLTRB(14, 10, 14, 4), child: Text('Remove photo', style: type(context, 15.5, weight: FontWeight.w600, colour: Color.lerp(p.soft, p.ink, .4))))),
          const SizedBox(height: 8),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [for (final (i, c) in lookColours.indexed) Flexible(child: Press(label: c, chosen: tint == i, by: .8, onTap: () => _wear(i), child: SizedBox(height: 42, width: 38, child: Center(child: AnimatedScale(
            scale: tint == i ? 1.3 : 1, duration: Duration(milliseconds: calm(context) ? 0 : 320), curve: Curves.easeOutBack, child: SizedBox(width: 27, height: 25.7, child: DecoratedBox(decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.friends[i])))))))) ]),
        ])),
        Group(title: 'Everyone you chat with sees this', children: [
          Spot('name', child: _Line('text', 255, 'Name', _name, _nameAt, max: 40, name: true)),
          Spot('about', child: _Line('smile', 40, 'About', _about, _aboutAt, max: 120, ask: 'A few words about you')),
          SizedBox(height: 32 + MediaQuery.textScalerOf(context).scale(4), child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 11), children: [for (final t in _abouts) Padding(padding: const EdgeInsets.only(right: 6), child: Press(label: t, chosen: about == t, onTap: () { Buzz.selectionClick(); _about.text = about == t ? '' : t; }, child: AnimatedContainer(
            duration: const Duration(milliseconds: 160), alignment: Alignment.center, padding: const EdgeInsets.fromLTRB(13, 2, 13, 0), decoration: BoxDecoration(color: about == t ? p.lamp : p.field, borderRadius: BorderRadius.circular(16)),
            child: Text(t, style: type(context, 15, weight: FontWeight.w600, height: 1.15, colour: about == t ? p.onLamp : p.ink)))))])),
          const SizedBox(height: 4),
          Spot('birthday', child: Opt('cake', 350, s.birthday == null ? 'Add your birthday' : birthdayText(s.birthday!), note: 'You wear a party hat that day. No year is saved.', end: Ico('edit', size: 18, colour: p.soft), onTap: () => showBirthday(context))),
        ]),
        if (s.hasMail) Group(title: 'Only you see this', children: [Spot('email', child: Opt('letter', 300, s.email ?? 'Add your email', note: 'For a code, if you forget your password', end: Ico('edit', size: 18, colour: p.soft), onTap: () => openPage(context, const EmailPage())))]),
        if (s.role != 'owner') Group(children: [Spot('delete', child: Opt('bin', 25, 'Delete my account', danger: true, onTap: () => openPage(context, const DeletePage())))]),
      ]);
    }),
  );
}

class _SaveBar extends StatelessWidget {
  const _SaveBar({required this.busy, required this.onUndo, required this.onSave});
  final bool busy;
  final VoidCallback onUndo, onSave;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), back = p.isDark ? Color.lerp(p.box, Colors.white, .1)! : p.ink;
    return Container(padding: const EdgeInsets.fromLTRB(18, 10, 10, 10), decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(26), boxShadow: p.lift), child: Row(children: [
      Expanded(child: Text('You have changes that are not saved.', style: type(context, 15, weight: FontWeight.w600, height: 1.2, colour: Colors.white))), const SizedBox(width: 8),
      Pill('Undo', high: 40, ground: Colors.white.withValues(alpha: .92), ink: Palette.dark, onTap: busy ? null : onUndo), const SizedBox(width: 6),
      Pill(busy ? 'Saving' : 'Save', main: true, high: 40, onTap: busy ? null : onSave),
    ]));
  }
}

/// Likhne ki qatar: nishan, chhota naam, aur seedha likhai.
class _Line extends StatelessWidget {
  const _Line(this.icon, this.tone, this.label, this.text, this.at, {required this.max, this.ask, this.name = false});
  final String icon, label;
  final String? ask;
  final int tone, max;
  final bool name;
  final TextEditingController text;
  final FocusNode at;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return GestureDetector(behavior: HitTestBehavior.opaque, onTap: at.requestFocus, child: Padding(padding: const EdgeInsets.fromLTRB(11, 7, 11, 7), child: Row(children: [
      Toned(icon, tone), const SizedBox(width: 13),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        ExcludeSemantics(child: Text(label, style: type(context, 14.5, height: 1.25, colour: p.soft))),
        Semantics(label: label, child: TextField(controller: text, focusNode: at, maxLength: max, minLines: 1, maxLines: 3, textInputAction: TextInputAction.done, onSubmitted: (_) => at.unfocus(), textCapitalization: name ? TextCapitalization.words : TextCapitalization.sentences, style: type(context, 17, weight: FontWeight.w600, height: 1.25),
            decoration: InputDecoration(isDense: true, counterText: '', border: InputBorder.none, contentPadding: EdgeInsets.zero, hintText: ask, hintStyle: type(context, 17, weight: FontWeight.w600, height: 1.25, colour: p.soft)))),
      ])),
      const SizedBox(width: 10), Ico('edit', size: 18, colour: p.soft),
    ])));
  }
}

// ---------- birthday ----------
Future<void> showBirthday(BuildContext context) => sheet<void>(context, [const _Birthday()]);

/// Mahina aur din dono samne, aik aik dabane se.
class _Birthday extends StatefulWidget {
  const _Birthday();
  @override
  State<_Birthday> createState() => _BirthdayState();
}

class _BirthdayState extends State<_Birthday> with Work {
  late final _s = Home.of(context), _was = _s.birthday;
  late int _month = _was?.month ?? 0, _picked = _was?.day ?? 0; // chhote mahine par bhi yaad rehta hai: 31, April, phir May to 31 wapas
  Future<void> _save(Birthday? b) => work(() async {
    await _s.saveProfile({'birthday': b == null ? null : {'day': b.day, 'month': b.month}});
    if (!mounted) return;
    Navigator.pop(context);
    say(context, b == null ? 'Your birthday is removed.' : 'Your birthday is saved: ${birthdayText(b)}.');
  });
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), last = _month == 0 ? 31 : daysIn(_month), day = _picked <= last ? _picked : 0;
    Widget cell(String label, String name, bool on, VoidCallback? onTap, double high) => Expanded(child: Padding(padding: const EdgeInsets.all(2.5), child: Opacity(opacity: onTap == null ? .32 : 1, child: Press(label: name, chosen: on, by: .9, onTap: () { if (onTap == null) return; Buzz.selectionClick(); setState(onTap); }, child: AnimatedContainer(
      duration: const Duration(milliseconds: 140), height: high, alignment: Alignment.center, padding: const EdgeInsets.only(top: 2), decoration: BoxDecoration(color: on ? p.lamp : p.field, borderRadius: BorderRadius.circular(14)),
      child: Text(label, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.2), style: type(context, 16.5, weight: FontWeight.w600, height: 1.1, colour: on ? p.onLamp : p.ink)))))));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('Your birthday', style: type(context, 24, weight: FontWeight.w800, height: 1.2)),
      Semantics(liveRegion: true, child: Text(day > 0 && _month > 0 ? birthdayText((day: day, month: _month)) : _month > 0 ? '${months[_month - 1]}: now choose the day' : day > 0 ? '$day: now choose the month' : 'Choose the month and the day', style: type(context, 17, weight: day > 0 && _month > 0 ? FontWeight.w700 : FontWeight.w500, colour: day > 0 && _month > 0 ? p.ink : p.soft))),
      const SizedBox(height: 10),
      for (var r = 0; r < 3; r++) Row(children: [for (var i = r * 4; i < r * 4 + 4; i++) cell(months[i].substring(0, 3), months[i], _month == i + 1, () => _month = i + 1, 42)]),
      const SizedBox(height: 10),
      for (var r = 0; r < 5; r++) Row(children: [for (var i = r * 7; i < r * 7 + 7; i++) i < 31 ? cell('${i + 1}', '${i + 1}', day == i + 1, i < last ? () => _picked = i + 1 : null, 40) : const Expanded(child: SizedBox())]),
      const SizedBox(height: 16),
      Row(children: [
        Expanded(child: Opacity(opacity: day > 0 && _month > 0 ? 1 : .45, child: Big('Save', busy: busy, onTap: day > 0 && _month > 0 ? () => _save((day: day, month: _month)) : null))),
        if (_was != null) ...[const SizedBox(width: 10), Expanded(child: Big('Remove', quiet: true, onTap: busy ? null : () => _save(null)))],
      ]),
    ]);
  }
}

// ---------- email ----------
/// Email lagana ya badalna. Password dobara, phir naye pate par aaya hua code.
class EmailPage extends StatefulWidget {
  const EmailPage({super.key});
  @override
  State<EmailPage> createState() => _EmailPageState();
}

class _EmailPageState extends State<EmailPage> {
  late final _s = Home.of(context), _had = _s.email;
  final _mail = TextEditingController(), _pass = TextEditingController(), _at = FocusNode();
  String? _wrong, _ticket;
  Future<String> Function()? _again;
  var _busy = false;
  @override
  void dispose() { _mail.dispose(); _pass.dispose(); _at.dispose(); super.dispose(); }
  Future<void> _send() async {
    if (_busy) return;
    final to = _mail.text.trim().toLowerCase();
    if (!RegExp(r'^\S+@\S+\.\S+$').hasMatch(to)) { setState(() => _wrong = '${const Failure('bad_email')}'); return; }
    setState(() { _busy = true; _wrong = null; });
    try { final r = await _s.emailCode(to, _pass.text); if (mounted) setState(() { _ticket = r.ticket; _again = r.again; }); } catch (e) { if (mounted) _wrong = errorText(e); }
    if (mounted) setState(() => _busy = false);
  }
  @override
  Widget build(BuildContext context) {
    if (_ticket != null) {
      return CodeStep(email: _mail.text.trim().toLowerCase(), onBack: () => setState(() => _ticket = null), onAgain: () async => _ticket = await _again!(), onCode: (code) async {
        await _s.emailSet(_ticket!, code);
        if (!context.mounted) return;
        Navigator.pop(context);
        say(context, _had != null ? 'Email changed.' : 'Email added. You can now set a new password if you forget yours.');
      });
    }
    return Leaf(title: _had != null ? 'Change email' : 'Add your email', foot: Big('Send code', busy: _busy, onTap: _send), children: [
      Text(_had != null ? 'Now it is $_had. We tell that address about the change.' : 'If you forget your password, we send a code to it. Your contacts do not see it. Admins see only a hint, like n•••d@gmail.com, and only the owner of this server can open the whole address.', style: type(context, 16.5, colour: Palette.of(context).soft)),
      const SizedBox(height: 16),
      Field(label: _had != null ? 'New email' : 'Email', controller: _mail, max: 254, keyboard: TextInputType.emailAddress, autofill: const [AutofillHints.email], onDone: _at.requestFocus), const SizedBox(height: 12),
      Field(label: 'Your password', controller: _pass, focus: _at, secret: true, wrong: _wrong, autofill: const [AutofillHints.password], action: TextInputAction.done, onDone: _send),
    ]);
  }
}

class DeletePage extends StatefulWidget {
  const DeletePage({super.key});
  @override
  State<DeletePage> createState() => _DeletePageState();
}

class _DeletePageState extends State<DeletePage> {
  final _pass = TextEditingController();
  String? _wrong;
  var _busy = false;
  @override
  void dispose() { _pass.dispose(); super.dispose(); }
  Future<void> _go() async {
    if (_busy) return;
    setState(() { _busy = true; _wrong = null; });
    try { await Home.of(context).deleteAccount(_pass.text); } catch (e) { if (mounted) setState(() { _busy = false; _wrong = errorText(e); }); }
  }
  @override
  Widget build(BuildContext context) => Leaf(title: 'Delete my account', foot: Big('Delete account', busy: _busy, onTap: _go), children: [
        Text('Your account, your messages and your files are removed from the server for good. A group you own passes to one of its admins, or to its oldest member. This cannot be undone.', style: type(context, 17, colour: Palette.of(context).soft)),
        const SizedBox(height: 18),
        Field(label: 'Password', controller: _pass, secret: true, wrong: _wrong, autofill: const [AutofillHints.password], action: TextInputAction.done, onDone: _go),
      ]);
}
