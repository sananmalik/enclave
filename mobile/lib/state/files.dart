// Photos, awazein aur files. Phone par sirf band nakal rehti hai (chabi message ke andar hai); khuli nakal memory mein,
// aur chalane ke liye (video, awaz) aarzi folder mein, jo band karte hi aur app khulte hi saaf hota hai.
import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';

import '../crypto/crypt.dart' as crypt;
import '../net/failure.dart';
import '../net/server.dart';
import 'models.dart';

const _room = 300 * 1048576; // itni band files phone par rehti hain, phir sab se purani jati hain
Uint8List _openFile((Uint8List, String) f) => crypt.decryptFile(f.$1, f.$2);
({String key, Uint8List data}) _lockFile(Uint8List bytes) => crypt.encryptFile(bytes);

class Files extends ChangeNotifier {
  Files(this._server, this._kept, this._plain);
  final Server _server;
  final Directory? _kept; // band nakal
  final Directory? _plain; // chalane ke liye khuli
  final _open = <String, Future<Uint8List>>{};
  final moving = <String, ValueNotifier<double>>{}; // file ki id (aana) ya message ka cid (jana) -> kitna hua

  static bool _safe(String id) => RegExp(r'^[A-Za-z0-9_-]{1,64}$').hasMatch(id);
  File? _at(String id) => _kept == null || !_safe(id) ? null : File('${_kept.path}/$id');
  ValueNotifier<double> track(String id) { final v = moving[id] ??= ValueNotifier(0); notifyListeners(); return v; }
  void untrack(String id) { if (moving.remove(id) != null) notifyListeners(); }

  /// Khuli hui file. Memory mein sirf aakhri chand.
  Future<Uint8List> open(FileInfo f, {bool once = false}) {
    if (once) return _fetch(f, once: true);
    final had = _open.remove(f.id);
    final job = had ?? _fetch(f);
    _open[f.id] = job;
    if (had == null) job.then((_) {}, onError: (_) { if (identical(_open[f.id], job)) _open.remove(f.id); });
    while (_open.length > 30) { _open.remove(_open.keys.first); }
    return job;
  }

  /// Phone par pehle se hai? Phir dabane ka intezar nahi.
  bool here(String id) { if (_open.containsKey(id)) return true; final at = _at(id); return at != null && at.existsSync(); }

  /// Band nakal phone par rakhi hai (sirf memory mein hona nahi).
  bool onPhone(String id) => id.isNotEmpty && (_at(id)?.existsSync() ?? false);

  /// Khud utarna: band nakal phone par, aik waqt mein aik. Kholi tab jati hai jab dabao.
  final _ahead = <FileInfo>[];
  final _coming = <String, Future<void>>{}; // abhi khud utar rahi: dabane par dobara na mangwao
  var _fetching = false;
  Future<void> ahead(FileInfo f) async {
    if (_kept == null || f.id.isEmpty || here(f.id) || _ahead.any((x) => x.id == f.id)) return;
    _ahead.add(f);
    if (_fetching) return;
    _fetching = true;
    while (_ahead.isNotEmpty) {
      final next = _ahead.first, at = _at(next.id);
      if (at != null && !here(next.id) && !moving.containsKey(next.id)) {
        final job = _server.download(next.id).then((d) async { if (_ahead.contains(next)) await _keep(at, d); }).catchError((_) {}); // na aaye to dabane par dobara koshish hogi
        _coming[next.id] = job;
        await job;
        _coming.remove(next.id);
      }
      _ahead.remove(next);
    }
    _fetching = false;
  }

  /// Chat band: jo abhi shuru nahi hui woh rehne do.
  void notAhead(String id) => _ahead.removeWhere((x) => x.id == id && !_coming.containsKey(id));

  Future<Uint8List> _fetch(FileInfo f, {bool once = false}) async {
    if (f.id.isEmpty) throw const Failure('no_file');
    if (_coming[f.id] case final job?) await job;
    final at = once ? null : _at(f.id);
    if (at != null && await at.exists()) {
      try {
        final bytes = await compute(_openFile, (await at.readAsBytes(), f.key));
        unawaited(at.setLastModified(DateTime.now()).then((_) {}, onError: (_) {}));
        return bytes;
      } catch (_) { await at.delete().then((_) {}, onError: (_) {}); } // kharab nakal: server se dobara
    }
    final job = track(f.id);
    try {
      final data = await _server.download(f.id, once: once, moved: (n) => job.value = n);
      final bytes = await compute(_openFile, (data, f.key));
      if (at != null) unawaited(_keep(at, data));
      return bytes;
    } finally {
      untrack(f.id);
    }
  }

