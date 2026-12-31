// "Share to": doosri app se aayi cheez kis chat mein jaye. (web: Pass.tsx)
import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/format.dart';
import '../state/share.dart';
import '../state/store.dart';
import 'send.dart';

class SharePage extends StatefulWidget {
  const SharePage({super.key});
  @override
  State<SharePage> createState() => _SharePageState();
}

class _SharePageState extends State<SharePage> {
  late final Store _s = Home.of(context);
  final _word = TextEditingController();
  Chat? _to; // chun li, files ki nakal abhi ban rahi hai
  var _gone = false;
  late final int? _n;
  bool get _mine => _s.sharing.now?.n == _n; // is dauran nayi share aa jaye to yeh safha purana hai
  @override
  void initState() { super.initState(); _n = _s.sharing.now?.n; _word.addListener(() => setState(() {})); _s.sharing.addListener(_told); WidgetsBinding.instance.addPostFrameCallback((_) => _told()); }
  @override
  void dispose() { _s.sharing.removeListener(_told); _word.dispose(); if (!_gone && _mine) scheduleMicrotask(() { if (_mine) _s.sharing.drop(); }); super.dispose(); }

  void _told() {
    if (!mounted || _gone) return;
    final x = _s.sharing.now;
    if (x != null && !_mine) { _gone = true; return; }
    if (x == null) { _gone = true; return Navigator.pop(context); }
    if (!x.busy && x.many > 0 && x.files.isEmpty) {
      say(context, x.wrong == 'big' ? 'This is too big, or your phone has no space left.' : 'The other app did not allow Enclave to read ${x.many == 1 ? 'this file' : 'these files'}.');
      _gone = true;
      _s.sharing.drop();
      return Navigator.pop(context);
    }
    setState(() {});
    if (_to case final c?) _go(c);
  }

  Future<void> _go(Chat c) async {
    final x = _s.sharing.now;
    if (x == null || _gone) return;
    if (x.busy) return setState(() => _to = c);
    _gone = true;
    _s.sharing.done();
    final nav = Navigator.of(context)..pop();
    if (x.wrong != null) say(nav.context, x.wrong == 'many' ? 'Only the first $mostShared files were taken.' : 'Some files could not be read.');
    await giveShared(nav, c, x.files, x.text);
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), x = _s.sharing.now, word = _word.text.trim().toLowerCase();
    return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: Scaffold(body: ListenableBuilder(listenable: _s, builder: (context, _) {
      final all = [for (final c in _s.listed(word)) if (_s.cannotWrite(c) == null) c], own = _s.chats[Store.directId(_s.username, _s.username)];
      if (word.isEmpty && own != null && !all.contains(own)) all.add(own); // apne liye rakhna
      return Column(children: [
        const PageHead('Share to'),
        if (x != null) Padding(padding: const EdgeInsets.fromLTRB(14, 2, 14, 0), child: _What(x)),
        Container(height: 46, margin: const EdgeInsets.fromLTRB(14, 10, 14, 6), padding: const EdgeInsets.only(left: 16, right: 4), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(23)), child: Row(children: [
          Ico('search', size: 20, colour: p.soft), const SizedBox(width: 11),
          Expanded(child: TextField(controller: _word, style: type(context, 17), textInputAction: TextInputAction.search, decoration: InputDecoration.collapsed(hintText: 'Find a chat', hintStyle: type(context, 17, colour: p.soft)))),
          if (_word.text.isNotEmpty) Press(label: 'Clear', by: .85, onTap: _word.clear, child: SizedBox(width: 42, height: 42, child: Center(child: Ico('close', size: 18, colour: p.soft)))),
        ])),
        Expanded(child: all.isEmpty
            ? Padding(padding: const EdgeInsets.all(28), child: Text(word.isEmpty ? 'You have no chats to share to yet.' : 'No chat with that name.', textAlign: TextAlign.center, style: type(context, 16.5, colour: p.soft)))
            : ListView.builder(keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, padding: EdgeInsets.fromLTRB(14, 4, 14, MediaQuery.paddingOf(context).bottom + 24), itemCount: all.length, itemBuilder: (context, n) {
                final c = all[n];
                return Material(type: MaterialType.transparency, child: InkWell(borderRadius: BorderRadius.circular(22), onTap: _to != null ? null : () => _go(c), child: Padding(padding: const EdgeInsets.fromLTRB(10, 7, 14, 7), child: Row(children: [
                  Face.chat(_s, c, size: 48), const SizedBox(width: 13),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(_s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17.5, weight: FontWeight.w700, height: 1.25)),
                    Text(c.isGroup ? '${c.members.length} people' : _s.isOwn(c) ? 'Only you see this' : '@${_s.peerOf(c)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15, height: 1.25, colour: p.soft)),
                  ])),
                  if (_to == c) Dots(colour: p.soft, size: 6),
                ]))));
              })),
      ]);
    })));
  }
}

/// Kya aaya hai: photo ki jhalak ya nishan, ginti, aur likhai ya size.
class _What extends StatelessWidget {
  const _What(this.x);
  final Shared x;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), files = x.files, photos = files.where(looksPhoto).length, films = files.where((f) => f.type.startsWith('video/')).length, n = files.length;
    String many(int n, String one) => n == 1 ? one : '$n ${one.toLowerCase()}s';
    final title = x.busy ? 'Getting ready' : n == 0 ? (RegExp(r'^https?://\S+$').hasMatch(x.text) ? 'Link' : 'Text') : photos == n ? many(n, 'Photo') : films == n ? many(n, 'Video') : n == 1 ? files.first.name : '$n files';
    final under = x.text.isNotEmpty ? x.text : x.busy ? '${x.many} ${x.many == 1 ? 'file' : 'files'}' : sizeText(files.fold(0, (sum, f) => sum + f.size)), first = files.where(looksPhoto).firstOrNull;
    return Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)), child: Row(children: [
      if (first != null) ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.file(File(first.path), width: 56, height: 56, cacheWidth: 170, fit: BoxFit.cover, errorBuilder: (_, _, _) => const Toned('photo', 300, size: 52)))
      else Toned(films > 0 ? 'video' : n > 0 || x.busy ? 'file' : title == 'Link' ? 'link' : 'text', films > 0 ? 25 : 255, size: 52),
      const SizedBox(width: 13),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17.5, weight: FontWeight.w700, height: 1.25)),
        Text(under, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 15, height: 1.3, colour: p.soft)),
      ])),
      if (x.busy) Padding(padding: const EdgeInsets.symmetric(horizontal: 8), child: Dots(colour: p.soft, size: 6)),
    ]));
  }
}
