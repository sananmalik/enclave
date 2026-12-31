// Chats ka safha: aasman aur dost, naye messages, phir sab chats. List ya bari shaklein: chunao is phone par yaad rehta hai. (web: Sidebar.tsx)
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../look/character.dart' show PentagonBorder;
import '../look/face.dart';
import '../look/ico.dart';
import '../look/logo.dart';
import '../look/page.dart';
import '../look/parts.dart';
import '../look/sky.dart';
import '../look/mood.dart';
import '../look/theme.dart';
import '../look/tick.dart';
import '../main.dart';
import '../state/format.dart';
import '../state/store.dart';
import '../state/models.dart' show Item;
import 'chat_menu.dart';
import 'bell.dart';
import 'fresh.dart';
import 'home.dart';
import 'info.dart' show ChatInfo;
import 'library.dart';
import 'people.dart';
import 'search.dart' show hasWord, Lit;
import 'story.dart';
import '../look/buzz.dart';

enum _Only { all, unread, groups, stored }

class ChatsPage extends StatefulWidget {
  const ChatsPage({super.key, required this.seeking, this.large});
  final ValueNotifier<bool> seeking;
  final bool? large;
  @override
  State<ChatsPage> createState() => _ChatsPageState();
}

class _ChatsPageState extends State<ChatsPage> {
  final _word = TextEditingController(), _at = FocusNode(), _scroll = ScrollController();
  var _only = _Only.all;
  String? _folder; // chuna hua folder
  bool get _large => widget.large ?? Home.skinOf(context).large;
  bool get _seeking => widget.seeking.value;
  @override
  void initState() {
    super.initState();
    _word.addListener(_again);
    widget.seeking.addListener(_again);
  }
  void _again() => setState(() {});
  @override
  void dispose() { widget.seeking.removeListener(_again); _word.dispose(); _at.dispose(); _scroll.dispose(); super.dispose(); }

