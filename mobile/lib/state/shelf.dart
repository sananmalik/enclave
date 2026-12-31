// Is phone par rakhi hui nakal: chats ki list, har chat ke aakhri messages, aur jo abhi bheje nahi gaye. App isi se foran khulti hai, internet ke baghair bhi.
// Har file apni alag chabi se band hai (chabi tijori mein), aur file ke naam se chat ka pata nahi chalta. Log out par sab mit jata hai.
import 'dart:convert';
import 'dart:io';

import '../crypto/crypt.dart' as crypt;
import '../crypto/sodium.dart';

class Shelf {
  Shelf(this._home, this._secret);
  final Directory _home;
  final String _secret;
  Future<void> _line = Future.value();

  File _file(String name) => File('${_home.path}/${crypt.b64(sodium.hash(16, utf8.encode(name), crypt.unb64(_secret)))}');

  Future<Object?> read(String name) async {
    await _line;
    try {
      return jsonDecode(utf8.decode(crypt.decryptFile(await _file(name).readAsBytes(), _secret)));
    } catch (_) {
      return null; // nahi hai, ya adhoori likhi gayi: server se aa jayegi
    }
  }

  /// Aik waqt mein aik: warna purani nakal nayi ke baad likhi ja sakti hai.
  Future<void> write(String name, Object? what) => _line = _line.then((_) async {
        try {
          final file = _file(name);
          if (what == null) { if (await file.exists()) await file.delete(); return; }
          await _home.create(recursive: true);
          final draft = File('${file.path}.new');
          await draft.writeAsBytes(crypt.encryptWith(utf8.encode(jsonEncode(what)), _secret), flush: true);
          await draft.rename(file.path);
        } on IOException { /* jagah nahi: app phir bhi chalti hai */ }
      });

  Future<int> size() async {
    await _line;
    try { return !await _home.exists() ? 0 : _home.listSync().whereType<File>().fold<int>(0, (n, f) => n + f.lengthSync()); } on IOException { return 0; }
  }

  Future<void> clear() => _line = _line.then((_) async {
        try { if (await _home.exists()) await _home.delete(recursive: true); } on IOException { /* agli dafa */ }
      });
}
