// Aik message (ya aik sath bheji hui photos): bubble, jawab, reactions, aur dabane par us ka menu. (web: Message.tsx, Album.tsx, Menu.tsx)
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/character.dart' show PentagonBorder;
import '../look/emoji.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/sheets.dart';
import '../look/sticker.dart';
import '../look/theme.dart';
import '../look/tick.dart';
import '../look/words.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/links.dart';
import '../state/models.dart';
import '../state/reminders.dart';
import '../state/stars.dart';
import '../state/store.dart';
import '../state/words.dart' show callsMe;
import 'home.dart' show openChat;
import 'photo.dart';
import 'poll.dart';
import 'send.dart';
import 'remind.dart';
import 'voice.dart';
import '../look/buzz.dart';

/// Khuli hui chat ka woh haal jo sirf screen ka hai: rang, chune hue messages, aur kahin jana.
class Room extends ChangeNotifier {
  Room(this.s, this.c, {required this.goTo});
  final Store s;
  final Chat c;
  final Future<void> Function(String cid) goTo;
  var tints = const <String, int>{};
  Set<String>? picked; // null: chun nahi rahe
  bool get can => s.cannotWrite(c) == null;
  int get tint => s.tintOf(c);
  void pick(String cid) { final p = picked ??= {}; if (!p.remove(cid)) p.add(cid); Buzz.selectionClick(); notifyListeners(); }
  void startPicking([String? cid]) { picked = {?cid}; notifyListeners(); }
  void stopPicking() { picked = null; notifyListeners(); }
  void reply(Item i) { if (!can || i.id == null) return; Buzz.selectionClick(); c..editing = null..reply = i; c.changed(); }
}

bool sameAlbum(Item a, Item b) => a.from == b.from && a.content?.album != null && a.content!.album == b.content?.album && !a.content!.deleted && !b.content!.deleted;
bool _isFrame(Item i) { final m = i.content; return m != null && !m.deleted && !m.once && (m.kind == 'image' || m.kind == 'video'); }

class MessageView extends StatefulWidget {
  const MessageView(this.room, this.items, {super.key, required this.first});
  final Room room;
  final List<Item> items; // aik, ya album (purani pehle)
  final bool first; // is shakhs ka pehla: naam, chehra aur nokdaar kona
  @override
  State<MessageView> createState() => _MessageViewState();
}

class _MessageViewState extends State<MessageView> with SingleTickerProviderStateMixin {
  late final _pull = AnimationController.unbounded(vsync: this, value: 0);
  var _ready = false;
  Item? _under; // album mein ungli kis photo par hai
  Room get r => widget.room;
  Item get lead => widget.items.first;
  bool get mine => lead.from == r.s.username;
  Item get now => _under ?? lead;
  @override
  void dispose() { _pull.dispose(); super.dispose(); }