  void _seek(bool on) {
    if (_scroll.hasClients) _scroll.jumpTo(0);
    if (!on) { _word.clear(); _at.unfocus(); }
    widget.seeking.value = on;
    if (on) WidgetsBinding.instance.addPostFrameCallback((_) => _at.requestFocus());
  }
  void _shape() { Buzz.selectionClick(); final k = Home.skinOf(context); k.set(large: !k.large); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return PopScope(
      canPop: !_seeking, onPopInvokedWithResult: (did, _) { if (!did) _seek(false); },
      child: ListenableBuilder(listenable: Listenable.merge([s, Home.skinOf(context)]), builder: (context, _) {
        final folders = s.keep.folders, inside = folders.where((f) => f.$1 == _folder).firstOrNull?.$2;
        final stored = _only == _Only.stored && inside == null;
        final list = _seeking ? s.listed(_word.text) : s.listed('', onlyUnread: inside == null && _only == _Only.unread, onlyGroups: inside == null && _only == _Only.groups, stored: stored, folder: inside?.chats);
        final news = _large && !_seeking && !stored && inside == null ? s.listed('', onlyUnread: true).take(3).toList() : const <Chat>[];
        final rest = news.isEmpty || _only == _Only.groups ? list : [for (final c in list) if (!news.contains(c)) c];
        final many = s.chats.values.where((c) => !c.unused).length >= 4;
        return TabPage(scroll: _scroll, sky: !_seeking, slivers: [
          if (_seeking) SliverToBoxAdapter(child: _Finder(word: _word, at: _at, onClose: () => _seek(false))) else ...[
            SliverToBoxAdapter(child: _Top(s)),
            const SliverToBoxAdapter(child: NewVersion()),
            const SliverToBoxAdapter(child: AskNotices()),
            if (s.requests.isNotEmpty) SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.only(top: 10), child: Box(margin: const EdgeInsets.symmetric(horizontal: 8), children: [_Asking(s)]))),
            if (s.tellers.any((t) => t.fresh)) const SliverToBoxAdapter(child: StoryRow()),
            if (news.isNotEmpty) SliverToBoxAdapter(child: _Cards(news)),
            SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(14, 12, 10, 8), child: Row(children: [
              // Aur bhi khane hain to kinara narmi se dhundla hota hai
              Expanded(child: ShaderMask(blendMode: BlendMode.dstIn, shaderCallback: (r) => const LinearGradient(colors: [Colors.white, Colors.white, Color(0x00ffffff)], stops: [0, .93, 1]).createShader(r), child: SingleChildScrollView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.only(right: 18), child: Row(children: [
                if (many || folders.isNotEmpty || s.keep.anyStored) for (final (o, label) in [(_Only.all, 'All'), (_Only.unread, 'Unread'), (_Only.groups, 'Groups'), if (s.keep.anyStored) (_Only.stored, 'Archived')])
                  _Chip(label, on: inside == null && _only == o, onTap: () { Buzz.selectionClick(); setState(() { _only = o; _folder = null; }); }),
                for (final (id, f) in folders) _Chip(f.name, icon: 'folder', on: _folder == id, onTap: () { Buzz.selectionClick(); setState(() => _folder = _folder == id ? null : id); }, onHold: () { Buzz.mediumImpact(); editFolder(context, id: id); }),
              ])))),
              _Tool('search', 'Search', () => _seek(true)),
              _Tool(_large ? 'list' : 'grid', _large ? 'Show as a list' : 'Show large', _shape),
            ]))),
          ],
          if (rest.isEmpty && !(_seeking && _word.text.trim().length > 1))
            SliverToBoxAdapter(child: _Empty(seeking: _word.text.isNotEmpty, only: _only, folder: inside != null, alone: s.contacts.isEmpty && _only == _Only.all && inside == null))
          else if (rest.isEmpty) const SliverToBoxAdapter()
          else if (_large && !_seeking)
            SliverPadding(padding: const EdgeInsets.symmetric(horizontal: 14), sliver: SliverGrid(
              gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 140, mainAxisSpacing: 14, crossAxisSpacing: 8, mainAxisExtent: 90 + MediaQuery.textScalerOf(context).scale(62)),
              delegate: SliverChildBuilderDelegate((context, i) => ChatTile(rest[i], key: ValueKey(rest[i].id)), childCount: rest.length),
            ))
          else
            SliverPadding(padding: const EdgeInsets.symmetric(horizontal: 8), sliver: DecoratedSliver(
              decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(28)),
              sliver: SliverPadding(padding: const EdgeInsets.all(6), sliver: SliverList.separated(
                itemCount: rest.length, separatorBuilder: (_, _) => const SizedBox(height: 3),
                itemBuilder: (context, i) => ChatRow(rest[i], key: ValueKey(rest[i].id)),
              )),
            )),
          if (_seeking && _word.text.trim().length > 1) SliverToBoxAdapter(child: _Hits(_word.text.trim().toLowerCase(), none: rest.isEmpty)),
        ]);
      }),
    );
  }
}

/// Aasman, salam, aur pahari ke peeche se jhaankte dost.
class _Top extends StatelessWidget {
  const _Top(this.s);
  final Store s;
  @override
  Widget build(BuildContext context) {
    final sky = Sky.of(context), awake = s.contacts.where((c) => c.online).length;
    final said = [
      if (s.chats.values.any((c) => !c.unused)) s.unread > 0 ? '${s.unread} new' : 'All caught up',
      if (awake > 0) '$awake ${awake == 1 ? 'friend is' : 'friends are'} awake',
    ].join(', ');
    return Yard(
      top: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Logo(size: 26, wall: sky.ink.computeLuminance() > .5 ? sky.ink : null, lively: false), const SizedBox(width: 6), Text('Enclave', style: type(context, 20, weight: FontWeight.w800, colour: sky.ink, height: 1.12))]),
          const SizedBox(height: 5),
          Semantics(header: true, child: Text('${Sky.greeting}, ${s.name.trim().split(RegExp(r'\s+')).first}', style: type(context, 24, weight: FontWeight.w800, colour: sky.ink, height: 1.15))),
          const SizedBox(height: 2),
          Text(underOr(s, said.isEmpty ? 'Your chats will live here' : said), style: type(context, 15.5, colour: Color.lerp(sky.low, sky.ink, .84))),
        ])),
        const SizedBox(width: 12),
        const MyDoor(),
      ]),
      folk: [for (final f in s.near.take(5)) (face: Face.person(s, f.username, size: min(58, MediaQuery.sizeOf(context).width * .15)), awake: f.online, tag: null, label: 'Open chat with ${f.name}${f.online ? ', awake now' : ''}', onTap: () { final c = s.chats[Store.directId(s.username, f.username)]; if (c != null) openChat(context, c); })],
    );
  }
}

