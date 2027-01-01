// Server se baat cheet: aam requests, aur aik live connection (WebSocket) jis par foran khabar aati hai.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/foundation.dart';

import '../crypto/crypt.dart' show Json;
import 'failure.dart';

/// Test ke waqt doosra server: flutter run --dart-define=SERVER=http://10.0.2.2:3000
const _place = String.fromEnvironment('SERVER', defaultValue: 'https://enclaveweb.app');

class Server {
  Server([String place = _place]) : base = Uri.parse(place) {
    // Khula (http) connection sirf banate waqt: asal app mein login kabhi bina taale ke raste se nahi jata.
    if (base.scheme != 'https' && kReleaseMode) throw StateError('Only https');
  }
  final Uri base;
  var _http = _client();
  static HttpClient _client() => HttpClient()
    ..connectionTimeout = const Duration(seconds: 12)
    ..idleTimeout = const Duration(seconds: 60)
    ..userAgent = 'Enclave app (Android)';

  String? sid, dev; // login ki nishaniyan. Tijori (vault.dart) mein rehti hain
  void Function()? onCookies;

  String get _origin => base.origin;
  /// [who]: sawal karte waqt ka login. Raste mein log out ho jaye to bhi request usi ke naam se jati hai, warna server par woh login khula reh jata.
  void _dress(HttpHeaders h, String path, String? who) {
    h.set('Origin', _origin);
    final cookies = [if (who != null) 'sid=$who', if (dev != null && path == 'login') 'dev=$dev'];
    if (cookies.isNotEmpty) h.set('Cookie', cookies.join('; '));
  }

  void _taste(HttpHeaders h, String? who) {
    var changed = false;
    for (final line in h['set-cookie'] ?? const <String>[]) {
      final m = RegExp(r'^(sid|dev)=([A-Za-z0-9_.-]*)').firstMatch(line);
      if (m == null) continue;
      final value = m[2]!.isEmpty || RegExp(r'Max-Age=0\b').hasMatch(line) ? null : m[2];
      if (m[1] == 'sid') { if (sid != who) continue; sid = value; } // purane login ka der se aaya jawab naye ko na mitaye
      else { dev = value; }
      changed = true;
    }
    if (changed) onCookies?.call();
  }

  Future<HttpClientResponse> _send(String path, Object? body, Duration patience) async {
    final who = sid;
    try {
      final r = await _http.openUrl(body == null ? 'GET' : 'POST', base.resolve('/api/$path')).timeout(patience);
      r.followRedirects = false; // nishaniyan kisi aur pate par na chali jayein
      _dress(r.headers, path.split('?').first, who);
      if (body != null) {
        final bytes = utf8.encode(jsonEncode(body));
        r.headers.contentType = ContentType.json;
        r.contentLength = bytes.length;
        r.add(bytes);
      }
      final res = await r.close().timeout(patience);
      _taste(res.headers, who);
      return res;
    } on Exception {
      throw const Failure('offline');
    }
  }

  /// Call ki baat der se pohanche to be-maani hai: call sirf 45 second intezar karti hai.
  static bool _isCall(String path) => path.startsWith('call-') || path.startsWith('room-');
  Future<Json> _ask(String path, Object? body) async {
    final live = _live?.ask(path, body);
    if (live != null) return live;
    final res = await _send(path, body, _isCall(path) ? const Duration(seconds: 10) : Duration(seconds: body == null ? 20 : 40));
    if (res.statusCode >= 502 && res.statusCode <= 504) throw const Failure('offline'); // server abhi dobara chal raha hai
    try {
      final data = jsonDecode(await utf8.decodeStream(res).timeout(const Duration(seconds: 40)));
      if (data is! Json) throw const Failure('server');
      if (res.statusCode != 200) throw Failure.from(data);
      return data;
    } on FormatException {
      throw const Failure('server');
    } on IOException {
      throw const Failure('offline');
    } on TimeoutException {
      throw const Failure('offline');
    }
  }

