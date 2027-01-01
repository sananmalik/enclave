// Aik chat: us shakhs ka rang ka kamra, messages, aur neeche likhne ki patti. (web: ChatView.tsx)
import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/room.dart';
import '../look/mood.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/models.dart';
import '../state/calls.dart' as talk show Room;
import '../state/store.dart';
import 'call.dart' show CallPill, Pile, roomNames;
import 'chat_menu.dart';
import 'composer.dart';
import 'home.dart' show openChat;
import 'info.dart';
import 'library.dart';
import 'message.dart';
import 'search.dart';
import '../look/buzz.dart';

class ChatScreen extends StatefulWidget {
  const ChatScreen(this.chat, {super.key, this.show});
  final Chat chat;
  final Item? show; // talash, yaad dihani ya link se: seedha is message par
  /// Yehi chat abhi khuli hai: naya safha nahi, isi mein wahan tak jao.
  static bool goIn(BuildContext context, Chat c, String cid, int? id) {
    final at = context.findAncestorStateOfType<_ChatScreenState>();
    if (at == null || at.c != c) return false;
    unawaited(at._goTo(cid, id, true));
    return true;
  }
  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

/// List ki aik qatar: aik message ya aik album, aur us se pehle din ya "New messages".
class _Row {
  _Row(this.items, {required this.first, required this.day, required this.fresh, required this.turned});
  final List<Item> items;
  final bool first, day, fresh, turned; // turned: baat doosri taraf gayi
  String get key => items.first.cid;
}

class _ChatScreenState extends State<ChatScreen> {
  Chat get c => widget.chat;
  late final Store s = Home.of(context);
  late final _room = Room(s, c, goTo: _goTo);
  final _scroll = ScrollController();
  final _opened = DateTime.now().millisecondsSinceEpoch;
  int? _firstNew; // khulte waqt na parha hua pehla message
  var _new = 0, _away = false; // na parhe hue jo abhi nazar nahi aaye; neeche se door
  final _spots = <String, GlobalKey>{}, _came = <String>{};
  String? _lit;
  List<_Row> _rows = const [];
  List<Item>? _from;
  int? _fromNew;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_moved);
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final unread = c.unread;
      await s.enter(c);
      if (!mounted) return;
      final others = c.sorted.where((i) => i.id != null && i.from != s.username).toList();
      if (unread > 0 && others.isNotEmpty) {
        setState(() { _new = unread; _firstNew = others[min(unread, others.length) - 1].id; });
        WidgetsBinding.instance.addPostFrameCallback((_) => _seen());
      }
      if (widget.show case final i?) await _goTo(i.cid, i.id, true);
    });
  }
  @override
  void dispose() { s.leave(c); _scroll.dispose(); _room.dispose(); super.dispose(); }

  void _moved() {
    final at = _scroll.position;
    if (at.pixels > at.maxScrollExtent - 900 && c.loaded && c.more && !c.busy) unawaited(s.load(c, older: true));
    final away = at.pixels > 400;
    if (away != _away) setState(() => _away = away);
    _seen();
  }
  /// Pehla naya message nazar aa gaya: "12 unread" ka kaam khatam.
  void _seen() {
    if (_new == 0 || !mounted) return;
    final row = _rows.where((r) => r.fresh).firstOrNull, box = _spots[row?.key]?.currentContext?.findRenderObject();
    if (row == null || (box is RenderBox && box.attached && box.localToGlobal(Offset.zero).dy > 90)) setState(() => _new = 0);
  }

  /// Purane se naya chalte hue qataarein, phir ulti: list neeche se bharti hai.
  List<_Row> _layOut() {
    final list = c.sorted;
    if (identical(list, _from) && _fromNew == _firstNew) return _rows;
    _from = list; _fromNew = _firstNew;
    final out = <_Row>[];
    Item? before;
    for (final i in list.reversed) {
      final day = before == null || !sameDay(before.ts, i.ts), fresh = i.id != null && i.id == _firstNew;
      if (!day && !fresh && sameAlbum(before, i)) { out.last.items.add(i); before = i; continue; }
      final first = day || fresh || before.from != i.from;
      out.add(_Row([i], first: first, day: day, fresh: fresh, turned: !day && !fresh && (before.from == s.username) != (i.from == s.username)));
      before = i;
    }
    return _rows = out.reversed.toList();
  }
  int _rowOf(String cid) => _rows.indexWhere((r) => r.items.any((i) => i.cid == cid));

  /// Us message tak: purane safhe mangwate hue, chand dafa se zyada nahi. id maloom ho to door tak, aur us se purane aate hi ruk jao: woh ab hai hi nahi.
  /// far: id ke baghair bhi door tak (link).
  Future<void> _goTo(String cid, [int? id, bool far = false]) async {
    if (!c.items.containsKey(cid)) { // akele mein jawab: asal message us group mein hai
      for (final x in s.chats.values) { if (x != c && x.items.containsKey(cid)) return openChat(context, x, at: x.items[cid]); }
    }
    bool past() => id != null && c.sorted.lastWhere((i) => i.id != null, orElse: () => c.sorted.last).id! < id;
    for (var n = 0; n < (id == null && !far ? 12 : 60) && !c.items.containsKey(cid) && c.more && !(c.items.isNotEmpty && past()); n++) {
      final had = c.items.length;
      await s.load(c, older: true);
      if (c.items.length == had) break; // internet nahi
    }
    if (!mounted) return;
    _layOut();
    if (_rowOf(cid) < 0) return say(context, (id != null || far) && c.more && !past() ? 'That message is too far back to open from here.' : 'That message is no longer here.');
    final still = calm(context);
    setState(() => _lit = cid);
    await WidgetsBinding.instance.endOfFrame;
    // Lambai pata nahi hoti: andaze se qareeb, phir theek usi par.
    for (var n = 0; n < 40 && mounted && _scroll.hasClients; n++) {
      final at = _rowOf(cid);
      if (at < 0) return;
      final spot = _spots[_rows[at].key]?.currentContext;
      if (spot != null && spot.mounted) { await Scrollable.ensureVisible(spot, alignment: .35, duration: Duration(milliseconds: still ? 1 : 280), curve: Curves.easeOutCubic); break; }
      final p = _scroll.position, guess = p.maxScrollExtent * at / max(1, _rows.length);
      _scroll.jumpTo((n == 0 ? guess : p.pixels + (_seenAbove(at) ? -400 : 400)).clamp(0, p.maxScrollExtent).toDouble());
      await WidgetsBinding.instance.endOfFrame;
    }
    await Future<void>.delayed(const Duration(milliseconds: 1300));
    if (mounted && _lit == cid) setState(() => _lit = null);
  }
  /// Jo abhi screen par hain woh is se purane hain?
  bool _seenAbove(int at) { for (final (n, r) in _rows.indexed) { if (_spots[r.key]?.currentContext != null) return n > at; } return false; }
  void _down() => _scroll.position.pixels > 4000 ? _scroll.jumpTo(0) : _scroll.animateTo(0, duration: const Duration(milliseconds: 380), curve: Curves.easeOutCubic);

  Future<void> _seek() async { final i = await Navigator.of(context).push(MaterialPageRoute<Item>(builder: (_) => SearchPage(c))); if (i != null && mounted) await _goTo(i.cid, i.id); }
  Future<void> _library() async { final i = await openLibrary(context, c); if (i != null && mounted) await _goTo(i.cid, i.id); }
  Future<void> _info() async { final i = await Navigator.of(context).push(MaterialPageRoute<Item>(builder: (_) => ChatInfo(c))); if (i != null && mounted) await _goTo(i.cid, i.id); }
  Future<void> _more() async {
    final what = await chatMenu(context, c, inside: true);
    if (!mounted) return;
    switch (what) {
      case 'seek': await _seek();
      case 'files': await _library();
      case 'info': await _info();
      case 'pick': _room.startPicking();
    }
  }

  Widget _message(BuildContext context, Palette p, _Row r, int tint) {
    final lead = r.items.first, mine = lead.from == s.username, now = r.items.last;
    Widget view = MessageView(_room, r.items, first: r.first);
    if (now.ts > _opened && !calm(context)) view = _Arrive(key: ValueKey('in ${r.key}'), mine: mine, done: _came.contains(r.key), onDone: () => _came.add(r.key), child: view);
    final lit = _lit != null && r.items.any((i) => i.cid == _lit);
    return Column(key: ValueKey(r.key), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (r.day) DayLine(dayName(lead.ts)),
      if (r.fresh) DayLine('New messages', fresh: p.say(tint)),
      SizedBox(height: r.day || r.fresh ? 18 : r.turned ? 12 : r.first ? 20 : 5),
      SizedBox(key: _spots[r.key] ??= GlobalKey(), height: 0),
      AnimatedContainer(duration: const Duration(milliseconds: 240), decoration: BoxDecoration(color: p.say(tint).withValues(alpha: lit ? .15 : 0), borderRadius: BorderRadius.circular(18)), child: view),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(value: barsOf(p), child: ListenableBuilder(listenable: Listenable.merge([c, s, _room]), builder: (context, _) {
      final rows = _layOut(), person = s.personOf(c), typing = c.typing.keys.firstOrNull, tint = s.tintOf(c), can = s.cannotWrite(c) == null;
      _room.tints = s.tintsIn(c);
      return PopScope(
        canPop: _room.picked == null, onPopInvokedWithResult: (did, _) { if (!did) _room.stopPicking(); },
        child: RoomBack(tint: tint, wall: s.keep.wallpaper(c.id), child: Scaffold(
          backgroundColor: Colors.transparent, resizeToAvoidBottomInset: false,
          body: Column(children: [
            _Head(c, onInfo: _info, onSeek: _seek, onMore: _more),
            _RoomBar(c, tint: tint),
            if (person?.keyChanged == true) _NewKey(person!),
            if (c.asking.isNotEmpty) _Strip('add', c.asking.length > 1 ? '${c.asking.length} people want to join' : '${s.nameOf(c.asking.first)} wants to join', 'Approve or decline', tint: tint, onTap: _info),
            if (c.pinned.isNotEmpty) _Pinned(c, tint: tint, onGo: _goTo, can: can),
            Expanded(child: Stack(children: [
              if (rows.isEmpty) (c.loaded ? _Hello(c, can: can) : RoomGhost(tint: tint))
              else ListView.builder(
                controller: _scroll, reverse: true, padding: const EdgeInsets.fromLTRB(20, 6, 20, 12),
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                findChildIndexCallback: (key) { final at = rows.indexWhere((r) => r.key == (key as ValueKey<String>).value); return at < 0 ? null : at + 1; },
                itemCount: rows.length + 2,
                itemBuilder: (context, n) {
                  if (n == 0) return AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 200), curve: Curves.easeOutCubic, alignment: Alignment.bottomLeft, child: typing == null ? const SizedBox(width: double.infinity) : _Typing(typing, tint: _room.tints[typing] ?? tint));
                  if (n == rows.length + 1) return SizedBox(height: 44, child: c.more && c.loaded ? Center(child: Dots(colour: p.soft, size: 6)) : null);
                  return _message(context, p, rows[n - 1], tint);
                },
              ),
              if (_new > 0 && rows.isNotEmpty) Positioned(top: 8, left: 0, right: 0, child: Center(child: Pop(child: Press(label: '$_new unread, go to the first', onTap: () { final r = _rows.where((r) => r.fresh).firstOrNull; setState(() => _new = 0); if (r != null) _goTo(r.key); }, child: Container(
                padding: const EdgeInsets.fromLTRB(12, 8, 16, 6), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(20), boxShadow: p.lift),
                child: Row(mainAxisSize: MainAxisSize.min, children: [RotatedBox(quarterTurns: 2, child: Ico('down', size: 18, colour: p.ink)), const SizedBox(width: 6), Text('$_new unread', style: type(context, 16, weight: FontWeight.w600))]),
              ))))),
              Positioned(right: 16, bottom: 10, child: IgnorePointer(ignoring: !_away, child: AnimatedScale(scale: _away ? 1 : 0, duration: Duration(milliseconds: calm(context) ? 0 : 180), curve: Curves.easeOutBack, child: Press(label: 'Go to latest message', by: .9, onTap: _down, child: Container(
                width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(16), boxShadow: p.lift), child: Ico('down', size: 23, colour: p.ink),
              ))))),
            ])),
            if (_room.picked != null) _PickBar(_room) else Composer(c, tints: _room.tints, onSent: () { if (_scroll.hasClients && _scroll.offset > 0) _down(); }),
          ]),
        )),
      );
    }));
  }
}

