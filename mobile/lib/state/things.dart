// Rakhe hue naam, khane aur parday sab devices par aik jaise. Yahan sirf milane ka hisaab, website wala hi: do devices ne alag alag badla ho to dono
// rehte hain, aur aik hi cheez par baad wala jeetta hai. Mitayi hui cheez ka nishan (null) bhi jata hai, warna doosra device use wapas le aata. (web: lib/things.ts)
import 'dart:convert';

const shared = ['nicknames', 'folders', 'wallpapers'];

class Folder {
  const Folder(this.name, this.at, this.chats);
  final String name;
  final int at;
  final List<String> chats;
  Map<String, Object?> toJson() => {'name': name, 'at': at, 'chats': chats};
}

/// Pata "nicknames/sara", aur (kab, kya). Kya: likhai, Folder, ya null.
typedef Thing = ({int at, Object? value});
typedef Things = Map<String, Thing>;

bool _isText(Object? v, int most) => v is String && v.isNotEmpty && v.length <= most;
Folder? _folder(Object? v) => v is Map && _isText(v['name'], 40) && v['at'] is num && (v['at'] as num).isFinite && v['chats'] is List && (v['chats'] as List).every((c) => _isText(c, 100))
    ? Folder(v['name'] as String, (v['at'] as num).toInt(), [...(v['chats'] as List).cast<String>()]) : null;

(String, String)? splitPlace(String place) {
  final cut = place.indexOf('/');
  return cut > 0 && cut + 1 < place.length && shared.contains(place.substring(0, cut)) ? (place.substring(0, cut), place.substring(cut + 1)) : null;
}

/// Server ya tijori se aaya hua. Purane ya naye version ki anjaan cheez chhor dete hain.
Things readThings(Object? v) {
  final out = <String, Thing>{};
  for (final row in v is List ? v : const []) {
    if (row is! List || row.length < 3 || row[0] is! String || row[1] is! num || !(row[1] as num).isFinite) continue;
    final place = row[0] as String, where = splitPlace(place), raw = row[2];
    if (where == null) continue;
    final good = raw == null ? null : where.$1 == 'folders' ? _folder(raw) : _isText(raw, 40) ? raw : null;
    if (good != null || raw == null) out[place] = (at: (row[1] as num).toInt(), value: good);
  }
  return out;
}

List<Object?> writeThings(Things t) => [for (final k in t.keys.toList()..sort()) [k, t[k]!.at, t[k]!.value]];
bool sameThings(Things a, Things b) => jsonEncode(writeThings(a)) == jsonEncode(writeThings(b));

/// Dono taraf se dekho jawab aik hi hai, chahe koi pehle milaye.
Things mergeThings(Things a, Things b, [int? at]) {
  final now = at ?? DateTime.now().millisecondsSinceEpoch, out = {...a};
  for (final MapEntry(key: place, value: mine) in b.entries) {
    final other = out[place];
    if (other == null || mine.at > other.at || (mine.at == other.at && jsonEncode(mine.value).compareTo(jsonEncode(other.value)) > 0)) out[place] = mine;
  }
  // Do devices ne apna apna "Family" bana rakha tha: aik khana, dono ki chats.
  final byName = <String, (String, int, Folder)>{};
  final folders = [for (final e in out.entries) if (e.value.value case final Folder f) (e.key, e.value.at, f)]
    ..sort((x, y) { final by = x.$3.at.compareTo(y.$3.at); return by != 0 ? by : x.$1.compareTo(y.$1); });
  for (final (place, at, f) in folders) {
    final name = f.name.toLowerCase(), first = byName[name];
    if (first == null) { byName[name] = (place, at, f); continue; }
    final then = (first.$2 > at ? first.$2 : at) + 1, both = Folder(first.$3.name, first.$3.at, {...first.$3.chats, ...f.chats}.toList());
    byName[name] = (first.$1, then, both);
    out[first.$1] = (at: then, value: both);
    out[place] = (at: then, value: null);
  }
  out.removeWhere((_, t) => t.value == null && t.at < now - 365 * 86400000);
  return out;
}
