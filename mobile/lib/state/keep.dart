// Chats ko apni marzi se rakhna. Samne lagana, archive, mute, "na parha" aur mitayi hui: sirf is phone par, website ki tarah.
// Apne rakhe hue naam, folders aur parday: sab devices par, magar dabba meri apni chabi se band, server nahi khol sakta. (web: lib/local.ts, state/things.ts)
import 'dart:async';
import 'dart:convert';

import '../crypto/crypt.dart' as crypt;
import '../net/failure.dart';
import 'format.dart' show jsonText;
import 'store.dart';
import 'things.dart';

const maxFolders = 12;
const wallpapers = {'': 'None', 'dots': 'Dots', 'grid': 'Grid', 'waves': 'Waves', 'stars': 'Stars', 'sun': 'Sunset'};

class Keep {
  Keep(this._s);
  final Store _s;
  static const _local = ['front', 'archived', 'muted', 'marked', 'removed'];
  final _marks = <String, Map<String, int>>{for (final k in _local) k: {}};
  var _things = <String, Thing>{};

  bool isFront(String chat) => _marks['front']!.containsKey(chat);
  bool isStored(String chat) => _marks['archived']!.containsKey(chat);
  bool isQuiet(String chat) => _marks['muted']!.containsKey(chat);
  bool isMarked(String chat) => _marks['marked']!.containsKey(chat);
  /// Mitayi hui chat list mein nahi, jab tak us ke baad naya message na aaye.
  bool isGone(Chat c) { final n = _marks['removed']![c.id]; return n != null && (c.last?.id ?? 0) <= n; }
  bool get anyStored => _marks['archived']!.keys.any(_s.chats.containsKey);

  String? nickname(String who) => _things['nicknames/$who']?.value as String?;
  /// Chat ka parda: khali, ya `wallpapers` mein se aik. Anjaan naam (naye version ka) khali samjho.
  String wallpaper(String chat) => switch (_things['wallpapers/$chat']?.value) { final String id when wallpapers.containsKey(id) => id, _ => '' };
  List<(String, Folder)> get folders => [for (final e in _things.entries) if (e.value.value case final Folder f) (e.key.substring(8), f)]..sort((a, b) => a.$2.at.compareTo(b.$2.at));

  Future<void> begin() async {
    for (final k in _local) { _marks[k] = {for (final e in (await _s.vault.map(k)).entries) if (e.value is num) e.key: (e.value as num).toInt()}; }
    final kept = await _s.vault.map('things');
    _things = readThings(kept['list']);
    _n = (kept['n'] as num?)?.toInt() ?? -1;
    _due = kept['due'] == true;
  }
  void clear() { _timer?.cancel(); _latest = _n = -1; _due = false; _heard = null; _things = {}; for (final k in _local) { _marks[k] = {}; } }
  static List<String> get vaultKeys => const [..._local, 'things'];

  void _mark(String kind, String chat, int? value) {
    if (value == null) { _marks[kind]!.remove(chat); } else { _marks[kind]![chat] = value; }
    unawaited(_s.vault.write(kind, jsonText(_marks[kind]!)));
    _s.told();
  }
  static int get _now => DateTime.now().millisecondsSinceEpoch;
  void front(String chat, bool on) => _mark('front', chat, on ? _now : null);
  void store(String chat, bool on) => _mark('archived', chat, on ? _now : null);
  void quiet(String chat, bool on) => _mark('muted', chat, on ? _now : null);
  void mark(String chat, bool on) => _mark('marked', chat, on ? _now : null);
  void removed(String chat, int last) => _mark('removed', chat, last);

  // ---------- sab devices par ----------
  /// Khali naam: apna rakha hua naam hat gaya.
  void name(String who, String nick) { final t = nick.trim(); _change('nicknames/$who', t.isEmpty ? null : t.length > 40 ? t.substring(0, 40) : t); }
  void paper(String chat, String id) { if (id != wallpaper(chat)) _change('wallpapers/$chat', id.isEmpty ? null : id); }
  void saveFolder(String? id, String name, List<String> chats) {
    if (id == null && folders.length >= maxFolders) throw Failure('local', text: 'You can have up to $maxFolders folders.');
    final key = id ?? crypt.randomId(), was = _things['folders/$key']?.value;
    _change('folders/$key', Folder(name.length > 24 ? name.substring(0, 24) : name, was is Folder ? was.at : _now, chats));
  }
  void dropFolder(String id) => _change('folders/$id', null);
  void flip(String id, String chat) {
    final f = _things['folders/$id']?.value;
    if (f is Folder) _change('folders/$id', Folder(f.name, f.at, f.chats.contains(chat) ? [for (final c in f.chats) if (c != chat) c] : [...f.chats, chat]));
  }

  Timer? _timer;
  int _latest = -1, _n = -1; // server ka aakhri suna hua number; aur jo yahan lag chuka
  var _due = false, _busy = false;
  int? _heard;
  void _write() => unawaited(_s.vault.write('things', jsonEncode({'n': _n, 'due': _due, 'list': writeThings(_things)})));
  void _change(String place, Object? value) {
    final was = _things[place]?.at ?? 0;
    _things = {..._things, place: (at: _now > was ? _now : was + 1, value: value)}; // ghari peeche ho tab bhi naya hi naya hai
    _due = true;
    _write();
    _s.renamed();
    _later(1200);
  }
  void _later(int ms) { _timer?.cancel(); _timer = Timer(Duration(milliseconds: ms), () => unawaited(sync())); }

  /// List ya live khabar se: server par yeh number hai. null: purana server.
  void at(int? n) {
    if (n == null) return;
    if (_busy) { _heard = n; return; }
    _latest = n;
    unawaited(sync());
  }

  Future<void> sync() async {
    final me = _s.username;
    if (_busy || me.isEmpty || _latest < 0 || (_n == _latest && !_due)) return;
    _busy = true;
    bool mine() => _s.username == me;
    void done(int n) { _latest = _n = n; _due = false; _write(); }
    try {
      for (var tries = 0; tries < 5; tries++) {
        final got = await _s.server.get('things');
        if (!mine()) return;
        final inside = got['box'] is String ? crypt.unseal(got, from: me, chat: 'things', shared: _s.eyes.sharedWith(me)!) : null;
        final theirs = readThings(inside?['kind'] == 'things' ? inside!['list'] : null), all = mergeThings(theirs, _things), n = (got['n'] as num).toInt();
        if (!sameThings(all, _things)) { _things = all; _write(); _s.renamed(); }
        if (sameThings(all, theirs)) return done(n);
        try {
          final r = await _s.server.post('things', {'base': n, ...crypt.seal({'kind': 'things', 'list': writeThings(all)}, from: me, chat: 'things', cid: crypt.randomId(), to: _s.eyes.lockFor([me]))});
          if (!mine()) return;
          if (sameThings(_things, all)) return done((r['n'] as num).toInt()); // warna bhejte bhejte yahan kuch aur badla: dobara
        } on Failure catch (e) {
          if (e.code != 'changed') rethrow; // doosre device ne abhi likha: pehle woh dekho
        }
      }
    } on Failure catch (e) {
      if (mine() && (e.code == 'offline' || e.code == 'too_many')) _later(60000);
    } finally {
      _busy = false;
      if (_heard case final n?) { _heard = null; _latest = n; unawaited(sync()); }
    }
  }
}
