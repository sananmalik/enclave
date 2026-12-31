// Settings > Security: kya mehfooz hai, kya baqi hai, aur account kahan kahan khula hai. (web: dialogs/SetSecurity.tsx)
import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/buzz.dart';
import '../look/character.dart' show PentagonBorder;
import '../look/face.dart';
import '../look/ico.dart';
import '../look/look.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/lock.dart';
import '../state/store.dart';
import 'account.dart';
import 'info.dart' show sure;
import 'lock.dart';
import 'pin.dart';
import 'profile.dart';

typedef Device = ({String id, int created, String device, bool here});
typedef Guard = ({String id, String icon, String title, String note, bool ok, String tip, String button});

/// Hifazat ke qadam: kaun se ho gaye. Jo cheez is phone ya server par ho hi nahi sakti, woh ginti mein nahi.
class Safety extends ChangeNotifier {
  Safety._(this._s);
  static final _all = Expando<Safety>();
  static Safety of(Store s) => _all[s] ??= Safety._(s);
  final Store _s;
  List<Device>? list;
  String error = '';
  Set<String> _mine = {};
  var finger = false; // phone mein ungli lagi hui hai
  String _who = '';

  Future<void> load() async {
    final who = _s.username;
    if (_who != who) { _who = who; list = null; _mine = {}; }
    error = '';
    try {
      final kept = await _s.vault.map('my-devices');
      _mine = {for (final x in kept[who] as List? ?? const []) '$x'};
      finger = await Finger.can();
      final all = await _s.devices();
      if (_s.username != who) return;
      list = all..sort((a, b) => a.here ? -1 : b.here ? 1 : b.created.compareTo(a.created));
    } catch (e) { error = errorText(e); }
    notifyListeners();
  }
  /// Jis ko maine abhi tak "mera" nahi kaha. Yeh phone khud hamesha mera hai.
  bool strange(Device d) => !d.here && !_mine.contains(d.id);
  int get news => (list ?? const []).where(strange).length;
  Future<void> allMine() async {
    _mine = {for (final d in list ?? const <Device>[]) d.id};
    notifyListeners();
    final kept = await _s.vault.map('my-devices');
    await _s.vault.write('my-devices', jsonEncode({...kept, _who: [..._mine]}));
  }

  /// null: devices ki fehrist abhi aa rahi hai.
  List<Guard>? get guards {
    final l = list, lock = AppLock.it, n = news, email = _s.email ?? '';
    if (l == null && error.isEmpty) return null;
    return [
      (id: 'devices', icon: 'laptop', title: 'Devices', ok: l != null && n == 0, note: l == null ? 'Could not check' : n > 0 ? '$n to check' : l.length == 1 ? 'Only this one' : '${l.length}, all yours',
          tip: n == 1 ? 'Your account is open on a device you have not checked yet.' : 'Your account is open on devices you have not checked yet.', button: 'Check devices'),
      (id: 'lock', icon: 'lock', title: 'App lock', ok: lock.on, note: !lock.on ? 'Off' : lock.after == 0 ? 'On, at once' : 'On, after ${AppLock.afters[lock.after]}', tip: 'Ask for a PIN, so that nobody else can open Enclave on this phone.', button: 'Turn on app lock'),
      if (finger || lock.finger) (id: 'finger', icon: 'finger', title: 'Fingerprint', ok: lock.finger || lock.old, note: lock.finger || lock.old ? 'On' : 'Off', tip: 'Open Enclave faster with your fingerprint. Your PIN keeps working too.', button: lock.on ? 'Turn it on' : 'Turn on app lock'),
      if (_s.hasMail) (id: 'email', icon: 'letter', title: 'Email', ok: email.isNotEmpty, note: email.isEmpty ? 'Not added' : 'Added', tip: 'Add your email, and a forgotten password does not lock you out.', button: 'Add email'),
    ];
  }
  int get all => guards?.length ?? 0;
  int? get left => guards?.where((g) => !g.ok).length;
}

const _first = ['email', 'devices', 'lock', 'finger']; // jo na ho to sab se zyada nuqsan
const _past = 3;

String deviceName(String agent) {
  bool has(String what) => RegExp(what, caseSensitive: false).hasMatch(agent);
  final os = has('Android') ? 'Android' : has('iPhone|iPad|iPod') ? 'iOS' : has('Windows') ? 'Windows' : has('Mac OS X|Macintosh') ? 'macOS' : has('CrOS') ? 'ChromeOS' : has('Linux') ? 'Linux' : '';
  final app = has(r'Baithak|Enclave|; wv\)') ? 'Enclave app' : has('Edg/') ? 'Edge' : has('OPR/|Opera') ? 'Opera' : has('Firefox/|FxiOS') ? 'Firefox' : has('Chrome/|CriOS') ? 'Chrome' : has('Safari/') ? 'Safari' : '';
  return app.isNotEmpty && os.isNotEmpty ? '$app on $os' : app.isNotEmpty ? app : os.isNotEmpty ? os : 'Unknown device';
}
String _when(int ts) => '${dayName(ts)} ${clock(ts)}';

