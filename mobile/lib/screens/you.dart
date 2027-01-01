// Settings: talash, apna card, aaj ka mood, phir dabbon mein qataarein. (web: Settings.tsx)
import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/buzz.dart';
import '../look/character.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/fresh.dart' show appVersion;
import '../state/format.dart';
import '../state/mood.dart';
import '../state/store.dart';
import 'about.dart';
import 'account.dart';
import 'bell.dart';
import '../state/lock.dart';
import 'looks.dart';
import 'privacy.dart';
import 'profile.dart';
import 'remind.dart';
import 'report.dart';
import 'security.dart';
import 'starred.dart';
import 'storage.dart';

enum _Page {
  profile('Edit profile', 'edit', 350), security('Security', 'shield', 155), privacy('Privacy', 'eye', 220), bell('Notifications', 'bell', 80), look('Appearance', 'brush', 300), storage('Storage and data', 'folder', 255), starred('Starred messages', 'star', 60), reminders('Reminders', 'clock', 200), report('Report a problem', 'flag', 25), about('About', 'info', 220);
  const _Page(this.title, this.icon, this.tone);
  final String title, icon;
  final int tone;
  Widget get page => switch (this) { profile => const EditProfile(), security => const Security(), privacy => const Privacy(), bell => const Bell(), look => const Looks(), storage => const Storage(), starred => const Starred(), reminders => const RemindersPage(), report => const Report(), about => const About() };
}

/// Har setting, aur woh lafz jo log us ke liye likhte hain. (web: lib/places.ts)
const _places = [
  (_Page.profile, 'name', 'Name', 'username'), (_Page.profile, 'photo', 'Photo', 'picture camera avatar'), (_Page.profile, 'photo', 'Character', 'avatar face hat colour'), (_Page.profile, 'birthday', 'Birthday', 'date party'), (_Page.profile, 'about', 'About', 'status bio'), (_Page.profile, 'delete', 'Delete my account', 'remove close'),
  (_Page.security, 'password', 'Change password', 'forgot reset'), (_Page.security, 'email', 'Email', 'mail address code forgot password'), (_Page.security, 'lock', 'App lock', 'pin code fingerprint face'), (_Page.security, 'devices', 'Logged-in devices', 'log out sessions phone computer'), (_Page.security, 'log', 'What happened on your account', 'history logins activity'),
  (_Page.privacy, 'online', 'Online and last seen', 'hide status'), (_Page.privacy, 'receipts', 'Read receipts', 'seen ticks blue hide'), (_Page.privacy, 'typing', 'Typing', 'hide'), (_Page.privacy, 'address', 'Hide my internet address in calls', 'ip relay call voice'), (_Page.privacy, 'blocked', 'Blocked people', 'unblock block'),
  (_Page.bell, 'allowed', 'Notifications', 'alerts sound ring messages turn on off'), (_Page.bell, 'calls', 'Calls on a locked phone', 'ring incoming lock screen'), (_Page.bell, 'test', 'Send a test notification', 'not working check'),
  (_Page.look, 'mode', 'Light or dark', 'theme mode night'), (_Page.look, 'paints', 'Colours', 'theme color ocean forest grape rose clay'), (_Page.look, 'size', 'Text size', 'font big small letters'), (_Page.look, 'list', 'Chat list', 'home screen large list compact'), (_Page.look, 'stars', 'Stars at night', 'sky'), (_Page.look, 'black', 'Pure black', 'amoled oled dark battery'), (_Page.look, 'buzz', 'Vibrate on touch', 'haptic vibration'),
  (_Page.storage, 'quota', 'Storage used', 'space full files'), (_Page.storage, 'kept', 'Clear saved chats', 'cache offline device'), (_Page.storage, 'kept-files', 'Clear saved photos and files', 'cache device'), (_Page.storage, 'quality', 'Photo and video quality', 'hd compression size original'), (_Page.storage, 'less', 'Use less data', 'internet mobile saver'), (_Page.storage, 'auto', 'Download automatically', 'photos videos voice files'),
  (_Page.starred, 'all', 'Starred messages', 'star saved favourite favorite important bookmark'),
  (_Page.reminders, 'all', 'Reminders', 'remind me later alarm time notification'),
  (_Page.report, 'form', 'Report a problem', 'bug broken not working error crash help support feedback contact screenshot'), (_Page.about, 'version', 'Version', 'about update new source code'), (_Page.about, 'licences', 'Licences', 'open source fonts'),
];