  // Daayein: jawab. Apne message par baayein: kis ne dekha.
  void _drag(DragUpdateDetails d) {
    final info = mine && !r.s.isOwn(r.c) && lead.id != null, low = info ? -76.0 : 0.0, high = r.can ? 76.0 : 0.0;
    _pull.value = (_pull.value + d.delta.dx * .55).clamp(low, high);
    final ok = _pull.value.abs() > 48;
    if (ok && !_ready) Buzz.selectionClick();
    _ready = ok;
  }
  void _drop() {
    if (_ready) { if (_pull.value > 0) { r.reply(now); } else { showInfo(context, r, now); } }
    _ready = false; _under = null;
    _pull.animateTo(0, duration: const Duration(milliseconds: 220), curve: Curves.easeOutCubic);
  }
  Future<void> _heart() async {
    final i = lead;
    if (!r.can || i.id == null || i.reactions.any((x) => x.from == r.s.username && x.emoji == '❤️')) return;
    Buzz.lightImpact();
    await giveReaction(context, r, i, '❤️');
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = r.s, all = widget.items, album = all.length > 1, m = lead.content, group = r.c.isGroup && !mine;
    final picking = r.picked != null, on = !album && (r.picked?.contains(lead.cid) ?? false);
    final can = !picking && lead.id != null && m != null && !m.deleted && (r.can || mine);
    final room = MediaQuery.sizeOf(context).width - 40 - (picking && !album ? 44 : 0), most = min(560.0, group ? room * .94 - 44 : room * .86);
    final tint = group ? r.tints[lead.from] ?? r.tint : r.tint, failed = [for (final i in all) if (i.failed != null) i];
    Widget body = Column(crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
      _Bubble(r, all, first: widget.first, tint: tint, most: most, onUnder: (i) => _under = i),
      if (album && !picking) for (final i in all.skip(4)) if (i.reactions.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(10, 3, 10, 0), child: Pills(r, i)),
      if (failed.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(12, 4, 12, 2), child: Wrap(spacing: 16, runSpacing: 4, children: [
        Text(album ? '${failed.length} ${failed.length == 1 ? 'was' : 'were'} not sent.' : failed.first.failed!, style: type(context, 14.5, weight: FontWeight.w600, colour: p.wrong)),
        GestureDetector(onTap: () => [...failed].forEach(s.again), child: Text('Try again', style: type(context, 14.5, weight: FontWeight.w700))),
        GestureDetector(onTap: () => [...failed].forEach(s.drop), child: Text('Remove', style: type(context, 14.5, weight: FontWeight.w700))),
      ])),
    ]);
    // Do dafa dabana sirf likhai par: photo aur link warna har dafa thori der se khulte.
    final heart = can && r.can && !album && (m.kind == 'text' || m.kind == 'sticker');
    body = ConstrainedBox(constraints: BoxConstraints(maxWidth: most), child: GestureDetector(onLongPress: picking || lead.content == null ? null : () { Buzz.mediumImpact(); final i = now; _under = null; showMenuOf(context, r, i); }, onDoubleTap: heart ? _heart : null, child: body));
    final face = group && widget.first;
    final row = Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (group) SizedBox(width: 44, child: face ? Align(alignment: Alignment.topLeft, child: Padding(padding: const EdgeInsets.only(top: 2), child: Transform.translate(offset: const Offset(-2, 0), child: Face.person(s, lead.from, size: 38, tint: tint)))) : null),
      Expanded(child: Align(alignment: mine ? Alignment.centerRight : Alignment.centerLeft, child: body)),
    ]);
    if (picking && !album) {
      return Semantics(button: true, selected: on, child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => r.pick(lead.cid), child: AnimatedContainer(
        duration: const Duration(milliseconds: 150), padding: const EdgeInsets.symmetric(vertical: 4), decoration: BoxDecoration(color: on ? p.say(r.tint).withValues(alpha: .14) : p.say(r.tint).withValues(alpha: 0), borderRadius: BorderRadius.circular(16)),
        child: Row(children: [const SizedBox(width: 6), Pick(on, colour: p.say(r.tint), ink: p.room(r.tint)), const SizedBox(width: 10), Expanded(child: IgnorePointer(child: row))]),
      )));
    }
    if (picking) return row;
    return GestureDetector(
      behavior: HitTestBehavior.translucent,
      onHorizontalDragUpdate: can ? _drag : null, onHorizontalDragEnd: can ? (_) => _drop() : null, onHorizontalDragCancel: can ? _drop : null,
      child: Stack(alignment: Alignment.center, children: [
        Positioned(left: 4, right: 4, child: IgnorePointer(child: AnimatedBuilder(animation: _pull, builder: (_, _) {
          final v = _pull.value, t = (v.abs() / 48).clamp(0.0, 1.0);
          if (t == 0) return const SizedBox();
          return Align(alignment: v > 0 ? Alignment.centerLeft : Alignment.centerRight, child: Opacity(opacity: t, child: Transform.scale(scale: .6 + .4 * t, child: Container(width: 38, height: 36, alignment: const Alignment(0, .14), decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.sheet), child: Ico(v > 0 ? 'reply' : 'eye', size: 20, colour: p.say(r.tint))))));
        }))),
        AnimatedBuilder(animation: _pull, builder: (_, child) => Transform.translate(offset: Offset(_pull.value, 0), child: child), child: row),
      ]),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble(this.r, this.items, {required this.first, required this.tint, required this.most, required this.onUnder});
  final Room r;
  final List<Item> items;
  final bool first;
  final int tint;
  final double most;
  final ValueChanged<Item> onUnder;

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = r.s, c = r.c, lead = items.first, m = lead.content, mine = lead.from == s.username, album = items.length > 1, group = c.isGroup;
    final soft = mine ? Color.lerp(p.soft, p.ink, .32)! : p.soft, gone = m == null || m.deleted;
    final edited = !album && lead.edited && !gone;
    final state = items.map((i) => s.stateOf(c, i)).reduce(min);
    final meta = Row(mainAxisSize: MainAxisSize.min, children: [
      if (items.any((i) => s.stars.has(i.cid)) && !gone) Padding(padding: const EdgeInsets.only(right: 4, bottom: 2), child: Semantics(label: 'Starred', child: Ico('star', size: 12.5, colour: soft, lit: soft))),
      if (items.any((i) => s.reminders.has(i.cid)) && !gone) Padding(padding: const EdgeInsets.only(right: 4, bottom: 2), child: Semantics(label: 'Reminder set', child: Ico('bell', size: 13, colour: soft))),
      if (edited) Text('edited ', style: type(context, 12.5, colour: soft)),
      Text(clock(items.last.ts), style: type(context, 12.5, colour: soft)),
      if (mine && !s.isOwn(c) && !gone) Padding(padding: const EdgeInsets.only(left: 5, bottom: 2), child: Tick(state, ink: soft, read: p.say(r.tint))),
    ]);
    final named = group && !mine && first, who = named ? Text(s.nameOf(lead.from), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, weight: FontWeight.w700, colour: p.say(tint), height: 1.3)) : null;
    final pills = !album && lead.reactions.isNotEmpty ? Pills(r, lead) : null, high = MediaQuery.textScalerOf(context).scale(23);

    // Bina bubble: sticker, bara emoji, poll
    if (!gone && !album && (m.kind == 'sticker' || m.kind == 'poll' || (m.kind == 'text' && m.reply == null && !m.forwarded && isBigEmoji(m.text)))) {
      return Padding(padding: const EdgeInsets.only(bottom: 4), child: Column(crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
        if (who != null) Padding(padding: const EdgeInsets.fromLTRB(4, 2, 4, 3), child: who),
        switch (m.kind) { 'sticker' => Sticker(m.sticker!, size: 142), 'poll' => PollBubble(lead, tint: tint, wide: min(most, 390), tints: r.tints, shut: !r.can), _ => Text(m.text, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 54, height: 1.2)) },
        Padding(padding: const EdgeInsets.fromLTRB(6, 3, 6, 0), child: Row(mainAxisSize: MainAxisSize.min, children: [if (pills != null) ...[Flexible(child: pills), const SizedBox(width: 8)], meta])),
      ]));
    }

    final framed = _isFrame(lead), voice = !gone && m.kind == 'voice', wide = min(most - 8, 340.0);
    final words = gone ? preview(lead) : m.text, texts = framed ? [for (final i in items) if (i.content!.text.isNotEmpty) i.content!.text] : [if (words.isNotEmpty && !voice) words];
    final faint = gone, style = type(context, 16.5, colour: faint ? soft : p.ink, height: 1.38).copyWith(fontStyle: faint ? FontStyle.italic : null);
    final link = gone || m.kind != 'text' ? null : firstLink(m.text), card = link == null ? null : linkInfo(link);
    final tucked = !voice && card == null && texts.isNotEmpty && !isRtl(texts.last), quote = gone ? null : m.reply;
    final side = framed ? 9.0 : 0.0;
    const big = Radius.circular(16), round = Radius.circular(20), low = Radius.circular(5);
    final ring = framed ? round : big;
    final bubble = Container(
      padding: framed ? const EdgeInsets.all(4) : const EdgeInsets.fromLTRB(12, 7, 12, 5), margin: EdgeInsets.only(bottom: pills == null ? 0 : high - 11),
      constraints: const BoxConstraints(minWidth: 60),
      decoration: BoxDecoration(
        color: mine ? p.mine(r.tint) : group ? p.them(tint) : p.sheet, borderRadius: BorderRadius.only(topLeft: first && !mine ? low : ring, topRight: first && mine ? low : ring, bottomLeft: ring, bottomRight: ring),
        boxShadow: [BoxShadow(color: p.isDark ? const Color(0x33000000) : p.ink.withValues(alpha: .12), blurRadius: 1.5, offset: const Offset(0, 1))],
      ),
      child: IntrinsicWidth(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (who != null) Padding(padding: EdgeInsets.fromLTRB(side, framed ? 3 : 0, side, framed ? 4 : 1), child: who),
        if (!gone && m.forwarded) Padding(padding: EdgeInsets.fromLTRB(side, framed ? 3 : 0, side, 2), child: Row(mainAxisSize: MainAxisSize.min, children: [Ico('forward', size: 15, colour: soft), const SizedBox(width: 5), Flexible(child: Text('Forwarded', style: type(context, 14, weight: FontWeight.w600, colour: soft)))])),
        if (quote != null) Padding(padding: EdgeInsets.fromLTRB(side, framed ? 5 : 2, side, 7), child: _Quoted(r, quote, soft)),
        if (framed) Padding(padding: const EdgeInsets.only(bottom: 4), child: album ? _Grid(r, items, wide: wide, onUnder: onUnder) : lead.content!.kind == 'video' ? Ahead(lead, 'videos', child: VideoBubble(lead, wide: wide)) : PhotoBubble(lead, wide: wide))
        else if (!gone) switch (m.kind) {
          'voice' => Ahead(lead, 'voice', child: VoiceBubble(lead, tint: tint, room: p.room(r.tint), meta: meta)), 'image' => OnceBubble(lead, tint: tint), 'file' => Ahead(lead, 'files', child: FileRow(lead)), 'text' => const SizedBox(), 'call' => _CallSaid(m, mine: mine, group: group, tint: tint), _ => _Other(m, tint: tint),
        },
        for (final (n, text) in texts.indexed) Padding(padding: EdgeInsets.fromLTRB(side, n > 0 ? 3 : 0, side, 0), child: Stack(children: [
          // Waqt aakhri line ke khali hisse mein: likhai ke baad us ki naap ki khali jagah, aur asal waqt us ke upar kone mein.
          Words(text, key: ValueKey(text), style: style, group: group && !gone, tail: tucked && n == texts.length - 1 ? ExcludeSemantics(child: Visibility.maintain(visible: false, child: Padding(padding: const EdgeInsets.only(left: 11), child: meta))) : null,
              onPerson: (u) { final to = s.chats[Store.directId(s.username, u)]; if (to != null && to != c) openChat(context, to); }),
          if (tucked && n == texts.length - 1) Positioned(right: 0, bottom: 3, child: meta),
        ])),
        if (card != null) LinkCard(link!, card, tint: tint),
        if (!tucked && !voice) Padding(padding: EdgeInsets.fromLTRB(framed ? 8 : 0, framed ? 0 : 1, framed ? 8 : 0, 0), child: Align(alignment: Alignment.centerRight, child: meta)),
        if (pills != null) const SizedBox(height: 9),
      ])),
    );
    // Reactions bubble ke nichle kone par baithe hain.
    return pills == null ? bubble : Stack(alignment: Alignment.bottomLeft, children: [bubble, Padding(padding: const EdgeInsets.symmetric(horizontal: 10), child: pills)]);
  }
}

