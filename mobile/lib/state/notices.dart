// Notifications jab app band ho. Server aik khali ishara bhejta hai (Google ke zariye), aur phone khud poochh kar likhta hai ke kis ka message hai.
// Yahan sirf intezam: ijazat, pata server ko dena, naam aur mute Kotlin ko batana, aur dabayi hui notification par sahi jagah jana. Baqi Notices.kt aur Ring.kt. (web: state/notify.ts, public/sw.js)
import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../net/failure.dart';
import 'lock.dart';
import 'store.dart';

/// allowed: Android ki ijazat. google: Play services hain. free: phone ne app ko peeche band nahi rakha. calls: bandh phone par call khud khul sakti hai.
typedef Health = ({bool allowed, bool google, bool free, bool calls});

class Notices extends ChangeNotifier {
  Notices(this._s);
  final Store _s;
  static const _to = MethodChannel('enclave/notices');
  static Future<T?> _ask<T>(String what, [Map<String, Object?>? how]) async {
    try { return await _to.invokeMethod<T>(what, how); } on PlatformException { return null; } on MissingPluginException { return null; } // tests, ya phone ne inkaar kiya
  }

  Health? health;
  /// Server ke paas is phone ka pata hai. null: abhi maloom nahi.
  bool? on;
  @visibleForTesting String? address;
  /// App phone ke taale ke upar khuli hui hai, sirf call ke liye: chats nazar na aayein.
  final over = ValueNotifier(false);
  /// Dabayi hui notification: chat ka id, 'requests', 'join:...', 'team:...' ya 'remind:chat|id|cid'. Home screen ise khol kar khali kar deti hai.
  final open = ValueNotifier<String?>(null);
  /// Notification par "Answer" dabaya: ghanti app tak pohanchte hi uth jati hai.
  ({String id, int at})? _answer;

  // ---------- phone se khabar ----------
  var _heard = 0;
  Future<void> begin() async {
    _to.setMethodCallHandler((call) async {
      if (call.method == 'opened') _opened(call.arguments);
      if (call.method == 'over') _over(call.arguments == true);
    });
    AppLock.it.addListener(changed);
    _opened(await _ask<Object>('take'));
    _later = int.tryParse(await _s.vault.read('notices-later') ?? '') ?? 0;
  }
  void _opened(Object? raw) {
    if (raw is! Map) return;
    _over(raw['over'] == true);
    final n = raw['n'] as int? ?? 0;
    if (n <= _heard) return;
    _heard = n;
    if (raw['open'] case final String tag) open.value = tag;
    if (raw['call'] case final String id) {
      if (raw['answer'] == true) _answer = (id: id, at: Store.now());
      if (_s.calls.now?.small ?? false) _s.calls.shrink(false);
      picked();
    }
  }
  void _over(bool yes) {
    if (over.value == yes) return;
    over.value = yes;
    if (!yes && _s.current != null) _s.markRead(_s.current!);
  }
  /// Notification par "Answer" dab chuka tha aur ghanti ab yahan hai. App par taala ho to pehle woh khule.
  void picked() {
    final a = _answer, c = _s.calls.now;
    if (a == null) return;
    if (Store.now() - a.at > 45000) { _answer = null; return; }
    if (c == null || !c.coming || !(c.id == a.id || c.isGroup) || AppLock.it.shut) return;
    _answer = null;
    unawaited(_s.calls.answer());
  }
  /// Dart ne chats chhupa li: neela parda hat sakta hai.
  void covered() => unawaited(_ask<void>('covered'));
  Future<bool> unlock() async => await _ask<bool>('unlock') ?? true;
  /// Call khatam: phone ka taala phir upar.
  void leaveLock() => unawaited(_ask<void>('leave'));

  // ---------- home par yaad dihani ----------
  var _later = 0;
  bool get shouldAsk => health != null && !health!.allowed && health!.google && _s.phase == Phase.inside && Store.now() > _later;
  void notNow() { _later = Store.now() + 14 * 86400000; notifyListeners(); unawaited(_s.vault.write('notices-later', '$_later')); }

  // ---------- intezam ----------
  Future<void> look() async {
    final m = await _ask<Map<Object?, Object?>>('health');
    if (m == null) return;
    final now = (allowed: m['allowed'] == true, google: m['google'] == true, free: m['free'] == true, calls: m['calls'] == true);
    if (now == health) return;
    final could = health?.allowed;
    health = now;
    notifyListeners();
    if (could == false && now.allowed) unawaited(keepUp());
  }
  Future<bool> ask() async { await _ask<bool>('ask'); await look(); return health?.allowed ?? false; }
  void settings(String what) => unawaited(_ask<void>('settings', {'what': what}));

