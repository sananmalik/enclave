// Calls ka hisaab, chat mein pare hue call ke nishanon se. (web: lib/talks.ts)
import 'store.dart' show Chat;

const talkDays = 7;
const _knock = Duration(days: 2); // is se purani missed call par "called" kehna be-maani hai

class Talk {
  const Talk({required this.chat, required this.who, required this.count, required this.seconds, required this.days, required this.at, required this.mine, required this.missed});
  final Chat chat;
  final String who;
  final int count, seconds; // jin mein baat hui
  final List<int> days; // aakhri saat din, aaj sab se aakhir mein
  final int at; // aakhri call kab
  final bool mine;
  final int missed; // us ki aakhri call jis ka jawab nahi diya, kab ki; 0: koi nahi
}

/// Hafte ka pehla lamha.
int weekFrom(DateTime now) => DateTime(now.year, now.month, now.day - (talkDays - 1)).millisecondsSinceEpoch;

Talk? talkOf(Chat c, String me, DateTime now) {
  if (c.isGroup) return null;
  final who = c.id.split(':').where((u) => u != me).firstOrNull;
  if (who == null) return null;
  final from = weekFrom(now), days = List.filled(talkDays, 0), last = c.last;
  var n = 0, seconds = 0, missed = 0, settled = 0, at = 0, mine = false;
  for (final i in [...c.items.values, if (last != null && !c.items.containsKey(last.cid)) last]) {
    final m = i.content, call = m != null && m.kind == 'call' && !m.deleted ? m : null, my = i.from == me;
    if ((my || call?.how == 'ended') && i.ts > settled) settled = i.ts; // maine kuch likha ya baat ho gayi: jawab diya ja chuka
    if (call == null || i.ts < from) continue;
    if (i.ts > at) { at = i.ts; mine = my; }
    if (call.how == 'missed' && !my && i.ts > missed) missed = i.ts;
    if (call.how != 'ended') continue;
    n++;
    seconds += call.seconds;
    final d = DateTime.fromMillisecondsSinceEpoch(i.ts), ago = DateTime.utc(now.year, now.month, now.day).difference(DateTime.utc(d.year, d.month, d.day)).inDays;
    if (ago >= 0 && ago < talkDays) days[talkDays - 1 - ago]++;
  }
  if (at == 0) return null;
  return Talk(chat: c, who: who, count: n, seconds: seconds, days: days, at: at, mine: mine, missed: missed > settled && missed > now.subtract(_knock).millisecondsSinceEpoch ? missed : 0);
}

/// Is hafte jin se call hui ya hote hote reh gayi, taaza pehle.
List<Talk> talksOf(Iterable<Chat> chats, String me, [DateTime? at]) {
  final now = at ?? DateTime.now();
  return [for (final c in chats) ?talkOf(c, me, now)]..sort((a, b) => b.at.compareTo(a.at));
}

/// "45 s", "12 min", "1 h 5 min"
String spanText(int seconds) {
  if (seconds < 60) return '${seconds < 1 ? 1 : seconds} s';
  final m = (seconds / 60).round();
  return m < 60 ? '$m min' : '${m ~/ 60} h${m % 60 > 0 ? ' ${m % 60} min' : ''}';
}
/// "Hina, Omar and 3 more"
String someNames(List<String> names) => names.length < 3 ? names.join(' and ') : '${names[0]}, ${names[1]} and ${names.length - 2} more';