class _Finder extends StatelessWidget {
  const _Finder({required this.word, required this.at, required this.onClose});
  final TextEditingController word;
  final FocusNode at;
  final VoidCallback onClose;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(padding: EdgeInsets.fromLTRB(14, MediaQuery.paddingOf(context).top + 12, 14, 10), child: Container(
      height: 50, padding: const EdgeInsets.only(left: 17, right: 4), decoration: BoxDecoration(color: p.chosen, borderRadius: BorderRadius.circular(25)),
      child: Row(children: [
        Ico('search', size: 22, colour: p.soft), const SizedBox(width: 11),
        Expanded(child: TextField(controller: word, focusNode: at, style: type(context, 18), textInputAction: TextInputAction.search, decoration: InputDecoration.collapsed(hintText: 'Search chats', hintStyle: type(context, 18, colour: p.soft)))),
        _Tool('close', 'Close search', onClose),
      ]),
    ));
  }
}

class _Tool extends StatelessWidget {
  const _Tool(this.icon, this.label, this.onTap);
  final String icon, label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Press(label: label, by: .88, onTap: onTap, child: SizedBox(width: 42, height: 44, child: Center(child: Ico(icon, size: 23, colour: Palette.of(context).ink))));
}

class _Chip extends StatelessWidget {
  const _Chip(this.label, {required this.on, required this.onTap, this.icon, this.onHold});
  final String label;
  final String? icon;
  final VoidCallback? onHold;
  final bool on;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Press(label: label, chosen: on, onTap: onTap, onHold: onHold, child: AnimatedContainer(duration: const Duration(milliseconds: 160), padding: const EdgeInsets.fromLTRB(13, 8, 13, 6),
        decoration: BoxDecoration(color: on ? p.chosen : p.chosen.withValues(alpha: 0), borderRadius: BorderRadius.circular(19)), child: Row(children: [if (icon != null) Padding(padding: const EdgeInsets.only(right: 6, bottom: 2), child: Ico(icon!, size: 17, colour: on ? p.ink : p.soft, lit: on ? p.lamp : null)), Text(label, style: type(context, 16.5, weight: FontWeight.w600, colour: on ? p.ink : p.soft))])));
  }
}

/// Khaamosh rang par dabane ki halki lehar.
class _Tap extends StatelessWidget {
  const _Tap({required this.colour, required this.radius, required this.label, required this.onTap, required this.child, this.onHold});
  final VoidCallback? onHold;
  final Color colour;
  final double radius;
  final String label;
  final VoidCallback onTap;
  final Widget child;
  @override
  Widget build(BuildContext context) => Semantics(button: true, label: label, excludeSemantics: true, onTap: onTap, onLongPress: onHold, child: Material(
        color: colour, borderRadius: BorderRadius.circular(radius), clipBehavior: Clip.antiAlias,
        child: InkWell(onTap: onTap, onLongPress: onHold, child: child),
      ));
}

const _signs = {'image': 'photo', 'video': 'video', 'voice': 'mic', 'file': 'file', 'sticker': 'smile', 'call': 'call'};

/// Naam ke neeche wali satar: likh raha hai, adhoora message, ya aakhri baat.
class _Said extends StatelessWidget {
  const _Said(this.c, {required this.size, this.strong = false, this.centre = false});
  final Chat c;
  final double size;
  final bool strong, centre;
  static (String, {String? sign, int? tick, bool live, bool draft}) of(Store s, Chat c) {
    if (c.typing.isNotEmpty) {
      final how = c.typing.values.first.voice ? 'recording…' : 'typing…';
      return (c.isGroup ? '${s.nameOf(c.typing.keys.first).split(' ').first} is $how' : how, sign: null, tick: null, live: true, draft: false);
    }
    if (c.draft.trim().isNotEmpty) return (c.draft.trim().replaceAll('\n', ' '), sign: null, tick: null, live: false, draft: true);
    final last = c.last;
    if (last == null) return (c.isGroup ? 'No messages yet' : s.isOwn(c) ? 'Only you see this' : 'Say salam', sign: null, tick: null, live: false, draft: false);
    final mine = last.from == s.username, m = last.content, call = m?.kind == 'call' && !m!.deleted;
    var words = call && m.how == 'missed' && !mine ? 'Missed call' : s.previewIn(c, last).replaceAll('\n', ' ');
    if (words.startsWith('Voice call, ')) { words = words.substring(12); words = words[0].toUpperCase() + words.substring(1); }
    return ('${!mine && c.isGroup && !call ? '${s.nameOf(last.from).split(' ').first}: ' : ''}$words', sign: m == null || m.deleted || m.once ? null : _signs[m.kind], tick: mine && !s.isOwn(c) ? s.stateOf(c, last) : null, live: false, draft: false);
  }

  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), p = Palette.of(context);
    final (words, :sign, :tick, :live, :draft) = of(s, c);
    final ink = strong || live ? p.ink : p.soft;
    return Row(mainAxisAlignment: centre ? MainAxisAlignment.center : MainAxisAlignment.start, children: [
      if (tick != null && !centre) Padding(padding: const EdgeInsets.only(right: 6), child: Tick(tick, ink: p.soft)),
      if (sign != null) Padding(padding: const EdgeInsets.only(right: 5, bottom: 2), child: Ico(sign, size: 16, colour: ink)),
      if (draft) Text('Draft: ', style: type(context, size, weight: FontWeight.w600, colour: p.wrong)),
      Flexible(child: Text(words, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: centre ? TextAlign.center : null, style: type(context, size, weight: strong || live ? FontWeight.w600 : FontWeight.w500, colour: ink))),
    ]);
  }
}

