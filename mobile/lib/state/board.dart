// Saanjhi deewar (Wall) ka hisaab, web/src/lib/board.ts jaisa. Note ki mawad sirf likhne wale ki hai; tick, jagah, reaction aur
// list mein jori cheezein har shakhs ke apne nishan mein hain, aur dikhate waqt sab nishan mila kar aik haalat banti hai.
import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import '../crypto/crypt.dart' show Json, unseal;
import 'models.dart';
import 'read.dart' show Eyes, picture;

const maxNote = 400, maxItems = 25, maxLetter = 2000, maxPreview = 18000, maxItem = 100;
const maxSealed = 3650 * 86400000;
enum Form { note, photo, list, days, letter }

typedef NoteItem = ({String id, String text});
typedef Added = ({String id, String text, num ts});
class NoteBody {
  const NoteBody(this.form, {this.text = '', this.tint = 0, this.items = const [], this.day, this.file, this.preview, this.opens});
  final Form form;
  final String text;
  final int tint;
  final List<NoteItem> items;
  final String? day; // 2027-03-20
  final FileInfo? file;
  final Uint8List? preview;
  final int? opens; // lifafa is waqt khulta hai
  Json toJson() => {
        'kind': 'note', 'form': form.name, 'text': text, 'tint': tint, 'items': [for (final i in items) {'id': i.id, 'text': i.text}], 'day': day,
        if (file case final f?) 'file': {'id': f.id, 'key': f.key, 'name': 'photo', 'type': f.type, 'size': f.size, 'w': f.w, 'h': f.h},
        if (preview case final p?) 'preview': base64Encode(p), 'opens': ?opens,
      };
}

/// done: cheez ka id -> hua ya nahi, kab. place: darja aur kab rakha. Bara darja pehle.
class Mark {
  const Mark({this.done = const {}, this.place, this.emoji = '', this.more = const [], this.opened = false});
  final Map<String, ({bool on, num ts})> done;
  final ({num rank, num ts})? place;
  final String emoji;
  final List<Added> more;
  final bool opened;
  Mark but({Map<String, ({bool on, num ts})>? done, ({num rank, num ts})? place, String? emoji, List<Added>? more, bool? opened}) =>
      Mark(done: done ?? this.done, place: place ?? this.place, emoji: emoji ?? this.emoji, more: more ?? this.more, opened: opened ?? this.opened);
  Json toJson(String target) => {
        'kind': 'mark', 'target': target, 'done': {for (final MapEntry(key: id, value: v) in done.entries) id: [v.on, v.ts]}, 'place': place == null ? null : [place!.rank, place!.ts],
        'emoji': emoji, 'more': [for (final i in more) {'id': i.id, 'text': i.text, 'ts': i.ts}], if (opened) 'opened': true,
      };
}

/// letter: khat ki likhai. Waqt se pehle sirf likhne wale ke paas hoti hai; doosron ko server deta hi nahi.
class Note {
  const Note({required this.id, required this.cid, required this.chat, required this.from, required this.ts, this.edited = false, required this.body, this.letter, this.marks = const {}});
  final int id, ts;
  final String cid, chat, from;
  final bool edited;
  final NoteBody body;
  final String? letter;
  final Map<String, Mark> marks;
  Note marked(String who, Mark? m) => Note(id: id, cid: cid, chat: chat, from: from, ts: ts, edited: edited, body: body, letter: letter, marks: {for (final e in marks.entries) if (e.key != who) e.key: e.value, who: ?m});
}

// ---------- parhna: dost ka app badla hua bhi ho sakta hai ----------
String _words(Object? v, int most) { if (v is! String) return ''; final t = v.trim(); return t.length > most ? t.substring(0, most) : t; }
final _id = RegExp(r'^[\w-]{1,24}$'), _day = RegExp(r'^\d{4}-\d{2}-\d{2}$');
bool _in(Object? v, num least, num most) => v is num && v >= least && v <= most;

/// "2027-03-20", apne calendar ka din. Na mumkin tareekh (31 February) null.
DateTime? dayOf(Object? day) {
  if (day is! String || !_day.hasMatch(day)) return null;
  final [y, m, d] = day.split('-').map(int.parse).toList();
  final at = DateTime(y, m, d);
  return at.month == m && at.day == d ? at : null;
}
String dayText(DateTime at) => '${'${at.year}'.padLeft(4, '0')}-${'${at.month}'.padLeft(2, '0')}-${'${at.day}'.padLeft(2, '0')}';
int daysTo(String day, int now) {
  final at = dayOf(day), n = DateTime.fromMillisecondsSinceEpoch(now);
  return at == null ? 0 : DateTime.utc(at.year, at.month, at.day).difference(DateTime.utc(n.year, n.month, n.day)).inDays;
}