const _what = {
  'login': ('Logged in', 0), 'signup': ('Created the account', 0), 'portal': ('Opened the admin portal', 0),
  'password': ('Changed the password', 1), 'reset': ('Set a new password with a code by email', 1), 'email': ('Changed the email address', 1),
  'wrong': ('Wrong password', 2), 'wrong-code': ('Wrong code from an email', 2), 'wrong-again': ('Wrong password while logged in', 2),
  'held': ('Stopped for 15 minutes after too many tries', 2), 'suspended': ('Tried to log in while suspended', 2), 'refused': ('Refused, the address is blocked', 2),
};
/// Aam mulk; baqi apne do harfi nishan se.
const _places = {'PK': 'Pakistan', 'KR': 'South Korea', 'IN': 'India', 'AE': 'United Arab Emirates', 'SA': 'Saudi Arabia', 'GB': 'United Kingdom', 'US': 'United States', 'CA': 'Canada', 'DE': 'Germany', 'FR': 'France', 'NL': 'Netherlands', 'TR': 'Türkiye', 'QA': 'Qatar', 'OM': 'Oman', 'KW': 'Kuwait', 'BH': 'Bahrain', 'BD': 'Bangladesh', 'CN': 'China', 'JP': 'Japan', 'SG': 'Singapore', 'MY': 'Malaysia', 'AU': 'Australia', 'IT': 'Italy', 'ES': 'Spain', 'T1': 'Tor network'};

class Security extends StatefulWidget {
  const Security({super.key});
  @override
  State<Security> createState() => _SecurityState();
}

class _SecurityState extends State<Security> with Work {
  late final _s = Home.of(context), _safe = Safety.of(_s);
  final _lock = AppLock.it, _keys = {for (final id in const ['devices', 'lock', 'email']) id: GlobalKey()};
  ({List<({int id, int ts, String what, String ip, String place, String device, bool known})> rows, int days})? _log;
  var _every = false;
  @override
  void initState() { super.initState(); scheduleMicrotask(() { if (!mounted) return; _safe.load(); _read(); }); }
  void _read() => _s.myLog().then((l) { if (mounted) setState(() => _log = l); }, onError: (_) {}); // purana server ho to yeh hissa nahi dikhta

  void _show(String id) { if (_keys[id == 'finger' ? 'lock' : id]?.currentContext case final c?) Scrollable.ensureVisible(c, alignment: .2, duration: Duration(milliseconds: calm(context) ? 0 : 420), curve: Curves.easeOutCubic); }
  void _run(Guard g) {
    if (g.ok) return _show(g.id);
    switch (g.id) {
      case 'devices': _show('devices');
      case 'email': openPage(context, const EmailPage());
      case 'finger' when _lock.on: _finger();
      default: showPin(context, PinJob.on);
    }
  }
  Future<void> _finger() => work(() async {
    if (_lock.finger) return _lock.setFinger(false);
    if (await Finger.ask('Turn on fingerprint', only: true) != true) throw const Failure('local', text: 'That did not work. Check that it is set up on this phone, then try again.');
    await _lock.setFinger(true);
    Buzz.mediumImpact();
  });
  /// Pehli app ka taala PIN ke baghair tha: hatane ya PIN lagane se pehle phone ka lock poochha jata hai.
  Future<void> _old(bool off) => work(() async {
    if (await Finger.ask(off ? 'Turn off the app lock' : 'Choose a PIN for Enclave') != true) throw const Failure('local', text: 'That did not work. Try again.');
    if (off) { await _lock.remove(); } else if (mounted) { await showPin(context, PinJob.on); }
  });
  Future<void> _end(Device d) async {
    if (!await sure(context, 'Log out ${deviceName(d.device)}?', 'It will need the password to come back.', 'Log out')) return;
    await work(() async { await _s.endDevice(d.id); if (mounted) say(context, 'Logged out'); await _safe.load(); _read(); });
  }
  Future<void> _endAll() async {
    if (!await sure(context, 'Log out all other devices?', 'Every device except this one will need the password to come back.', 'Log out all')) return;
    await work(() async { await _s.endDevice(null); if (mounted) say(context, 'All other devices are logged out'); await _safe.load(); _read(); });
  }