  Future<void> _keep(File at, Uint8List data) async {
    try {
      await at.parent.create(recursive: true);
      final draft = File('${at.path}.new');
      await draft.writeAsBytes(data);
      await draft.rename(at.path);
      final all = [for (final f in at.parent.listSync().whereType<File>()) (f, f.statSync())]..sort((a, b) => a.$2.modified.compareTo(b.$2.modified));
      var sum = all.fold(0, (n, f) => n + f.$2.size);
      for (final (f, s) in all) { if (sum <= _room) break; if (f.path.contains('out-')) continue; sum -= s.size; await f.delete(); }
    } on IOException { /* jagah nahi: agli dafa phir server se */ }
  }

  /// Bhejne wali file band ho kar phone par rehti hai jab tak chali na jaye.
  Future<String> prepare(String cid, Uint8List bytes) async {
    final locked = await compute(_lockFile, bytes);
    final at = _at('out-$cid');
    if (at == null) { _memory[cid] = locked.data; } else { await at.parent.create(recursive: true); await at.writeAsBytes(locked.data, flush: true); }
    _own[cid] = bytes;
    return locked.key;
  }
  /// Story ki file: jati alag raste se hai, magar band isi tarah hoti hai.
  Future<({Uint8List data, String key})> lock(Uint8List bytes) => compute(_lockFile, bytes);
  void know(String id, Uint8List bytes) => _open[id] = Future.value(bytes);
  final _memory = <String, Uint8List>{}, _own = <String, Uint8List>{};
  Future<Uint8List> toSend(String cid) async {
    final at = _at('out-$cid');
    try { return _memory[cid] ?? await at!.readAsBytes(); } catch (_) { throw const Failure('local', text: 'This file is no longer on the phone.'); }
  }
  /// Abhi ja rahi hai: apni screen par foran dikhe.
  Uint8List? own(String cid) => _own[cid];
  Future<Uint8List> ownOr(String cid, String key) async => _own[cid] ??= await compute(_openFile, (await toSend(cid), key));

  /// Pohanch gayi: wohi band nakal ab us ki nakal hai, dobara mangwani na pare. id null: wapas le li, ya aik dafa wali.
  Future<void> sent(String cid, String? id) async {
    final bytes = _own.remove(cid);
    _memory.remove(cid);
    if (id != null && bytes != null) _open[id] = Future.value(bytes);
    final at = _at('out-$cid'), to = id == null ? null : _at(id);
    try { if (at != null && await at.exists()) { if (to == null) { await at.delete(); } else { await at.rename(to.path); } } } on IOException { /* rehne do */ }
  }

  Future<File> empty(String end) async {
    final at = File('${(_plain ?? Directory.systemTemp).path}/${crypt.randomId()}.$end');
    await at.parent.create(recursive: true);
    return at;
  }

  /// Video aur awaz chalane wale ko file ka pata chahiye. Kaam khatam ho to dropPlain.
  Future<File> plain(FileInfo f, {Uint8List? bytes}) async {
    final end = RegExp(r'\.(\w{2,4})$').firstMatch(f.name)?[1] ?? (f.type.contains('webm') ? 'webm' : f.type.contains('ogg') ? 'ogg' : f.type.startsWith('audio') ? 'm4a' : 'mp4');
    final at = await empty(end);
    await at.writeAsBytes(bytes ?? await open(f), flush: true);
    return at;
  }
  static Future<void> dropPlain(File f) => f.delete().then((_) {}, onError: (_) {});
  Future<void> sweep() async { try { if (_plain != null && await _plain.exists()) await _plain.delete(recursive: true); } on IOException { /* agli dafa */ } }

  /// Phone par rakhi hui photos aur files. Jo abhi bheji ja rahi hain woh is ginti mein nahi, aur saaf bhi nahi hotin.
  Iterable<File> _keptFiles() => _kept == null || !_kept.existsSync() ? const [] : _kept.listSync().whereType<File>().where((f) => !f.path.contains('out-'));
  Future<int> keptSize() async { try { return _keptFiles().fold<int>(0, (n, f) => n + f.lengthSync()); } on IOException { return 0; } }
  Future<void> clearKept() async { _open.clear(); try { for (final f in _keptFiles().toList()) { await f.delete(); } } on IOException { /* chal rahi file agli dafa */ } }

  void forget(String id) { _open.remove(id); final at = _at(id); if (at != null) unawaited(at.delete().then((_) {}, onError: (_) {})); }
  Future<void> clear() async {
    _ahead.clear(); _open.clear(); _own.clear(); _memory.clear(); moving.clear();
    await sweep();
    try { if (_kept != null && await _kept.exists()) await _kept.delete(recursive: true); } on IOException { /* agli dafa */ }
  }
}