  String _told = '', _sent = '';
  var _tries = 0;
  Future<void>? _job;
  Timer? _again, _soon;
  static const _waits = [5, 30, 120, 600];
  /// Server ko is phone ka pata do, aur Kotlin ko naam. Jitni dafa bulao, kaam sirf badalne par hota hai.
  Future<void> keepUp() => _job ??= _keepUp().whenComplete(() => _job = null);
  Future<void> _keepUp() async {
    final key = _s.pushKey;
    if (key == null || _s.username.isEmpty) return;
    _key = key;
    try {
      await look();
      final h = health;
      if (h == null || !h.allowed || !h.google) return _set(false);
      final who = _s.server.sid, muted = [for (final c in _s.chats.values) if (_s.keep.isQuiet(c.id)) c.id], now = jsonEncode([key, who, muted..sort()]);
      await _tell();
      if (now == _sent) return;
      String? to;
      for (var turn = 0; ; turn++) {
        to = await _ask<String>('register', {'key': key});
        if (to == null) throw const Failure('offline');
        if (_s.server.sid != who || who == null) return; // is dauran log out
        if ((await _s.server.post('push', {'endpoint': to, 'muted': muted}))['gone'] != true) break;
        await _ask<void>('drop', {'key': key}); // Google yeh pata band kar chuka: foran naya
        if (turn > 0) throw const Failure('offline');
      }
      _sent = now;
      address = to;
      _tries = 0;
      _set(true);
    } on Failure {
      if (_sent.isEmpty) _set(false);
      _again?.cancel();
      if (_tries < _waits.length) _again = Timer(Duration(seconds: _waits[_tries++]), keepUp);
    }
  }
  void _set(bool yes) { if (on == yes) return; on = yes; notifyListeners(); }

  /// Yeh sab phone ki tijori wali chabi se band ho kar rakha jata hai. App par taala ho to naam notification mein nahi likhe jate.
  Future<void> _tell() async {
    final sid = _s.server.sid;
    if (sid == null || _s.username.isEmpty) return;
    final all = jsonEncode({'server': _s.server.base.origin, 'sid': sid, 'hide': AppLock.it.on, 'chats': [for (final c in _s.chats.values) {'id': c.id, 'name': _s.titleOf(c), 'muted': _s.keep.isQuiet(c.id)}]});
    if (all == _told) return;
    _told = all;
    await _ask<void>('keep', {'all': all});
  }
  /// Chats, naam ya taala badla. Bar bar ki tabdeeliyan aik sath.
  void changed() {
    if (_s.username.isEmpty || (_soon?.isActive ?? false)) return;
    _soon = Timer(const Duration(seconds: 1), () async { unawaited(_s.reminders.hand()); await _job; await keepUp(); seen(); });
  }
  /// App saamne hai aur list taaza: parhi hui chat ki notification hat jati hai.
  void seen() {
    if (_s.inBack || over.value || _s.offline || !_s.server.isLive || health?.allowed != true) return;
    unawaited(_ask<void>('seen', {
      'open': [for (final c in _s.chats.values) if (c.unread > 0) c.id, if (_s.requests.isNotEmpty) 'requests', for (final c in _s.chats.values) if (c.asking.isNotEmpty) 'join:${c.id}'],
      'last': [0, for (final c in _s.chats.values) c.last?.ts ?? 0].reduce((a, b) => a > b ? a : b),
    }));
  }
  /// Settings ka test: server se usi raste jis se asli khabar aati hai.
  Future<bool> test() async {
    Future<bool> go() async { await _ask<void>('test'); return ((await _s.server.post('test-notification', {}))['sent'] as num? ?? 0) > 0; }
    if (await go()) return true;
    await _job;
    _sent = ''; // pata purana tha
    await keepUp();
    return on == true && await go();
  }

  /// Log out: is phone par kuch na rahe, aur is ka pata bhi khatam.
  void forget() {
    _again?.cancel(); _soon?.cancel();
    final had = _told.isNotEmpty;
    _told = _sent = ''; _answer = null; on = null; _tries = 0; open.value = null;
    if (had) unawaited(_ask<void>('forget', {'key': _key}));
    notifyListeners();
  }
  String? _key; // log out ke waqt list ja chuki hoti hai
  @override
  void dispose() { AppLock.it.removeListener(changed); _again?.cancel(); _soon?.cancel(); super.dispose(); }
}
