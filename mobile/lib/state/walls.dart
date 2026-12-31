// Wall: mangwana, lagana, nishan lagana, utarna. Mawad messages ki tarah lock hoti hai, usi chat ke logon ke liye. (web: state/board.ts)
import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../crypto/crypt.dart' show Json, randomId;
import '../net/failure.dart';
import 'board.dart';
import 'format.dart' show jsonText;
import 'models.dart';
import 'store.dart';

class Walls extends ChangeNotifier {
  Walls(this._s);
  final Store _s;
  var news = const <String, WallNews>{};
  Json _seen = {}; // sirf is phone par
  final notes = <String, List<Note>>{};
  String? open; // jo deewar abhi saamne hai
  void Function(String)? onWrong; // peeche hone wale kaam ki ghalti
  Timer? _opening, _soon;

  bool fresh(Chat c) => freshWall(news[c.id], _seen, c.id);
  int seenAt(Chat c) => (_seen[c.id] as num? ?? 0).toInt();
  Future<void> begin() async => _seen = await _s.vault.map('walls');
  void told() => notifyListeners();
  void clear() { _opening?.cancel(); _soon?.cancel(); news = const {}; notes.clear(); _versions.clear(); _mine.clear(); _before.clear(); _seen = {}; open = null; }

  var _asking = false, _again = false;
  /// Kis deewar par kitne note hain, aur kya naya hai. Aik waqt mein aik hi dafa.
  Future<void> count({bool also = false}) async {
    if (_asking) { _again = true; return; }
    _asking = true;
    try {
      do {
        _again = false;
        final me = _s.username, r = await _s.server.get('walls');
        if (me.isEmpty || _s.username != me) return;
        _take(r);
      } while (_again);
      if (also && open != null) await load(open!);
    } on Failure { /* agli dafa jurne par */ } finally { _asking = false; }
  }
  void _take(Json r) {
    final was = news, now = (r['now'] as num).toInt();
    news = {for (final w in (r['walls'] as List).whereType<Json>()) w['chat'] as String: (notes: (w['notes'] as num).toInt(), last: (w['last'] as num).toInt(), due: (w['due'] as num).toInt(), next: (w['next'] as num?)?.toInt())};
    notifyListeners();
    // Agla lifafa jab khule us waqt phir poocho: khat tab hi milta hai. Waqt server ki ghari se ginte hain.
    _opening?.cancel();
    final next = [for (final w in news.values) ?w.next];
    if (next.isNotEmpty) _opening = Timer(Duration(milliseconds: (max(0, next.reduce(min) - now) + 150).clamp(0, 3600000)), () => unawaited(count()));
    final a = was[open], b = news[open];
    if (a != null && b != null && (a.due != b.due || (a.next != b.next && a.next != null && a.next! <= now))) unawaited(load(open!).then((_) {}, onError: (_) {}));
  }
  void _countSoon() { _soon?.cancel(); _soon = Timer(const Duration(milliseconds: 400), () => unawaited(count())); }

  final _versions = <String, int>{}; // mangwate mangwate khabar aa jaye to purana jawab naye ko na dabaye
  void _touched(String chat) => _versions[chat] = (_versions[chat] ?? 0) + 1;
  Future<void> load(String chat) async {
    final me = _s.username;
    for (var tries = 0; tries < 4; tries++) {
      final was = _versions[chat] ?? 0, r = await _s.server.get('wall?chat=${Uri.encodeQueryComponent(chat)}');
      if (_s.username != me) return;
      if ((_versions[chat] ?? 0) != was && tries < 3) continue;
      notes[chat] = [for (final raw in (r['notes'] as List).whereType<Json>()) if (readNote(_s.eyes, raw) case final n?) _keepMine(n)];
      return notifyListeners();
    }
  }
  void _put(Note n) {
    final list = notes[n.chat];
    if (list == null) return;
    final at = list.indexWhere((x) => x.id == n.id);
    notes[n.chat] = at < 0 ? [...list, n] : ([...list]..[at] = n);
    notifyListeners();
  }

  // ---------- live khabar ----------
  void came(Json raw) {
    _touched(raw['chat'] as String);
    if (readNote(_s.eyes, raw) case final n?) _put(_keepMine(n));
    _countSoon();
  }
  void gone(String chat, int id) {
    _touched(chat);
    final list = notes[chat];
    for (final n in list ?? const <Note>[]) { if (n.id == id && n.body.file != null) _s.files.forget(n.body.file!.id); }
    if (list != null) { notes[chat] = [for (final n in list) if (n.id != id) n]; notifyListeners(); }
    _countSoon();
  }
  /// Deewar dekh li: "naya" ka nishan hat jata hai.
  void saw(Chat c) {
    final w = news[c.id];
    if (w == null || !fresh(c)) return;
    _seen = {..._seen, c.id: max(w.last, seenAt(c)), letterKey(c.id): max(w.due, (_seen[letterKey(c.id)] as num? ?? 0).toInt())};
    unawaited(_s.vault.write('walls', jsonText(_seen)));
    notifyListeners();
  }

