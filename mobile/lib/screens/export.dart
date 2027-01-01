// Chat ko aam likhai wali file mein rakhna: pehle samjhana, phir saare safhe, phir phone ke Downloads mein. (web: actions.ts exportChat)
import 'dart:convert';

import 'package:material_ui/material_ui.dart';

import '../look/parts.dart';
import '../look/sheets.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/export.dart';
import '../state/models.dart';
import '../state/store.dart';
import 'info.dart' show sure;
import 'photo.dart' show keepOnPhone;

Future<void> exportChat(BuildContext context, Chat c) async {
  if (!await sure(context, 'Export this chat?', 'This saves the whole chat as a plain text file that is not encrypted. Anyone who gets the file can read it.', 'Export') || !context.mounted) return;
  final said = await menuSheet<String>(context, (_) => _Going(c));
  if (said != null && context.mounted) say(context, said);
}

class _Going extends StatefulWidget {
  const _Going(this.c);
  final Chat c;
  @override
  State<_Going> createState() => _GoingState();
}

class _GoingState extends State<_Going> {
  late final Store _s = Home.of(context);
  var _count = 0, _off = false;
  @override
  void initState() { super.initState(); WidgetsBinding.instance.addPostFrameCallback((_) => _go()); }
  @override
  void dispose() { _off = true; super.dispose(); }
  Future<void> _go() async {
    final c = widget.c;
    var said = 'Saved in Downloads, folder Enclave';
    try {
      _count = c.items.length;
      if (!await loadWhole(_s, c, moved: (n) { if (mounted) setState(() => _count = n); }, stop: () => _off)) {
        said = 'Not all messages could be loaded, so nothing was saved. Check your internet and try again.';
      } else if (!_off) {
        final bytes = utf8.encode(exportText(_s, c));
        await keepOnPhone(_s, FileInfo(id: '', key: '', name: exportName(_s, c), type: 'text/plain', size: bytes.length), () async => bytes);
      }
    } catch (e) { said = errorText(e); }
    if (mounted && !_off) Navigator.pop(context, said);
  }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(padding: const EdgeInsets.fromLTRB(10, 0, 10, 6), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('Saving the chat', textAlign: TextAlign.center, style: type(context, 23, weight: FontWeight.w700)),
      Text('$_count ${_count == 1 ? 'message' : 'messages'} so far', textAlign: TextAlign.center, style: type(context, 16.5, colour: p.soft)),
      Padding(padding: const EdgeInsets.symmetric(vertical: 20), child: Center(child: Dots(colour: p.soft))),
      Big('Cancel', quiet: true, onTap: () => Navigator.pop(context)),
    ]));
  }
}