class _Head extends StatelessWidget {
  const _Head(this.c, {required this.onInfo, required this.onSeek, required this.onMore});
  final Chat c;
  final VoidCallback onInfo, onSeek, onMore;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), person = s.personOf(c), who = c.typing.keys.firstOrNull;
    final typing = who == null ? null : '${c.isGroup ? '${s.nameOf(who).split(' ').first} is ' : ''}${c.typing[who]!.voice ? 'recording…' : 'typing…'}';
    final others = [for (final u in c.members.keys) if (u != s.username) s.nameOf(u)]..sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase()));
    final under = typing ?? (s.offline ? 'Reconnecting…' : c.isGroup ? [...others, 'You'].join(', ') : s.isOwn(c) ? 'Only you see this' : person?.online == true ? 'Online' : person?.lastSeen != null ? lastSeen(person!.lastSeen!) : '@${s.peerOf(c)}');
    Widget tool(String icon, String label, VoidCallback onTap, {double wide = 46}) => Press(label: label, by: .86, onTap: onTap, child: SizedBox(width: wide, height: 50, child: Center(child: Ico(icon, size: 24, colour: p.ink))));
    return Padding(padding: EdgeInsets.fromLTRB(6, MediaQuery.paddingOf(context).top + 6, 6, 6), child: Row(children: [
      tool('back', 'Back to chats', () => Navigator.of(context).maybePop()),
      Expanded(child: Press(label: '${s.titleOf(c)}, $under. Info', by: .98, onTap: onInfo, child: Row(children: [
        Face.chat(s, c, size: 48), const SizedBox(width: 10),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Flexible(child: Text(s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 21, weight: FontWeight.w700, height: 1.2))),
            MoodSign(s, c.isGroup ? null : s.peerOf(c)),
            if (c.ttl > 0) Padding(padding: const EdgeInsets.only(left: 5, bottom: 2), child: Ico('clock', size: 16, colour: p.soft)),
            if (s.keep.isQuiet(c.id)) Padding(padding: const EdgeInsets.only(left: 5, bottom: 2), child: Ico('mute', size: 16, colour: p.soft)),
          ]),
          Text(under, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15, weight: typing != null ? FontWeight.w600 : FontWeight.w500, colour: typing != null ? p.say(s.tintOf(c)) : p.soft, height: 1.25)),
        ])),
      ]))),
      // Call ka button ho to talash menu mein milti hai: naam ke liye jagah bachti hai.
      ListenableBuilder(listenable: s.calls, builder: (context, _) => s.calls.can(c) ? tool('call', s.calls.rooms.containsKey(c.id) ? 'Join the voice call' : c.isGroup ? 'Group voice call' : 'Voice call', () { Buzz.lightImpact(); s.calls.start(c); }) : tool('search', 'Search in this chat', onSeek)),
      tool('dots', 'Chat options', onMore, wide: 40),
    ]));
  }
}

