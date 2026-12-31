// Tamam emoji, talash ke sath. Likhne ke khane aur reactions, dono mein yehi. (web: EmojiPicker.tsx)
import 'dart:convert';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../main.dart';
import 'emoji.g.dart';
import 'ico.dart';
import 'theme.dart';
import 'buzz.dart';

typedef EmojiGroup = ({String title, String sign, List<(String, String)> list});
final List<EmojiGroup> emojiGroups = [for (final (title, sign, lines) in emojiData) (title: title, sign: sign, list: [for (final l in lines.split('\n')) if (l.indexOf(' ') case final at when at > 0) (l.substring(0, at), l.substring(at + 1))])];

// Jo log sach mein bhejte hain: lafz mile to sab se pehle yeh.
const _common = ['❤️', '😂', '👍', '😭', '🙏', '😍', '🥰', '😊', '🎉', '🔥', '😘', '😁', '💕', '😅', '👏', '😢', '🤔', '😎', '💔', '✨', '🌹', '🎂', '👌', '😡', '😴', '🤲', '☕', '🍵', '✅', '👋', '💯', '😮', '🤣', '🥳', '💪', '🎁', '⚽', '🏏', '🌙', '⭐'];

/// Har likha hua lafz emoji ke kisi lafz ka shuru ho. Jo naam se hi shuru hota hai woh pehle (mashhoor sab se pehle).
List<String> findEmoji(String text, [int limit = 120]) {
  final asked = text.toLowerCase().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
  if (asked.isEmpty) return const [];
  final found = <(int, int, String)>[];
  for (final g in emojiGroups) {
    for (final (e, all) in g.list) {
      final words = all.split(' '), first = asked.first;
      if (!asked.every((a) => words.any((w) => w.startsWith(a)))) continue;
      final whole = words.contains(first), at = _common.indexOf(e);
      found.add((whole && at >= 0 ? at - _common.length : words.first == first ? 0 : whole ? 1 : words.first.startsWith(first) ? 2 : 3, found.length, e));
    }
  }
  found.sort((a, b) { final by = a.$1.compareTo(b.$1); return by != 0 ? by : a.$2.compareTo(b.$2); });
  return [for (final f in found.take(limit)) f.$3];
}

class EmojiBox extends StatefulWidget {
  const EmojiBox({super.key, required this.onPick, this.onSeek});
  final ValueChanged<bool>? onSeek; // talash ka khana khula: keyboard aa raha hai
  final ValueChanged<String> onPick;
  @override
  State<EmojiBox> createState() => _EmojiBoxState();
}

class _EmojiBoxState extends State<EmojiBox> {
  static List<String>? _recent; // khula ho to jagah na badle
  final _word = TextEditingController(), _at = FocusNode(), _scroll = ScrollController(), _here = ValueNotifier(0);
  var _shown = const <String>[];
  static const _cell = 42.0, _head = 30.0;
  @override
  void initState() {
    super.initState();
    _shown = _recent ?? const [];
    _word.addListener(() => setState(() {}));
    _at.addListener(() => widget.onSeek?.call(_at.hasFocus));
    if (_recent == null) {
      Home.of(context).vault.read('emoji').then((v) {
        try { _recent = [...(jsonDecode(v ?? '[]') as List).whereType<String>()]; } catch (_) { _recent = []; }
        if (mounted) setState(() => _shown = _recent!);
      }, onError: (_) {});
    }
  }
  @override
  void dispose() { _word.dispose(); _at.dispose(); _scroll.dispose(); _here.dispose(); super.dispose(); }
  void _pick(String e) {
    Buzz.selectionClick();
    _recent = [e, ...(_recent ?? const <String>[]).where((x) => x != e)].take(24).toList();
    Home.of(context).vault.write('emoji', jsonEncode(_recent));
    widget.onPick(e);
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), word = _word.text.trim();
    final groups = word.isNotEmpty ? [(title: 'Results', sign: '', list: findEmoji(word))]
        : [if (_shown.isNotEmpty) (title: 'Recent', sign: '🕘', list: _shown), for (final g in emojiGroups) (title: g.title, sign: g.sign, list: [for (final (e, _) in g.list) e])];
    Widget cell(String e, double size) => Center(child: Text(e, textScaler: TextScaler.noScaling, style: TextStyle(fontSize: size, height: 1.15)));
    return Column(children: [
      Container(height: 40, margin: const EdgeInsets.fromLTRB(12, 0, 12, 4), padding: const EdgeInsets.symmetric(horizontal: 12), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(14)), child: Row(children: [
        Ico('search', size: 18, colour: p.soft), const SizedBox(width: 9),
        Expanded(child: TextField(controller: _word, focusNode: _at, style: type(context, 16.5), decoration: InputDecoration.collapsed(hintText: 'Search emoji', hintStyle: type(context, 16.5, colour: p.soft)))),
      ])),
      Expanded(child: LayoutBuilder(builder: (context, box) {
        final cols = max(1, (box.maxWidth - 16) ~/ _cell), tops = <double>[];
        var y = 0.0;
        for (final g in groups) { tops.add(y); y += _head + (g.list.length / cols).ceil() * _cell; }
        return Column(children: [
          if (word.isEmpty) Container(height: 36, margin: const EdgeInsets.symmetric(horizontal: 8), decoration: BoxDecoration(border: Border(bottom: BorderSide(color: p.line))), child: ValueListenableBuilder(valueListenable: _here, builder: (context, here, _) => Row(children: [
            for (final (n, g) in groups.indexed) Expanded(child: Semantics(button: true, selected: n == here, label: g.title, excludeSemantics: true, child: GestureDetector(
              behavior: HitTestBehavior.opaque, onTap: () { _scroll.jumpTo(min(tops[n], _scroll.position.maxScrollExtent)); _here.value = n; },
              child: Container(decoration: BoxDecoration(border: Border(bottom: BorderSide(color: n == here ? p.lamp : Colors.transparent, width: 3))), child: Opacity(opacity: n == here ? 1 : .5, child: cell(g.sign, 17))),
            ))),
          ]))),
          Expanded(child: NotificationListener<ScrollUpdateNotification>(
            onNotification: (n) { _here.value = max(0, tops.lastIndexWhere((t) => t <= n.metrics.pixels + _cell)); return false; },
            child: groups.first.list.isEmpty ? Padding(padding: const EdgeInsets.all(18), child: Text('No emoji found. Try another word, for example "happy".', style: type(context, 16, colour: p.soft)))
                : CustomScrollView(controller: _scroll, slivers: [
                    for (final g in groups) ...[
                      SliverToBoxAdapter(child: Container(height: _head, padding: const EdgeInsets.fromLTRB(14, 9, 8, 0), child: Text(g.title, textScaler: TextScaler.noScaling, style: type(context, 14, weight: FontWeight.w600, colour: p.soft)))),
                      SliverPadding(padding: const EdgeInsets.symmetric(horizontal: 8), sliver: SliverGrid(
                        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: cols, mainAxisExtent: _cell),
                        delegate: SliverChildBuilderDelegate((context, i) => Semantics(button: true, child: InkResponse(radius: 24, onTap: () => _pick(g.list[i]), child: cell(g.list[i], 26))), childCount: g.list.length),
                      )),
                    ],
                    const SliverToBoxAdapter(child: SizedBox(height: 10)),
                  ]),
          )),
        ]);
      })),
    ]);
  }
}
