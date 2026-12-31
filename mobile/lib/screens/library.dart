// Aik chat ki saari photos, files, voice notes aur links. Dekhna, kholna, chunna, phone mein rakhna aur mitana. (web: Library.tsx)
import 'dart:async';
import 'dart:collection';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/sheets.dart';
import '../look/theme.dart';
import '../look/words.dart' show openLink;
import '../main.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/library.dart';
import '../state/links.dart';
import '../state/models.dart';
import '../state/store.dart';
import 'photo.dart';
import 'voice.dart';

/// Jawab: woh message jo chat mein dekhna hai.
Future<Item?> openLibrary(BuildContext context, Chat c) => Navigator.of(context).push(MaterialPageRoute<Item>(builder: (_) => LibraryPage(c)));

const _none = {
  Part.media: ('photo', 300, 'No photos or videos', 'Photos and videos from this chat appear here.'),
  Part.files: ('file', 255, 'No files', 'Documents and other files from this chat appear here.'),
  Part.voice: ('mic', 185, 'No voice notes', 'Voice notes from this chat appear here.'),
  Part.links: ('link', 155, 'No links', 'Links sent in this chat appear here.'),
};

class LibraryPage extends StatefulWidget {
  const LibraryPage(this.c, {super.key, this.part = Part.media});
  final Chat c;
  final Part part;
  @override
  State<LibraryPage> createState() => _LibraryPageState();
}

class _LibraryPageState extends State<LibraryPage> {
  late final Store _s = Home.of(context);
  late final _lib = Library(_s, widget.c);
  late final _pages = PageController(initialPage: widget.part.index);
  late var _part = widget.part;
  String? _doing; // "Saving 2 of 5"
  var _all = false;
  @override
  void dispose() { unawaited(_s.player.stop()); _lib.dispose(); _pages.dispose(); super.dispose(); }

  void _to(Part p) { if (calm(context)) { _pages.jumpToPage(p.index); } else { _pages.animateToPage(p.index, duration: const Duration(milliseconds: 280), curve: Curves.easeOutCubic); } }
  Future<void> _select() async {
    if (_lib.picked == null) return _lib.startChoosing();
    if (_all) return;
    setState(() => _all = true);
    final part = _part, ok = part == Part.links || await _lib.loadEvery();
    if (!mounted) return;
    setState(() => _all = false);
    if (!ok) return say(context, _lib.failed.isEmpty ? 'Try again.' : _lib.failed);
    if (_lib.picked != null && part == _part) _lib.chooseAll(part);
  }

  Future<void> _save(List<Filed> list) async {
    var done = 0;
    try {
      for (final f in list) {
        setState(() => _doing = 'Saving ${done + 1} of ${list.length}');
        await keepOnPhone(_s, f.item.content!.file!, () => _s.bytesOf(f.item));
        if (!mounted) return;
        done++;
      }
      say(context, done == 1 ? 'Saved to your phone' : '$done items saved to your phone');
      _lib.stopChoosing();
    } catch (e) { if (mounted) say(context, done == 0 ? errorText(e) : '$done of ${list.length} saved. ${errorText(e)}'); }
    if (mounted) setState(() => _doing = null);
  }

