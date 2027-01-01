// Waqt aur likhai ki shakal.
import 'dart:convert';

import 'models.dart';
import 'read.dart' show stickers;

String jsonText(Object what) => jsonEncode(what);
bool isUsername(String v) => RegExp(r'^[a-z0-9_]{3,20}$').hasMatch(v);
/// Log aksar poora link paste karte hain, sirf code nahi.
String codeFrom(String text) => text.trim().split('invite=').last;

const _days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
DateTime _at(int ts) => DateTime.fromMillisecondsSinceEpoch(ts);
int _ago(DateTime d, DateTime now) => DateTime.utc(now.year, now.month, now.day).difference(DateTime.utc(d.year, d.month, d.day)).inDays;
String clock(int ts) { final d = _at(ts); return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}'; }
bool sameDay(int a, int b) { final x = _at(a), y = _at(b); return x.year == y.year && x.month == y.month && x.day == y.day; }
String _date(DateTime d, DateTime now) => '${d.day} ${_months[d.month - 1]}${d.year == now.year ? '' : ' ${d.year}'}';

/// List mein: aaj ka waqt, kal, din, phir tareekh.
String shortWhen(int ts, [DateTime? at]) {
  final now = at ?? DateTime.now(), d = _at(ts);
  return switch (_ago(d, now)) { <= 0 => clock(ts), 1 => 'Yesterday', < 7 => _days[d.weekday - 1], _ => _date(d, now) };
}

String dayName(int ts, [DateTime? at]) {
  final now = at ?? DateTime.now(), d = _at(ts);
  return switch (_ago(d, now)) { <= 0 => 'Today', 1 => 'Yesterday', < 7 => _days[d.weekday - 1], _ => _date(d, now) };
}

/// Aane wala waqt: "today at 21:00", "tomorrow at 09:00", "Monday at 09:00", "12 Mar at 18:30".
String whenText(int ts, [DateTime? at]) {
  final now = at ?? DateTime.now(), d = _at(ts);
  return '${switch (-_ago(d, now)) { <= 0 => 'today', 1 => 'tomorrow', < 7 => _days[d.weekday - 1], _ => _date(d, now) }} at ${clock(ts)}';
}
/// Export mein: poori tareekh aur waqt.
String fullWhen(int ts) { final d = _at(ts); return '${d.day} ${_months[d.month - 1]} ${d.year}, ${clock(ts)}'; }

String lastSeen(int ts, [DateTime? at]) {
  final now = at ?? DateTime.now();
  final m = now.difference(_at(ts)).inMinutes;
  if (m < 1) return 'Last seen just now';
  if (m < 60) return 'Last seen $m min ago';
  return switch (_ago(_at(ts), now)) { <= 0 => 'Last seen today at ${clock(ts)}', 1 => 'Last seen yesterday at ${clock(ts)}', _ => 'Last seen ${_date(_at(ts), now)}' };
}

String spoken(num s) { final t = s.floor(); final m = '${t ~/ 60 % 60}'; return t < 3600 ? '$m:${'${t % 60}'.padLeft(2, '0')}' : '${t ~/ 3600}:${m.padLeft(2, '0')}:${'${t % 60}'.padLeft(2, '0')}'; }
String sizeText(int n) => n < 1048576 ? '${(n / 1024).round().clamp(1, 1024)} KB' : '${(n / 1048576).toStringAsFixed(1)} MB';

/// *mota* waghera ke nishan aur chhupi baat list mein nahi dikhte.
String plain(String text) => text.replaceAllMapped(RegExp(r'\|\|(.+?)\|\|', dotAll: true), (_) => '▒▒▒').replaceAllMapped(RegExp(r'(?<!\w)([*_~`])(\S(?:.*?\S)?)\1(?!\w)'), (m) => m[2]!);

String previewOf(Content? c) {
  if (c == null) return 'This message could not be opened';
  if (c.deleted) return 'This message was deleted';
  if (c.once) return 'View-once photo';
  return switch (c.kind) {
    'poll' => '📊 ${plain(c.text)}',
    'game' => '🎲 Game',
    'sticker' => '${stickers[c.sticker] ?? ''} Sticker',
    'call' => switch (c.how) { 'missed' => 'Voice call, no answer', 'declined' => 'Voice call, declined', 'failed' => 'Voice call, could not connect', _ => 'Voice call${c.seconds > 0 ? ', ${spoken(c.seconds)}' : ''}${c.people > 0 ? ', ${c.people} people' : ''}' },
    _ when c.text.isNotEmpty || c.kind == 'text' => plain(c.text),
    'image' => 'Photo',
    'video' => 'Video',
    'voice' => 'Voice note ${spoken(c.file?.seconds ?? 0)}',
    _ => c.file?.name ?? 'File',
  };
}
String preview(Item i) => previewOf(i.content);

// ignore: valid_regexps (analyzer yeh nahi janta, phone aur test jante hain)
final _emoji = RegExp(r'^(?:\p{RI}\p{RI}|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*){1,3}$', unicode: true);
bool isBigEmoji(String text) => _emoji.hasMatch(text);
bool isRtl(String text) { final m = RegExp(r'\p{L}', unicode: true).firstMatch(text); return m != null && RegExp(r'[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]').hasMatch(m[0]!); }
