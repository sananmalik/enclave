// Naya version: khabar, download (toot kar aage se), aur install ke hawale. Asal server ke saath.
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:enclave/net/failure.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/state/fresh.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/kit.dart';

String _sha(String path) => (Process.runSync(Platform.environment['NODE22'] ?? 'node', ['-e', 'console.log(require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync(process.argv[1])).digest("hex"))', path]).stdout as String).trim();

/// Server aur phone ke darmiyan kharab internet: itne bytes ke baad connection toot jata hai.
class _Bad {
  _Bad._(this._door, this.place);
  final ServerSocket _door;
  final String place;
  var cut = <int>[];
  var stuck = false; // tootne ke bajaye khamosh ho jata hai
  var asked = <String>[];
  static Future<_Bad> before(String real) async {
    final door = await ServerSocket.bind('127.0.0.1', 0), to = Uri.parse(real), me = _Bad._(door, 'http://127.0.0.1:${door.port}');
    door.listen((phone) async {
      final far = await Socket.connect(to.host, to.port);
      phone.done.ignore(); far.done.ignore();
      int? left;
      phone.listen((b) {
        final t = latin1.decode(b);
        if (t.contains('GET /enclave.apk')) { me.asked.add(RegExp(r'^range: (\S+)', caseSensitive: false, multiLine: true).firstMatch(t)?[1] ?? 'whole'); if (me.cut.isNotEmpty) left = me.cut.removeAt(0); }
        try { far.add(b); } catch (_) { /* band */ }
      }, onDone: far.destroy, onError: (_) => far.destroy());
      far.listen((b) {
        final l = left;
        if (l == null) { phone.add(b); return; }
        if (l == 0) return;
        if (b.length >= l) { phone.add(Uint8List.sublistView(b, 0, l)); left = 0; if (!me.stuck) { phone.close().ignore(); far.destroy(); } return; }
        left = l - b.length; phone.add(b);
      }, onDone: () { if (left == null) phone.close().ignore(); }, onError: (_) => phone.destroy());
    });
    return me;
  }
  Future<void> close() => _door.close();
}

void main() {
  late Directory room;
  late TestServer server;
  late _Bad road;
  late Uint8List file;
  late String sha;

  Future<void> publish(String version, int size) async {
    final r = Random(size);
    file = Uint8List.fromList([0x50, 0x4b, 3, 4, for (var i = 0; i < size; i++) r.nextInt(256)]);
    final at = File('${room.path}/apk/enclave-$version.apk');
    await at.parent.create(recursive: true);
    await at.writeAsBytes(file);
    sha = _sha(at.path);
    await File('${room.path}/apk/app.json').writeAsString(jsonEncode({'version': version, 'date': 0, 'notes': ['Voice calls', 'A new logo'], 'size': file.length, 'sha256': sha}));
  }

  setUpAll(() async {
    room = await Directory.systemTemp.createTemp('enclave-fresh-');
    await publish('0.2.0', 3000000);
    server = await TestServer.start(null, false, '${room.path}/apk');
    road = await _Bad.before(server.place);
  });
  tearDownAll(() async { await road.close(); await server.close(); await room.delete(recursive: true); });

  var n = 0;
  Fresh make({String own = '0.1.0', Vault? vault, String? place, Directory? at, Future<void> Function(String, String)? install}) =>
      Fresh(Server(place ?? server.place), vault ?? MemoryVault(), own: own, place: at ?? Directory('${room.path}/phone${n++}'), install: install ?? (_, _) async {});

  test('versions ka muqabla', () {
    expect([compareVersions('0.10.0', '0.9.9') > 0, compareVersions('0.3', '0.3.0'), compareVersions('0.1.9', '0.2') < 0], [true, 0, true]);
  });

  test('naya ho to khabar, warna khamoshi; "Not now" teen din, magar agle version par phir', () async {
    final vault = MemoryVault(), f = make(vault: vault);
    await f.check();
    expect([f.shown, f.offer!.version, f.offer!.size, f.offer!.notes], [true, '0.2.0', file.length, ['Voice calls', 'A new logo']]);
    await f.later();
    expect((f.shown, f.offer != null), (false, true), reason: 'About mein phir bhi');
    final again = make(vault: vault);
    await again.check();
    expect(again.shown, isFalse);
    await vault.write('new-later', '0.2.0|1');
    await again.check(now: true);
    expect(again.shown, isTrue);
    await vault.write('new-later', '0.1.5|99999999999999');
    await again.check(now: true);
    expect(again.shown, isTrue);
    for (final own in ['0.2.0', '0.2.1', '1.0.0']) { final same = make(own: own); await same.check(); expect(same.shown, isFalse, reason: own); }
    final off = make(place: 'http://127.0.0.1:9');
    await off.check();
    expect((off.shown, off.error), (false, null));
  });

  test('toot jaye to wahin se aage, aur file poori sahi', () async {
    final f = make(place: road.place);
    await f.check();
    road..cut = [900000, 700000]..asked = [];
    await f.load();
    expect((f.step, f.error, f.moved), (Stage.ready, null, 1.0));
    expect(road.asked.first, 'whole');
    expect(road.asked.length, 3);
    expect([for (final r in road.asked.skip(1)) int.parse(RegExp(r'\d+').firstMatch(r)![0]!)], [greaterThan(500000), greaterThan(1100000)]);
  }, timeout: const Timeout(Duration(seconds: 40)));

  test('install ko wohi file jati hai; mana karne aur ghalti ke baad button wahin', () async {
    final at = Directory('${room.path}/keep');
    String? wrong;
    final got = <(int, String, bool)>[];
    final f = make(at: at, install: (path, s) async { got.add((File(path).lengthSync(), s, _sha(path) == sha)); if (wrong != null) throw Failure('local', text: wrong); });
    await f.install();
    expect(got, isEmpty, reason: 'pehle download');
    await f.check();
    await f.load();
    await f.install();
    expect((got.single, f.step, f.error), ((file.length, sha, true), Stage.ready, null));
    wrong = 'This phone blocked the update.';
    await f.install();
    expect((f.step, f.error), (Stage.ready, wrong));
    // App dobara khuli: file maujood hai, phir se download nahi
    final next = make(at: at);
    await next.check();
    expect((next.step, next.shown), (Stage.ready, true));
    // Install ho gaya: purani file saaf
    final done = make(at: at, own: '0.2.0');
    await done.check();
    await until(() => at.listSync().isEmpty, 'purani file');
  });

  test('rokna, aur baad mein wahin se', () async {
    final f = make(place: road.place);
    await f.check();
    road..cut = [1500000]..asked = []..stuck = true;
    final going = f.load();
    await until(() => f.moved > .3, 'aadhi file');
    f.stop();
    await going.timeout(const Duration(seconds: 3));
    expect((f.step, f.error), (Stage.offered, null));
    road.stuck = false;
    await f.load();
    expect(f.step, Stage.ready);
    expect(int.parse(RegExp(r'\d+').firstMatch(road.asked.last)![0]!), greaterThan(800000));
  });

  test('download ke dauran us se bhi naya aa gaya', () async {
    final f = make();
    await f.check();
    await publish('0.3.0', 200000);
    await server.close();
    server = await TestServer.start(null, false, '${room.path}/apk');
    final moved = Fresh(Server(server.place), MemoryVault(), own: '0.1.0', place: Directory('${room.path}/last'), install: (_, _) async {})..offer = f.offer;
    await moved.load();
    await until(() => moved.offer?.version == '0.3.0', 'naya version');
    await moved.load();
    expect(moved.step, Stage.ready);
  });
}
