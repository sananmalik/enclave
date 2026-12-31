// Server se aaya hua band data kholna. Dost ka app badla hua bhi ho sakta hai: har cheez ki shakal jaanchte hain. (web: state/read.ts)
import 'dart:convert';
import 'dart:typed_data';

import '../crypto/crypt.dart';
import '../look/look.dart';
import 'models.dart';

class Eyes {
  const Eyes(this.me, this.self, this.people);
  final String me;
  final Uint8List self; // apni chabi se apne liye
  final Map<String, Person> people;

  Uint8List? sharedWith(String username) {
    if (username == me) return self;
    final p = people[username];
    return p != null && !p.keyChanged ? p.shared : null;
  }

  /// Bhejne wale ki chabi se kholo; na khule to us se jo us waqt us ki thi. Baad ki cheez purani chabi se nahi khulti.
  Json? openFrom(String username, num ts, Json? Function(Uint8List shared) open) {
    final shared = sharedWith(username);
    final now = shared == null ? null : open(shared);
    if (now != null) return now;
    for (final old in people[username]?.past ?? const <({Uint8List shared, num until})>[]) {
      final then = ts <= old.until ? open(old.shared) : null;
      if (then != null) return then;
    }
    return null;
  }

  List<Recipient> lockFor(Iterable<String> names) => [for (final u in names) if (sharedWith(u) case final s?) Recipient(u, s)];
}

String _text(Object? v) => v is String ? v : '';
double _num(Object? v) => v is num && v.isFinite ? v.toDouble() : 0;
String _cut(String s, int n) => s.length > n ? s.substring(0, n) : s;

/// Chhoti tasveer (profile, group, file ki dhundli jhalak): seedha base64.
Uint8List? picture(Object? v, {int most = 400000}) {
  if (v is! String || v.isEmpty || v.length > most) return null;
  try { return base64Decode(v); } on FormatException { return null; }
}

const stickers = {
  'hello': '👋', 'love': '😍', 'laugh': '😂', 'cry': '😢', 'angry': '😠', 'shock': '😱', 'cool': '😎', 'sleep': '😴',
  'party': '🥳', 'thumbs': '👍', 'chai': '☕', 'think': '🤔', 'yes': '✅', 'no': '❌', 'heart': '❤️', 'sorry': '🙏',
};
const _files = {'image', 'video', 'voice', 'file'};

/// mine: abhi yahin likha hua, jis ki file server par nahi gayi.
Content? checked(Json? c, {bool mine = false}) {
  if (c == null) return null;
  final kind = c['kind'];
  final reply = switch (c['reply']) { final Json r => Quote(_text(r['cid']), _text(r['from']), _text(r['text'])), _ => null };
  final forwarded = c['forwarded'] == true;
  switch (kind) {
    case 'text':
      return c['text'] is String ? Content('text', c['text'] as String, reply: reply, forwarded: forwarded) : null;
    case 'sticker':
      return stickers.containsKey(c['sticker']) ? Content('sticker', '', sticker: c['sticker'] as String, reply: reply, forwarded: forwarded) : null;
    case 'call':
      final v = c['call'];
      if (v is! Json || !const {'ended', 'missed', 'declined', 'failed'}.contains(v['how'])) return null;
      return Content('call', '', how: v['how'] as String, seconds: v['how'] == 'ended' ? _num(v['seconds']).round().clamp(0, 86400) : 0, people: v['how'] == 'ended' ? _num(v['people']).round().clamp(0, 99) : 0);
    case 'poll':
      if (c['text'] is! String || c['options'] is! List || (c['options'] as List).length < 2) return null;
      return Content('poll', _cut(c['text'] as String, 300), options: [for (final o in (c['options'] as List).take(10)) _cut(_text(o), 100)], multi: c['multi'] == true, closes: _num(c['closes']) > 0 ? _num(c['closes']).toInt() : null, reply: reply, forwarded: forwarded);
    case 'game':
      return const Content('game', 'Game');
  }
  if (!_files.contains(kind)) return null;
  final f = c['file'];
  if (f is! Json || (!mine && f['id'] is! String) || f['key'] is! String) return null;
  final name = _cut(_text(f['name']), 120);
  return Content(kind as String, _text(c['text']), reply: reply, forwarded: forwarded, once: kind == 'image' && c['once'] == true, album: _text(c['album']).isEmpty ? null : _cut(_text(c['album']), 40),
      file: FileInfo(id: _text(f['id']), key: f['key'] as String, name: name.isEmpty ? 'file' : name, type: _text(f['type']), size: _num(f['size']).toInt(), thumb: picture(f['thumb'], most: 20000),
          w: _num(f['w']).clamp(0, 20000), h: _num(f['h']).clamp(0, 20000), seconds: _num(f['seconds']).clamp(0, 86400), peaks: [for (final p in (f['peaks'] is List ? f['peaks'] as List : const []).take(48)) _num(p).clamp(0, 1).toDouble()]));
}