  Future<void> _delete(List<Filed> list) async {
    final links = _part == Part.links, own = _s.isOwn(widget.c), mine = list.where(_lib.isMine).length, here = links ? const <Filed>[] : _lib.keptHere(list);
    final size = list.fold(0, (n, f) => n + f.size), mineSize = list.where(_lib.isMine).fold(0, (n, f) => n + f.size), hereSize = here.fold(0, (n, f) => n + f.size);
    final how = await menuSheet<String>(context, (context) {
      final p = Palette.of(context);
      Widget way(String icon, String label, String note, String id, {bool loud = false}) => Material(type: MaterialType.transparency, borderRadius: BorderRadius.circular(18), clipBehavior: Clip.antiAlias, child: InkWell(onTap: () => Navigator.pop(context, id), child: Padding(padding: const EdgeInsets.fromLTRB(12, 11, 12, 10), child: Row(children: [
        Ico(icon, size: 23, colour: loud ? p.wrong : p.ink), const SizedBox(width: 15),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label, style: type(context, 18, weight: FontWeight.w600, height: 1.25, colour: loud ? p.wrong : p.ink)), Text(note, style: type(context, 15, height: 1.3, colour: p.soft))])),
      ]))));
      final frees = links ? '' : ' Frees ${sizeText(mineSize)} on the server.';
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 8), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Delete ${list.length} ${links ? 'message' : 'item'}${list.length == 1 ? '' : 's'}?', style: type(context, 22, weight: FontWeight.w700)),
          Text(links ? 'The whole message is deleted, not only the link.' : '${sizeText(size)} in total.${list.any((f) => f.item.content!.text.isNotEmpty) ? ' Text sent with them is deleted too.' : ''}', style: type(context, 16, colour: p.soft)),
        ])),
        if (mine > 0) way('bin', own ? 'Delete' : mine == list.length ? 'Delete for everyone' : 'Delete the $mine you sent, for everyone', own ? 'Gone from all your devices.$frees' : 'Gone for the whole chat.$frees', 'all', loud: true),
        if (!own) way('bin', 'Delete for me', links ? 'Others in the chat still see them.' : 'Others in the chat still see them, so the server keeps them.', 'me', loud: true),
        if (here.isNotEmpty) way('phone', 'Remove from this phone only', 'Stays in the chat. Frees ${sizeText(hereSize)} here.', 'here'),
      ]);
    });
    if (how == null || !mounted) return;
    if (how == 'here') { _lib..free(here)..stopChoosing(); return say(context, 'Removed from this phone. ${here.length == 1 ? 'It loads' : 'They load'} again when you open ${here.length == 1 ? 'it' : 'them'}.'); }
    final all = how == 'all', many = all ? mine : list.length;
    setState(() => _doing = many > 1 ? 'Deleting 0 of $many' : 'Deleting');
    try {
      final done = await _lib.remove(list, everyone: all, step: (n) { if (mounted && many > 1) setState(() => _doing = 'Deleting $n of $many'); });
      if (!mounted) return;
      final what = '$done ${links ? 'message' : 'item'}${done == 1 ? '' : 's'}';
      say(context, all && !own ? '$what deleted for everyone.' : '$what deleted.');
      _lib.stopChoosing();
    } catch (e) { if (mounted) say(context, errorText(e)); }
    if (mounted) setState(() => _doing = null);
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: ListenableBuilder(listenable: Listenable.merge([_lib, _s]), builder: (context, _) {
      final picked = _lib.picked, any = _lib.of(_part).isNotEmpty;
      return PopScope(canPop: picked == null, onPopInvokedWithResult: (did, _) { if (!did && _doing == null) _lib.stopChoosing(); }, child: Scaffold(body: Column(children: [
        PageHead(picked == null ? 'Photos and files' : 'Select', end: !any && picked == null ? null : _all ? Padding(padding: const EdgeInsets.only(right: 14), child: Dots(colour: p.soft, size: 6)) : Pill(picked == null ? 'Select' : 'Select all', high: 38, ground: p.box, onTap: _doing != null ? null : _select)),
        Padding(padding: const EdgeInsets.fromLTRB(14, 2, 14, 8), child: Seg<Part>(all: const [(Part.media, 'Media'), (Part.files, 'Files'), (Part.voice, 'Voice'), (Part.links, 'Links')], now: _part, onTap: _to)),
        Expanded(child: IgnorePointer(ignoring: _doing != null, child: PageView(
          controller: _pages, onPageChanged: (n) { _lib.stopChoosing(); unawaited(_s.player.stop()); setState(() => _part = Part.values[n]); },
          children: [for (final x in Part.values) _Shelf(_lib, x, key: PageStorageKey(x))],
        ))),
        if (picked != null) _bar(p, picked),
      ])));
    }));
  }

  Widget _bar(Palette p, Map<String, Filed> picked) {
    final list = picked.values.toList(), links = _part == Part.links, size = list.fold(0, (n, f) => n + f.size);
    Widget tool(String icon, String label, VoidCallback onTap, {bool loud = false}) => Opacity(opacity: list.isEmpty ? .35 : 1, child: Press(label: label, by: .86, onTap: list.isEmpty ? () {} : onTap, child: SizedBox(width: 50, height: 50, child: Center(child: Ico(icon, size: 24, colour: loud ? p.wrong : p.ink)))));
    return Container(
      padding: EdgeInsets.fromLTRB(6, 6, 8, MediaQuery.paddingOf(context).bottom + 6), decoration: BoxDecoration(color: p.sheet, borderRadius: const BorderRadius.vertical(top: Radius.circular(24)), boxShadow: p.lift),
      child: _doing != null
          ? SizedBox(height: 50, child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Semantics(liveRegion: true, child: Text(_doing!, style: type(context, 17, weight: FontWeight.w600))), const SizedBox(width: 12), Dots(colour: p.soft, size: 6)]))
          : Row(children: [
              Press(label: 'Cancel selection', by: .86, onTap: _lib.stopChoosing, child: SizedBox(width: 46, height: 50, child: Center(child: Ico('close', size: 21, colour: p.ink)))), const SizedBox(width: 4),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text(list.isEmpty ? 'Tap to select' : '${list.length} selected', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w700, height: 1.2)),
                if (list.isNotEmpty && !links) Text(sizeText(size), style: type(context, 14.5, colour: p.soft, height: 1.25)),
              ])),
              if (list.length == 1) tool('chats', 'Show in chat', () => Navigator.pop(context, list.first.item)),
              if (!links) tool('save', 'Save to phone', () => _save(list)),
              tool('bin', 'Delete', () => _delete(list), loud: true),
            ]),
    );
  }
}

