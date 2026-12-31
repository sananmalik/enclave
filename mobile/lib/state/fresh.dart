// App ka naya version: hamara server batata hai, file bhi wahi deta hai, aur Android khud install karta hai.
// Hifazat: Android sirf wohi file leta hai jo isi app ki chabi se dastakhat hui ho. Server badal bhi jaye to jhooti app nahi lag sakti.
import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';

import '../native/phone.dart';
import '../net/failure.dart';
import '../net/server.dart';
import 'vault.dart';

/// Website wala hi number. pubspec.yaml aur upar wale package.json ke sath badalna hai; test teeno ko milata hai.
const appVersion = '7.3.2';

/// 0.10 naya hai 0.9 se, aur 0.3 wohi hai jo 0.3.0.
int compareVersions(String a, String b) {
  final [x, y] = [for (final v in [a, b]) [for (final n in v.split('.')) int.tryParse(n) ?? 0]];
  for (var i = 0; i < 3; i++) { final by = (i < x.length ? x[i] : 0) - (i < y.length ? y[i] : 0); if (by != 0) return by; }
  return 0;
}

typedef Offer = ({String version, int size, String sha, List<String> notes});
enum Stage { offered, loading, ready, installing }

class Fresh extends ChangeNotifier {
  Fresh(this._server, this._vault, {this.own = appVersion, Directory? place, this._install = Phone.install}) : _place = place ?? Directory('${Directory.systemTemp.path}/new-app');
  final Server _server;
  final Vault _vault;
  final String own;
  final Directory _place;
  final Future<void> Function(String path, String sha) _install;
  static const _again = Duration(hours: 6), _rest = Duration(days: 3);

  Offer? offer;
  var step = Stage.offered;
  var moved = 0.0; // 0 se 1
  var _hidden = false, _gone = false, _try = 0;
  String? error;
  DateTime? _asked;
  Completer<void>? _stop;

  /// Home par nazar aaye? About mein hamesha.
  bool get shown => offer != null && (!_hidden || step != Stage.offered);
  File _file(Offer o, [String end = 'apk']) => File('${_place.path}/enclave-${o.version}-${o.sha.substring(0, 12)}.$end');
  void _tell() { if (!_gone) notifyListeners(); }
  @override
  void dispose() { _gone = true; _stop?.complete(); _stop = null; super.dispose(); }

  /// Khulte waqt aur wapas aate waqt, magar chhe ghante mein aik dafa. Server na bataye to khamoshi.
  Future<void> check({bool now = false}) async {
    final last = _asked, time = DateTime.now();
    if (step == Stage.loading || step == Stage.installing || (!now && last != null && time.difference(last) < _again)) return;
    _asked = time;
    try {
      final a = await _server.get('app'), v = a['version'], size = a['size'], sha = a['sha256'];
      final good = v is String && RegExp(r'^\d{1,4}(\.\d{1,4}){1,2}$').hasMatch(v) && size is int && size > 0 && sha is String && RegExp(r'^[0-9a-f]{64}$').hasMatch(sha);
      final next = good && compareVersions(v, own) > 0 ? (version: v, size: size, sha: sha, notes: [for (final n in a['notes'] is List ? a['notes'] as List : const []) if (n is String) n]) : null;
      if (step == Stage.loading || step == Stage.installing || _gone) return; // is dauran button dab gaya
      if (next?.sha != offer?.sha) error = null;
      offer = next;
      _hidden = next != null && await _later(next.version);
      step = next != null && await _whole(next) ? Stage.ready : Stage.offered;
      unawaited(_tidy());
      _tell();
    } on Failure { if (_asked == time) _asked = last; } // agli dafa phir
  }

  Future<bool> _whole(Offer o) async { try { return await _file(o).length() == o.size; } on IOException { return false; } }
  /// Purane version ki files: install ho chuki hoti hain, ya un ki jagah naya aa gaya.
  Future<void> _tidy() async {
    final keep = {if (offer case final o?) ...[_file(o).path, _file(o, 'part').path]}.map((p) => p.split(RegExp(r'[/\\]')).last);
    try { if (await _place.exists()) await for (final f in _place.list()) { if (f is File && !keep.contains(f.path.split(RegExp(r'[/\\]')).last)) await f.delete(); } } on IOException { /* agli dafa */ }
  }

  /// Teen din ke liye hatao. Is se naya version aa jaye to foran phir.
  Future<bool> _later(String version) async {
    final [v, ...rest] = (await _vault.read('new-later') ?? '').split('|');
    return v == version && DateTime.now().millisecondsSinceEpoch < (int.tryParse(rest.firstOrNull ?? '') ?? 0);
  }
  Future<void> later() async {
    final o = offer;
    if (o == null) return;
    _hidden = true;
    _tell();
    await _vault.write('new-later', '${o.version}|${DateTime.now().add(_rest).millisecondsSinceEpoch}');
  }

  /// Raste mein toote to wahin se aage chalti hai: khud do dafa, phir button par.
  Future<void> load() async {
    final o = offer;
    if (o == null || step != Stage.offered) return;
    final stop = _stop = Completer<void>(), part = _file(o, 'part');
    step = Stage.loading; error = null; moved = 0;
    _tell();
    try {
      await _place.create(recursive: true);
      for (var left = 2;; left--) {
        final before = await part.exists() ? await part.length() : 0;
        try {
          await _server.app(part, o.sha, o.size, stop: stop.future, moved: (t) { if (t - moved < .005 && t < 1) return; moved = t; _tell(); });
          break;
        } on Failure catch (e) {
          if (!e.offline || stop.isCompleted) rethrow;
          if (await part.exists() && await part.length() > before) left = 2; // aage barhi thi: phir se poori koshish
          if (left == 0) rethrow;
          await Future.any([Future<void>.delayed(const Duration(seconds: 2)), stop.future]);
          if (stop.isCompleted) throw const Failure('stopped');
        }
      }
      await part.rename(_file(o).path);
      step = Stage.ready;
    } on Failure catch (e) {
      step = Stage.offered;
      if (e.code == 'changed') { offer = null; _asked = null; unawaited(check(now: true)); } // is dauran us se bhi naya aa gaya
      else if (e.code != 'stopped') { error = e.offline ? 'The download stopped. Press again to go on from there.' : 'The update could not be downloaded. Try again later.'; }
    } on IOException {
      step = Stage.offered; error = 'There is not enough space on this phone.';
    }
    if (_stop == stop) _stop = null;
    _tell();
  }
  void stop() { final s = _stop; if (s != null && !s.isCompleted) s.complete(); }

  /// Android apni screen par poochta hai. "Update" dabate hi app band hoti hai aur naya version lag jata hai.
  Future<void> install() async {
    final o = offer;
    if (o == null || (step != Stage.ready && step != Stage.installing)) return;
    final mine = ++_try; // poochne wali screen jawab ke baghair chhor di ho to button dobara dabta hai; pehli koshish ka jawab phir kisi kaam ka nahi
    step = Stage.installing; error = null;
    _tell();
    try {
      await _install(_file(o).path, o.sha);
      if (mine != _try) return;
      step = Stage.ready; // user ne mana kar diya: button wahin rehta hai
    } on Failure catch (e) {
      if (mine != _try) return;
      error = e.text ?? 'The update could not be installed.';
      step = await _whole(o) ? Stage.ready : Stage.offered;
    }
    _tell();
  }
}