/// Upar ki patti: tika hua message, ya andar aane ki darkhwast.
class _Strip extends StatelessWidget {
  const _Strip(this.icon, this.title, this.under, {required this.tint, required this.onTap, this.onClose});
  final String icon, title, under;
  final int tint;
  final VoidCallback onTap;
  final VoidCallback? onClose;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Container(padding: const EdgeInsets.fromLTRB(16, 5, 6, 5), decoration: BoxDecoration(color: p.deepRoom(tint), border: Border(bottom: BorderSide(color: p.ink.withValues(alpha: .08), width: 1.5))), child: Row(children: [
      Expanded(child: Press(label: '$title. $under', by: .985, onTap: onTap, child: Row(children: [
        Ico(icon, size: 22, colour: p.say(tint)), const SizedBox(width: 13),
        Expanded(child: Padding(padding: const EdgeInsets.symmetric(vertical: 5), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16, weight: FontWeight.w700, height: 1.2)),
          Text(under, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, colour: Color.lerp(p.soft, p.ink, .32), height: 1.25)),
        ]))),
      ]))),
      if (onClose != null) Press(label: 'Unpin message', by: .85, onTap: onClose!, child: SizedBox(width: 44, height: 44, child: Center(child: Ico('close', size: 21, colour: p.soft)))),
    ]));
  }
}