/// Aik khana: upar jagah ka hisaab, phir cheezein, aur neeche pohanchte hi agli.
class _Shelf extends StatelessWidget {
  const _Shelf(this.lib, this.part, {super.key});
  final Library lib;
  final Part part;

  void _tap(BuildContext context, Filed f, List<Filed> all) {
    if (lib.picked != null) { Buzz.selectionClick(); return lib.toggle(f); }
    if (f.link case final link?) { openLink(context, link); return; }
    if (part == Part.media) { unawaited(showGallery(context, f.item, among: [for (final x in all) x.item], from: 'lib ')); return; }
    if (f.item.content!.kind == 'video') { unawaited(playFilm(context, f.item)); return; }
    unawaited(saveToPhone(context, lib.s, f.item.content!.file!, () => lib.s.bytesOf(f.item)));
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: lib, builder: (context, _) {
        final p = Palette.of(context), all = lib.of(part), more = lib.moreOf(part), failed = lib.failedOf(part), links = part == Part.links;
        if (all.isEmpty && !more && failed.isEmpty) { final (icon, tone, title, text) = _none[part]!; return Nothing(icon, tone, title, text); }
        final spans = lib.bySize && !links ? [('', all)] : inSpans(all);
        void hold(Filed f) { if (lib.picked != null) return; Buzz.mediumImpact(); lib.startChoosing(f); }
        return CustomScrollView(slivers: [
          if (!links) SliverPadding(padding: const EdgeInsets.fromLTRB(14, 2, 14, 0), sliver: SliverToBoxAdapter(child: _Usage(lib))),
          if (!links && (all.isNotEmpty || lib.bySize)) SliverPadding(padding: const EdgeInsets.fromLTRB(14, 12, 14, 0), sliver: SliverToBoxAdapter(child: Row(children: [
            for (final (size, label) in const [(false, 'Newest'), (true, 'Largest')]) Padding(padding: const EdgeInsets.only(right: 7), child: Press(label: label, chosen: lib.bySize == size, by: .94, onTap: () { Buzz.selectionClick(); lib.order(size); }, child: AnimatedContainer(
              duration: const Duration(milliseconds: 160), height: 36, alignment: Alignment.center, padding: const EdgeInsets.fromLTRB(15, 3, 15, 0), decoration: BoxDecoration(color: lib.bySize == size ? p.button : p.box, borderRadius: BorderRadius.circular(18)),
              child: Text(label, style: type(context, 15.5, weight: FontWeight.w600, colour: lib.bySize == size ? p.onButton : p.soft)),
            ))),
          ]))),
          for (final (name, some) in spans) ...[
            if (name.isNotEmpty) SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(28, 17, 14, 8), child: Semantics(header: true, child: Text(name, style: type(context, 15, weight: FontWeight.w600, colour: p.soft)))))
            else const SliverToBoxAdapter(child: SizedBox(height: 12)),
            if (part == Part.media) SliverPadding(padding: const EdgeInsets.symmetric(horizontal: 14), sliver: SliverGrid.builder(
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 150, mainAxisSpacing: 4, crossAxisSpacing: 4), itemCount: some.length,
              itemBuilder: (context, n) => _Tile(some[n], key: ValueKey(some[n].item.cid), size: lib.bySize, picked: lib.picked == null ? null : lib.isPicked(some[n]), onTap: () => _tap(context, some[n], all), onHold: () => hold(some[n])),
            )) else SliverPadding(padding: const EdgeInsets.symmetric(horizontal: 14), sliver: DecoratedSliver(decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)), sliver: SliverPadding(padding: const EdgeInsets.all(5), sliver: SliverList.builder(
              itemCount: some.length,
              itemBuilder: (context, n) => _Row(lib, some[n], part, key: ValueKey('${some[n].item.cid}${some[n].link ?? ''}'), onTap: () => _tap(context, some[n], all), onHold: () => hold(some[n])),
            )))),
          ],
          SliverList.builder(itemCount: 1, itemBuilder: (context, _) => _Tail(lib, part, bare: all.isEmpty)),
          SliverToBoxAdapter(child: SizedBox(height: MediaQuery.paddingOf(context).bottom + 24)),
        ]);
      });
}

