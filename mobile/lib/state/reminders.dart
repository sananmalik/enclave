// Message par yaad dihani. Waqt phone ka alarm yaad rakhta hai (Remind.kt), is liye app band ho tab bhi aati hai, Google ke baghair bhi. Server ko kuch pata nahi.
// Phone ko sirf itna batate hain: kis chat ka kaunsa message, aur kab. Message ki likhai yahin band rehti hai aur notification mein kabhi nahi jati. (web: state/sync.ts remind, actions.ts remindMe)
import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import 'lock.dart';
import 'models.dart';
import 'pocket.dart';
import 'store.dart';

const mostReminders = 200;
typedef Reminder = ({String cid, String chat, int id, String from, String text, int at});

class Reminders extends Pocket {
  Reminders(Store s) : super(s, 'reminders', 'reminders');
  static const _to = MethodChannel('enclave/notices');
  static Future<T?> _ask<T>(String what, [Map<String, Object?>? how]) async {
    try { return await _to.invokeMethod<T>(what, how); } on PlatformException { return null; } on MissingPluginException { return null; }
  }

  /// Waqt aa gaya magar notification nahi dikh sakti thi: home screen app ke andar batati hai.
  final missed = ValueNotifier<List<Reminder>>(const []);

  static bool can(Item i) => i.id != null && i.content != null && !i.content!.deleted;
  int? dueOf(String cid) => (all[cid]?['at'] as num?)?.toInt();

  void set(Item i, int at, String said) {
    if (!can(i) || who.isEmpty) return;
    // Khud mitne wale message ki likhai yahan bhi nahi rehti.
    put(i.cid, at, i.id, {'chat': i.chat, 'id': i.id, 'from': i.from, 'text': i.expires != null ? '' : String.fromCharCodes(said.runes.take(160))});
    if (count > mostReminders) { for (final far in _byTime().skip(mostReminders).toList()) { all.remove(far); } }
    changed();
  }

  List<String> _byTime() => all.keys.toList()..sort((a, b) => dueOf(a)!.compareTo(dueOf(b)!));
  /// Jo pehle aani hai woh pehle.
  List<Reminder> open() => [for (final cid in _byTime()) ?_read(cid)];
  Reminder? _read(String cid) {
    final c = look(cid);
    if (c == null || c['chat'] is! String || c['id'] is! int || c['from'] is! String || c['text'] is! String) return null;
    return (cid: cid, chat: c['chat'] as String, id: c['id'] as int, from: c['from'] as String, text: c['text'] as String, at: dueOf(cid)!);
  }

  // ---------- phone ka alarm ----------
  String _given = '';
  Timer? _next;
  Future<void> _job = Future.value();
  /// Poori fehrist phone ko do. Jawab mein woh aate hain jin ki notification dikh chuki: woh yahan se bhi khatam.
  Future<void> hand() => _job = _job.then((_) => _hand());
  Future<void> _hand() async {
    final me = who;
    if (me.isEmpty || me != s.username) return;
    _next?.cancel();
    final list = open(), late = list.where((r) => r.at <= Store.now()).toList();
    final text = jsonEncode({'hide': AppLock.it.on, 'list': [for (final r in list) {'cid': r.cid, 'id': r.id, 'chat': r.chat, 'at': r.at, 'name': s.chats[r.chat] == null ? 'Enclave' : s.titleOf(s.chats[r.chat]!)}]});
    if (text != _given || late.isNotEmpty) {
      _given = text;
      final shown = await _ask<List<Object?>>('remind', {'all': text}), allowed = await _ask<Map<Object?, Object?>>('health');
      if (me != who) return;
      final over = [for (final r in late) if (shown == null || shown.contains('${r.cid} ${r.at}')) r];
      if (over.isNotEmpty) {
        if (shown == null || allowed?['allowed'] != true) missed.value = [...missed.value, ...over];
        drop([for (final r in over) r.cid]);
      }
    }
    final soon = all.isEmpty ? null : dueOf(_byTime().first);
    // App khuli ho to apni ghari bhi: fehrist se waqt par hat jaye.
    if (soon != null) _next = Timer(Duration(milliseconds: (soon - Store.now() + 400).clamp(1000, 3600000)), () => unawaited(hand()));
  }
  @override
  void changed() { super.changed(); unawaited(hand()); }
  @override
  void clear() { super.clear(); _next?.cancel(); _given = ''; missed.value = const []; unawaited(_ask<void>('remind')); }

  /// Android 12 se: theek waqt par alarm ki alag ijazat. Na ho to der ho sakti hai, aur kuch phone (Infinix) app khulne tak rok lete hain.
  Future<bool> exact() async => await _ask<bool>('exact') ?? true;
  void allowExact() => unawaited(_ask<void>('settings', {'what': 'exact'}));
}