/// checked() ka ulta: khula hua message wapas usi shakal mein jis mein band hota hai.
Json rawOf(Content c) {
  final f = c.file;
  return {
    'kind': c.kind, 'text': c.text, 'reply': ?c.reply?.toJson(), if (c.forwarded) 'forwarded': true, 'album': ?c.album, 'sticker': ?c.sticker,
    if (c.kind == 'poll') 'options': c.options, if (c.multi) 'multi': true, 'closes': ?c.closes,
    if (f != null) 'file': {'id': f.id, 'key': f.key, 'name': f.name, 'type': f.type, 'size': f.size, if (f.thumb != null) 'thumb': base64Encode(f.thumb!), 'w': f.w, 'h': f.h, 'seconds': f.seconds, 'peaks': f.peaks},
  };
}

Item readMessage(Eyes eyes, Json raw) {
  final chat = raw['chat'] as String, from = raw['from'] as String, cid = raw['cid'] as String;
  final ts = (raw['ts'] as num).toInt(), id = (raw['id'] as num).toInt();
  if (raw['gone'] == true) return Item(id: id, chat: chat, cid: cid, from: from, ts: ts, content: const Content('text', '', deleted: true));
  Json? content;
  if (raw['v1'] == true) {
    final peer = chat.split(':').firstWhere((u) => u != eyes.me, orElse: () => eyes.me);
    content = eyes.openFrom(peer, ts, (s) => openV1(raw, to: from == eyes.me ? peer : eyes.me, shared: s));
  } else {
    content = eyes.openFrom(from, ts, (s) => unseal(raw, from: from, chat: chat, shared: s));
  }
  final reactions = <({String from, String emoji})>[];
  for (final r in (raw['reactions'] as List? ?? const []).whereType<Json>()) {
    final who = _text(r['from']);
    final c = eyes.openFrom(who, ts, (s) => unseal(r, from: who, chat: chat, shared: s));
    if (c?['kind'] == 'react' && c!['target'] == cid && c['emoji'] is String && (c['emoji'] as String).isNotEmpty) reactions.add((from: who, emoji: _cut(c['emoji'] as String, 16)));
  }
  final good = checked(content);
  final votes = <({String from, int choice})>[];
  for (final v in good?.kind == 'poll' ? (raw['votes'] as List? ?? const []).whereType<Json>() : const <Json>[]) {
    final who = _text(v['from']);
    final c = eyes.openFrom(who, ts, (s) => unseal(v, from: who, chat: chat, shared: s));
    if (c?['kind'] != 'vote' || c!['target'] != cid) continue;
    // Kayi jawab sirf us poll mein maante hain jis mein ijazat ho; aik hi jawab do dafa nahi ginte.
    final chosen = good!.multi ? (c['choices'] is List ? (c['choices'] as List).take(10) : const []) : [c['choice']];
    for (final n in chosen.toSet()) { if (n is int && n >= 0 && n < good.options.length) votes.add((from: who, choice: n)); }
  }
  return Item(id: id, chat: chat, cid: cid, from: from, ts: ts, edited: raw['edited'] == true, expires: (raw['expires'] as num?)?.toInt(), content: good, reactions: reactions, votes: votes, opened: names(raw['opened']));
}