/// Aakhri kinara: nazar ke qareeb aate hi agli cheezein mangwata hai.
class _Tail extends StatelessWidget {
  const _Tail(this.lib, this.part, {required this.bare});
  final Library lib;
  final Part part;
  final bool bare;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), failed = lib.failedOf(part);
    if (failed.isNotEmpty) return Padding(padding: const EdgeInsets.fromLTRB(28, 26, 28, 0), child: Column(children: [Text(failed, textAlign: TextAlign.center, style: type(context, 16, colour: p.soft)), const SizedBox(height: 10), Pill('Try again', ground: p.box, onTap: () => lib.again(part))]));
    if (!lib.moreOf(part)) return const SizedBox();
    if (part == Part.links && lib.tired) return Padding(padding: const EdgeInsets.only(top: 22), child: Center(child: Pill('Look in older messages', ground: p.box, onTap: lib.lookFurther)));
    if (!lib.busyOf(part)) WidgetsBinding.instance.addPostFrameCallback((_) { if (context.mounted) unawaited(lib.loadMore(part)); });
    if (!bare) return Padding(padding: const EdgeInsets.symmetric(vertical: 26), child: Center(child: Dots(colour: p.soft, size: 6)));
    return Padding(padding: const EdgeInsets.fromLTRB(14, 14, 14, 0), child: part == Part.media
        ? GridView.count(shrinkWrap: true, padding: EdgeInsets.zero, physics: const NeverScrollableScrollPhysics(), crossAxisCount: 3, mainAxisSpacing: 4, crossAxisSpacing: 4, children: [for (var n = 0; n < 9; n++) DecoratedBox(decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(12)))])
        : Container(padding: const EdgeInsets.all(5), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)), child: const Waiting(rows: 4)));
  }
}

