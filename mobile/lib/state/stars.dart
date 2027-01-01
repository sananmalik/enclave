// Sitara lage messages, sirf isi phone par. (web: actions.ts toggleStar, local.ts Star)
import '../crypto/crypt.dart' show Json;
import 'models.dart';
import 'pocket.dart';
import 'read.dart';
import 'store.dart';

const mostStars = 300;

class Stars extends Pocket {
  Stars(Store s) : super(s, 'stars', 'starred');

  static bool can(Item i) => i.id != null && i.content != null && !i.content!.deleted && !i.content!.once && i.content!.kind != 'game' && i.content!.kind != 'call';
  /// Jawab: ab laga hua hai.
  bool toggle(Item i) {
    if (has(i.cid)) { drop([i.cid]); return false; }
    if (!can(i) || who.isEmpty) return false;
    put(i.cid, Store.now(), i.id, {'chat': i.chat, 'id': i.id, 'from': i.from, 'ts': i.ts, 'content': rawOf(i.content!)});
    if (count > mostStars) { for (final old in _byTime().skip(mostStars).toList()) { all.remove(old); } }
    changed();
    return true;
  }
  List<String> _byTime() => all.keys.toList()..sort((a, b) => (all[b]!['at'] as num).compareTo(all[a]!['at'] as num));

  /// Naya sitara pehle. Kholna sirf safha khulne par.
  List<Item> open() => [for (final cid in _byTime()) ?_read(cid)];
  Item? _read(String cid) {
    final c = look(cid);
    if (c == null || c['chat'] is! String || c['from'] is! String || c['ts'] is! int || c['id'] is! int) return null;
    final content = c['content'];
    return Item(id: c['id'] as int, chat: c['chat'] as String, cid: cid, from: c['from'] as String, ts: c['ts'] as int, content: content is Json ? checked(content) : null);
  }
}
