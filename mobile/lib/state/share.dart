// Doosri app se "Share" ki hui cheez. Kotlin (Share.kt) files ki nakal hamare cache mein rakhta hai; yahan woh chat chunne tak intezar karti hai. Khud kuch nahi jata. (web: state/share.ts)
import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

typedef SharedFile = ({String path, String name, String type, int size});
/// many: kitni files di gayi thin. busy: nakal abhi ban rahi hai. wrong: 'read' kuch na khula, 'big' jagah nahi, 'many' das se zyada.
typedef Shared = ({int n, String text, int many, List<SharedFile> files, bool busy, String? wrong});

const mostShared = 10, _mostWords = 8000;
/// Likhai, warna unwan: khabar wali apps dono mein aik hi baat deti hain.
String wordsOf(String text, String title) { final t = text.trim().isEmpty ? title.trim() : text.trim(); return t.length <= _mostWords ? t : String.fromCharCodes(t.runes.take(_mostWords)); }

class Sharing extends ChangeNotifier {
  static const _to = MethodChannel('enclave/share');
  Shared? now;
  var _heard = 0;
  Future<T?> _ask<T>(String what) async { try { return await _to.invokeMethod<T>(what); } on PlatformException { return null; } on MissingPluginException { return null; } }

  Future<void> begin() async {
    _to.setMethodCallHandler((call) async { if (call.method == 'shared') take(call.arguments); });
    take(await _ask<Object>('take'));
  }
  @visibleForTesting
  void take(Object? raw) {
    if (raw is! Map) return;
    final n = raw['n'] as int? ?? 0;
    if (n < _heard || (n == _heard && now == null)) return; // purani, ya jis ka jawab ho chuka
    _heard = n;
    final files = <SharedFile>[for (final f in raw['files'] as List? ?? const []) if (f is Map) (path: f['path'] as String, name: f['name'] as String, type: f['type'] as String, size: (f['size'] as num).toInt())];
    now = (n: n, text: wordsOf(raw['text'] as String? ?? '', raw['title'] as String? ?? ''), many: raw['many'] as int? ?? files.length, files: files, busy: raw['busy'] == true, wrong: raw['wrong'] as String?);
    notifyListeners();
  }
  /// Chat chun li: files ab bhejne wale safhe ki hain, wohi mitata hai.
  void done() { now = null; unawaited(_ask<void>('done')); notifyListeners(); }
  /// Nahi bhejna: nakalein bhi jati hain.
  void drop() {
    if (now == null) return;
    for (final f in now!.files) { File(f.path).delete().ignore(); }
    now = null;
    unawaited(_ask<void>('drop'));
    notifyListeners();
  }
}