/// Group ki call chal rahi hai aur main us mein nahi.
class _RoomBar extends StatelessWidget {
  const _RoomBar(this.c, {required this.tint});
  final Chat c;
  final int tint;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return ListenableBuilder(listenable: s.calls, builder: (context, _) {
      final talk.Room? room = s.calls.rooms[c.id];
      if (room == null || room.folk.isEmpty || (s.calls.now?.chat == c.id && s.calls.talking)) return const SizedBox.shrink();
      return Container(padding: const EdgeInsets.fromLTRB(14, 7, 12, 7), decoration: BoxDecoration(color: p.deepRoom(tint), border: Border(bottom: BorderSide(color: p.ink.withValues(alpha: .08), width: 1.5))), child: Row(children: [
        Pile(room), const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Voice call', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16, weight: FontWeight.w700, height: 1.2)),
          Text(roomNames(s, room), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, colour: Color.lerp(p.soft, p.ink, .32), height: 1.25)),
        ])),
        const SizedBox(width: 8), CallPill('Join', now: true, label: 'Join the voice call', onTap: () => s.calls.start(c)),
      ]));
    });
  }
}

/// Tika hua message upar. Kayi hon to har dabane par agla.
class _Pinned extends StatefulWidget {
  const _Pinned(this.c, {required this.tint, required this.onGo, required this.can});
  final Chat c;
  final int tint;
  final void Function(String cid) onGo;
  final bool can;
  @override
  State<_Pinned> createState() => _PinnedState();
}