/// Is chat ki files server par kitni jagah le rahi hain, aur us mein meri kitni.
class _Usage extends StatelessWidget {
  const _Usage(this.lib);
  final Library lib;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = lib.s, use = s.usage?.chats.where((u) => u.chat == lib.c.id).firstOrNull, own = s.isOwn(lib.c), tint = s.tintOf(lib.c);
    if (s.usage != null && use == null) return const SizedBox();
    final total = use?.bytes ?? 0, mine = use?.mine ?? 0, bar = Color.lerp(Palette.friends[tint], p.isDark ? Colors.white : p.ink, p.isDark ? .1 : .3)!;
    return Top(tint: tint, pad: const EdgeInsets.fromLTRB(18, 15, 18, 14), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
        Expanded(child: Text(use == null ? ' ' : sizeText(total), style: type(context, 21, weight: FontWeight.w700, height: 1.2))),
        Text(use == null ? ' ' : '${use.files} ${use.files == 1 ? 'file' : 'files'}', style: type(context, 16, weight: FontWeight.w600, colour: p.ink.withValues(alpha: .8))),
      ]),
      if (!own) ...[
        const SizedBox(height: 9),
        ClipRRect(borderRadius: BorderRadius.circular(6), child: SizedBox(height: 10, child: Stack(fit: StackFit.expand, children: [
          ColoredBox(color: p.ink.withValues(alpha: .13)),
          TweenAnimationBuilder(tween: Tween(end: total == 0 ? 0.0 : (mine / total).clamp(0.0, 1.0)), duration: Duration(milliseconds: calm(context) ? 0 : 500), curve: Curves.easeOutCubic, builder: (_, t, _) => Align(alignment: Alignment.centerLeft, child: FractionallySizedBox(widthFactor: t, heightFactor: 1, child: DecoratedBox(decoration: BoxDecoration(color: bar, borderRadius: BorderRadius.circular(6)))))),
        ]))),
        const SizedBox(height: 8),
        Wrap(alignment: WrapAlignment.spaceBetween, spacing: 12, children: [
          for (final said in [mine == 0 ? 'You sent nothing' : 'You sent ${sizeText(mine)}', total - mine <= 0 ? 'Others sent nothing' : 'Others sent ${sizeText(total - mine)}']) Text(use == null ? ' ' : said, style: type(context, 15, height: 1.25, colour: p.ink.withValues(alpha: .84))),
        ]),
      ],
    ]));
  }
}

/// Aik waqt mein do photos: tez khisakne par sirf woh aati hain jo abhi nazar mein hain.
final _wait = Queue<_TileState>();
var _running = 0;
void _next() {
  while (_running < 2 && _wait.isNotEmpty) {
    final t = _wait.removeLast(); // jo abhi samne aayi woh pehle
    if (!t.mounted) continue;
    _running++;
    unawaited(t._load().whenComplete(() { _running--; _next(); }));
  }
}

class _Tile extends StatefulWidget {
  const _Tile(this.f, {super.key, required this.picked, required this.onTap, required this.onHold, required this.size});
  final Filed f;
  final bool? picked;
  final bool size; // bara pehle: har khane par us ki jagah
  final VoidCallback onTap, onHold;
  @override
  State<_Tile> createState() => _TileState();
}