/// Link ka chhota taaruf, sirf us ke pate se: website se kuch nahi mangwaya jata.
class LinkCard extends StatelessWidget {
  const LinkCard(this.link, this.info, {super.key, required this.tint});
  final String link;
  final LinkInfo info;
  final int tint;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Padding(padding: const EdgeInsets.only(top: 7, bottom: 3), child: Press(label: 'Open ${info.title}, ${info.host}', by: .98, onTap: () => openLink(context, link), child: Container(
      padding: const EdgeInsets.fromLTRB(9, 9, 14, 8), decoration: BoxDecoration(color: p.ink.withValues(alpha: p.isDark ? .1 : .06), borderRadius: BorderRadius.circular(18)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 42, height: 40, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.say(tint)), child: Ico(info.icon, size: 21, colour: p.sheet)), const SizedBox(width: 11),
        Flexible(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(info.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 16, weight: FontWeight.w600, height: 1.25)),
          Text(info.host, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14, height: 1.3, colour: Color.lerp(p.soft, p.ink, .32))),
        ])),
      ]),
    )));
  }
}

class _Quoted extends StatelessWidget {
  const _Quoted(this.r, this.q, this.soft);
  final Room r;
  final Quote q;
  final Color soft;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), t = r.tints[q.from], ink = t == null ? soft : p.say(t);
    return Semantics(button: true, label: 'Go to the message', child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => r.goTo(q.cid), child: Container(
      padding: const EdgeInsets.only(left: 9), decoration: BoxDecoration(border: Border(left: BorderSide(color: ink, width: 4))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(r.s.nameOf(q.from), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16, weight: t == null ? FontWeight.w600 : FontWeight.w700, colour: ink)),
        Text(plain(q.text), maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 16, colour: soft)),
      ]),
    )));
  }
}