class You extends StatefulWidget {
  const You({super.key});
  @override
  State<You> createState() => _YouState();
}

class _YouState extends State<You> {
  final _word = TextEditingController();
  late final _s = Home.of(context);
  @override
  void initState() {
    super.initState();
    _word.addListener(() => setState(() {}));
    scheduleMicrotask(() { if (!mounted) return; Safety.of(_s).load(); _s.loadUsage().ignore(); });
  }
  @override
  void dispose() { _word.dispose(); super.dispose(); }

  void _open(_Page to, [String? at]) { Buzz.selectionClick(); FocusManager.instance.primaryFocus?.unfocus(); Spot.aim = at; openPage(context, to.page); }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), skin = Home.skinOf(context);
    final words = _word.text.trim().toLowerCase().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
    final hits = words.isEmpty ? null : [for (final x in _places) if (words.every('${x.$3} ${x.$4} ${x.$1.title}'.toLowerCase().contains)) x];
    return PopScope(canPop: words.isEmpty, onPopInvokedWithResult: (did, _) { if (!did) _word.clear(); }, child: SetPage(title: 'Settings', children: [
      Container(height: 46, margin: const EdgeInsets.only(bottom: 12), padding: const EdgeInsets.only(left: 16, right: 4), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(23)), child: Row(children: [
        Ico('search', size: 20, colour: p.soft), const SizedBox(width: 11),
        Expanded(child: TextField(controller: _word, style: type(context, 17), textInputAction: TextInputAction.search, onSubmitted: (_) { if (hits?.firstOrNull case final x?) _open(x.$1, x.$2); }, decoration: InputDecoration.collapsed(hintText: 'Find a setting', hintStyle: type(context, 17, colour: p.soft)))),
        if (_word.text.isNotEmpty) Press(label: 'Clear', by: .85, onTap: _word.clear, child: SizedBox(width: 42, height: 42, child: Center(child: Ico('close', size: 18, colour: p.soft)))),
      ])),
      if (hits != null) Group(first: true, title: hits.isEmpty ? 'No setting with that name.' : null, children: [for (final (page, at, name, _) in hits) Opt(page.icon, page.tone, name, note: page.title, mark: words.first, onTap: () => _open(page, at))])
      else ListenableBuilder(listenable: Listenable.merge([_s, skin, Safety.of(_s), AppLock.it, _s.notices]), builder: (context, _) => _menu(context, p)),
    ]));
  }

  Widget _menu(BuildContext context, Palette p) {
    final s = _s, skin = Home.skinOf(context), safe = Safety.of(s), left = safe.left, used = s.usage?.used, hide = s.privacy;
    final hidden = [if (hide.hidePresence) 'online', if (hide.noReceipts) 'read receipts', if (hide.hideTyping) 'typing'];
    final mode = switch (skin.mode) { ThemeMode.system => 'same as phone', ThemeMode.light => 'light', ThemeMode.dark => 'dark' };
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Press(label: 'Edit your profile', by: .98, onTap: () => _open(_Page.profile), child: Container(
        padding: const EdgeInsets.fromLTRB(16, 13, 16, 13), decoration: BoxDecoration(color: Top.colour(p, s.myTint), borderRadius: BorderRadius.circular(26)),
        child: Row(children: [
          s.photo != null ? Face.person(s, s.username, size: 62) : Alive.of(s, s.username, size: 62), const SizedBox(width: 14),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 19, weight: FontWeight.w700, height: 1.25)),
            Text(s.about.isEmpty ? '@${s.username}' : s.about, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, colour: Color.lerp(p.soft, p.ink, .45))),
          ])),
          const SizedBox(width: 8), Ico('edit', size: 18, colour: p.ink), const SizedBox(width: 7), Padding(padding: const EdgeInsets.only(top: 2), child: Text('Edit', style: type(context, 16, weight: FontWeight.w700))),
        ]),
      )),
      MoodPick(s),
      Group(title: 'Safety', children: [
        Opt('shield', 155, 'Security', note: left == null ? ' ' : left == 0 ? 'All done' : '${safe.all - left} of ${safe.all} done', how: left == null ? Say.plain : left == 0 ? Say.good : Say.todo, onTap: () => _open(_Page.security)),
        Opt('eye', 220, 'Privacy', note: hidden.isEmpty ? 'Online, read receipts, blocked' : 'You hide: ${hidden.join(', ')}', onTap: () => _open(_Page.privacy)),
      ]),
      Group(title: 'App', children: [
        Opt('bell', 80, 'Notifications', note: switch (s.notices.health) { null => ' ', final h when !h.allowed => 'Turned off', final h when !h.free || !h.calls => 'One thing to fix', _ => 'On' }, how: switch (s.notices.health) { null => Say.plain, final h when h.allowed && h.free && h.calls => Say.good, _ => Say.todo }, onTap: () => _open(_Page.bell)),
        Opt('brush', 300, 'Appearance', note: '${paintName(skin.paint)} colours, $mode', onTap: () => _open(_Page.look)),
        Opt('folder', 255, 'Storage and data', note: used == null ? ' ' : used == 0 ? 'Nothing used yet' : '${sizeText(used)} used', onTap: () => _open(_Page.storage)),
      ]),
      Group(title: 'More', children: [
        Opt('star', 60, 'Starred messages', note: s.stars.count == 0 ? 'None yet' : '${s.stars.count} kept on this phone', onTap: () => _open(_Page.starred)),
        Opt('clock', 200, 'Reminders', note: s.reminders.count == 0 ? 'None set' : '${s.reminders.count} set', onTap: () => _open(_Page.reminders)),
        if (s.role != null) Opt('shield', 350, 'Admin', note: 'On a computer', onTap: () => say(context, 'Open Enclave on a computer to use the admin page.')),
        Opt('flag', 25, 'Report a problem', note: s.bugNews ? 'The team answered you' : 'Something not working? Tell the team', how: s.bugNews ? Say.good : Say.plain, onTap: () => _open(_Page.report)),
        Opt('info', 220, 'About', note: 'Version $appVersion', onTap: () => _open(_Page.about)),
        Opt('exit', 25, 'Log out', danger: true, onTap: () => leave(context)),
      ]),
    ]);
  }
}

