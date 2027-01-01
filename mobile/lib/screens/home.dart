// Ghar: chaar safhe jo ungli ke saath khisakte hain, aur neeche tairta hua menu.
import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../look/character.dart';
import '../look/ico.dart';
import '../look/page.dart';
import '../look/parts.dart';
import '../look/stars.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/lock.dart';
import '../state/models.dart' show Item;
import '../state/store.dart';
import '../state/talks.dart';
import 'calls.dart';
import 'chat.dart';
import 'chats.dart';
import 'people.dart';
import 'remind.dart';
import 'share.dart';
import 'stories.dart';
import 'wall.dart';
import '../look/buzz.dart';

void openChat(BuildContext context, Chat c, {Item? at}) {
  final s = Home.of(context), was = s.current, under = ModalRoute.of(context);
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ChatScreen(c, show: at))).then((_) {
    // Aik chat ke upar doosri khuli thi: wapas aane par neeche wali phir saamne hai, us ke naye messages parhe hue.
    if (was != null && was != c && s.current == null && (under?.isActive ?? false) && s.chats[was.id] == was) unawaited(s.enter(was));
  });
}

/// Kahin aur se menu ka koi safha kholna (maslan Info se is chat ki Wall).
final _wanted = ValueNotifier<int?>(null);
void openWall(BuildContext context, Chat c) {
  final w = Home.of(context).walls;
  w.open = c.id;
  unawaited(w.load(c.id).then((_) {}, onError: (_) {}));
  w.told();
  Navigator.of(context).popUntil((r) => r.isFirst);
  _wanted.value = 3;
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, this.tab = 0, this.large});
  final int tab;
  final bool? large; // sirf tasveerein
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late var _tab = widget.tab;
  late final _pages = PageController(initialPage: widget.tab);
  final _seeking = ValueNotifier(false);
  int? _going; // menu se ja rahe hain: raste ke safhe menu mein na jhalkein
  @override
  void initState() { super.initState(); _wanted.addListener(_asked); _store..addListener(_follow)..notices.open.addListener(_follow)..sharing.addListener(_shared)..reminders.missed.addListener(_reminded); AppLock.it.addListener(_reminded); WidgetsBinding.instance.addPostFrameCallback((_) { _follow(); _shared(); _reminded(); }); }
  @override
  void dispose() { _store..removeListener(_follow)..notices.open.removeListener(_follow)..sharing.removeListener(_shared)..reminders.missed.removeListener(_reminded); AppLock.it.removeListener(_reminded); _wanted.removeListener(_asked); _pages.dispose(); _seeking.dispose(); super.dispose(); }
  void _asked() { if (_wanted.value case final to?) { _wanted.value = null; _seeking.value = false; _go(to); } }

  late final _store = Home.of(context);
  /// Dabayi hui notification. Chat abhi list mein na ho (app abhi khuli hai) to server ki list ka intezar.
  void _follow() {
    final open = _store.notices.open, tag = open.value;
    if (tag == null || !mounted) return;
    if (tag.startsWith('remind:')) {
      final parts = tag.substring(7).split('|');
      if (parts.length != 3) { open.value = null; return; }
      final [chat, id, cid] = parts;
      if (!_store.chats.containsKey(chat) && !_store.server.isLive) return;
      open.value = null;
      Navigator.of(context).popUntil((r) => r.isFirst);
      _seeking.value = false;
      _go(0);
      return openMessage(context, chat, cid, int.tryParse(id));
    }
    final id = tag.startsWith('join:') ? tag.substring(5) : tag, c = _store.chats[id];
    if (c == null && !(tag == 'requests' || tag.startsWith('team:') || tag == 'test' || tag == 'enclave') && !_store.server.isLive) return;
    open.value = null;
    if (_store.current == c && c != null) return;
    Navigator.of(context).popUntil((r) => r.isFirst);
    _seeking.value = false;
    _go(0);
    if (c != null) { openChat(context, c); } else if (tag.startsWith('team:')) { say(context, 'Open the admin page on a computer to see it.'); }
  }

  /// Yaad dihani ka waqt aa gaya magar notifications band hain: yahin batao. Taala ho to khulne ke baad.
  void _reminded() {
    final all = _store.reminders.missed.value;
    if (all.isEmpty || !mounted || AppLock.it.shut) return;
    _store.reminders.missed.value = const [];
    final r = all.last, c = _store.chats[r.chat];
    say(context, all.length > 1 ? '${all.length} reminders are due' : 'Reminder from ${c == null ? 'Enclave' : _store.titleOf(c)}${r.text.isEmpty ? '' : ': ${r.text}'}');
  }

  /// Doosri app se kuch aaya: chat chunne ka safha, aik share ka aik dafa. Taala ho to us ke neeche intezar karta hai.
  var _sharedAt = 0;
  void _shared() {
    final x = _store.sharing.now, call = _store.calls.now;
    if (x == null || x.n == _sharedAt || !mounted) return;
    _sharedAt = x.n;
    if (call != null && !call.coming && !call.small) _store.calls.putDown();
    final nav = Navigator.of(context)..popUntil((r) => r.isFirst);
    _seeking.value = false;
    unawaited(nav.push(MaterialPageRoute<void>(builder: (_) => SharePage(key: ValueKey(x.n)))));
  }

  void _go(int to) {
    if (to == _tab) return;
    Buzz.selectionClick();
    setState(() => _tab = to);
    if (calm(context)) { _pages.jumpToPage(to); return; }
    _going = to;
    _pages.animateToPage(to, duration: const Duration(milliseconds: 320), curve: Curves.easeOutCubic).whenComplete(() { if (_going == to) _going = null; });
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: barsOf(p),
      child: ListenableBuilder(
        listenable: s.calls,
        // Call ke dauran back app ko band nahi karta, sirf peeche bhejta hai.
        builder: (context, child) => PopScope(canPop: _tab == 0 && s.calls.now == null, onPopInvokedWithResult: (did, _) { if (did) return; if (_tab != 0) { _go(0); } else { s.calls.sound.behind(); } }, child: child!),
        child: Scaffold(
          resizeToAvoidBottomInset: false,
          body: ValueListenableBuilder(valueListenable: _seeking, builder: (context, seeking, _) => Stack(children: [
            const Positioned.fill(child: Stars()),
            PageView(
              controller: _pages, physics: seeking ? const NeverScrollableScrollPhysics() : const ClampingScrollPhysics(),
              onPageChanged: (i) { if (_going == null || _going == i) setState(() => _tab = i); },
              children: [ChatsPage(seeking: _seeking, large: widget.large), StoriesPage(onChats: () => _go(0)), CallsPage(shown: _tab == 2), WallPage(shown: _tab == 3)],
            ),
            Positioned(left: 12, right: 12, bottom: dockGap(context), child: AnimatedSlide(
              offset: Offset(0, seeking ? 2 : 0), duration: Duration(milliseconds: calm(context) ? 0 : 240), curve: Curves.easeOutCubic,
              child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: _Dock(tab: _tab, onTab: _go))),
            )),
          ])),
        ),
      ),
    );
  }
}