class _PinnedState extends State<_Pinned> {
  var _at = 0;
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), all = widget.c.pinned, at = min(_at, all.length - 1), i = all[at];
    return _Strip('pin', all.length > 1 ? 'Pinned message ${at + 1} of ${all.length}' : 'Pinned message', '${s.nameOf(i.from)}: ${s.previewIn(widget.c, i).replaceAll('\n', ' ')}', tint: widget.tint,
        onTap: () { widget.onGo(i.cid); setState(() => _at = (at + 1) % all.length); },
        onClose: !widget.can ? null : () async { try { await s.pin(i, false); } catch (e) { if (context.mounted) say(context, errorText(e)); } });
  }
}

class _Typing extends StatelessWidget {
  const _Typing(this.who, {required this.tint});
  final String who;
  final int tint;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(child: Padding(padding: const EdgeInsets.only(top: 22), child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Pop(child: Face.person(Home.of(context), who, size: 52, tint: tint)), const SizedBox(width: 9), Hops(colour: Palette.friends[tint]),
      ])));
}

/// Khaali kamra: bara chehra aur pehla salam.
class _Hello extends StatelessWidget {
  const _Hello(this.c, {required this.can});
  final Chat c;
  final bool can;
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context), own = s.isOwn(c), photo = s.photoOf(c);
    return Center(child: SingleChildScrollView(padding: const EdgeInsets.all(28), child: Column(mainAxisSize: MainAxisSize.min, children: [
      if (photo != null || c.isGroup) Face.chat(s, c, size: 128) else Alive.of(s, s.peerOf(c), colour: s.tintOf(c), size: 128),
      const SizedBox(height: 18),
      ConstrainedBox(constraints: const BoxConstraints(maxWidth: 300), child: Text(own ? 'Keep notes, links, photos and files here. Only you can open them, on all your devices.' : 'Only the people in this chat can read its messages.', textAlign: TextAlign.center, style: type(context, 22, height: 1.25))),
      if (can && !own) Padding(padding: const EdgeInsets.only(top: 20), child: Press(label: 'Say hello', by: .94, onTap: () { Buzz.lightImpact(); s.sendText(c, '👋'); }, child: Container(
        padding: const EdgeInsets.fromLTRB(18, 12, 24, 10), decoration: BoxDecoration(color: Palette.of(context).lamp, borderRadius: BorderRadius.circular(18)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [const Text('👋', style: TextStyle(fontSize: 25, height: 1.1)), const SizedBox(width: 12), Text('Say hello', style: type(context, 19, weight: FontWeight.w700, colour: Palette.of(context).onLamp))]),
      ))),
    ])));
  }
}