/// Aik sath bheji hui photos: 2 barabar, 3 mein pehli lambi, 4 ya zyada mein aakhri par baqi ginti.
class _Grid extends StatelessWidget {
  const _Grid(this.r, this.items, {required this.wide, required this.onUnder});
  final Room r;
  final List<Item> items;
  final double wide;
  final ValueChanged<Item> onUnder;
  @override
  Widget build(BuildContext context) {
    final picking = r.picked != null, shown = picking || items.length <= 4 ? items : items.sublist(0, 4), more = items.length - shown.length, p = Palette.of(context);
    Widget tile(Item i, {int rest = 0}) => Listener(key: ValueKey(i.cid), onPointerDown: (_) => onUnder(i), child: Stack(fit: StackFit.expand, children: [
          if (i.content!.kind == 'video') Ahead(i, 'videos', child: VideoBubble(i, fill: true)) else PhotoBubble(i, fill: true, wide: wide, under: rest > 0),
          if (rest > 0) Semantics(button: true, label: '$rest more', child: GestureDetector(onTap: () => showGallery(context, i), child: ColoredBox(color: const Color(0x99131a33), child: Center(child: Text('+$rest', style: type(context, 30, weight: FontWeight.w700, colour: Colors.white)))))),
          if (r.s.stars.has(i.cid) && !picking && rest == 0) const Positioned(right: 7, top: 7, child: Ico('star', size: 15, colour: Colors.white, lit: Colors.white)),
          if (i.reactions.isNotEmpty && !picking) Positioned(right: 6, bottom: 6, left: 6, child: Align(alignment: Alignment.bottomRight, child: Pills(r, i))),
          if (picking) Semantics(button: true, selected: r.picked!.contains(i.cid), child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => r.pick(i.cid), child: ColoredBox(color: r.picked!.contains(i.cid) ? const Color(0x66131a33) : const Color(0x00000000), child: Align(alignment: Alignment.topRight, child: Padding(padding: const EdgeInsets.all(7), child: Pick(r.picked!.contains(i.cid), colour: p.say(r.tint), ink: p.room(r.tint))))))),
        ]));
    const gap = SizedBox(width: 3, height: 3);
    Widget row(List<Widget> of, double high) => SizedBox(height: high, child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final (n, w) in of.indexed) ...[if (n > 0) gap, Expanded(child: w)]]));
    final half = (wide - 3) / 2;
    final Widget grid;
    if (picking && shown.length > 4) {
      grid = Column(children: [for (var at = 0; at < shown.length; at += 3) ...[if (at > 0) gap, row([for (var k = at; k < at + 3; k++) k < shown.length ? tile(shown[k]) : const SizedBox()], wide / 3)]]);
    } else {
      grid = switch (shown.length) {
        2 => row([for (final i in shown) tile(i)], half * 1.22),
        3 => row([tile(shown[0]), Column(children: [Expanded(child: tile(shown[1])), gap, Expanded(child: tile(shown[2]))])], half * 1.95),
        _ => Column(children: [row([tile(shown[0]), tile(shown[1])], half * .98), gap, row([tile(shown[2]), tile(shown[3], rest: more)], half * .98)]),
      };
    }
    return Semantics(label: '${items.length} photos and videos', container: true, child: ClipRRect(borderRadius: BorderRadius.circular(16), child: SizedBox(width: wide, child: grid)));
  }
}

