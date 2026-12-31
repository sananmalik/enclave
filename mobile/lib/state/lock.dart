// App lock ka hisaab: PIN ka hash, ghalat koshishon ka intezar, aur kitni der bahar rehne par band. Sab kuch phone ki tijori mein, server ko kuch pata nahi. (web: lib/pin.ts, lib/local.ts)
import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../crypto/crypt.dart' as crypt;
import '../crypto/sodium.dart';
import '../native/phone.dart';
import 'store.dart' show Store;
import 'vault.dart';

const _mb = 19, _rounds = 2;
String _hash((String, String, int, int) x) => crypt.b64(sodium.argon2id(utf8.encode(x.$1), crypt.unb64(x.$2), rounds: x.$3, memory: x.$4 * 1048576));

/// Pehli do ghaltiyan muft, phir 5 second, 10, 20, ... zyada se zyada 5 minute.
int waitAfter(int n) => n < 3 ? 0 : min(5000 * pow(2, n - 3).toInt(), 300000);

class AppLock extends ChangeNotifier {
  AppLock._();
  static final it = AppLock._();
  static const shortest = 4, longest = 8, afters = {0: 'At once', 60000: '1 min', 300000: '5 min', 900000: '15 min'};

  /// Taala abhi laga hua hai (LockGuard batata hai): app ki baatein nazar nahi aatin.
  var shut = false;
  late Vault _vault;
  Map<String, dynamic>? _kept;
  var _old = false, _fails = 0, _until = 0;
  /// old: pehli app ka taala, jo phone ke apne lock se khulta tha. Jab tak PIN na lage waisa hi chalta hai.
  bool get old => _old;
  bool get on => _old || _kept != null;
  bool get finger => _kept?['finger'] == true;
  int get length => (_kept?['len'] as num? ?? 0).toInt();
  int get after => (_kept?['after'] as num? ?? 60000).toInt();
  int get waiting => max(0, _until - Store.now()); // ms

  Future<void> load(Vault vault) async {
    _vault = vault;
    _kept = null; _old = false; _fails = _until = 0;
    final raw = await vault.read('lock');
    if (raw == 'yes') { _old = true; }
    else if (raw != null) {
      try { final m = jsonDecode(raw) as Map<String, dynamic>; if (m['hash'] is String && m['salt'] is String) _kept = m; } catch (_) { /* neeche */ }
      if (_kept == null) _old = true; // kharab likhai: khula chhorne se behtar hai phone ka lock poochhna
    }
    final f = await vault.map('lock-fails');
    _fails = (f['n'] as num? ?? 0).toInt(); _until = (f['until'] as num? ?? 0).toInt();
    if (_until > Store.now() + 300000) _until = Store.now() + 300000; // phone ki ghari peeche ki gayi
    notifyListeners();
  }

  Future<void> _save() async {
    await _vault.write('lock', _kept == null ? (_old ? 'yes' : null) : jsonEncode(_kept));
    await Phone.cover(on);
    notifyListeners();
  }

  Future<void> set(String pin) async {
    final salt = crypt.b64(sodium.random(Sodium.salt));
    final hash = await compute(_hash, (pin, salt, _rounds, _mb));
    _kept = {'salt': salt, 'hash': hash, 'rounds': _rounds, 'mb': _mb, 'len': pin.length, 'finger': finger, 'after': after};
    _old = false;
    await right();
    await _save();
  }
  Future<bool> check(String pin) async {
    final k = _kept;
    if (k == null || waiting > 0) return false;
    final hash = await compute(_hash, (pin, k['salt'] as String, (k['rounds'] as num).toInt(), (k['mb'] as num).toInt())), kept = k['hash'] as String;
    var off = hash.length ^ kept.length;
    for (var i = 0; i < min(hash.length, kept.length); i++) { off |= hash.codeUnitAt(i) ^ kept.codeUnitAt(i); }
    return off == 0;
  }
  /// Ginti lock screen aur "turn off" dono ki aik hi, aur app band karne se bhi nahi mitti.
  Future<void> wrong() async {
    _fails++;
    final wait = waitAfter(_fails);
    _until = wait == 0 ? 0 : Store.now() + wait;
    notifyListeners();
    await _vault.write('lock-fails', jsonEncode({'n': _fails, 'until': _until}));
  }
  Future<void> right() async { if (_fails == 0 && _until == 0) return; _fails = _until = 0; notifyListeners(); await _vault.write('lock-fails', null); }

  Future<void> setFinger(bool yes) async { if (_kept == null) return; _kept = {..._kept!, 'finger': yes}; await _save(); }
  Future<void> setAfter(int ms) async { if (_kept == null) return; _kept = {..._kept!, 'after': ms}; await _save(); }
  Future<void> remove() async { _kept = null; _old = false; _fails = _until = 0; await _vault.write('lock-fails', null); await _save(); }
}