  /// Mangwana khud dobara koshish karta hai; bhejne ka faisla bulane wala karta hai.
  Future<Json> get(String path) async {
    for (var left = 2;; left--) {
      try {
        return await _ask(path, null);
      } on Failure catch (e) {
        if (!e.offline || left == 0) rethrow;
        await Future<void>.delayed(Duration(milliseconds: left == 2 ? 400 : 1500));
      }
    }
  }

  Future<Json> post(String path, Json body) => _ask(path, body);

  /// Pehle se band file. moved: 0 se 1; stop poora ho to raste mein ruk jati hai.
  Future<String> upload(String chat, Uint8List data, {void Function(double)? moved, Future<void>? stop}) async {
    HttpClientRequest? r;
    final who = sid;
    var stopped = false;
    unawaited(stop?.then((_) { stopped = true; r?.abort(); }));
    try {
      r = await _http.openUrl('POST', base.resolve('/api/file?chat=${Uri.encodeQueryComponent(chat)}')).timeout(const Duration(seconds: 20));
      if (stopped) throw const Failure('stopped');
      r.followRedirects = false;
      _dress(r.headers, 'file', who);
      r.headers.contentType = ContentType.binary;
      r.contentLength = data.length;
      const part = 65536;
      for (var at = 0; at < data.length; at += part) {
        final end = at + part < data.length ? at + part : data.length;
        r.add(Uint8List.sublistView(data, at, end));
        await r.flush().timeout(const Duration(seconds: 60)); // aage tab jab pehla tukra nikal jaye
        if (stopped) throw const Failure('stopped');
        moved?.call(end / data.length);
      }
      final res = await r.close().timeout(const Duration(seconds: 60));
      _taste(res.headers, who);
      if (res.statusCode >= 502 && res.statusCode <= 504) throw const Failure('offline');
      final said = jsonDecode(await utf8.decodeStream(res));
      if (said is! Json) throw const Failure('server');
      if (res.statusCode != 200) throw Failure.from(said);
      return said['id'] as String;
    } on Failure {
      rethrow;
    } on FormatException {
      throw const Failure('server');
    } on Exception {
      throw Failure(stopped ? 'stopped' : 'offline');
    }
  }

  Future<Uint8List> download(String id, {bool once = false, void Function(double)? moved}) async {
    final res = await _send('file?id=${Uri.encodeQueryComponent(id)}${once ? '&once=1' : ''}', null, const Duration(seconds: 30));
    if (res.statusCode != 200) throw Failure(res.statusCode == 404 ? 'no_file' : 'server');
    try {
      final all = BytesBuilder(copy: false);
      await for (final part in res.timeout(const Duration(seconds: 30))) { all.add(part); if (res.contentLength > 0) moved?.call(all.length / res.contentLength); }
      return all.takeBytes();
    } on Exception {
      throw const Failure('offline');
    }
  }

  /// Naye version ki file [to] mein, jitni pehle aa chuki us se aage. 'changed': server par ab koi aur file hai.
  Future<void> app(File to, String sha, int size, {required Future<void> stop, void Function(double)? moved}) async {
    HttpClientRequest? r;
    StreamIterator<List<int>>? parts;
    RandomAccessFile? out;
    var stopped = false;
    final end = stop.then((_) { stopped = true; r?.abort(); return false; });
    try {
      var have = await to.exists() ? await to.length() : 0;
      if (have == size) return;
      if (have > size) { await to.delete(); have = 0; }
      r = await _http.openUrl('GET', base.resolve('/enclave.apk')).timeout(const Duration(seconds: 20));
      if (stopped) throw const Failure('stopped');
      r.followRedirects = false;
      r.headers.set('Accept-Encoding', 'identity');
      if (have > 0) { r.headers..set('Range', 'bytes=$have-')..set('If-Range', '"$sha"'); }
      final res = await r.close().timeout(const Duration(seconds: 30));
      parts = StreamIterator(res);
      if (res.statusCode == 503) throw const Failure('offline'); // bohat log aik sath utar rahe hain
      if (res.statusCode != 200 && res.statusCode != 206) throw const Failure('server');
      if (res.headers.value('etag') != '"$sha"') { if (await to.exists()) await to.delete(); throw const Failure('changed'); }
      if (res.statusCode == 200) have = 0;
      // Har tukra aate hi file mein: raste mein toote to jo aa chuka woh zaya nahi hota.
      out = await to.open(mode: have > 0 ? FileMode.append : FileMode.write);
      while (await Future.any([parts.moveNext().timeout(const Duration(seconds: 30)), end])) {
        final part = parts.current;
        if (have + part.length > size) throw const Failure('server');
        await out.writeFrom(part);
        have += part.length;
        moved?.call(have / size);
      }
      if (stopped) throw const Failure('stopped');
      if (have != size) throw const Failure('offline');
    } on Failure { rethrow; } on FileSystemException { rethrow; } on Exception { throw Failure(stopped ? 'stopped' : 'offline'); } finally {
      parts?.cancel().ignore(); // ruka hua connection bhi band
      await out?.close();
    }
  }