List<NoteItem> _items(Object? v) {
  final seen = <String>{};
  return [for (final i in (v is List ? v : const []).take(maxItems)) if (i is Json && i['id'] is String && _id.hasMatch(i['id'] as String)) if (_words(i['text'], maxItem) case final text when text.isNotEmpty && seen.add(i['id'] as String)) (id: i['id'] as String, text: text)];
}
FileInfo? _photo(Object? v) {
  if (v is! Json || v['id'] is! String || !RegExp(r'^[\w-]{10,64}$').hasMatch(v['id'] as String) || v['key'] is! String || !RegExp(r'^[\w+/=-]{20,100}$').hasMatch(v['key'] as String)) return null;
  if (v['type'] is! String || !RegExp(r'^image/(jpeg|png|gif|webp|avif)$').hasMatch(v['type'] as String) || !_in(v['w'], 1, 20000) || !_in(v['h'], 1, 20000)) return null;
  return FileInfo(id: v['id'] as String, key: v['key'] as String, name: 'photo', type: v['type'] as String, size: _in(v['size'], 0, 1e10) ? (v['size'] as num).toInt() : 0, w: (v['w'] as num).toDouble(), h: (v['h'] as num).toDouble());
}
/// Shakal theek na ho to null: note dikhta hi nahi.
NoteBody? readBody(Object? c) {
  if (c is! Json || c['kind'] != 'note') return null;
  final form = Form.values.where((f) => f.name == c['form']).firstOrNull;
  if (form == null) return null;
  final text = _words(c['text'], maxNote), file = form == Form.photo ? _photo(c['file']) : null, items = form == Form.list ? _items(c['items']) : const <NoteItem>[];
  final opens = form == Form.letter && _in(c['opens'], 1, 8e15) ? (c['opens'] as num).toInt() : null, day = form == Form.days && dayOf(c['day']) != null ? c['day'] as String : null;
  if ((form == Form.days && day == null) || (form == Form.photo && file == null) || (form == Form.letter && opens == null)) return null;
  if (form == Form.list ? text.isEmpty && items.isEmpty : text.isEmpty && form != Form.photo && form != Form.letter) return null;
  return NoteBody(form, text: text, tint: c['tint'] is int && _in(c['tint'], 0, 7) ? c['tint'] as int : 0, items: items, day: day, file: file, preview: file == null ? null : picture(c['preview'], most: maxPreview), opens: opens);
}
Mark? readMark(Object? c, String target) {
  if (c is! Json || c['kind'] != 'mark' || c['target'] != target) return null;
  final done = c['done'], place = c['place'], more = c['more'];
  num when(String id) { final at = (more as List).firstWhere((m) => m is Json && m['id'] == id)['ts']; return at is num && at.isFinite ? at : 0; }
  return Mark(
    done: {if (done is Json) for (final MapEntry(key: id, value: v) in done.entries.take(200)) if (_id.hasMatch(id) && v is List && v.length > 1 && v[1] is num && (v[1] as num).isFinite) id: (on: v[0] == true, ts: v[1] as num)},
    place: place is List && place.length == 2 && place.every((n) => n is num && n.isFinite) ? (rank: place[0] as num, ts: place[1] as num) : null,
    emoji: c['emoji'] is String ? _words(c['emoji'], 16) : '', more: [for (final i in _items(more)) (id: i.id, text: i.text, ts: when(i.id))], opened: c['opened'] == true);
}
/// target: khat isi lifafe ka ho. Server kisi aur lifafe ka khat yahan nahi rakh sakta.
String? readLetter(Object? c, String target) { final t = c is Json && c['kind'] == 'letter' && c['target'] == target ? _words(c['text'], maxLetter) : ''; return t.isEmpty ? null : t; }

Note? readNote(Eyes eyes, Json raw) {
  final from = raw['from'] as String, chat = raw['chat'] as String, cid = raw['cid'] as String, ts = (raw['ts'] as num).toInt();
  Json? open(Json sealed, String who, bool Function(Json) good) => eyes.openFrom(who, ts, (s) { final c = unseal(sealed, from: who, chat: chat, shared: s); return c != null && good(c) ? c : null; });
  final body = readBody(open(raw, from, (c) => readBody(c) != null));
  if (body == null) return null;
  final sealed = raw['letter'];
  return Note(id: (raw['id'] as num).toInt(), cid: cid, chat: chat, from: from, ts: ts, edited: raw['edited'] == true, body: body,
      letter: sealed is Json ? readLetter(open(sealed, from, (c) => readLetter(c, cid) != null), cid) : null,
      marks: {for (final m in (raw['marks'] as List? ?? const []).whereType<Json>()) if (m['from'] case final String who) who: ?readMark(open(m, who, (c) => readMark(c, cid) != null), cid)});
}