class _Dock extends StatelessWidget {
  const _Dock({required this.tab, required this.onTab});
  final int tab;
  final ValueChanged<int> onTab;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context);
    return Container(
      height: dockHigh,
      decoration: BoxDecoration(color: p.dock, borderRadius: BorderRadius.circular(33), boxShadow: [BoxShadow(color: p.isDark ? const Color(0x73000000) : const Color(0x33182046), blurRadius: 30, offset: const Offset(0, 10))]),
      child: ListenableBuilder(listenable: Listenable.merge([s, s.walls]), builder: (context, _) {
        final missed = talksOf(s.chats.values, s.username).where((t) => t.missed > s.callsSeen && s.people[t.who]?.friend == true).length;
        Widget item(int at, String name, String icon, int count, String what) {
          final on = tab == at;
          return Expanded(child: Press(label: count > 0 && !on ? '$name, $count $what' : name, chosen: on, by: .9, onTap: () => onTab(at), child: SizedBox(height: dockHigh, child: Stack(alignment: Alignment.center, clipBehavior: Clip.none, children: [
            Column(mainAxisSize: MainAxisSize.min, children: [
              TweenAnimationBuilder(tween: Tween(end: on ? 1.0 : 0.0), duration: Duration(milliseconds: calm(context) ? 0 : 300), curve: on ? Curves.easeOutBack : Curves.easeOut, builder: (context, t, _) => Transform.scale(scale: 1 + .1 * t, child: Ico(icon, size: 25, colour: on ? p.ink : p.soft, lit: p.lamp.withValues(alpha: t.clamp(0, 1))))),
              const SizedBox(height: 3),
              Text(name, maxLines: 1, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.15), style: type(context, 13, weight: FontWeight.w600, colour: on ? p.ink : p.soft, height: 1.2)),
            ]),
            if (!on && count > 0) Positioned(top: -3, left: 0, right: 0, child: Align(alignment: const Alignment(.62, 0), child: Pop(child: Count(count, size: 25)))),
          ]))));
        }
        return Row(children: [
          const SizedBox(width: 4),
          item(0, 'Chats', 'chats', s.unread, 'unread'),
          item(1, 'Stories', 'ring', s.tellers.where((t) => t.fresh).length, 'with new stories'),
          SizedBox(width: 64, child: _Plus(s.requests.length)),
          item(2, 'Calls', 'call', missed, 'missed'),
          item(3, 'Wall', 'board', s.chats.values.where(s.walls.fresh).length, 'with something new'),
          const SizedBox(width: 4),
        ]);
      }),
    );
  }
}

/// Peela paanch-kona: naya contact, group, story. Darkhwast ho to us ki ginti.
class _Plus extends StatelessWidget {
  const _Plus(this.waiting);
  final int waiting;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    return Press(label: waiting > 0 ? 'New, $waiting contact ${waiting == 1 ? 'request' : 'requests'} waiting' : 'New', by: .9, onTap: () { Buzz.lightImpact(); showPeople(context); }, child: Center(child: Stack(clipBehavior: Clip.none, children: [
      Container(width: 56, height: 53, alignment: const Alignment(0, .12), decoration: ShapeDecoration(shape: const PentagonBorder(), color: Palette.of(context).lamp), child: Ico('plus', size: 28, colour: Palette.of(context).onLamp, width: 2.4)),
      if (waiting > 0) Positioned(right: -6, top: -7, child: Pop(child: Count(waiting, size: 24, back: p.ink, ink: p.ground))),
    ])));
  }
}