/// Adhuri ya kisi aur ke naam ki story: null, dikhti hi nahi.
Story? readStory(Eyes eyes, Json raw) {
  final from = raw['from'], shared = from is String ? eyes.sharedWith(from) : null;
  final c = shared == null ? null : unseal(raw, from: from as String, chat: 'stories', shared: shared);
  final kind = c?['form'];
  if (c == null || c['kind'] != 'story' || !const {'text', 'image', 'video'}.contains(kind)) return null;
  final inside = checked({'kind': kind, 'text': _text(c['text']), 'file': c['file']});
  if (inside == null || (kind == 'text' && inside.text.trim().isEmpty)) return null;
  final tint = c['tint'];
  return Story(id: (raw['id'] as num).toInt(), cid: raw['cid'] as String, from: from as String, ts: (raw['ts'] as num).toInt(), expires: (raw['expires'] as num).toInt(), seen: raw['seen'] == true,
      views: [for (final v in (raw['views'] as List? ?? const []).whereType<Json>()) (username: v['username'] as String, ts: (v['ts'] as num).toInt())],
      kind: kind as String, text: _cut(inside.text, 300), tint: tint is int && tint >= 0 && tint < 8 ? tint : 0, preview: picture(c['preview']), file: inside.file);
}

({Uint8List? photo, String about, Look? look, Json raw})? readProfile(Object? sealed, String from, Uint8List? shared) {
  if (sealed is! Json || shared == null) return null;
  final p = unseal(sealed, from: from, chat: 'profile', shared: shared);
  return p == null ? null : (photo: picture(p['photo']), about: _text(p['about']), look: Look.read(p['look']), raw: p);
}

/// Malik ne account mita diya to server group kisi aur ko deta hai. App us ki baat aankh band kar ke nahi maanti: purana malik group mein na ho,
/// aur naya malik us ka chuna hua admin ho. Koi admin bacha hi na ho to pehle se jana pehchana member.
GroupInfo? takeOver(Json raw, GroupInfo? known) {
  final owner = raw['owner'];
  if (known == null || owner is! String || owner == known.owner) return known;
  final here = {for (final m in (raw['members'] as List).cast<Json>()) m['username'] as String};
  if (here.contains(known.owner) || !here.contains(owner)) return known;
  final admins = known.admins.where(here.contains).toList();
  if (!(admins.isNotEmpty ? admins : known.members).contains(owner)) return known;
  return GroupInfo(owner: owner, version: known.version, name: known.name, photo: known.photo, members: known.members, admins: admins.where((a) => a != owner).toList(), about: known.about);
}

/// Group ki maloomat sirf malik ya us ke chune hue admin ki maante hain, aur kabhi purani wapas nahi lete.
GroupInfo? readGroup(Eyes eyes, Json raw, GroupInfo? known) {
  final info = raw['info'];
  if (info is! Json || info['from'] is! String) return known;
  final from = info['from'] as String;
  final shared = eyes.sharedWith(from);
  final c = shared == null ? null : unseal(info, from: from, chat: raw['id'] as String, shared: shared);
  if (c == null || c['kind'] != 'group' || c['members'] is! List) return known;
  final owner = known?.owner ?? (c['owner'] is String ? c['owner'] as String : from);
  if (c['owner'] is String && c['owner'] != owner) return known;
  final admins = names(c['admins']).where((a) => a != owner).toList();
  if (from != owner) {
    final trusted = known != null ? known.admins : admins; // naye phone par pehli dafa: server ki tasdeeq par
    final same = trusted.length == admins.length && trusted.toSet().containsAll(admins);
    if (!trusted.contains(from) || (known != null && !same)) return known;
  }
  final version = _num(c['version']);
  if (known != null && version < known.version) return known;
  return GroupInfo(owner: owner, version: version, name: _cut('${c['name']}', 40), photo: c['photo'] is String ? c['photo'] as String : null, members: names(c['members']), admins: admins, about: _cut(_text(c['about']), 300));
}
