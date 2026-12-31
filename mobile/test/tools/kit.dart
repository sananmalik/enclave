// Tests ka saman. NODE22: node 22 chalane ka hukm; ENCLAVE_MODULES: woh folder jis ke node_modules mein libsodium hai.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

Future<String> webChecks(Map<String, dynamic> made) async {
  final p = await Process.start(Platform.environment['NODE22'] ?? 'node', ['--experimental-strip-types', 'test/tools/vectors.mjs', 'check'], runInShell: Platform.isWindows);
  p.stdin.add(utf8.encode(jsonEncode(made)));
  await p.stdin.close();
  final out = await Future.wait([utf8.decodeStream(p.stdout), utf8.decodeStream(p.stderr)]);
  return out.join('\n');
}

/// Asal server. Band karna: close().
class TestServer {
  TestServer._(this._p, this.place, this.invite, this.mails);
  final Process _p;
  final String place, invite;
  final List<String> mails; // "pata code"
  String? codeFor(String email) => mails.lastWhere((m) => m.startsWith('$email ') && m.length > email.length + 1, orElse: () => ' ').split(' ').last;
  static Future<TestServer> start([String? data, bool mail = false, String? apk]) async {
    final p = await Process.start(Platform.environment['NODE22'] ?? 'node', ['test/tools/server.mjs', ?data], environment: {if (mail) 'MAIL': '1', 'APK': ?apk});
    final mails = <String>[], first = Completer<String>();
    p.stdout.transform(utf8.decoder).transform(const LineSplitter()).listen((l) { if (l.startsWith('PORT ') && !first.isCompleted) first.complete(l); if (l.startsWith('MAIL ')) mails.add(l.substring(5)); });
    p.stderr.transform(utf8.decoder).listen((t) { if (!t.contains('Warning')) stderr.write(t); });
    final port = await first.future.timeout(const Duration(seconds: 25));
    final [_, at, ...rest] = port.split(' ');
    return TestServer._(p, 'http://127.0.0.1:$at', rest.join(), mails);
  }
  Future<void> close() async { await _p.stdin.close(); await _p.exitCode.timeout(const Duration(seconds: 5), onTimeout: () { _p.kill(); return 0; }); }
}

Future<void> until(bool Function() ok, String what, {int seconds = 12}) async {
  final end = DateTime.now().add(Duration(seconds: seconds));
  while (!ok()) {
    if (DateTime.now().isAfter(end)) throw StateError('Intezar khatam: $what');
    await Future<void>.delayed(const Duration(milliseconds: 25));
  }
}