Future<void> leave(BuildContext context) async {
  final s = Home.of(context), p = Palette.of(context);
  final yes = await showModalBottomSheet<bool>(context: context, showDragHandle: true, backgroundColor: p.sheet, builder: (context) => SafeArea(child: Padding(padding: const EdgeInsets.fromLTRB(24, 0, 24, 20), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    Center(child: Alive.of(s, s.username, size: 84, shut: true)),
    const SizedBox(height: 12),
    Text('Log out of this phone?', textAlign: TextAlign.center, style: type(context, 24, weight: FontWeight.w800)),
    Text(s.unsent ? 'Some messages have not been sent yet, and they will be lost.' : 'Your chats are removed from this phone. You will need your password to come back.', textAlign: TextAlign.center, style: type(context, 16.5, colour: p.soft)),
    const SizedBox(height: 20),
    Big('Log out', onTap: () => Navigator.pop(context, true)),
    const SizedBox(height: 10),
    Big('Stay', quiet: true, onTap: () => Navigator.pop(context, false)),
  ]))));
  if (yes == true) await s.signOut();
}

const _hour = 3600000;
const _lasts = [('1 hour', _hour), ('8 hours', 8 * _hour), ('No end', null)];

/// Aaj kaisa hai: aik dabane se apna kirdaar badal jata hai, aur doston ki list mein bhi. Chuna hua dobara dabao to hat jata hai.
class MoodPick extends StatefulWidget {
  const MoodPick(this.s, {super.key});
  final Store s;
  @override
  State<MoodPick> createState() => _MoodPickState();
}