class _TileState extends State<_Tile> {
  Uint8List? _data;
  var _asked = false;
  Item get i => widget.f.item;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_asked || i.content!.kind != 'image' || !(Home.skinOf(context).autoOn('photos') || Home.of(context).files.here(i.content!.file!.id))) return;
    _asked = true;
    _wait.add(this);
    _next();
  }
  @override
  void dispose() { _wait.remove(this); super.dispose(); }
  Future<void> _load() async { try { final d = await Home.of(context).bytesOf(i); if (mounted) setState(() => _data = d); } catch (_) { /* dhundli jhalak kaafi hai */ } }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), film = i.content!.kind == 'video', f = i.content!.file!, on = widget.picked, chip = film ? (f.seconds > 0 ? spoken(f.seconds) : 'Video') : null;
    final side = (150 * MediaQuery.devicePixelRatioOf(context)).round(), tall = f.h > f.w;
    return Semantics(button: true, selected: on, label: '${film ? 'Video' : 'Photo'} from ${Home.of(context).nameOf(i.from)}, ${dayName(i.ts)}', excludeSemantics: true, onTap: widget.onTap, child: GestureDetector(onTap: widget.onTap, onLongPress: widget.onHold, child: AnimatedScale(scale: on == true ? .9 : 1, duration: Duration(milliseconds: calm(context) ? 0 : 160), curve: Curves.easeOutCubic, child: ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Hero(tag: 'lib ${i.cid}', child: Stack(fit: StackFit.expand, children: [
        ColoredBox(color: p.box),
        if (f.thumb != null) Image.memory(f.thumb!, fit: BoxFit.cover, gaplessPlayback: true, filterQuality: FilterQuality.low, errorBuilder: (_, _, _) => const SizedBox()),
        if (_data != null) Image.memory(_data!, fit: BoxFit.cover, gaplessPlayback: true, cacheWidth: tall ? side : null, cacheHeight: tall ? null : side, errorBuilder: (_, _, _) => const SizedBox(),
            frameBuilder: (_, child, frame, now) => AnimatedOpacity(opacity: frame == null && !now ? 0 : 1, duration: const Duration(milliseconds: 180), child: child)),
        if (chip != null || widget.size) Positioned(left: 5, bottom: 5, child: Container(padding: const EdgeInsets.fromLTRB(7, 3, 8, 2), decoration: BoxDecoration(color: const Color(0x99131a33), borderRadius: BorderRadius.circular(10)), child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (film) const Padding(padding: EdgeInsets.only(right: 4, bottom: 1), child: Ico('play', size: 11, colour: Colors.white, lit: Colors.white)),
          Text(widget.size ? sizeText(widget.f.size) : chip!, textScaler: TextScaler.noScaling, style: type(context, 12.5, weight: FontWeight.w600, colour: Colors.white, height: 1.2)),
        ]))),
        if (on != null) ColoredBox(color: on ? const Color(0x55131a33) : const Color(0x00000000), child: Align(alignment: Alignment.topRight, child: Padding(padding: const EdgeInsets.all(6), child: Pick(on, colour: p.button, ink: p.onButton, size: 26)))),
      ])),
    ))));
  }
}

class _Row extends StatelessWidget {
  const _Row(this.lib, this.f, this.part, {super.key, required this.onTap, required this.onHold});
  final Library lib;
  final Filed f;
  final Part part;
  final VoidCallback onTap, onHold;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = lib.s, i = f.item, on = lib.picked == null ? null : lib.isPicked(f), file = i.content!.file, link = f.link, info = link == null ? null : linkInfo(link), tint = s.tintOf(lib.c);
    final who = i.from == s.username ? 'You' : s.nameOf(i.from), when = '$who, ${shortWhen(i.ts)}', film = i.content!.kind == 'video';
    final mark = on == null ? null : Padding(padding: const EdgeInsets.only(left: 10), child: Pick(on, colour: p.button, ink: p.onButton, size: 26));
    if (part == Part.voice) {
      final said = Text('$when, ${sizeText(f.size)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14, colour: p.soft));
      return GestureDetector(behavior: HitTestBehavior.opaque, onTap: on == null ? null : onTap, onLongPress: onHold, child: Padding(padding: const EdgeInsets.fromLTRB(11, 8, 11, 6), child: Row(children: [
        Expanded(child: IgnorePointer(ignoring: on != null, child: VoiceBubble(i, tint: tint, room: p.box, meta: said))), ?mark,
      ])));
    }
    final title = link == null ? file!.name.isEmpty ? 'File' : file.name : info?.title ?? bareLink(link), under = link == null ? '${sizeText(f.size)}  ·  $when' : '${info?.host ?? Uri.tryParse(link)?.host ?? ''}  ·  $when';
    return Semantics(button: true, selected: on, child: Material(type: MaterialType.transparency, child: InkWell(borderRadius: BorderRadius.circular(19), onTap: onTap, onLongPress: onHold, child: Padding(padding: const EdgeInsets.fromLTRB(11, 8, 11, 7), child: Row(children: [
      Moving(s.files, file?.id ?? '', size: 42, child: Toned(link != null ? info?.icon ?? 'link' : film ? 'video' : 'file', link != null ? 155 : film ? 25 : 255, size: 42)), const SizedBox(width: 13),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w600, height: 1.25)),
        Text(under, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14.5, height: 1.3, colour: p.soft)),
      ])),
      mark ?? Padding(padding: const EdgeInsets.only(left: 10), child: link != null ? Transform.flip(flipX: true, child: Ico('back', size: 17, colour: p.soft)) : Ico(film ? 'play' : 'save', size: 20, colour: p.soft)),
    ])))));
  }
}