  // ---------- lagana ----------
  Chat _chat(String id) => _s.chats[id] ?? (throw const Failure('no_chat'));
  Json _seal(String chat, Json content, String cid) {
    final c = _chat(chat);
    if (_s.personOf(c)?.keyChanged == true) throw const Failure('local', text: 'Check the new security key first.');
    return _s.sealFor(c, content, cid: cid);
  }
  Future<({FileInfo file, Uint8List? preview})> putPhoto(String chat, {required Uint8List bytes, required String mime, required num w, required num h, Uint8List? preview, void Function(double)? moved}) async {
    if (bytes.length > _s.maxFile) throw const Failure('too_big');
    final locked = await _s.files.lock(bytes), id = await _s.server.upload(chat, locked.data, moved: moved);
    _s.files.know(id, bytes);
    return (preview: preview, file: FileInfo(id: id, key: locked.key, name: 'photo', type: mime, size: bytes.length, w: w.toDouble(), h: h.toDouble()));
  }
  /// letter: band lifafe ka khat. Alag lock mein jata hai, taake server upar ka hissa dikha sake aur khat waqt tak rok sake.
  Future<void> stick(String chat, String cid, NoteBody body, {bool edit = false, String letter = ''}) async {
    final r = await _s.server.post('note', {'chat': chat, 'edit': edit, ..._seal(chat, body.toJson(), cid), 'file': ?body.file?.id,
      if (body.opens != null) ...{'opens': body.opens, 'letter': _seal(chat, {'kind': 'letter', 'target': cid, 'text': letter}, randomId())}});
    came(r['note'] as Json);
  }
  Future<void> takeDown(Note n) async {
    try { await _s.server.post('note-delete', {'id': n.id}); } on Failure catch (e) { if (e.code != 'no_note') rethrow; }
    gone(n.chat, n.id);
  }

  // ---------- nishan ----------
  // Mere nishan foran dikhte hain. Aik note ke nishan aik ke baad aik jate hain, aur hamesha sab se nayi haalat: beech ki chhor di jati hai.
  final _mine = <int, Mark>{}; // jo abhi server tak nahi pohancha
  final _before = <int, Mark?>{}; // server ko maloom aakhri nishan: na jaye to yehi wapas
  final _sending = <int>{};
  Note _keepMine(Note n) { final m = _mine[n.id]; return m == null ? n : n.marked(_s.username, m); }
  Note _now(Note n) => notes[n.chat]?.where((x) => x.id == n.id).firstOrNull ?? n;
  void mark(Note note, Mark Function(Mark) f) {
    final me = _s.username, now = _now(note), next = f(now.marks[me] ?? const Mark());
    if (!_before.containsKey(note.id)) _before[note.id] = now.marks[me];
    _mine[note.id] = next;
    _put(now.marked(me, next));
    unawaited(_send(note));
  }
  Future<void> _send(Note n) async {
    if (!_sending.add(n.id)) return;
    try {
      while (_mine[n.id] != null) {
        final sent = _mine[n.id]!;
        await _s.server.post('note-mark', {'id': n.id, ..._seal(n.chat, sent.toJson(n.cid), randomId())});
        if (identical(_mine[n.id], sent)) { _mine.remove(n.id); _before.remove(n.id); } else if (_mine.containsKey(n.id)) { _before[n.id] = sent; }
      }
    } on Failure catch (e) {
      final was = _before.remove(n.id);
      _mine.remove(n.id);
      if (e.code == 'signed_out' || _s.username.isEmpty) return;
      final now = notes[n.chat]?.where((x) => x.id == n.id).firstOrNull;
      if (now != null) _put(now.marked(_s.username, was));
      onWrong?.call('$e');
    } finally { _sending.remove(n.id); }
  }
  /// Aage ka waqt hamesha pichhle nishan ke baad: do phones ki ghariyan alag hon to bhi mera tick lagta hai.
  void tick(Note n, String id, bool on) {
    final now = _now(n), ts = [Store.now(), for (final m in now.marks.values) if (m.done[id] case final d?) d.ts + 1].reduce(max);
    mark(n, (m) => m.but(done: {...m.done, id: (on: on, ts: ts)}));
  }
  void placeAt(Note n, num rank) {
    final ts = [Store.now(), for (final m in _now(n).marks.values) if (m.place case final p?) p.ts + 1].reduce(max);
    mark(n, (m) => m.but(place: (rank: rank, ts: ts)));
  }
  void toTop(Note n) => placeAt(n, rankAt([for (final x in arranged(notes[n.chat] ?? const [])) if (x.id != n.id) x], 0));
  void addItem(Note n, String text) { final t = text.trim(); if (t.isNotEmpty) mark(n, (m) => m.more.length >= maxItems ? m : m.but(more: [...m.more, (id: randomId().substring(0, 10), text: t.length > maxItem ? t.substring(0, maxItem) : t, ts: Store.now())])); }
}