/// Dabaye rakhne par chat ke kaam.
Future<void> _hold(BuildContext context, Chat c) async {
  Buzz.mediumImpact();
  final what = await chatMenu(context, c);
  if (!context.mounted) return;
  if (what == 'open') openChat(context, c);
  if (what == 'files') { final i = await openLibrary(context, c); if (i != null && context.mounted) openChat(context, c, at: i); return; }
  if (what == 'info') { final i = await Navigator.of(context).push(MaterialPageRoute<Item>(builder: (_) => ChatInfo(c))); if (i != null && context.mounted) openChat(context, c, at: i); }
}

String _aloud(Store s, Chat c) => [s.titleOf(c), if (c.unread > 0) '${c.unread} unread' else if (s.keep.isMarked(c.id)) 'marked as unread', if (s.keep.isFront(c.id)) 'kept at the front', if (s.keep.isQuiet(c.id)) 'muted', _Said.of(s, c).$1, if (c.last != null) shortWhen(c.last!.ts)].join(', ');

class ChatRow extends StatelessWidget {
  const ChatRow(this.c, {super.key});
  final Chat c;
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), p = Palette.of(context);
    return ListenableBuilder(listenable: c, builder: (context, _) {
      final last = c.last, marked = s.keep.isMarked(c.id), fresh = c.unread > 0 || marked;
      return _Tap(
        colour: fresh ? p.fresh(s.tintOf(c)) : p.box, radius: 22, label: _aloud(s, c), onTap: () => openChat(context, c), onHold: () => _hold(context, c),
        child: ConstrainedBox(constraints: const BoxConstraints(minHeight: 66), child: Padding(padding: const EdgeInsets.fromLTRB(10, 6, 14, 6), child: Row(children: [
          Face.chat(s, c, size: 50),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(child: Row(children: [Flexible(child: Text(s.titleOf(c), maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w700, height: 1.2))), MoodSign(s, c.isGroup ? null : s.peerOf(c), size: 19)])),
              if (last != null) Padding(padding: const EdgeInsets.only(left: 8, top: 2), child: Text(shortWhen(last.ts), style: type(context, 14, colour: fresh ? p.ink : p.soft, height: 1.25))),
            ]),
            const SizedBox(height: 1),
            Row(children: [
              Expanded(child: _Said(c, size: 15.5, strong: fresh)),
              if (s.keep.isQuiet(c.id)) Padding(padding: const EdgeInsets.only(left: 6), child: Ico('mute', size: 17, colour: p.soft)),
              if (s.keep.isFront(c.id)) Padding(padding: const EdgeInsets.only(left: 6), child: Ico('pin', size: 17, colour: p.soft)),
              if (c.unread == 0 && marked) Padding(padding: const EdgeInsets.only(left: 8), child: Container(width: 15, height: 14.3, decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.of(context).lamp)))
              else if (fresh) Padding(padding: const EdgeInsets.only(left: 6), child: Pop(key: ValueKey(c.unread), child: Count(c.unread, size: 30)))
              else if (last?.failed != null) Icon(Icons.error_outline_rounded, size: 19, color: p.wrong),
            ]),
          ])),
        ]))),
      );
    });
  }
}

