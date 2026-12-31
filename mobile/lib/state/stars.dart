// Sitara lage messages. Nakal sirf isi phone par, meri apni chabi se band: server ko pata nahi, aur log out ke baad koi khol nahi sakta. (web: actions.ts toggleStar, local.ts Star)
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../crypto/crypt.dart' as crypt;
import '../crypto/crypt.dart' show Json;
import '../crypto/sodium.dart';
import 'models.dart';
import 'read.dart';
import 'store.dart';

const mostStars = 300;

class Stars {
  Stars(this._s);
  final Store _s;
  final _all = <String, Json>{}; // cid -> {at, id, box, key}: chat, bhejne wala aur likhai andar band; id sirf server ka number, mitne par dhoondne ke liye
  Future<void> _line = Future.value();
  var _who = '';

  /// Fehrist ka folder: log out par nahi mitta, kyun ke chabi ke baghair khulta hi nahi.
  static Directory? _room(Store s) => s.home == null ? null : Directory('${s.home!.path}-stars');
  File? get _file => _room(_s) == null ? null : File('${_room(_s)!.path}/${crypt.b64(sodium.hash(16, utf8.encode('stars|$_who')))}');

  int get count => _all.length;
  bool has(String cid) => _all.containsKey(cid);

  Future<void> begin() async {
    _who = _s.username;
    _all.clear();
    await _line;
    try {
      final raw = jsonDecode(await _file!.readAsString());
      if (raw is Json) { for (final MapEntry(:key, :value) in raw.entries) { if (value is Json && value['at'] is num) _all[key] = value; } }
    } catch (_) { /* abhi koi nahi */ }
  }
  void clear() { _all.clear(); _who = ''; }
  void _keep() {
    final file = _file, text = jsonEncode(_all);
    if (file == null) return;
    _line = _line.then((_) async {
      try {
        await file.parent.create(recursive: true);
        final draft = File('${file.path}.new');
        await draft.writeAsString(text, flush: true);
        await draft.rename(file.path);
      } on IOException { /* jagah nahi */ }
    });
  }

  static bool can(Item i) => i.id != null && i.content != null && !i.content!.deleted && !i.content!.once && i.content!.kind != 'game' && i.content!.kind != 'call';
  /// Jawab: ab laga hua hai.
  bool toggle(Item i) {
    if (has(i.cid)) { drop([i.cid]); return false; }
    if (!can(i) || _who.isEmpty) return false;
    final sealed = crypt.seal({'chat': i.chat, 'id': i.id, 'from': i.from, 'ts': i.ts, 'content': rawOf(i.content!)}, from: _who, chat: 'starred', cid: i.cid, to: [crypt.Recipient(_who, _s.eyes.self)]);
    _all[i.cid] = {'at': Store.now(), 'id': i.id, 'box': sealed['box'], 'key': (sealed['keys'] as Json)[_who]};
    if (_all.length > mostStars) { for (final old in _byTime().skip(mostStars).toList()) { _all.remove(old); } }
    _keep();
    _s.told();
    return true;
  }
  void drop(Iterable<String> cids) {
    var hit = false;
    for (final c in cids) { hit = _all.remove(c) != null || hit; }
    if (!hit) return;
    _keep();
    _s.told();
  }
  void dropId(int id) => drop([for (final MapEntry(:key, :value) in _all.entries) if (value['id'] == id) key]);
  List<String> _byTime() => _all.keys.toList()..sort((a, b) => (_all[b]!['at'] as num).compareTo(_all[a]!['at'] as num));

  /// Naya sitara pehle. Kholna sirf safha khulne par.
  List<Item> open() => [for (final cid in _byTime()) ?_read(cid)];
  Item? _read(String cid) {
    final x = _all[cid]!, c = crypt.unseal({'cid': cid, 'box': x['box'], 'key': x['key']}, from: _who, chat: 'starred', shared: _s.eyes.self);
    if (c == null || c['chat'] is! String || c['from'] is! String || c['ts'] is! int || c['id'] is! int) return null;
    final content = c['content'];
    return Item(id: c['id'] as int, chat: c['chat'] as String, cid: cid, from: c['from'] as String, ts: c['ts'] as int, content: content is Json ? checked(content) : null);
  }

  /// Account mit gaya, ya is phone par koi aur aaya.
  static Future<void> wipe(Store s) async { try { final room = _room(s); if (room != null && await room.exists()) await room.delete(recursive: true); } on IOException { /* agli dafa */ } }
}