  @override
  Widget build(BuildContext context) => SetPage(title: 'Security', children: [ListenableBuilder(listenable: Listenable.merge([_s, _safe, _lock]), builder: (context, _) {
        final p = Palette.of(context), guards = _safe.guards;
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (guards == null) const Top(tint: 2, child: SizedBox(height: 96, child: Waiting(rows: 1))) else ...[_status(p, guards), const SizedBox(height: 11), _cards(p, guards)],
          KeyedSubtree(key: _keys['lock'], child: _lockGroup()),
          KeyedSubtree(key: _keys['email'], child: Group(title: 'Your account', children: [
            Spot('password', child: Opt('key', 40, 'Change password', onTap: () => openPage(context, const NewPassword()))),
            if (_s.hasMail) Spot('email', child: Opt('letter', 300, 'Email', note: (_s.email ?? '').isEmpty ? 'Not added' : _s.email, how: (_s.email ?? '').isEmpty ? Say.todo : Say.plain, onTap: () => openPage(context, const EmailPage()))),
          ])),
          KeyedSubtree(key: _keys['devices'], child: Spot('devices', child: _devices())),
          if (_log case final l? when l.rows.isNotEmpty) Spot('log', child: _past3(p, l.rows, l.days)),
        ]);
      })]);

  Widget _status(Palette p, List<Guard> guards) {
    final done = guards.where((g) => g.ok).length, near = done >= guards.length - 1, tint = near ? 2 : 1;
    final next = [for (final id in _first) ...guards.where((g) => g.id == id && !g.ok)].firstOrNull;
    final l = _s.look ?? Look.born(_s.username);
    return Top(tint: tint, pad: const EdgeInsets.fromLTRB(16, 16, 16, 16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Alive(_s.username, look: Look(eyes: l.eyes, mouth: l.mouth, mark: l.mark, hat: l.hat, colour: tint), size: 74, glad: near), const SizedBox(width: 15),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(next == null ? 'Everything here is on' : near ? 'Almost fully protected' : 'A few steps to go', style: type(context, 19, weight: FontWeight.w700, height: 1.25)),
          const SizedBox(height: 2),
          Text(next?.tip ?? 'Your account and this phone are well protected.', style: type(context, 16, height: 1.35, colour: p.ink.withValues(alpha: .84))),
          const SizedBox(height: 11),
          Semantics(label: '$done of ${guards.length} done', child: Row(children: [for (var i = 0; i < guards.length; i++) Expanded(child: AnimatedContainer(
            duration: const Duration(milliseconds: 300), height: 8, margin: EdgeInsets.only(left: i > 0 ? 6 : 0),
            decoration: BoxDecoration(color: i >= done ? p.ink.withValues(alpha: .15) : p.isDark ? Palette.friends[tint] : Color.lerp(Palette.friends[tint], const Color(0xff0b3d22), .46), borderRadius: BorderRadius.circular(4)),
          ))])),
        ])),
      ]),
      if (next != null) ...[const SizedBox(height: 13), Pill(next.button, main: true, wide: true, high: 46, onTap: () => _run(next))],
    ]));
  }

  Widget _cards(Palette p, List<Guard> guards) {
    Widget one(Guard g) => Expanded(child: Press(label: '${g.title}, ${g.note}', by: .96, onTap: () { Buzz.selectionClick(); _run(g); }, child: Container(
          padding: const EdgeInsets.fromLTRB(16, 14, 12, 12), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(24)),
          child: Stack(children: [
            Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Ico(g.icon, size: 25, colour: p.ink), const SizedBox(height: 8),
              Text(g.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w700, height: 1.3)),
              Text(g.note, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14.5, colour: p.soft, height: 1.3)),
            ]),
            Positioned(right: 0, top: 0, child: Pop(key: ValueKey(g.ok), child: Container(width: 31, height: 30, alignment: const Alignment(0, .15), decoration: ShapeDecoration(shape: const PentagonBorder(), color: g.ok ? const Color(0xff24764b) : p.lamp), child: Ico(g.ok ? 'one' : 'plus', size: 17, width: 3, colour: g.ok ? Colors.white : p.onLamp)))),
          ]),
        )));
    return Column(children: [for (var i = 0; i < guards.length; i += 2) Padding(padding: EdgeInsets.only(top: i > 0 ? 11 : 0), child: Row(children: [one(guards[i]), if (i + 1 < guards.length) ...[const SizedBox(width: 11), one(guards[i + 1])]]))]);
  }

  Widget _lockGroup() {
    if (_lock.old) {
      return Group(title: 'App lock', hint: 'Now your phone’s own lock opens Enclave. With a PIN of its own, someone who knows your phone PIN still cannot read your chats.', children: [
        Spot('lock', child: Turn('lock', 155, 'Lock Enclave', on: true, able: !busy, onTap: () => _old(true))),
        Opt('key', 40, 'Choose a PIN for Enclave', onTap: () => _old(false)),
        Opt('shield', 220, 'Lock now', arrow: false, onTap: LockGuard.now),
      ]);
    }
    return Group(title: 'App lock', hint: _lock.on ? null : 'Keeps your chats private if someone else picks up this phone.${_safe.finger ? ' After the PIN, you can add your fingerprint.' : ''}', children: [
      Spot('lock', child: Turn('lock', 155, 'Ask for a PIN when Enclave opens', on: _lock.on, onTap: () => showPin(context, _lock.on ? PinJob.off : PinJob.on))),
      if (_lock.on) ...[
        if (_safe.finger || _lock.finger) Turn('finger', 185, 'Unlock with your fingerprint', on: _lock.finger, able: !busy, onTap: _finger),
        Padding(padding: const EdgeInsets.fromLTRB(11, 8, 11, 8), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Lock after being away for', style: type(context, 15.5, colour: Palette.of(context).soft)), const SizedBox(height: 7),
          Seg<int>(lamp: true, all: [for (final MapEntry(:key, :value) in AppLock.afters.entries) (key, value)], now: _lock.after, onTap: _lock.setAfter),
        ])),
        Opt('edit', 255, 'Change PIN', onTap: () => showPin(context, PinJob.change)),
        Opt('shield', 220, 'Lock now', arrow: false, onTap: LockGuard.now),
      ],
    ]);
  }

  Widget _devices() {
    final list = _safe.list, news = _safe.news;
    return Group(title: 'Where you are logged in', hint: 'If you see a device you do not know, log it out and change your password.', children: [
      if (list == null && _safe.error.isEmpty) const Waiting(),
      if (list == null && _safe.error.isNotEmpty) Opt('info', 25, _safe.error, end: Pill('Try again', high: 36, onTap: _safe.load)),
      for (final d in list ?? const <Device>[]) Opt(RegExp('Android|iPhone|iPad|Mobile').hasMatch(d.device) ? 'phone' : 'laptop', _safe.strange(d) ? 80 : 220, deviceName(d.device),
          how: d.here ? Say.good : _safe.strange(d) ? Say.todo : Say.plain, note: d.here ? 'This phone' : '${_safe.strange(d) ? 'Is this you? ' : ''}${d.created > 0 ? 'Logged in ${_when(d.created)}' : 'Logged in earlier'}',
          end: d.here ? null : Pill('Log out', high: 36, onTap: busy ? null : () => _end(d))),
      if (news > 0) Opt('one', 155, news == 1 ? 'Yes, that device is mine' : 'Yes, all of these are mine', arrow: false, onTap: () { Buzz.mediumImpact(); _safe.allMine(); }),
      if ((list?.length ?? 0) > 1) Opt('exit', 25, 'Log out all other devices', danger: true, onTap: busy ? null : _endAll),
    ]);
  }

  Widget _past3(Palette p, List<({int id, int ts, String what, String ip, String place, String device, bool known})> rows, int days) => Group(
        title: 'What happened on your account', hint: 'Kept for $days days. The owner and admins of this server can see it too.', children: [
          for (final r in _every ? rows : rows.take(_past)) () {
            final (text, tone) = r.what == 'login' && !r.known ? ('Logged in on a new device', 1) : _what[r.what] ?? (r.what, 1);
            return Padding(padding: const EdgeInsets.fromLTRB(26, 9, 11, 9), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(width: 10, height: 10, margin: const EdgeInsets.only(top: 6, right: 28), decoration: BoxDecoration(color: switch (tone) { 0 => p.isDark ? Palette.friends[3] : const Color(0xff12a195), 1 => p.lamp, _ => p.wrong }, shape: BoxShape.circle)),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(text, style: type(context, 17, weight: FontWeight.w600, height: 1.25)),
                Text([_when(r.ts), deviceName(r.device), if (r.place.isNotEmpty) _places[r.place] ?? r.place, if (r.ip.isNotEmpty) r.ip.contains(':') ? '${r.ip}::/64' : r.ip].join(' · '), style: type(context, 14.5, colour: p.soft, height: 1.3)),
              ])),
            ]));
          }(),
          if (rows.length > _past && !_every) Opt('down', 255, 'Show all ${rows.length}', arrow: false, onTap: () => setState(() => _every = true)),
        ]);
}