/// Bari shakal: kirdaar, aur us ke neeche naam.
class ChatTile extends StatelessWidget {
  const ChatTile(this.c, {super.key});
  final Chat c;
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context);
    return ListenableBuilder(listenable: c, builder: (context, _) => Press(label: _aloud(s, c), onTap: () => openChat(context, c), onHold: () => _hold(context, c), child: Column(children: [
      Stack(clipBehavior: Clip.none, children: [
        Face.chat(s, c, size: 88),
        if (c.unread > 0) Positioned(right: -6, top: -4, child: Pop(key: ValueKey(c.unread), child: Count(c.unread, size: 34)))
        else if (s.keep.isMarked(c.id)) Positioned(right: -1, top: 0, child: Container(width: 19, height: 18, decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.of(context).lamp))),
      ]),
      const SizedBox(height: 5),
      Text(s.titleOf(c), maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: type(context, 16, weight: FontWeight.w700, height: 1.15)),
      _Said(c, size: 14, strong: c.unread > 0, centre: true),
    ])));
  }
}

/// Naye messages: rangeen card, kirdaar neeche se jhaankta hua.
class _Cards extends StatelessWidget {
  const _Cards(this.list);
  final List<Chat> list;
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), p = Palette.of(context), all = MediaQuery.sizeOf(context).width - 36, wide = list.length == 1 ? all : min(290.0, all * .88);
    return Padding(padding: const EdgeInsets.only(top: 14), child: SizedBox(height: 74 + MediaQuery.textScalerOf(context).scale(60), child: ListView.separated(
      scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 18), itemCount: list.length, separatorBuilder: (_, _) => const SizedBox(width: 10),
      itemBuilder: (context, i) => ListenableBuilder(listenable: list[i], builder: (context, _) {
        final c = list[i], back = p.news(s.tintOf(c));
        return SizedBox(width: wide, child: _Tap(colour: back, radius: 26, label: _aloud(s, c), onTap: () => openChat(context, c), onHold: () => _hold(context, c), child: Stack(children: [
          Positioned(right: 12, bottom: -13, child: _Rise(child: Face.chat(s, c, size: 92))),
          Positioned(right: 11, top: 9, child: Pop(key: ValueKey(c.unread), child: Count(c.unread, size: 34))),
          Padding(padding: const EdgeInsets.fromLTRB(18, 13, 18, 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Padding(padding: const EdgeInsets.only(right: 38), child: Row(children: [
              Flexible(child: Text(s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w700))),
              if (c.last != null) Padding(padding: const EdgeInsets.only(left: 9), child: Text(shortWhen(c.last!.ts), style: type(context, 14, colour: Color.lerp(back, p.ink, .74)))),
            ])),
            Padding(padding: const EdgeInsets.only(right: 62), child: Text(_Said.of(s, c).$1, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 19, weight: FontWeight.w700, height: 1.24))),
          ])),
        ])));
      }),
    )));
  }
}

class _Rise extends StatelessWidget {
  const _Rise({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(tween: Tween(begin: calm(context) ? 0.0 : 80.0, end: 0.0), duration: const Duration(milliseconds: 560), curve: Curves.easeOutBack, builder: (_, y, child) => Transform.translate(offset: Offset(0, y), child: child), child: child);
}

class _Asking extends StatelessWidget {
  const _Asking(this.s);
  final Store s;
  @override
  Widget build(BuildContext context) {
    final r = s.requests, p = Palette.of(context), title = r.length == 1 ? r.first.name : '${r.length} contact requests', under = r.length == 1 ? 'Wants to add you as a contact' : r.map((x) => x.name).join(', ');
    return _Tap(colour: p.box, radius: 22, label: '$title. $under', onTap: () => showPeople(context), child: Padding(padding: const EdgeInsets.fromLTRB(10, 8, 14, 8), child: Row(children: [
      Alive(r.first.username, size: 50), const SizedBox(width: 12),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w700, height: 1.2)),
        Text(under, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, weight: FontWeight.w600)),
      ])),
      const SizedBox(width: 8), Count(r.length, size: 30),
    ])));
  }
}

