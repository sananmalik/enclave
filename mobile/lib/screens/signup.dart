import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/face.dart';
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/format.dart';
import 'door.dart';

const _least = 10; // web wali hi hadd

class SignUp extends StatefulWidget {
  const SignUp({super.key});
  @override
  State<SignUp> createState() => _SignUpState();
}

class _SignUpState extends State<SignUp> {
  final _t = {for (final k in const ['name', 'who', 'email', 'pass', 'invite']) k: TextEditingController()};
  final _f = {for (final k in const ['name', 'who', 'email', 'pass', 'invite']) k: FocusNode()};
  ({bool needsInvite, bool mail})? _info;
  String? _wrongAt, _wrong, _ticket, _mailed;
  var _busy = false, _peek = false, _turn = 0;
  bool _coding = false;

  @override
  void initState() {
    super.initState();
    for (final l in [..._t.values, ..._f.values]) { l.addListener(() { if (mounted) setState(() {}); }); }
    WidgetsBinding.instance.addPostFrameCallback((_) => _ask());
  }
  @override
  void dispose() { for (final d in [..._t.values, ..._f.values]) { d.dispose(); } super.dispose(); }

  Future<void> _ask() async {
    try { final i = await Home.of(context).info(); if (mounted) setState(() => _info = i); } catch (e) { if (mounted) _no('name', errorText(e)); }
  }
  String _v(String k) => _t[k]!.text.trim();
  void _no(String at, String why) { setState(() { _wrongAt = at; _wrong = why; _busy = false; _turn++; }); _f[at]!.requestFocus(); }

  Future<void> _go() async {
    if (_busy) return;
    final info = _info;
    if (info == null) return unawaited(_ask());
    if (_v('name').isEmpty) return _no('name', 'Enter your name.');
    if (!isUsername(_v('who').toLowerCase())) return _no('who', '3 to 20 characters: a-z, 0-9 and _');
    if (info.mail && !RegExp(r'^\S+@\S+\.\S+$').hasMatch(_v('email'))) return _no('email', 'This does not look like an email address.');
    if (_t['pass']!.text.length < _least) return _no('pass', 'Use a password of at least $_least characters.');
    if (info.needsInvite && _v('invite').isEmpty) return _no('invite', 'An invite is needed to join this server.');
    setState(() { _busy = true; _wrongAt = _wrong = null; });
    try {
      if (!info.mail) { await _join(null); return; }
      if (_mailed != _v('email')) await _send();
      if (mounted) setState(() { _coding = true; _busy = false; });
    } catch (e) {
      if (!mounted) return;
      final at = const {'bad_name': 'name', 'bad_username': 'who', 'username_taken': 'who', 'bad_invite': 'invite', 'bad_email': 'email', 'mail_failed': 'email'}[e is Failure ? e.code : ''];
      _no(at ?? 'pass', errorText(e));
    }
  }

  Future<void> _send() async {
    _ticket = await Home.of(context).signUpCode(who: _v('who').toLowerCase(), email: _v('email').toLowerCase(), invite: codeFrom(_v('invite')));
    _mailed = _v('email');
  }
  Future<void> _join(String? code) => Home.of(context).signUp(who: _v('who').toLowerCase(), fullName: _v('name'), password: _t['pass']!.text, invite: codeFrom(_v('invite')), ticket: _ticket, code: code);

  @override
  Widget build(BuildContext context) {
    if (_coding) return CodeStep(email: _v('email'), onCode: _join, onAgain: _send, onBack: () => setState(() => _coding = false));
    final who = _v('who').toLowerCase(), good = isUsername(who);
    String? wrong(String k) => _wrongAt == k ? _wrong : null;
    final at = _f.entries.where((e) => e.value.hasFocus).firstOrNull?.key;
    Widget field(String k, String label, {String? next, String? hint, Widget? side, bool secret = false, bool name = false, TextInputType? keyboard, List<String>? fill, int? max}) => Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Field(label: label, controller: _t[k]!, focus: _f[k], wrong: wrong(k), hint: hint, side: side, secret: secret, name: name, keyboard: keyboard, autofill: fill, max: max, onPeek: secret ? (v) => setState(() => _peek = v) : null,
          action: next == null ? TextInputAction.done : TextInputAction.next, onDone: next == null ? _go : () => _f[next]!.requestFocus()),
    );
    final mail = _info?.mail ?? false, invite = _info?.needsInvite ?? false;
    return Door(
      title: 'Create account',
      look: at == null ? Offset.zero : Door.gaze(_t[at]!),
      shut: at == 'pass' && !_peek && !_busy,
      children: [
        Shake(turn: _turn, child: Column(children: [
          field('name', 'Your name', next: 'who', name: true, max: 40, fill: const [AutofillHints.name]),
          field('who', 'Username', next: mail ? 'email' : 'pass', max: 20, fill: const [AutofillHints.newUsername], hint: good ? 'Friends add you as $who' : '3 to 20 characters: a-z, 0-9 and _',
              side: who.isEmpty ? null : Alive(who, size: 38, shut: !good)),
          if (mail) field('email', 'Email', next: 'pass', keyboard: TextInputType.emailAddress, max: 254, fill: const [AutofillHints.email], hint: 'Only for codes. Others do not see it'),
          field('pass', 'Password', next: invite ? 'invite' : null, secret: true, fill: const [AutofillHints.newPassword]),
          if (invite) field('invite', 'Invite link or code', hint: 'Ask the person who runs this server for one'),
        ])),
        const SizedBox(height: 4),
        Big(mail ? 'Continue' : 'Create account', busy: _busy, onTap: _go),
      ],
    );
  }
}