/// Reactions: har emoji aik chhoti goli, apni wali par lakeer. Dabane par kis kis ne.
class Pills extends StatelessWidget {
  const Pills(this.r, this.i, {super.key});
  final Room r;
  final Item i;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), scale = MediaQuery.textScalerOf(context), own = i.reactions.where((x) => x.from == r.s.username).firstOrNull?.emoji, kinds = <String, int>{};
    for (final x in i.reactions) { kinds[x.emoji] = (kinds[x.emoji] ?? 0) + 1; }
    final all = kinds.entries.toList()..sort((a, b) => b.value.compareTo(a.value));
    return Wrap(spacing: 3, runSpacing: 3, children: [
      for (final e in all.take(6)) Pop(key: ValueKey(e.key), child: Semantics(button: true, label: '${e.key}, ${e.value}', excludeSemantics: true, child: GestureDetector(onTap: () => showWho(context, r, i, e.key), child: Container(
        height: scale.scale(23), padding: EdgeInsets.symmetric(horizontal: scale.scale(7)),
        decoration: BoxDecoration(color: p.sheet, borderRadius: BorderRadius.circular(scale.scale(12)), border: Border.all(width: 1.5, color: e.key == own ? Color.lerp(p.sheet, p.say(r.tint), .7)! : p.sheet), boxShadow: [BoxShadow(color: p.isDark ? const Color(0x66000000) : p.ink.withValues(alpha: .2), blurRadius: 2.5, offset: const Offset(0, 1))]),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Text(e.key, style: const TextStyle(fontSize: 13, height: 1.1)),
          if (e.value > 1) Padding(padding: const EdgeInsets.only(left: 3, top: 1), child: Text('${e.value}', style: type(context, 12.5, weight: FontWeight.w700, height: 1.1))),
        ]),
      )))),
    ]);
  }
}

