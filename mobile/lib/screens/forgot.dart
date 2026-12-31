// Password bhool gaya: username ya email, code, phir naya password. Chabi is phone par ho to purane messages bhi wapas.
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import 'door.dart';
import 'signup.dart' show CodeStep;

enum _Step { who, code, lost, fresh }

class Forgot extends StatefulWidget {
  const Forgot({super.key, this.start = ''});
  final String start;
  @override
  State<Forgot> createState() => _ForgotState();
}

class _ForgotState extends State<Forgot> {
  late final _who = TextEditingController(text: widget.start), _pass = TextEditingController(), _at = FocusNode();
  var _step = _Step.who, _busy = false, _turn = 0, _ticket = '', _peek = false;
  ({String ticket, String username, String publicKey, String? secret})? _proof;
  String? _wrong;
  @override
  void initState() { super.initState(); _who.addListener(_again); _at.addListener(_again); }
  void _again() => setState(() {});
  @override
  void dispose() { _who.dispose(); _pass.dispose(); _at.dispose(); super.dispose(); }

  Future<void> _ask() async => _ticket = await Home.of(context).forgot(_who.text);
  Future<void> _do(Future<void> Function() work) async {
    if (_busy) return;
    setState(() { _busy = true; _wrong = null; });
    try { await work(); } catch (e) { if (mounted) { _wrong = errorText(e); _turn++; } }
    if (mounted) setState(() => _busy = false);
  }
  Future<void> _code(String code) async {
    final proof = await Home.of(context).forgotCode(_ticket, code);
    if (mounted) setState(() { _proof = proof; _step = proof.secret == null ? _Step.lost : _Step.fresh; });
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    Widget line(String text) => Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(text, style: type(context, 17, height: 1.35)));
    switch (_step) {
      case _Step.who:
        return Door(title: 'Forgot your password?', look: _at.hasFocus ? Door.gaze(_who) : Offset.zero, sub: Text('We send a code to the email address of your account.', style: type(context, 17, colour: p.soft)), children: [
          Shake(turn: _turn, child: Field(label: 'Username or email', controller: _who, focus: _at, wrong: _wrong, max: 254, keyboard: TextInputType.emailAddress, action: TextInputAction.done, onDone: () => _do(() async { await _ask(); _step = _Step.code; }))),
          const SizedBox(height: 16),
          Big('Send code', busy: _busy, onTap: () => _do(() async { await _ask(); _step = _Step.code; })),
          const SizedBox(height: 18),
          Text('No email on your account yet? Then nobody can reset the password, because it is also the key to your messages.', style: type(context, 15.5, colour: p.soft)),
        ]);
      case _Step.code:
        return CodeStep(email: 'the email address of ${_who.text.trim()}, if there is one', onCode: _code, onAgain: _ask, onBack: () => setState(() => _step = _Step.who));
      case _Step.lost:
        return Door(title: 'Your old messages cannot be opened here', children: [
          line('The key to them is on the devices you used before, not on this phone. Nothing has changed yet.'),
          line('Still logged in somewhere else? Stop here. Open Enclave there, go to Security, then Change password, and say that you forgot it. You keep everything.'),
          line('If you go on: your account and contacts stay, but you start with empty chats, and in your groups an admin has to let you in again.'),
          const SizedBox(height: 10),
          Big('Stop, keep my messages', onTap: () => Navigator.pop(context)), const SizedBox(height: 10),
          Big('Go on without old messages', quiet: true, onTap: () => setState(() => _step = _Step.fresh)),
        ]);
      case _Step.fresh:
        void go() { final s = Home.of(context), nav = Navigator.of(context); _do(() async { await s.resetPassword(_proof!, _pass.text); TextInput.finishAutofillContext(); if (mounted) nav.popUntil((r) => r.isFirst); }); }
        return Door(title: 'New password', shut: !_peek && !_busy, sub: Text(_proof!.secret != null ? 'Your old messages stay.' : 'You start with empty chats. Your contacts stay.', style: type(context, 17, colour: p.soft)), children: [
          Shake(turn: _turn, child: Field(label: 'New password for ${_proof!.username}', controller: _pass, secret: true, wrong: _wrong, hint: 'At least 10 characters', action: TextInputAction.done, autofill: const [AutofillHints.newPassword], onDone: go, onPeek: (v) => setState(() => _peek = v))),
          const SizedBox(height: 16),
          Big('Save and log in', busy: _busy, onTap: go),
        ]);
    }
  }
}