  // ---------- live ----------
  Live? _live;
  bool get isLive => _live?.open ?? false;
  Future<Live> connect({required void Function(Json) onEvent, required void Function() onLost}) async {
    final ws = await WebSocket.connect('${base.replace(scheme: base.scheme == 'https' ? 'wss' : 'ws', path: '/ws')}',
        headers: {'Origin': _origin, 'Cookie': 'sid=$sid', 'User-Agent': _http.userAgent!}).timeout(const Duration(seconds: 12));
    ws.pingInterval = const Duration(seconds: 15); // mara hua connection khud pakra jata hai
    return _live = Live._(ws, onEvent, () { _live = null; onLost(); });
  }

  /// Internet badla: purane network ke khule connections ab kisi kaam ke nahi. Jo file ja rahi ho woh apne raste par chalti rehti hai.
  void moved() { _http.close(); _http = _client(); _live?._over(); }
  void hangUp() { final l = _live; _live = null; l?._drop(); }
  void say(Json what) => _live?.say(what);
}

class Live {
  Live._(this._ws, this._onEvent, this._onLost) {
    _ws.listen((data) {
      if (data is! String) return;
      final e = jsonDecode(data);
      if (e is! Json) return;
      switch (e['type']) {
        case 'hello':
          _calls = {...(e['calls'] as List).whereType<String>()};
          say({'acks': true});
          _onEvent(e);
        case 'answer': _waiting.remove(e['id'])?.complete(e);
        case 'pong': break;
        default: _onEvent(e);
      }
    }, onDone: _over, onError: (_) => _over(), cancelOnError: true);
  }
  final WebSocket _ws;
  final void Function(Json) _onEvent;
  final void Function() _onLost;
  var _calls = <String>{};
  var _n = 0;
  var _done = false;
  final _waiting = <int, Completer<Json>>{};
  bool get open => !_done && _ws.readyState == WebSocket.open;

  void say(Json what) { if (open) _ws.add(jsonEncode(what)); }

  /// null: yeh request is raste se nahi jati.
  Future<Json>? ask(String path, Object? body) {
    if (!open || !_calls.contains(path.split('?').first)) return null;
    final id = ++_n;
    final c = _waiting[id] = Completer<Json>();
    say({'id': id, 'path': path, 'body': ?body});
    final call = Server._isCall(path);
    return c.future.timeout(Duration(seconds: call ? 8 : 20), onTimeout: () { _waiting.remove(id); if (call) _over(); throw const Failure('offline'); }).then((a) {
      final data = a['data'] is Json ? a['data'] as Json : <String, dynamic>{};
      if (a['status'] != 200) throw Failure.from(data);
      return data;
    });
  }

  void _drop() {
    if (_done) return;
    _done = true;
    for (final c in _waiting.values) { c.completeError(const Failure('offline')); }
    _waiting.clear();
    unawaited(_ws.close().catchError((_) {}));
  }

  void _over() { if (_done) return; _drop(); _onLost(); }
}
