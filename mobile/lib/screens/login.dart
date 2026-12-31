import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import 'door.dart';
import 'forgot.dart';

class LogIn extends StatefulWidget {
  const LogIn({super.key, this.username = ''});
  final String username;
  @override
  State<LogIn> createState() => _LogInState();
}

class _LogInState extends State<LogIn> {
  late final _who = TextEditingController(text: widget.username), _pass = TextEditingController();
  final _whoAt = FocusNode(), _passAt = FocusNode();
  var _busy = false, _peek = false, _turn = 0;
  String? _wrongWho, _wrongPass;

  @override
  void initState() {
    super.initState();
    for (final l in [_who, _whoAt, _passAt]) { l.addListener(() { if (mounted) setState(() {}); }); }
  }
  @override
  void dispose() { for (final d in [_who, _pass, _whoAt, _passAt]) { d.dispose(); } super.dispose(); }

  void _no({String? who, String? pass}) => setState(() { _wrongWho = who; _wrongPass = pass; _busy = false; _turn++; (who != null ? _whoAt : _passAt).requestFocus(); });

  Future<void> _go() async {
    if (_busy) return;
    if (_who.text.trim().isEmpty) return _no(who: 'Enter your username.');
    if (_pass.text.isEmpty) return _no(pass: 'Enter your password.');
    setState(() { _busy = true; _wrongWho = _wrongPass = null; });
    try {
      await Home.of(context).logIn(_who.text, _pass.text);
      TextInput.finishAutofillContext();
    } catch (e) {
      if (mounted) _no(pass: errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Door(
      title: 'Log in',
      look: _whoAt.hasFocus ? Door.gaze(_who) : Offset.zero,
      shut: _passAt.hasFocus && !_peek && !_busy,
      children: [
        Shake(turn: _turn, child: Column(children: [
          Field(label: 'Username', controller: _who, focus: _whoAt, wrong: _wrongWho, max: 20, autofill: const [AutofillHints.username], onDone: _passAt.requestFocus),
          const SizedBox(height: 12),
          Field(label: 'Password', controller: _pass, focus: _passAt, secret: true, wrong: _wrongPass, action: TextInputAction.done, autofill: const [AutofillHints.password], onDone: _go, onPeek: (v) => setState(() => _peek = v)),
        ])),
        const SizedBox(height: 16),
        Big('Log in', busy: _busy, onTap: _go),
        const SizedBox(height: 8),
        Center(child: TextButton(onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => Forgot(start: _who.text.trim()))), child: Text('Forgot your password?', style: type(context, 16.5, weight: FontWeight.w600, colour: p.soft)))),
      ],
    );
  }
}