// ---------- lifafa ----------
/// Doosron ke paas khat tab hi aata hai jab waqt ho jaye; likhne wale ke paas shuru se hai, is liye us ke liye ghari.
bool canOpen(Note n, String me, int now) => n.letter != null && (n.from != me || now >= n.body.opens!);
String _many(int n, String word) => '$n $word${n == 1 ? '' : 's'}';
String opensText(int opens, int now) {
  final s = ((opens - now) / 1000).ceil();
  if (s <= 0) return 'Opens any moment now';
  if (s < 60) return 'Opens in ${_many(s, 'second')}';
  if (s < 3600) return 'Opens in ${_many((s / 60).ceil(), 'minute')}';
  return 'Opens in ${s < 48 * 3600 ? _many((s / 3600).ceil(), 'hour') : _many((s / 86400).ceil(), 'day')}';
}
/// Kitna baqi: din, ghante, minute, second.
(int, int, int, int) leftOf(int opens, int now) { final s = max(0, ((opens - now) / 1000).ceil()); return (s ~/ 86400, s ~/ 3600 % 24, s ~/ 60 % 60, s % 60); }

// ---------- kya naya hai ----------
/// due: doosron ka jo lifafa aakhir mein khulne laiq hua. next: agla kab.
typedef WallNews = ({int notes, int last, int due, int? next});
String letterKey(String chat) => 'letter|$chat';
bool freshWall(WallNews? w, Map<String, dynamic> seen, String chat) => w != null && (w.last > (seen[chat] as num? ?? 0) || w.due > (seen[letterKey(chat)] as num? ?? 0));

// ---------- list, tarteeb ----------
typedef ListLine = ({String id, String text, String by, String? done});
/// List ki har cheez: kis ne likhi, aur kis ne ki (null: baqi hai). Do logon ke nishan alag hon to baad wala chalta hai.
List<ListLine> linesOf(Note n) {
  final seen = <String>{};
  final added = [for (final e in n.marks.entries) for (final i in e.value.more) (id: i.id, text: i.text, ts: i.ts, by: e.key)]..sort((a, b) { final by = a.ts.compareTo(b.ts); return by != 0 ? by : a.id.compareTo(b.id); });
  ListLine line(String id, String text, String by) {
    ({String who, bool on, num ts})? last;
    for (final MapEntry(key: who, value: m) in n.marks.entries) {
      final v = m.done[id];
      if (v != null && (last == null || v.ts > last.ts || (v.ts == last.ts && who.compareTo(last.who) > 0))) last = (who: who, on: v.on, ts: v.ts);
    }
    return (id: id, text: text, by: by, done: last?.on == true ? last!.who : null);
  }
  return [for (final i in n.body.items) if (seen.add(i.id)) line(i.id, i.text, n.from), for (final i in added) if (seen.add(i.id)) line(i.id, i.text, i.by)];
}
List<({String from, String emoji})> reactionsOf(Note n) => [for (final e in n.marks.entries) if (e.value.emoji.isNotEmpty) (from: e.key, emoji: e.value.emoji)];

num _rank(Note n) {
  num rank = n.ts, at = 0;
  for (final m in n.marks.values) { if (m.place case final p? when p.ts > at) { rank = p.rank; at = p.ts; } }
  return rank;
}
/// Naya sab se pehle, jab tak koi utha kar kahin aur na rakhe.
List<Note> arranged(Iterable<Note> notes) => [...notes]..sort((a, b) { final by = _rank(b).compareTo(_rank(a)); return by != 0 ? by : b.id - a.id; });
/// others (yeh note nikaal kar) mein is jagah aane ka darja: donon parosiyon ke beech.
num rankAt(List<Note> others, int at) {
  final before = at > 0 && at <= others.length ? others[at - 1] : null, after = at < others.length ? others[at] : null;
  if (before != null && after != null) return (_rank(before) + _rank(after)) / 2;
  return before != null ? _rank(before) - 60000 : after != null ? _rank(after) + 60000 : 0;
}
/// Eenton wali deewar: har note sab se chhote khane mein. Pehle note pehle, is liye aankh upar se neeche chalti hai.
({List<Point<double>> seats, double height}) seatsOf(List<double> heights, int columns, double width, double gap) {
  final ends = List<double>.filled(max(1, columns), 0), seats = <Point<double>>[];
  for (final h in heights) {
    final least = ends.reduce(min), c = ends.indexWhere((e) => e <= least + 1);
    seats.add(Point(c * (width + gap), ends[c]));
    ends[c] += h + gap;
  }
  return (seats: seats, height: max(0.0, ends.reduce(max) - (heights.isEmpty ? 0 : gap)));
}
/// Note thore tirche lagte hain, har screen par aik jaise. Darjon mein.
double tiltOf(String cid) => (cid.codeUnits.fold(7, (n, c) => (n * 31 + c) & 0xffffffff) % 41) / 10 - 2;

/// Kitne din: bara number aur us ke sath lafz.
({String big, String small}) countText(String day, int now) {
  final n = daysTo(day, now);
  if (n == 0) return (big: 'Today', small: '');
  if (n == 1) return (big: '1', small: 'day to go');
  if (n > 1) return (big: '$n', small: 'days to go');
  return (big: '${-n}', small: n == -1 ? 'day ago' : 'days ago');
}
