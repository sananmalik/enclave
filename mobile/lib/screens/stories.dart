// Stories ka safha: pehle apna card, phir har dost ka lamba card, aur neeche woh jin ki koi story nahi. (web: Stories.tsx)
import 'dart:async';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';

import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/models.dart';
import '../state/store.dart';
import 'home.dart';
import 'people.dart';
import 'story.dart';
import '../look/buzz.dart';

/// Khaali safhe ke samne likhna mushkil hai: character har roz aik chhota sawal poochta hai.
const _asks = ['What made you smile today?', 'What is on your plate today?', 'What are you listening to?', 'Where are you right now?', 'What does the sky look like?', 'What are you working on?', 'What are you looking forward to?',
  'What did you learn today?', 'Tea or coffee today?', 'What are you watching these days?', 'What is one good thing about today?', 'How is the weather there?'];

class StoriesPage extends StatefulWidget {
  const StoriesPage({super.key, required this.onChats});
  final VoidCallback onChats;
  @override
  State<StoriesPage> createState() => _StoriesPageState();
}

class _StoriesPageState extends State<StoriesPage> {
  var _turn = 0;
  late final Timer _tick = Timer.periodic(const Duration(seconds: 30), (_) { if (mounted) setState(() {}); }); // "5 min ago" ruka na rahe
  @override
  void initState() { super.initState(); _tick.isActive; }
  @override
  void dispose() { _tick.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return ListenableBuilder(listenable: s, builder: (context, _) {
      final all = s.tellers, fresh = all.where((t) => t.fresh).length, mine = s.storiesOf(s.username);
      final quiet = s.near.where((c) => !all.any((t) => t.who == c.username)).take(10).toList();
      final words = s.offline ? 'Stories will show up here when you are back online.' : s.contacts.isEmpty ? 'Stories from your contacts will show up here.' : all.isEmpty ? 'No stories from friends right now. Tap someone to start a chat.' : '';
      return TabPage(slivers: [
        SliverToBoxAdapter(child: PlainHead('Stories', underOr(s, fresh > 0 ? '$fresh ${fresh == 1 ? 'friend' : 'friends'} shared something new' : all.isNotEmpty ? 'You have seen everything' : 'Photos and words that stay for 24 hours'),
            end: fresh > 1 ? _Pill('Play all', 'play', () => openStories(context, all.first.who, place: 'tale')) : null)),
        SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(18, 14, 18, 11), child: _Mine(mine, ask: _asks[(DateTime.now().difference(DateTime(2026)).inDays + _turn) % _asks.length], onAsk: () { Buzz.selectionClick(); setState(() => _turn++); }))),
        if (all.isNotEmpty) SliverPadding(padding: const EdgeInsets.symmetric(horizontal: 18), sliver: SliverGrid(
          gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 240, mainAxisSpacing: 11, crossAxisSpacing: 11, mainAxisExtent: 150 + MediaQuery.textScalerOf(context).scale(78)),
          delegate: SliverChildBuilderDelegate((context, i) => _Tale(all[i].who, key: ValueKey(all[i].who), fresh: all[i].fresh), childCount: all.length),
        )),
        if (quiet.isNotEmpty || words.isNotEmpty) SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(18, 18, 18, 0), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Heading(quiet.isNotEmpty ? 'Say hello' : 'All quiet right now', pad: EdgeInsets.zero),
          if (words.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(words, style: type(context, 16.5, colour: p.soft))),
          const SizedBox(height: 12),
          if (quiet.isNotEmpty) LayoutBuilder(builder: (context, box) {
            final n = (box.maxWidth / 70).floor().clamp(4, 9), w = box.maxWidth / n;
            return Wrap(runSpacing: 12, children: [for (final f in quiet) SizedBox(width: w, child: Press(label: 'Message ${f.name}', onTap: () { final c = s.chats[Store.directId(s.username, f.username)]; if (c != null) openChat(context, c); }, child: Column(children: [
              Face.person(s, f.username, size: 60), const SizedBox(height: 5),
              Text(f.name.trim().split(RegExp(r'\s+')).first, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14.5, weight: FontWeight.w600)),
            ])))]);
          }) else if (!s.offline) _Pill('Add a contact', 'add', () => showPeople(context)),
        ]))),
      ]);
    });
  }
}