class _CallSaid extends StatelessWidget {
  const _CallSaid(this.m, {required this.mine, required this.group, required this.tint});
  final Content m;
  final bool mine, group;
  final int tint;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), missed = m.how == 'missed' && !mine, ink = missed ? p.wrong : p.say(tint);
    final said = switch (m.how) { 'missed' => !mine ? 'Missed call' : group ? 'No one joined' : 'No answer', 'declined' => mine ? 'Call declined' : 'You declined the call', 'failed' => 'Could not connect', _ => mine ? 'Outgoing call' : 'Incoming call' };
    return Padding(padding: const EdgeInsets.only(top: 2, right: 10), child: Row(mainAxisSize: MainAxisSize.min, children: [
      Container(width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: ink.withValues(alpha: .16), shape: BoxShape.circle), child: Ico(m.how == 'ended' || m.how.isEmpty ? 'call' : 'hang', size: 22, colour: ink)), const SizedBox(width: 11),
      Flexible(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(said, style: type(context, 17, weight: FontWeight.w700, colour: missed ? p.wrong : p.ink, height: 1.25)),
        Text(m.seconds > 0 ? spoken(m.seconds) : group ? 'Group call' : 'Voice call', style: type(context, 14.5, colour: Color.lerp(p.soft, p.ink, .32), height: 1.25)),
      ])),
    ]));
  }
}

/// Koi bhi aur file: dabane par phone mein save.
class FileRow extends StatelessWidget {
  const FileRow(this.i, {super.key});
  final Item i;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), f = i.content!.file!;
    return Padding(padding: const EdgeInsets.fromLTRB(0, 3, 0, 5), child: Press(label: '${f.name}, ${sizeText(f.size)}, save to phone', by: .98, onTap: () { if (i.id != null) saveToPhone(context, s, f, () => s.bytesOf(i)); }, child: Container(
      padding: const EdgeInsets.fromLTRB(9, 9, 14, 8), decoration: BoxDecoration(color: p.ink.withValues(alpha: p.isDark ? .1 : .06), borderRadius: BorderRadius.circular(20)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Moving(s.files, i.id == null ? i.cid : f.id, size: 48, onStop: i.id == null ? () => s.drop(i) : null, child: Container(width: 48, height: 45.6, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.button), child: const Ico('file', size: 23, colour: Colors.white))), const SizedBox(width: 11),
        Flexible(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(f.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w600, height: 1.25)), Text('${sizeText(f.size)}, tap to save', style: type(context, 14, colour: Color.lerp(p.soft, p.ink, .32)))])),
      ]),
    )));
  }
}

/// Jo cheezein app abhi nahi kholti: naam aur nishan saaf, aur kahan khulegi.
class _Other extends StatelessWidget {
  const _Other(this.m, {required this.tint});
  final Content m;
  final int tint;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), game = m.kind == 'game';
    return GestureDetector(onTap: () => say(context, 'This opens on the website for now.'), child: Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(mainAxisSize: MainAxisSize.min, children: [
      Container(width: 46, height: 44, alignment: const Alignment(0, .16), decoration: ShapeDecoration(shape: const PentagonBorder(), color: p.say(tint)), child: Ico(game ? 'dice' : 'file', size: 23, colour: p.sheet)), const SizedBox(width: 11),
      Flexible(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(game ? 'Game' : m.file?.name ?? 'Message', maxLines: 2, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w600, height: 1.25)), Text('Opens on the website for now', style: type(context, 14, colour: p.soft))])),
    ])));
  }
}

// ---------- menu ----------
Future<void> giveReaction(BuildContext context, Room r, Item i, String emoji) async {
  try { await r.s.react(r.c, r.c.items[i.cid] ?? i, emoji); } catch (e) { if (context.mounted) say(context, errorText(e)); }
}

Future<void> showMenuOf(BuildContext context, Room r, Item i) async {
  final s = r.s, c = r.c, m = i.content;
  if (m == null) return;
  if (i.id == null) { // abhi gaya nahi: sirf wapas lena
    final off = await menuSheet<bool>(context, (context) => Act('bin', 'Do not send', () => Navigator.pop(context, true), loud: true));
    if (off == true) s.drop(i);
    return;
  }
  final given = i.reactions.where((x) => x.from == s.username).firstOrNull?.emoji, did = await menuSheet<String>(context, (_) => _Menu(r, i, given: given));
  if (did == null || !context.mounted) return;
  try {
    switch (did) {
      case 'reply': r.reply(i);
      case 'copy': await Clipboard.setData(ClipboardData(text: s.previewRaw(c, m.text))); if (context.mounted) say(context, 'Copied');
      case 'delete': await s.deleteForAll(i);
      case 'hide': await s.hide(i);
      case 'pin': await s.pin(i, !c.pinned.any((x) => x.cid == i.cid));
      case 'star': final on = s.stars.toggle(i); say(context, on ? 'Starred' : 'Star removed');
      case 'remind': await remindMe(context, i);
      case 'alone': final to = s.replyAlone(i); if (to == null) { say(context, 'You can only reply privately to your contacts.'); } else { to.changed(); openChat(context, to); }
      case 'link': await Clipboard.setData(ClipboardData(text: messageLink(s.server.base.origin, c.id, i.cid))); if (context.mounted) say(context, 'Message link copied. Only people in this chat can open it.');
      case 'edit': c..reply = null..editing = i; c.changed();
      case 'save': await saveToPhone(context, s, m.file!, () => s.bytesOf(i));
      case 'forward': await forwardTo(context, s, [i]);
      case 'pick': r.startPicking(i.cid);
      case 'info': await showInfo(context, r, i);
      case 'any': final e = await pickEmoji(context); if (e != null && context.mounted) await giveReaction(context, r, i, e);
      default: if (did.startsWith('react ')) await giveReaction(context, r, i, did.substring(6));
    }
  } catch (e) { if (context.mounted) say(context, errorText(e)); }
}

