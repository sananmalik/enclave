// Chat ke andar talash. Server messages parh nahi sakta, is liye talash yahin hoti hai: purane safhe aate rehte hain aur milta jata hai.
import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../look/face.dart';
import '../look/ico.dart';
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/format.dart';
import '../state/models.dart';
import '../state/store.dart';

bool hasWord(Item i, String word) {
  final m = i.content;
  if (m == null || m.deleted) return false;
  return plain(m.text).toLowerCase().contains(word) || (m.kind == 'file' && (m.file?.name.toLowerCase().contains(word) ?? false)) || m.options.any((o) => o.toLowerCase().contains(word));
}

/// Nateeja: chuna hua message.
class SearchPage extends StatefulWidget {
  const SearchPage(this.c, {super.key});
  final Chat c;
  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  final _word = TextEditingController();
  Timer? _wait;
  var _found = const <Item>[], _looking = false, _stopped = false;
  int _turn = 0;
  @override
  void initState() { super.initState(); _word.addListener(_typed); }
  @override
  void dispose() { _turn++; _wait?.cancel(); _word.dispose(); super.dispose(); }

  String _was = '';
  void _typed() {
    final now = _word.text.trim().toLowerCase();
    if (now == _was) return;
    _was = now;
    _wait?.cancel();
    _wait = Timer(const Duration(milliseconds: 220), _look);
  }

  Future<void> _look() async {
    final turn = ++_turn, word = _was, s = Home.of(context), c = widget.c;
    void show() => setState(() => _found = word.isEmpty ? const [] : [for (final i in c.sorted) if (hasWord(i, word)) i]);
    setState(() { _stopped = false; _looking = word.isNotEmpty && c.more; });
    show();
    // Aik dafa mein zyada se zyada 20 safhe: phir banda khud kahe.
    for (var n = 0; n < 20 && word.isNotEmpty && c.more && _found.length < 40; n++) {
      final had = c.items.length;
      await s.load(c, older: true);
      if (!mounted || turn != _turn) return;
      show();
      if (c.items.length == had) break; // internet nahi
    }
    if (mounted && turn == _turn) setState(() { _looking = false; _stopped = word.isNotEmpty && c.more; });
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), word = _was;
    return Scaffold(body: SafeArea(child: Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(8, 8, 20, 6), child: Row(children: [
        IconButton(onPressed: () => Navigator.maybePop(context), tooltip: 'Back', icon: Ico('back', size: 25, colour: p.ink)),
        Expanded(child: Container(decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(22)), child: TextField(
          controller: _word, autofocus: true, textInputAction: TextInputAction.search, style: type(context, 18.5, weight: FontWeight.w600),
          decoration: InputDecoration(hintText: 'Search in this chat', hintStyle: type(context, 18, colour: p.soft), border: InputBorder.none, isDense: true, contentPadding: const EdgeInsets.fromLTRB(20, 15, 16, 12)),
        ))),
      ])),
      Expanded(child: ListView(keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, padding: const EdgeInsets.fromLTRB(12, 4, 12, 24), children: [
        for (final i in _found) InkWell(borderRadius: BorderRadius.circular(20), onTap: () => Navigator.pop(context, i), child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Face.person(s, i.from, size: 42), const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [Expanded(child: Text(s.nameOf(i.from), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w700))), Text(shortWhen(i.ts), style: type(context, 14.5, colour: p.soft))]),
            Lit(s.previewIn(widget.c, i), word),
          ])),
        ]))),
        if (_looking) Padding(padding: const EdgeInsets.all(20), child: Center(child: Dots(colour: p.soft)))
        else if (_stopped) Padding(padding: const EdgeInsets.fromLTRB(12, 12, 12, 0), child: Big('Look further back', quiet: true, onTap: _look))
        else if (word.isNotEmpty && _found.isEmpty) Padding(padding: const EdgeInsets.all(28), child: Text('Nothing found.', textAlign: TextAlign.center, style: type(context, 17.5, colour: p.soft))),
      ])),
    ])));
  }
}

/// Mila hua lafz mota.
class Lit extends StatelessWidget {
  const Lit(this.text, this.word, {super.key});
  final String text, word;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), low = text.toLowerCase();
    // Chhota karne se lambai badal jaye (kuch zubanon mein) to jagah ka andaza ghalat hota.
    final at = low.length == text.length ? low.indexOf(word) : -1, from = at > 40 ? at - 30 : 0;
    final base = type(context, 16.5, colour: p.soft);
    if (at < 0) return Text(text, maxLines: 2, overflow: TextOverflow.ellipsis, style: base);
    return Text.rich(TextSpan(style: base, children: [
      TextSpan(text: '${from > 0 ? '…' : ''}${text.substring(from, at)}'),
      TextSpan(text: text.substring(at, at + word.length), style: type(context, 16.5, weight: FontWeight.w800)),
      TextSpan(text: text.substring(at + word.length)),
    ]), maxLines: 2, overflow: TextOverflow.ellipsis);
  }
}