/// Email par aaya hua 6 hindson ka code. Dikhte chhe khane hain, asal mein aik hi khana: paste aur phone ka khud bharna waise hi chalta hai.
class CodeStep extends StatefulWidget {
  const CodeStep({super.key, required this.email, required this.onCode, required this.onAgain, required this.onBack});
  final String email;
  final Future<void> Function(String code) onCode;
  final Future<void> Function() onAgain;
  final VoidCallback onBack;
  @override
  State<CodeStep> createState() => _CodeStepState();
}

class _CodeStepState extends State<CodeStep> {
  final _code = TextEditingController(), _at = FocusNode();
  var _busy = false, _turn = 0, _left = 30;
  String? _wrong;
  late final Timer _tick;
  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) { if (_left > 0) setState(() => _left--); });
    _code.addListener(_typed);
  }
  @override
  void dispose() { _tick.cancel(); _code.dispose(); _at.dispose(); super.dispose(); }

  var _sent = '';
  void _typed() { setState(() => _wrong = null); if (_code.text.length == 6 && _code.text != _sent) unawaited(_check()); if (_code.text.length < 6) _sent = ''; }
  Future<void> _check() async {
    if (_busy) return;
    setState(() { _busy = true; _sent = _code.text; });
    try { await widget.onCode(_code.text); } catch (e) {
      if (!mounted) return;
      _code.clear();
      setState(() { _wrong = errorText(e); _turn++; _busy = false; });
      _at.requestFocus();
    }
  }
  Future<void> _again() async {
    try { await widget.onAgain(); if (mounted) setState(() { _left = 30; _wrong = null; }); } catch (e) { if (mounted) setState(() { _wrong = errorText(e); _left = e is Failure && e.wait > 0 ? (e.wait / 1000).ceil().clamp(0, 999) : 0; }); }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), text = _code.text;
    return PopScope(
      canPop: false, onPopInvokedWithResult: (did, _) { if (!did) widget.onBack(); },
      child: Door(
        title: 'Check your email', onBack: widget.onBack, look: Offset(-1 + text.length / 2.5, 1),
        sub: Text('We sent a 6-digit code to ${widget.email}', style: type(context, 17, colour: p.soft)),
        children: [
          Shake(turn: _turn, child: Stack(children: [
            ExcludeSemantics(child: Row(children: [for (var i = 0; i < 6; i++) Expanded(child: AnimatedContainer(
              duration: const Duration(milliseconds: 120), height: 62, margin: EdgeInsets.only(left: i == 0 ? 0 : 8), alignment: Alignment.center,
              decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(18), border: Border.all(width: 2.5, color: _wrong != null ? p.wrong : i == text.length.clamp(0, 5) && !_busy ? p.ink : p.field)),
              child: Text(i < text.length ? text[i] : '', style: type(context, 28, weight: FontWeight.w700, height: 1.2)),
            ))])),
            Positioned.fill(child: Opacity(opacity: 0, child: Semantics(label: '6-digit code', child: TextField(
              controller: _code, focusNode: _at, autofocus: true, readOnly: _busy, keyboardType: TextInputType.number, autofillHints: const [AutofillHints.oneTimeCode],
              inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
            )))),
          ])),
          const SizedBox(height: 10),
          Text(_wrong ?? (_busy ? 'Checking…' : 'It works for 10 minutes. Not there? Look in your spam folder too.'), style: type(context, 16, weight: _wrong != null ? FontWeight.w600 : FontWeight.w500, colour: _wrong != null ? p.wrong : p.soft)),
          const SizedBox(height: 18),
          Big(_left > 0 ? 'New code in $_left s' : 'Send a new code', quiet: true, onTap: _left > 0 || _busy ? null : _again),
        ],
      ),
    );
  }
}