/// Peela button nishan ke saath.
class _Pill extends StatelessWidget {
  const _Pill(this.label, this.icon, this.onTap);
  final String label, icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Press(label: label, by: .94, onTap: onTap, child: Container(height: 44, padding: const EdgeInsets.fromLTRB(14, 0, 17, 0), decoration: BoxDecoration(color: Palette.of(context).lamp, borderRadius: BorderRadius.circular(22)), child: Row(mainAxisSize: MainAxisSize.min, children: [
        Ico(icon, size: 20, colour: Palette.of(context).onLamp), const SizedBox(width: 7),
        Padding(padding: const EdgeInsets.only(top: 2), child: Text(label, style: type(context, 17, weight: FontWeight.w700, colour: Palette.of(context).onLamp))),
      ])));
}

class _Mine extends StatelessWidget {
  const _Mine(this.mine, {required this.ask, required this.onAsk});
  final List<Story> mine;
  final String ask;
  final VoidCallback onAsk;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), last = mine.lastOrNull, card = p.tale(s.myTint);
    final seen = {for (final x in mine) for (final v in x.views) v.username}.length, hours = last == null ? 0 : ((last.expires - Store.now()) / 3600000).ceil();
    Widget round(String icon, String label, VoidCallback onTap) => Press(label: label, by: .9, onTap: onTap, child: Container(width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: p.sheet, shape: BoxShape.circle), child: Ico(icon, size: 20, colour: p.ink)));
    return Container(
      padding: const EdgeInsets.fromLTRB(15, 14, 15, 14), decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(26)),
      child: Row(children: [
        if (last == null) (s.photo != null ? Face.person(s, s.username, size: 94) : Alive.of(s, s.username, size: 94))
        else Press(label: 'Watch your story', onTap: () => openStories(context, s.username, place: 'tale'), child: StorySpot(place: 'tale', who: s.username, child: ClipRRect(borderRadius: BorderRadius.circular(18), child: SizedBox(width: 86, height: 116, child: _Scene(last, mine, small: true))))),
        const SizedBox(width: 15),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          AnimatedSwitcher(duration: Duration(milliseconds: calm(context) ? 0 : 200), layoutBuilder: (now, old) => Stack(alignment: Alignment.topLeft, children: [...old, ?now]),
              child: Text(last == null ? ask : 'Your story', key: ValueKey(last == null ? ask : ''), style: type(context, 18.5, weight: FontWeight.w700, height: 1.2))),
          const SizedBox(height: 2),
          Text(last == null ? 'Friends see it for 24 hours' : '${seen > 0 ? 'Seen by $seen' : 'Not seen yet'}, ${hours > 1 ? '$hours hours left' : 'less than an hour left'}', style: type(context, 14.5, colour: Color.lerp(card, p.ink, .8))),
          const SizedBox(height: 9),
          Wrap(spacing: 7, runSpacing: 7, children: [
            _Pill(last == null ? 'Write' : 'Add more', 'edit', () => openMaker(context, ask: last == null ? ask : null)),
            round('photo', 'Photo or video', () => openMaker(context, photo: true)),
            if (last == null) round('dice', 'Another question', onAsk),
          ]),
        ])),
      ]),
    );
  }
}