/// Naya message apni taraf se halka sa ubhar kar aata hai. Aik hi dafa: scroll par dobara nahi.
class _Arrive extends StatelessWidget {
  const _Arrive({super.key, required this.mine, required this.done, required this.onDone, required this.child});
  final bool mine, done;
  final VoidCallback onDone;
  final Widget child;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
        tween: Tween(begin: done ? 1.0 : 0.0, end: 1.0), duration: const Duration(milliseconds: 280), curve: Curves.easeOutCubic, onEnd: onDone, child: child,
        builder: (_, t, child) => Align(alignment: mine ? Alignment.topRight : Alignment.topLeft, heightFactor: t, child: Opacity(opacity: t, child: Transform.scale(scale: .85 + .15 * t, alignment: mine ? Alignment.bottomRight : Alignment.bottomLeft, child: child))),
      );
}

class _NewKey extends StatelessWidget {
  const _NewKey(this.person);
  final Person person;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return Container(margin: const EdgeInsets.fromLTRB(14, 4, 14, 8), padding: const EdgeInsets.fromLTRB(18, 14, 18, 14), decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('${person.name} has a new security key', style: type(context, 18, weight: FontWeight.w700)),
      Text('This happens after they reset their password. If you did not expect it, ask them before you go on.', style: type(context, 15.5, colour: p.soft)),
      const SizedBox(height: 12),
      Big('Use the new key', onTap: () => s.acceptKey(person)),
    ]));
  }
}

/// Chune hue messages ke sath kya karna hai. Likhne ki patti ki jagah.
class _PickBar extends StatelessWidget {
  const _PickBar(this.r);
  final Room r;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = r.s, items = [for (final cid in r.picked!) ?r.c.items[cid]]..sort((a, b) => a.ts.compareTo(b.ts)), own = s.isOwn(r.c);
    final live = items.isNotEmpty && items.every((i) => i.id != null && i.content?.deleted != true), mine = live && items.every((i) => i.from == s.username), send = live && items.every((i) => !i.content!.once && i.content!.kind != 'game' && i.content!.kind != 'call');
    Future<void> work(Future<void> Function() job) async { try { await job(); r.stopPicking(); } catch (e) { if (context.mounted) say(context, errorText(e)); } }
    Widget tool(String icon, String label, bool on, VoidCallback onTap, {bool loud = false}) => Opacity(opacity: on ? 1 : .35, child: Press(label: label, by: .86, onTap: on ? onTap : () {}, child: SizedBox(width: 48, height: 48, child: Center(child: Ico(icon, size: 24, colour: loud ? p.wrong : p.ink)))));
    Future<void> remove() async {
      final how = await deleteHow(context, items.length, all: mine, own: own);
      if (how == null) return;
      await work(() async { if (how == 'all') { for (final i in items) { await s.deleteForAll(i); } } else { await s.hideAll(items); } });
    }
    return Container(color: p.deepRoom(r.tint), child: SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(8, 8, 8, 8), child: Row(children: [
      tool('close', 'Cancel selection', true, r.stopPicking), const SizedBox(width: 6),
      Expanded(child: Semantics(liveRegion: true, child: Text('${items.length} selected', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w700)))),
      tool('forward', 'Forward', send, () => work(() => forwardTo(context, s, items))),
      tool('bin', 'Delete', live && (!own || mine) || (items.isNotEmpty && !own && items.every((i) => i.id != null)), remove, loud: true),
    ]))));
  }
}
