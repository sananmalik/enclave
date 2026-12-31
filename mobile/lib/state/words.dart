// Likhai ke andar: *mota* _tircha_ ~kata~ `code` ||chhupa||, link, aur @naam. Qaide website wale hi. (web: lib/format.ts, lib/mention.ts)
sealed class Piece { const Piece(); }
class Plain extends Piece { const Plain(this.text); final String text; }
class Styled extends Piece { const Styled(this.sign, this.inside); final String sign; final List<Piece> inside; }

final _styled = RegExp('(^|[\\s([{"\'“‘.,!?:;*_~-])([*_~`])(\\S|\\S[^\\n]*?\\S)\\2(?=\$|[\\s)\\]}"\'”’.,!?:;*_~-])');
final _hidden = RegExp(r'\|\|(\S|\S[^\n]*?\S)\|\|');
final _link = RegExp('https?://[^\\s<>"\']+');
// Doosre ki badli hui app kuch bhi bhej sakti hai: itni likhai aur itni tehon ke baad nishan sirf likhai hain.
const _most = 12000, _deepest = 8;

List<Piece> styledText(String text, [int depth = 0]) {
  if (depth >= _deepest) return [if (text.isNotEmpty) Plain(text)];
  final out = <Piece>[], end = text.length < _most ? text.length : _most;
  var at = 0, hidAt = -1; // chhupi baat kahan hai; bohat bara number: aage koi nahi, dobara mat dhoondo
  RegExpMatch? hid;
  const none = 1 << 40;
  while (at < end) {
    final rest = text.substring(at, end);
    if (hidAt < at) { hid = _hidden.firstMatch(rest); hidAt = hid == null ? none : at + hid.start; }
    final m = _styled.firstMatch(rest);
    if (hid != null && hidAt < none && (m == null || hidAt < at + m.start + m[1]!.length)) {
      if (hidAt > at) out.addAll(styledText(text.substring(at, hidAt), depth));
      out.add(Styled('|', styledText(hid[1]!, depth + 1)));
      at = hidAt + hid[0]!.length;
      continue;
    }
    if (m == null) { out.add(Plain(rest)); break; }
    final before = rest.substring(0, m.start) + m[1]!;
    if (before.isNotEmpty) out.add(Plain(before));
    out.add(Styled(m[2]!, m[2] == '`' ? [Plain(m[3]!)] : styledText(m[3]!, depth + 1)));
    at += m.end;
  }
  if (text.length > end) out.add(Plain(text.substring(end)));
  return out;
}

/// Tukre, aur kaun sa link hai.
List<(String, bool)> splitLinks(String text) {
  final out = <(String, bool)>[];
  var at = 0;
  for (final m in _link.allMatches(text)) { if (m.start > at) out.add((text.substring(at, m.start), false)); out.add((m[0]!, true)); at = m.end; }
  if (at < text.length) out.add((text.substring(at), false));
  return out;
}

// ---------- @naam ----------
// Message mein hamesha @username jata hai (naam badal sakta hai, username nahi); screen par aur likhte waqt poora naam dikhta hai.
const everyone = 'everyone';
typedef Named = ({String username, String name});
final _token = RegExp(r'(?<![\p{L}\p{N}_@])@([a-z0-9_]{3,20})(?![\p{L}\p{N}_])', unicode: true);
String _inText(String text, String Function(String) change) => [for (final (t, link) in splitLinks(text)) link ? t : change(t)].join();

List<(String, bool)> splitMentions(String text) {
  final out = <(String, bool)>[];
  var at = 0;
  for (final m in _token.allMatches(text)) { if (m.start > at) out.add((text.substring(at, m.start), false)); out.add((m[1]!, true)); at = m.end; }
  if (at < text.length) out.add((text.substring(at), false));
  return out;
}
bool callsMe(String text, String me) => splitLinks(text).any((t) => !t.$2 && _token.allMatches(t.$1).any((m) => m[1] == me || m[1] == everyone));
String toNames(String text, String? Function(String) nameOf) => !text.contains('@') ? text : _inText(text, (t) => t.replaceAllMapped(_token, (m) { final n = nameOf(m[1]!); return n == null ? m[0]! : '@$n'; }));

/// Aik hi naam ke do log hon to naam se pata nahi chalta kaun: tab username.
String handleOf(Named who, List<Named> members) {
  bool same(String name) => name.trim().toLowerCase() == who.name.trim().toLowerCase();
  return same(everyone) || members.any((m) => m.username != who.username && same(m.name)) ? who.username : who.name.trim();
}
/// Likha hua @Sara Khan bhejne se pehle @sara ban jata hai. Lamba naam pehle, taake "Ali" "Ali Raza" ko na kaate.
String toUsernames(String text, List<Named> members) {
  if (members.isEmpty || !text.contains('@')) return text;
  final known = [for (final m in members) (handleOf(m, members).toLowerCase(), m.username), for (final m in members) (m.username, m.username), (everyone, everyone)]..sort((a, b) => b.$1.length.compareTo(a.$1.length));
  final before = RegExp(r'[\p{L}\p{N}_@]$', unicode: true), after = RegExp(r'^[\p{L}\p{N}_]', unicode: true);
  return _inText(text, (part) {
    final out = StringBuffer();
    for (var i = 0; i < part.length;) {
      (String, String)? hit;
      if (part[i] == '@' && !before.hasMatch(part.substring(i < 2 ? 0 : i - 2, i))) {
        for (final k in known) {
          final end = i + 1 + k.$1.length;
          if (end <= part.length && part.substring(i + 1, end).toLowerCase() == k.$1 && !after.hasMatch(part.substring(end))) { hit = k; break; }
        }
      }
      out.write(hit == null ? part[i] : '@${hit.$2}');
      i += hit == null ? 1 : hit.$1.length + 1;
    }
    return '$out';
  });
}
/// Cursor se pehle adhoora @naam. Khatam ho chuka naam (aakhir mein khali jagah) nahi.
String? halfWritten(String before) => RegExp(r'(?:^|[^\p{L}\p{N}_@])@([^\s@]{0,20}(?: [^\s@]{1,20}){0,2})$', unicode: true).firstMatch(before)?[1];
bool _fits(Named n, String word) { final w = word.toLowerCase(), name = n.name.toLowerCase(); return n.username.startsWith(w) || name.startsWith(w) || name.split(RegExp(r'\s+')).any((p) => p.startsWith(w)); }
/// @ ke baad kis kis ko bulaya ja sakta hai.
List<Named> choicesFor(List<Named> members, String me, String word) {
  final others = [for (final m in members) if (m.username != me) m]..sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase()));
  if (others.length > 1) others.add((username: everyone, name: 'Everyone'));
  return [for (final c in others) if (_fits(c, word)) c];
}
