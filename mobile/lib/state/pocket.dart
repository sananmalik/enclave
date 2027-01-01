// Is phone ki choti fehristein (sitare, yaad dihaniyan): meri apni chabi se band, server ko pata nahi, aur log out ke baad koi khol nahi sakta.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';

import '../crypto/crypt.dart' as crypt;
import '../crypto/crypt.dart' show Json;
import '../crypto/sodium.dart';
import 'store.dart';

abstract class Pocket {
  Pocket(this.s, this._file, this._seal);
  final Store s;
  final String _file, _seal; // file ka naam, aur dabbe ki mohar: aik fehrist ka dabba doosri mein nahi khulta
  /// message ka cid -> {at, id, box, key}. Kholne layak baatein andar band; id sirf server ka number, mitne par dhoondne ke liye.
  @protected final all = <String, Json>{};
  @protected var who = '';
  Future<void> _line = Future.value();

  /// Log out par nahi mitta, kyun ke chabi ke baghair khulta hi nahi.
  static Directory? _room(Store s) => s.home == null ? null : Directory('${s.home!.path}-stars');
  File? get _place => _room(s) == null ? null : File('${_room(s)!.path}/${crypt.b64(sodium.hash(16, utf8.encode('$_file|$who')))}');

  int get count => all.length;
  bool has(String cid) => all.containsKey(cid);

  Future<void> begin() async {
    who = s.username;
    all.clear();
    await _line;
    try {
      final raw = jsonDecode(await _place!.readAsString());
      if (raw is Json) { for (final MapEntry(:key, :value) in raw.entries) { if (value is Json && value['at'] is num) all[key] = value; } }
    } catch (_) { /* abhi koi nahi */ }
  }
  void clear() { all.clear(); who = ''; }

  @protected void put(String cid, int at, int? id, Json inside) {
    final sealed = crypt.seal(inside, from: who, chat: _seal, cid: cid, to: [crypt.Recipient(who, s.eyes.self)]);
    all[cid] = {'at': at, 'id': id, 'box': sealed['box'], 'key': (sealed['keys'] as Json)[who]};
  }
  @protected Json? look(String cid) => crypt.unseal({'cid': cid, 'box': all[cid]!['box'], 'key': all[cid]!['key']}, from: who, chat: _seal, shared: s.eyes.self);

  void drop(Iterable<String> cids) {
    var hit = false;
    for (final c in cids) { hit = all.remove(c) != null || hit; }
    if (hit) changed();
  }
  void dropId(int id) => drop([for (final MapEntry(:key, :value) in all.entries) if (value['id'] == id) key]);

  @protected void changed() {
    final file = _place, text = jsonEncode(all);
    s.told();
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

  /// Account mit gaya, ya is phone par koi aur aaya: dono fehristein jati hain.
  static Future<void> wipe(Store s) async { try { final room = _room(s); if (room != null && await room.exists()) await room.delete(recursive: true); } on IOException { /* agli dafa */ } }
}