Future<String?> pickEmoji(BuildContext context) => showModalBottomSheet<String>(context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet, shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    builder: (context) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom), child: SizedBox(height: min(430, MediaQuery.sizeOf(context).height * .5), child: EmojiBox(onPick: (e) => Navigator.pop(context, e)))));

/// Upar reactions, phir roz ke chaar kaam, baqi sab "More" mein.
class _Menu extends StatefulWidget {
  const _Menu(this.r, this.i, {required this.given});
  final Room r;
  final Item i;
  final String? given;
  @override
  State<_Menu> createState() => _MenuState();
}

class _MenuState extends State<_Menu> {
  var _view = '';
  @override
  Widget build(BuildContext context) {
    final r = widget.r, i = widget.i, s = r.s, m = i.content!, mine = i.from == s.username, own = s.isOwn(r.c), gone = m.deleted, usable = !gone && r.can, p = Palette.of(context);
    void go(String id) => Navigator.pop(context, id);
    final file = !gone && m.file != null && !m.once ? m.file : null, pinned = r.c.pinned.any((x) => x.cid == i.cid), shut = m.once || m.kind == 'game' || m.kind == 'call';
    final edit = mine && usable && (m.kind == 'text' || (m.file != null && m.text.isNotEmpty));
    if (_view == 'delete') {
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 4), child: Text('Delete message', style: type(context, 21, weight: FontWeight.w700))),
        if (!own) Act('bin', 'Delete for me', () => go('hide'), loud: true),
        if (mine && !gone) Act('bin', own ? 'Delete' : 'Delete for everyone', () => go('delete'), loud: true),
      ]);
    }
    return AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 200), curve: Curves.easeOutCubic, alignment: Alignment.topCenter, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (usable) QuickReact(given: widget.given, onPick: (e) => go('react $e'), onMore: () => go('any')),
      Tiles([
        if (usable) ('reply', 'Reply', false, () => go('reply')),
        if (!gone && m.text.isNotEmpty) ('copy', 'Copy', false, () => go('copy')) else if (file != null && m.kind != 'voice') ('save', 'Save', false, () => go('save')),
        if (!gone && !shut) ('forward', 'Forward', false, () => go('forward')),
        ('bin', 'Delete', true, () => setState(() => _view = 'delete')),
      ]),
      if (edit) Act('edit', 'Edit', () => go('edit')),
      if (_view != 'more') Act('dots', 'More', () => setState(() => _view = 'more'), end: Ico('down', size: 20, colour: p.soft))
      else ...[
        if (file != null && m.text.isNotEmpty) Act('save', 'Save to phone', () => go('save')),
        if (r.c.isGroup && !mine && !gone && s.people[i.from]?.friend == true) Act('reply', 'Reply privately', () => go('alone')),
        if (Reminders.can(i)) Act('bell', s.reminders.has(i.cid) ? 'Change reminder' : 'Remind me', () => go('remind')),
        if (usable) Act('pin', pinned ? 'Unpin message' : 'Pin message', () => go('pin')),
        if (Stars.can(i)) Act('star', s.stars.has(i.cid) ? 'Unstar message' : 'Star message', () => go('star')),
        if (!gone) Act('link', 'Copy message link', () => go('link')),
        Act('one', 'Select', () => go('pick')),
        if (mine && !own && !gone) Act('eye', 'Message info', () => go('info')),
      ],
    ]));
  }
}

