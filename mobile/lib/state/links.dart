// Link ka chhota taaruf, sirf us ke apne pate se. Website se kuch nahi mangwate: warna us website ya hamare server ko pata chalta ke kisi ne yeh link bheja ya dekha. (web: lib/format.ts linkInfo, lib/library.ts linksOf)
import 'models.dart';
import 'words.dart' show splitLinks;

typedef LinkInfo = ({String host, String title, String icon});

String? _at(List<String> p, int n) => n < p.length ? p[n] : null;
bool _is(String? x, String y) => x != null && x == y;
final _sites = <(RegExp, String, String? Function(List<String> path, Map<String, String> q))>[
  (RegExp(r'^(m\.|music\.)?youtube\.com$'), 'video', (p, q) {
    final a = _at(p, 0);
    return q.containsKey('v') ? 'YouTube video' : switch (a) { 'shorts' => 'YouTube Short', 'playlist' => 'YouTube playlist', 'live' => 'YouTube live', 'channel' || 'c' => _at(p, 1), final x? when x.startsWith('@') => x, _ => null };
  }),
  (RegExp(r'^youtu\.be$'), 'video', (p, _) => p.isEmpty ? null : 'YouTube video'),
  (RegExp(r'^github\.com$'), 'link', (p, _) => p.length < 2 ? _at(p, 0) : '${p[0]}/${p[1]}${p.length > 3 && _is(p[2], 'pull') ? ', pull request ${p[3]}' : p.length > 3 && _is(p[2], 'issues') ? ', issue ${p[3]}' : ''}'),
  (RegExp(r'(^|\.)wikipedia\.org$'), 'file', (p, _) => _is(_at(p, 0), 'wiki') ? _at(p, 1)?.replaceAll('_', ' ') : null),
  (RegExp(r'^maps\.app\.goo\.gl$|^maps\.google\.'), 'pin', (_, _) => 'Map location'),
  (RegExp(r'^google\.[a-z.]+$'), 'pin', (p, _) => !_is(_at(p, 0), 'maps') ? null : _is(_at(p, 1), 'place') && p.length > 2 ? p[2].replaceAll('+', ' ') : 'Map location'),
  (RegExp(r'^docs\.google\.com$'), 'file', (p, _) => const {'document': 'Google document', 'spreadsheets': 'Google spreadsheet', 'presentation': 'Google slides', 'forms': 'Google form'}[_at(p, 0)]),
  (RegExp(r'^drive\.google\.com$'), 'file', (p, _) => _is(_at(p, 1), 'folders') ? 'Google Drive folder' : 'Google Drive file'),
  (RegExp(r'^instagram\.com$'), 'photo', (p, _) => switch (_at(p, 0)) { null => null, 'p' => 'Instagram post', 'reel' || 'reels' => 'Instagram reel', final a => '@$a' }),
  (RegExp(r'^(vm\.|vt\.)?tiktok\.com$'), 'video', (p, _) => switch (_at(p, 0)) { null => null, final a when a.startsWith('@') => '$a on TikTok', _ => 'TikTok video' }),
  (RegExp(r'^(x|twitter)\.com$'), 'at', (p, _) => p.isEmpty ? null : _is(_at(p, 1), 'status') ? 'Post by @${p[0]}' : '@${p[0]}'),
  (RegExp(r'^open\.spotify\.com$'), 'play', (p, _) => p.length < 2 ? null : const {'track': 'Song on Spotify', 'album': 'Album on Spotify', 'playlist': 'Playlist on Spotify', 'episode': 'Podcast on Spotify', 'artist': 'Artist on Spotify'}[p[p.length - 2]]),
];
// ignore: valid_regexps (analyzer yeh nahi janta, phone aur test jante hain)
final _hidden = RegExp(r'[\p{C}\p{Zl}\p{Zp}]', unicode: true); // chhupe hue nishan likhai ka rukh badal kar dhoka de sakte hain
String _clean(String part) { try { part = Uri.decodeComponent(part); } catch (_) { /* adhoora % code: jaisa hai waisa */ } return part.replaceAll(_hidden, ''); }