class _Tale extends StatelessWidget {
  const _Tale(this.who, {super.key, required this.fresh});
  final String who;
  final bool fresh;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), list = s.storiesOf(who);
    if (list.isEmpty) return const SizedBox();
    final show = list.where((x) => !x.seen).firstOrNull ?? list.last, pic = show.kind != 'text', card = p.tale(show.tint), when = ago(list.last.ts);
    return Press(label: "Watch ${s.nameOf(who)}'s story. ${fresh ? 'New' : 'Seen'}, $when", by: .97, onTap: () => openStories(context, who, place: 'tale'), child: StorySpot(place: 'tale', who: who, child: AnimatedOpacity(opacity: fresh ? 1 : .62, duration: const Duration(milliseconds: 200), child: ClipRRect(borderRadius: BorderRadius.circular(26), child: Stack(fit: StackFit.expand, children: [
      _Scene(show, list, key: ValueKey(show.id)),
      Positioned(left: 11, right: 8, bottom: 11, child: Row(children: [
        Face.person(s, who, size: 40), const SizedBox(width: 8),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(s.nameOf(who), maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 15.5, weight: FontWeight.w700, height: 1.18, colour: pic ? Colors.white : null)),
          Text(when, maxLines: 1, style: type(context, 13.5, height: 1.25, colour: pic ? const Color(0xe0ffffff) : Color.lerp(card, p.ink, .8))),
        ])),
      ])),
    ])))));
  }
}

/// Card ka manzar: tasveer (pehle chhoti, phir asli) ya rang par likhai. Upar har story ka aik tukra, na dekhi hui jalti hui.
class _Scene extends StatefulWidget {
  const _Scene(this.x, this.list, {super.key, this.small = false});
  final Story x;
  final List<Story> list;
  final bool small;
  @override
  State<_Scene> createState() => _SceneState();
}

class _SceneState extends State<_Scene> {
  Uint8List? _whole;
  @override
  void initState() { super.initState(); unawaited(_load()); }
  @override
  void didUpdateWidget(_Scene o) { super.didUpdateWidget(o); if (o.x.id != widget.x.id) { _whole = null; unawaited(_load()); } }
  Future<void> _load() async {
    final x = widget.x, f = x.file;
    if (x.kind != 'image' || f == null) return;
    try { final data = await Home.of(context).files.open(f); if (mounted && widget.x.id == x.id) setState(() => _whole = data); } on Failure { /* chhoti tasveer rehti hai */ }
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), x = widget.x, small = widget.small, pic = x.kind != 'text', words = x.text.trim(), data = _whole ?? x.preview, big = !pic && isBigEmoji(words);
    final size = big ? (small ? 44.0 : 58.0) : small ? (pic ? 14.0 : 16.0) : pic ? 16.0 : words.length > 120 ? 15.5 : words.length > 48 ? 17.0 : 20.0;
    return DecoratedBox(decoration: BoxDecoration(color: pic ? const Color(0xff131a33) : small ? Color.lerp(Colors.white, Palette.friends[x.tint], .72) : p.tale(x.tint)), child: Stack(fit: StackFit.expand, children: [
      if (pic && data != null) Image.memory(data, fit: BoxFit.cover, gaplessPlayback: true, cacheWidth: 500, errorBuilder: (_, _, _) => const SizedBox()),
      if (pic) const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x55000000), Color(0x00000000), Color(0x00000000), Color(0xb3000000)], stops: [0, .25, .5, 1]))),
      if (x.kind == 'video') Center(child: Ico('play', size: small ? 32 : 46, colour: Colors.white)),
      if (words.isNotEmpty) Positioned(left: small ? 12 : 16, right: small ? 10 : 12, top: pic ? null : small ? 22 : 32, bottom: pic ? (small ? 10 : 74) : null, child: Text(words, maxLines: pic ? 2 : 5, overflow: TextOverflow.ellipsis,
          style: type(context, size, weight: words.length > 120 ? FontWeight.w600 : FontWeight.w700, height: 1.22, colour: pic ? Colors.white : small ? Palette.dark : p.ink))),
      Positioned(left: small ? 11 : 15, right: small ? 11 : 15, top: small ? 10 : 13, child: Row(children: [for (final (i, y) in widget.list.indexed) Expanded(child: Container(
          height: small ? 4 : 5, margin: EdgeInsets.only(left: i == 0 ? 0 : 4), decoration: BoxDecoration(borderRadius: BorderRadius.circular(3), color: !y.seen && y.from != Home.of(context).username ? p.lamp : Colors.white.withValues(alpha: p.isDark || pic ? .38 : .62))))])),
    ]));
  }
}