/// Kis ne kya reaction diya. Jis emoji ko dabaya us wale upar. Apna yahin se hatta hai.
Future<void> showWho(BuildContext context, Room r, Item i, String emoji) {
  final outer = context;
  String? only;
  return menuSheet<void>(context, (context) => StatefulBuilder(builder: (context, set) => ListenableBuilder(listenable: r.c, builder: (context, _) {
        final p = Palette.of(context), s = r.s, now = r.c.items[i.cid], list = now?.reactions ?? const <({String from, String emoji})>[], own = list.where((x) => x.from == s.username).firstOrNull?.emoji, kinds = <String, int>{};
        if (list.isEmpty) return const SizedBox(height: 60);
        for (final x in list) { kinds[x.emoji] = (kinds[x.emoji] ?? 0) + 1; }
        if (!kinds.containsKey(only)) only = null;
        final shown = [for (final x in list) if (only == null || x.emoji == only) x]..sort((a, b) => (b.emoji == emoji ? 1 : 0) - (a.emoji == emoji ? 1 : 0));
        void give(String e) { Navigator.pop(context); giveReaction(outer, r, i, e); }
        Widget tab(String label, String? to) => Press(label: label, chosen: only == to, onTap: () => set(() => only = to), child: Container(margin: const EdgeInsets.only(right: 4), padding: const EdgeInsets.fromLTRB(13, 7, 13, 5), decoration: BoxDecoration(color: only == to ? p.field : null, borderRadius: BorderRadius.circular(18)), child: Text(label, style: type(context, 16, weight: FontWeight.w600, colour: only == to ? p.ink : p.soft))));
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (r.can) QuickReact(given: own, onPick: give),
          if (kinds.length > 1) SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [tab('All ${list.length}', null), for (final k in kinds.entries) tab('${k.key} ${k.value}', k.key)])),
          for (final x in shown) InkWell(borderRadius: BorderRadius.circular(18), onTap: x.from == s.username && r.can ? () => give(x.emoji) : null, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7), child: Row(children: [
            Face.person(s, x.from, size: 44, tint: r.tints[x.from]), const SizedBox(width: 13),
            Expanded(child: Text(s.nameOf(x.from), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600))),
            if (x.from == s.username && r.can) Padding(padding: const EdgeInsets.only(right: 12), child: Text('Remove', style: type(context, 15, colour: p.soft))),
            Text(x.emoji, style: const TextStyle(fontSize: 24, height: 1.15)),
          ]))),
        ]);
      })));
}

/// Mera message kis ne parha, kis tak pohancha.
Future<void> showInfo(BuildContext context, Room r, Item i) => menuSheet<void>(context, (context) => ListenableBuilder(listenable: r.c, builder: (context, _) {
      final p = Palette.of(context), s = r.s, id = i.id ?? 1 << 52, others = [for (final m in r.c.members.values) if (m.username != s.username) m];
      final read = [for (final m in others) if (m.read >= id) m], got = [for (final m in others) if (m.read < id && m.delivered >= id) m], not = [for (final m in others) if (m.read < id && m.delivered < id) m];
      Widget part(String title, List<Member> list, int tick) => list.isEmpty ? const SizedBox() : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Padding(padding: const EdgeInsets.fromLTRB(10, 12, 10, 3), child: Row(children: [Text(title, style: type(context, 16.5, weight: FontWeight.w700, colour: p.soft)), const SizedBox(width: 9), Tick(tick, ink: p.soft, read: p.say(r.tint))])),
            for (final m in list) Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), child: Row(children: [Face.person(s, m.username, size: 42, tint: r.tints[m.username]), const SizedBox(width: 13), Expanded(child: Text(s.nameOf(m.username), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600)))])),
          ]);
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(padding: const EdgeInsets.symmetric(horizontal: 10), child: Text('Message info', style: type(context, 24, weight: FontWeight.w800))),
        Padding(padding: const EdgeInsets.symmetric(horizontal: 10), child: Text('Sent ${dayName(i.ts) == 'Today' ? 'today' : dayName(i.ts)} at ${clock(i.ts)}', style: type(context, 16, colour: p.soft))),
        part('Read', read, 3), part('Delivered', got, 2), part('Not yet delivered', not, 1),
        const SizedBox(height: 8),
      ]);
    }));

Future<void> forwardTo(BuildContext context, Store s, List<Item> all) async {
  final to = await showModalBottomSheet<Chat>(context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet,
      builder: (_) => PickChat(row: (context, c) => InkWell(onTap: () => Navigator.pop(context, c), child: Padding(padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8), child: Row(children: [Face.chat(s, c, size: 46), const SizedBox(width: 14), Expanded(child: Text(s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 18, weight: FontWeight.w600)))])))));
  if (to == null) return;
  for (final i in all) { await s.forward(i, to); }
  if (context.mounted) say(context, 'Forwarded to ${s.titleOf(to)}');
}

/// Mujhe @ se bulaya gaya hai?
bool forMe(Store s, Item i) => i.from != s.username && i.content?.deleted == false && callsMe(i.content!.text, s.username);
