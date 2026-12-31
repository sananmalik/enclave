// App ki cheezein: shakhs, chat, message.
import 'dart:typed_data';

import '../crypto/crypt.dart' show Json;
import '../look/look.dart';
import 'mood.dart';

class Person {
  Person({required this.username, required this.realName, String? nick, required this.publicKey, required this.shared, this.friend = false, this.online = false, this.lastSeen, this.keyChanged = false, this.past = const [], this.photo, this.about = '', this.look, this.mood, this.birthday}) : name = nick ?? realName;
  final String username, realName, publicKey, about;
  String name; // mera rakha hua naam, warna us ka apna
  final bool friend, keyChanged;
  bool online;
  int? lastSeen;
  final Uint8List shared;
  final List<({Uint8List shared, num until})> past; // pehle wali chabiyan, us waqt tak ki cheezon ke liye
  final Uint8List? photo;
  final Look? look;
  final Mood? mood;
  final Birthday? birthday;
}

class FileInfo {
  const FileInfo({required this.id, required this.key, required this.name, required this.type, required this.size, this.thumb, this.w = 0, this.h = 0, this.seconds = 0, this.peaks = const []});
  final String id, key, name, type; // id khali: file abhi server par nahi gayi
  final int size;
  final Uint8List? thumb;
  final double w, h, seconds;
  final List<double> peaks; // voice note ki lehr, 0 se 1
}

class Quote {
  const Quote(this.cid, this.from, this.text);
  final String cid, from, text;
  Json toJson() => {'cid': cid, 'from': from, 'text': text};
}

class Content {
  const Content(this.kind, this.text, {this.file, this.reply, this.deleted = false, this.once = false, this.forwarded = false, this.sticker, this.options = const [], this.multi = false, this.closes, this.album, this.how = '', this.seconds = 0, this.people = 0});
  final String kind, text, how;
  final FileInfo? file;
  final Quote? reply;
  final bool deleted, once, forwarded;
  final String? sticker;
  final List<String> options;
  final bool multi; // poll: kayi jawab
  final int? closes; // poll: is waqt ke baad vote nahi
  final String? album; // aik sath bheji hui photos
  final int seconds, people; // call: kitni der, aur group mein kitne log
}

class Item {
  Item({this.id, required this.chat, required this.cid, required this.from, required this.ts, this.edited = false, this.expires, this.content, this.reactions = const [], this.votes = const [], this.opened = const [], this.failed});
  final int? id; // server ne qabool kiya to milti hai
  final String chat, cid, from;
  final int ts;
  final bool edited;
  final int? expires;
  final Content? content; // null: khul nahi saka
  final List<({String from, String emoji})> reactions;
  final List<({String from, int choice})> votes;
  final List<String> opened; // ek dafa wali photo kin logon ne khol li
  String? failed;
  Item copy({Content? content, List<({String from, int choice})>? votes}) => Item(id: id, chat: chat, cid: cid, from: from, ts: ts, edited: edited, expires: expires, content: content ?? this.content, reactions: reactions, votes: votes ?? this.votes, opened: opened, failed: failed);
}

class Member {
  Member(this.username, this.read, this.delivered);
  final String username;
  int read, delivered;
}

/// 24 ghante wali story.
class Story {
  Story({required this.id, required this.cid, required this.from, required this.ts, required this.expires, required this.seen, this.views = const [], required this.kind, required this.text, required this.tint, this.preview, this.file});
  final int id, ts, expires, tint;
  final String cid, from, kind, text; // kind: text, image, video
  bool seen;
  final List<({String username, int ts})> views; // sirf apni story par
  final Uint8List? preview;
  final FileInfo? file;
  String get label => text.trim().isNotEmpty ? text.trim() : kind == 'video' ? 'Video' : 'Photo';
}

/// Group ki maloomat jo is phone ne maani hui hai (sirf malik ya us ke admin ki likhi hui).
class GroupInfo {
  const GroupInfo({required this.owner, required this.version, required this.name, this.photo, required this.members, this.admins = const [], this.about = ''});
  final String owner, name, about;
  final String? photo;
  final num version;
  final List<String> members, admins;
  Json toJson() => {'owner': owner, 'version': version, 'name': name, 'photo': photo, 'members': members, 'admins': admins, 'about': about};
  static GroupInfo? read(Object? v) => v is Json && v['owner'] is String && v['name'] is String && v['members'] is List
      ? GroupInfo(owner: v['owner'] as String, version: v['version'] is num ? v['version'] as num : 0, name: v['name'] as String, photo: v['photo'] is String ? v['photo'] as String : null,
          members: names(v['members']), admins: names(v['admins']), about: v['about'] is String ? v['about'] as String : '')
      : null;
}

List<String> names(Object? v) => v is List ? v.whereType<String>().toList() : const [];