/// null: pate mein parhne layak kuch nahi, saada link kaafi hai.
LinkInfo? linkInfo(String link) {
  final url = Uri.tryParse(link);
  if (url == null || url.host.isEmpty || url.userInfo.isNotEmpty) return null;
  final host = url.host.toLowerCase().replaceFirst(RegExp(r'^www\.'), '');
  if (host.length > 60) return null;
  final path = [for (final p in url.path.split('/')) if (p.isNotEmpty) _clean(p)];
  final site = _sites.where((s) => s.$1.hasMatch(host)).firstOrNull;
  String? title;
  if (site != null) {
    var query = const <String, String>{};
    try { query = url.queryParameters; } catch (_) { /* adhoora % code */ }
    title = site.$3(path, query);
  } else { // khabar ya blog: aakhri hissa aksar unwan hota hai
    final words = (path.lastOrNull ?? '').replaceFirst(RegExp(r'\.(html?|php|aspx?)$', caseSensitive: false), '').split(RegExp(r'[-_+ ]+')).where((w) => w.isNotEmpty && !RegExp(r'^\d+$').hasMatch(w)).toList();
    if (words.length >= 3) { title = words.join(' '); final first = String.fromCharCode(title.runes.first); title = first.toUpperCase() + title.substring(first.length); }
  }
  title = title?.trim();
  if (title == null || title.isEmpty) return null;
  return (host: host, title: String.fromCharCodes(title.runes.take(120)), icon: site?.$2 ?? 'file');
}

/// "https://www.example.com/x/" se "example.com/x".
String bareLink(String link) => link.replaceFirst(RegExp(r'^https?://(www\.)?'), '').replaceFirst(RegExp(r'/$'), '');

/// Bubble ke card ka link: pehla. Chhupi hui baat ho to koi nahi, warna card us ka raaz bata deta.
String? firstLink(String text) => !text.contains('http') || text.contains('||') ? null : splitLinks(text).where((p) => p.$2).firstOrNull?.$1;

/// Aik message ka link. Is mein sirf pata hai, likhai nahi: khulta unhi ke paas hai jo us chat mein hain. (web: wohi shakal)
String messageLink(String origin, String chat, String cid) => '$origin/#open=${Uri.encodeQueryComponent(chat)}&message=${Uri.encodeQueryComponent(cid)}';
final _chatId = RegExp(r'^[\w:.-]{1,100}$'), _cid = RegExp(r'^[\w-]{16,32}$');
/// null: hamare server ka message link nahi.
({String chat, String cid})? readMessageLink(String link, String origin) {
  final url = Uri.tryParse(link);
  if (url == null || '${url.scheme}://${url.authority}' != origin) return null;
  try {
    final q = Uri.splitQueryString(url.fragment), chat = q['open'] ?? '', cid = q['message'] ?? '';
    return _chatId.hasMatch(chat) && _cid.hasMatch(cid) ? (chat: chat, cid: cid) : null;
  } catch (_) { return null; }
}
bool isMessageLink(String link, String origin) => readMessageLink(link, origin) != null;

/// Message ke links, har aik aik dafa. ||Chhupi baat|| ka link yahan khul kar nahi aata, aur apne hi server ke message ka link bhi nahi.
List<String> linksOf(Item i, String origin) {
  final c = i.content;
  if (c == null || c.text.isEmpty || c.deleted || c.kind == 'poll' || c.kind == 'game' || c.kind == 'call' || !c.text.contains(RegExp('https?:'))) return const [];
  return {for (final (part, link) in splitLinks(c.text.replaceAll(RegExp(r'\|\|[\s\S]*?\|\|'), ' '))) if (link && !isMessageLink(part, origin)) part}.toList();
}