class _Empty extends StatelessWidget {
  const _Empty({required this.seeking, required this.only, required this.alone, required this.folder});
  final bool seeking, alone, folder;
  final _Only only;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    if (alone && !seeking) {
      // Abhi koi chat nahi: pehla card khud bulata hai.
      return Padding(padding: const EdgeInsets.fromLTRB(18, 12, 18, 0), child: ConstrainedBox(constraints: BoxConstraints(minHeight: 74 + MediaQuery.textScalerOf(context).scale(66)), child: _Tap(colour: p.news(4), radius: 26, label: 'Start here. Add your first contact', onTap: () => showPeople(context), child: Stack(fit: StackFit.passthrough, children: [
        Positioned(right: 12, bottom: -13, child: _Rise(child: Container(width: 92, height: 87, alignment: Alignment.center, decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.friends[4]), child: const Ico('add', size: 40, colour: Palette.dark)))),
        Padding(padding: const EdgeInsets.fromLTRB(18, 13, 110, 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Start here', style: type(context, 17, weight: FontWeight.w700)),
          Text('Add your first contact', style: type(context, 19, weight: FontWeight.w700, height: 1.24)),
          const SizedBox(height: 2),
          Text('By username or invite link', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15, colour: Color.lerp(p.news(4), p.ink, .74))),
        ])),
      ]))));
    }
    return Padding(padding: const EdgeInsets.fromLTRB(26, 26, 26, 0), child: Text(seeking ? 'No chats found.' : folder ? 'No chats in this folder yet. Press and hold a chat to add it.' : switch (only) { _Only.stored => 'Nothing is archived.', _Only.unread => 'You have read everything.', _Only.groups => 'No groups yet.', _ => 'No chats yet.' }, textAlign: TextAlign.center, style: type(context, 17, colour: p.soft)));
  }
}

/// Talash messages ke andar bhi. Server parh nahi sakta, is liye sirf jo is phone par khula hai; baqi mangwane par.
class _Hits extends StatefulWidget {
  const _Hits(this.word, {required this.none});
  final String word;
  final bool none; // koi chat bhi nahi mili
  @override
  State<_Hits> createState() => _HitsState();
}

class _HitsState extends State<_Hits> {
  static var _all = false; // is dafa ke khulne mein sab mangwa liye
  var _busy = false;
  Future<void> _more() async {
    setState(() => _busy = true);
    try { await Home.of(context).loadAll(() { if (mounted) setState(() {}); }); _all = true; } catch (_) { if (mounted) say(context, 'Could not load all messages. Check your internet connection.'); }
    if (mounted) setState(() => _busy = false);
  }
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), found = <(Chat, Item)>[], done = _all && s.chats.values.every((c) => c.last == null || (c.loaded && !c.more));
    for (final c in s.chats.values) { var n = 0; for (final i in c.sorted) { if (hasWord(i, widget.word)) { found.add((c, i)); if (++n == 50) break; } } }
    found.sort((a, b) => b.$2.ts.compareTo(a.$2.ts));
    return Padding(padding: const EdgeInsets.only(bottom: 20), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (found.isNotEmpty) ...[
        const Heading('Messages'),
        Box(margin: const EdgeInsets.symmetric(horizontal: 8), children: [
          for (final (c, i) in found.take(50)) _Tap(colour: p.box, radius: 22, label: '${s.titleOf(c)}, ${s.previewIn(c, i)}, ${shortWhen(i.ts)}', onTap: () => openChat(context, c, at: i), child: Padding(padding: const EdgeInsets.fromLTRB(10, 8, 14, 8), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Face.chat(s, c, size: 42), const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Expanded(child: Text(s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w700, height: 1.2))), Text(shortWhen(i.ts), style: type(context, 14, colour: p.soft))]),
              Lit('${c.isGroup || i.from == s.username ? '${s.nameOf(i.from).split(' ').first}: ' : ''}${s.previewIn(c, i)}', widget.word),
            ])),
          ]))),
        ]),
      ] else if (widget.none) Padding(padding: const EdgeInsets.fromLTRB(26, 26, 26, 0), child: Text(done ? 'Nothing found.' : 'Nothing found on this phone yet.', textAlign: TextAlign.center, style: type(context, 17, colour: p.soft))),
      if (_busy) Padding(padding: const EdgeInsets.all(20), child: Center(child: Dots(colour: p.soft)))
      else if (!done) Padding(padding: const EdgeInsets.fromLTRB(16, 14, 16, 0), child: Big('Search all messages', quiet: true, onTap: _more)),
    ]));
  }
}