class _MoodPickState extends State<MoodPick> {
  Store get s => widget.s;
  var _choose = false, _mine = false;
  Mood? _now; // server ke jawab se pehle hi dikh jata hai
  Timer? _ends;
  late int _last = () { final m = s.mood; if (moodNow(m) == null) return 1; return m!.until == null ? 2 : m.until! - DateTime.now().millisecondsSinceEpoch <= _hour ? 0 : 1; }();
  Mood? get _mood => _mine ? _now : s.mood;
  @override
  void dispose() { _ends?.cancel(); super.dispose(); }

  Future<void> _pick(String? id) async {
    Buzz.selectionClick();
    final time = _lasts[_last].$2, next = id == null ? null : (id: id, until: time == null ? null : DateTime.now().millisecondsSinceEpoch + time);
    setState(() { _mine = true; _now = next; if (id == null) _choose = false; });
    try { await s.saveProfile({'mood': next == null ? null : {'id': next.id, 'until': next.until}}); } catch (e) { if (mounted) say(context, errorText(e)); }
    if (mounted && identical(_now, next)) setState(() => _mine = false);
  }

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), mood = _mood, now = moodNow(mood), until = mood?.until;
    _ends?.cancel();
    if (now != null && until != null) _ends = Timer(Duration(milliseconds: (until - DateTime.now().millisecondsSinceEpoch).clamp(0, 86400000) + 50), () { if (mounted) setState(() {}); });
    return Padding(padding: const EdgeInsets.fromLTRB(6, 10, 6, 0), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        for (final MapEntry(key: id, value: name) in moods.entries) Press(label: now == id ? '$name. Press again to clear' : name, chosen: now == id, by: .86, onTap: () => _pick(now == id ? null : id), child: Padding(padding: const EdgeInsets.fromLTRB(0, 4, 2, 2), child: AnimatedOpacity(
          opacity: now == id ? 1 : .5, duration: const Duration(milliseconds: 180),
          child: AnimatedScale(scale: now == id ? 1.08 : .96, duration: Duration(milliseconds: calm(context) ? 0 : 300), curve: Curves.easeOutBack, child: Character(s.username, look: s.look, size: 44, mood: id)),
        ))),
        Expanded(child: Align(alignment: Alignment.centerRight, child: now == null ? Padding(padding: const EdgeInsets.only(right: 6, top: 2), child: Text('How are you?', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, colour: p.soft)))
            : Press(label: 'How long to show it', onTap: () { Buzz.selectionClick(); setState(() => _choose = !_choose); }, child: Padding(padding: const EdgeInsets.fromLTRB(4, 10, 2, 8), child: Row(mainAxisSize: MainAxisSize.min, children: [
                Flexible(child: Text(until == null ? 'no end' : 'until ${clock(until)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 15.5, weight: FontWeight.w600, colour: p.soft))), const SizedBox(width: 5),
                AnimatedRotation(turns: _choose ? .5 : 0, duration: const Duration(milliseconds: 200), child: Ico('down', size: 15, colour: p.soft)),
              ]))))),
      ]),
      AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 240), curve: Curves.easeOutCubic, alignment: Alignment.topCenter, child: now != null && _choose
          ? Padding(padding: const EdgeInsets.only(top: 6), child: Seg<int>(all: [for (final (i, (label, _)) in _lasts.indexed) (i, label)], now: _last, onTap: (i) { _last = i; _pick(now); setState(() => _choose = false); }))
          : const SizedBox(width: double.infinity)),
    ]));
  }
}
