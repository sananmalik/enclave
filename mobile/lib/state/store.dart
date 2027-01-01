// App ka dimagh: login, chats ki list, messages, bhejna, aur live khabrein. Screens sirf isay dekhti hain.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../crypto/crypt.dart' as crypt;
import '../crypto/crypt.dart' show Json;
import '../crypto/sodium.dart' show sodium;
import '../look/look.dart' show Look, hue;
import '../net/failure.dart';
import '../net/server.dart';
import '../native/wire.dart' show Sound;
import 'calls.dart';
import 'files.dart';
import 'format.dart';
import 'models.dart';
import 'player.dart';
import 'read.dart';
import 'share.dart';
import 'shelf.dart';
import 'pocket.dart';
import 'reminders.dart';
import 'stars.dart';
import 'talks.dart';
import 'fresh.dart';
import 'vault.dart';
import 'walls.dart';
import 'keep.dart';
import 'notices.dart';
import 'mood.dart';
import 'words.dart';

enum Phase { opening, out, inside }

class Chat extends ChangeNotifier {
  Chat(this.id, this.isGroup);
  final String id;
  final bool isGroup;
  var members = <String, Member>{};
  var unread = 0;
  Item? last;
  final items = <String, Item>{};
  var more = true, loaded = false, busy = false, unused = false, announce = false;
  var ttl = 0, slow = 0; // seconds; 0: band
  var asking = const <String>[]; // link se andar aana chahte hain (sirf admin ko dikhte hain)
  final typing = <String, ({bool voice, Timer end})>{};
  GroupInfo? group;
  Uint8List? photo;
  String draft = '';
  Item? reply, editing;
  var hush = false; // jo yahan bhejun woh baghair awaz ke. App band hone tak.
  var pinned = const <Item>[]; // naya pehle

  List<Item>? _sorted;
  /// Naya sab se pehle: screen ulti list dikhati hai.
  List<Item> get sorted => _sorted ??= items.values.toList()..sort((a, b) { final by = (b.id ?? 1 << 52).compareTo(a.id ?? 1 << 52); return by != 0 ? by : b.ts.compareTo(a.ts); });
  Item? get newest { for (final i in sorted) { if (i.id != null) return i; } return null; }
  Item? get oldest { for (final i in sorted.reversed) { if (i.id != null) return i; } return null; }
  void changed() { _sorted = null; notifyListeners(); }
}

/// Waqt par jane wala message.
typedef Later = ({int id, int due, Content? content});

class Stub { const Stub(this.username, this.name); final String username, name; }

class Store extends ChangeNotifier {
  Store({Server? server, Vault? vault, this.home, this._sound}) : server = server ?? Server(), vault = vault ?? PhoneVault() {
    this.server.onCookies = _keepLogin;
  }
  final Server server;
  final Sound? _sound; // sirf tests: nakli mic aur rasta
  late final calls = Calls(this, sound: _sound);
  final Vault vault;
  late final update = Fresh(server, vault);
  late final notices = Notices(this);
  final Directory? home; // is phone par rakhi nakal ki jagah; null: kuch na rakho

  var phase = Phase.opening;
  String username = '', name = '', about = '', _secretKey = '', publicKey = '';
  Uint8List? photo;
  Look? look;
  Json _profile = {};
  String? email;
  var privacy = (hidePresence: false, noReceipts: false, hideTyping: false);
  Uint8List _self = Uint8List(0);
  var people = <String, Person>{};
  final chats = <String, Chat>{};
  var requests = const <Stub>[], sent = const <Stub>[];
  var offline = false;
  String? goodbye; // khud bahar nikalna para to kyun
  Chat? current;
  var _front = true; // app saamne hai
  bool get inBack => !_front;
  @override
  void notifyListeners() { super.notifyListeners(); notices.changed(); }
  bool get _awake => _front || calls.busy; // call ke dauran peeche bhi connection rehta hai
  /// Server ki khuli chabi: sirf isi server ka ishara is phone ko jaga sakta hai.
  String? get pushKey => _list?['vapid'] as String?;
  /// Owner, admin aur moderator: kaun si khabar aa sakti hai aur kaun si band hai.
  ({List<String> kinds, List<String> off})? get teamNews => switch (_list?['team']) { {'kinds': final List k, 'off': final List o} => (kinds: [for (final x in k) '$x'], off: [for (final x in o) '$x']), _ => null };
  Future<void> chooseNews(String kind, bool on) async { final r = await server.post('news-choice', {'kind': kind, 'on': on}); (_list?['team'] as Json?)?['off'] = r['off']; notifyListeners(); }
  /// Yeh messages ab nahi rahe (kisi ne mitaye, chhupaye ya waqt khatam). ids null: chat ke saare.
  final gone = StreamController<({String chat, Set<int>? ids})>.broadcast(sync: true);
  late final stars = Stars(this);
  late final reminders = Reminders(this);
  final sharing = Sharing();
  bool get hasRelay => _list?['relay'] == true;

  Json? _list;
  Json _pins = {}, _past = {}, _groups = {};
  Shelf? _shelf;
  Eyes get eyes => Eyes(username, _self, people);
  static String directId(String a, String b) => ([a, b]..sort()).join(':');
  bool isOwn(Chat c) => !c.isGroup && c.id == directId(username, username);
  String peerOf(Chat c) => c.id.split(':').firstWhere((u) => u != username, orElse: () => username);
  Person? personOf(Chat c) => c.isGroup ? null : people[peerOf(c)];
  String nameOf(String who) => who == username ? 'You' : people[who]?.name ?? who;
  String titleOf(Chat c) => c.isGroup ? c.group?.name ?? 'Group' : isOwn(c) ? '${name.trim().split(RegExp(r'\s+')).first} (You)' : nameOf(peerOf(c));
  Uint8List? photoOf(Chat c) => c.isGroup ? c.photo : isOwn(c) ? photo : personOf(c)?.photo;
  Look? lookOf(Chat c) => c.isGroup ? null : isOwn(c) ? look : personOf(c)?.look;
  int tintOf(Chat c) => lookOf(c)?.colour ?? hue(isOwn(c) ? username : c.id);
  Mood? get mood => readMood(_profile['mood']);
  Birthday? get birthday => readBirthday(_profile['birthday']);
  String? moodOf(String who) => moodNow(who == username ? mood : people[who]?.mood);
  bool hasBirthday(String who) => isBirthday(who == username ? birthday : people[who]?.birthday);
  int get myTint => look?.colour ?? hue(username);
  /// Group mein har shakhs ka apna rang. Kamre ka rang mere apne messages ka hai, is liye kisi aur ko nahi. (web: groupTints)
  Map<String, int> tintsIn(Chat c) {
    if (!c.isGroup) return const {};
    final others = c.members.keys.where((u) => u != username).toList()..sort(), taken = {tintOf(c)}, out = <String, int>{};
    bool chosen(String u) => people[u]?.look?.colour != null;
    for (final u in [...others.where(chosen), ...others.where((u) => !chosen(u))]) {
      final own = people[u]?.look?.colour ?? hue(directId(username, u));
      taken.add(out[u] = [for (var i = 0; i < 8; i++) (own + i * 3) % 8].where((t) => !taken.contains(t)).firstOrNull ?? own); // 3 ke qadam: agla rang door ka
    }
    return out;
  }
  /// Kin ko @ se bulaya ja sakta hai.
  List<Named> namedIn(Chat c) => [if (c.isGroup) for (final u in c.members.keys) (username: u, name: u == username ? name : people[u]?.name ?? u)];
  /// List, jawab aur tike hue message mein: @username ki jagah naam.
  String previewIn(Chat c, Item i) => previewRaw(c, preview(i));
  /// Jawab wala message kisi aur chat ka bhi ho sakta hai: group se akele mein jawab.
  String saidIn(Item i) => previewRaw(chats[i.chat] ?? Chat(i.chat, false), preview(i));
  String previewRaw(Chat c, String text) => c.isGroup ? toNames(text, (u) => u == username ? name : u == everyone ? everyone : people[u]?.name) : text;
  bool runs(Chat c) => c.group?.owner == username || (c.group?.admins.contains(username) ?? false);
  List<Person> get contacts => people.values.where((p) => p.friend).toList()..sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase()));
  /// Mera message kahan tak: -1 nahi gaya, 0 ja raha, 1 server par, 2 pohancha, 3 parha.
  int stateOf(Chat c, Item i) {
    final id = i.id;
    if (i.failed != null) return -1;
    if (id == null) return 0;
    final others = c.members.values.where((m) => m.username != username);
    if (others.isEmpty) return 1;
    return others.every((m) => m.read >= id) ? 3 : others.every((m) => m.delivered >= id) ? 2 : 1;
  }

  /// Pahari ke dost: jaage hue pehle, phir jin se abhi baat hui.
  List<Person> get near => contacts..sort((a, b) {
    int at(Person x) => chats[directId(username, x.username)]?.last?.ts ?? 0;
    final by = (b.online ? 1 : 0) - (a.online ? 1 : 0);
    return by != 0 ? by : at(b).compareTo(at(a));
  });

  // ---------- calls ka hafta ----------
  var callsSeen = 0;
  Future<void>? _week;
  Future<void> sawCalls(int ts) async { if (ts <= callsSeen) return; callsSeen = ts; notifyListeners(); await vault.write('calls-seen', '$ts'); }
  /// Calls chats ke messages mein hain, aur server nahi jaanta kaun sa message call hai. Is liye is hafte ke messages mangwa kar yahin gintay hain.
  Future<void> loadWeek() => _week ??= () async {
    final from = weekFrom(DateTime.now());
    final list = chats.values.where((c) => !c.isGroup && !isOwn(c) && (c.last?.ts ?? 0) >= from).toList()..sort((a, b) => b.last!.ts.compareTo(a.last!.ts));
    Future<void> lane() async {
      while (list.isNotEmpty && username.isNotEmpty) {
        final c = list.removeAt(0);
        if (!c.loaded) await load(c);
        for (var n = 0; n < 6 && c.more && (c.oldest?.ts ?? 0) >= from && username.isNotEmpty; n++) { await load(c, older: true); }
        notifyListeners();
      }
    }
    try { await Future.wait([lane(), lane(), lane()]); } on Failure { /* internet nahi: jo phone par hai wohi */ } finally { _week = null; }
  }();

  bool fresh(Chat c) => (c.unread > 0 || keep.isMarked(c.id)) && !keep.isStored(c.id) && !keep.isGone(c);
  int get unread => chats.values.where(fresh).length;

  /// [stored]: sirf archive ki hui. [folder]: sirf us khane ki. Talash sab mein dekhti hai.
  List<Chat> listed(String search, {bool onlyUnread = false, bool onlyGroups = false, bool stored = false, List<String>? folder}) {
    final word = search.trim().toLowerCase();
    final out = chats.values.where((c) => (!onlyUnread || fresh(c)) && (!onlyGroups || c.isGroup) && (word.isNotEmpty || (keep.isStored(c.id) == stored && !keep.isGone(c))) && (folder == null || folder.contains(c.id)) && (word.isEmpty ? !c.unused || c.last != null : titleOf(c).toLowerCase().contains(word) || (!c.isGroup && peerOf(c).contains(word)))).toList();
    int first(Chat c) => keep.isFront(c.id) ? 1 : 0;
    return out..sort((a, b) { final f = first(b) - first(a), by = f != 0 ? f : (b.last?.ts ?? 0).compareTo(a.last?.ts ?? 0); return by != 0 ? by : titleOf(a).toLowerCase().compareTo(titleOf(b).toLowerCase()); });
  }

  // ---------- login ----------
  Future<void> open() async {
    unawaited(files.sweep());
    final who = await vault.map('login');
    if (who['secretKey'] is! String || who['username'] is! String || who['sid'] is! String) { phase = Phase.out; server.dev = who['dev'] as String?; return notifyListeners(); }
    server..sid = who['sid'] as String..dev = who['dev'] as String?;
    await _begin(who['username'] as String, who['secretKey'] as String, who['shelf'] as String? ?? crypt.randomSecret());
    final kept = await _shelf?.read('list');
    if (kept is Json) { try { _apply(kept); phase = Phase.inside; notifyListeners(); } catch (_) { /* purani shakal: server se aa jayegi */ } }
    try {
      await _refresh();
    } on Failure catch (e) {
      if (e.code == 'signed_out') return await signOut(why: '$e');
      offline = true; // rakhi hui list phir bhi khulti hai
    }
    if (phase == Phase.opening) phase = Phase.inside;
    notifyListeners();
    unawaited(_takeUnsent());
    unawaited(_expireKept());
    unawaited(_connect());
  }

  Future<void> _begin(String who, String secret, String shelf) async {
    username = who;
    _secretKey = secret;
    _shelfKey = shelf;
    _shelf = home == null ? null : Shelf(home!, shelf);
    _pins = await vault.map('pins');
    _past = await vault.map('past');
    _groups = await vault.map('groups');
    await walls.begin();
    await keep.begin();
    await stars.begin();
    await reminders.begin();
    await calls.load();
    callsSeen = int.tryParse(await vault.read('calls-seen') ?? '') ?? 0;
    try { hidden = names(jsonDecode(await vault.read('hidden') ?? '[]')).toSet(); } on FormatException { hidden = const {}; }
  }

  String _shelfKey = '';
  void _keepLogin() {
    if (_secretKey.isEmpty || server.sid == null) return;
    unawaited(vault.write('login', jsonText({'username': username, 'secretKey': _secretKey, 'sid': server.sid, 'dev': server.dev, 'shelf': _shelfKey})));
  }

  Future<void> logIn(String who, String password) async {
    who = who.trim().toLowerCase();
    if (!isUsername(who)) throw const Failure('bad_login');
    final salt = (await server.post('salt', {'username': who}))['salt'] as String;
    final keys = await crypt.deriveAway(password, salt);
    final r = await server.post('login', {'username': who, 'authKey': keys.authKey});
    final secret = crypt.unwrapSecretKey(r['wrappedKey'] as String, keys.wrapKey);
    if (crypt.publicKeyOf(secret) != r['publicKey']) throw const Failure('local', text: 'This account’s key is not valid. Contact the admin.');
    await _enter(who, secret);
  }

  Future<({bool needsInvite, bool mail})> info() async { final r = await server.get('info'); return (needsInvite: r['join'] != 'open', mail: r['mail'] == true); }
  Future<String> signUpCode({required String who, required String email, required String invite}) async =>
      (await server.post('signup-code', {'invite': invite, 'username': who, 'email': email}))['ticket'] as String;
  Future<void> signUp({required String who, required String fullName, required String password, required String invite, String? ticket, String? code}) async {
    final made = await crypt.createAccountAway(password);
    await server.post('signup', {'invite': invite, 'name': fullName, 'username': who, ...made.upload, 'ticket': ?ticket, 'code': ?code});
    await _enter(who, made.secretKey);
  }

  Future<void> _enter(String who, String secret) async {
    goodbye = null;
    // Naya login: kisi aur account ki yaad yahan na mile. Isi account ki jani pehchani chabiyan rehti hain.
    final before = await vault.read('owner');
    if (before != null && before != who) { for (final k in ['pins', 'past', 'groups', 'hidden', 'walls', 'calls-seen', ...Keep.vaultKeys]) { await vault.write(k, null); } await Pocket.wipe(this); }
    await vault.write('owner', who);
    await _begin(who, secret, crypt.randomSecret());
    _keepLogin();
    await _refresh();
    phase = Phase.inside;
    notifyListeners();
    _connect();
  }

  /// Is phone se sab kuch jata hai: chabi, login, rakhi hui chats. Jani pehchani chabiyan rehti hain, warna agli dafa koi badli hui chabi pakri na jati.
  Future<void> signOut({String? why}) async {
    final had = server.sid != null;
    calls.drop();
    notices.forget();
    if (had && why == null) unawaited(server.post('logout', {}).then((_) {}, onError: (_) {}));
    final dev = server.dev;
    server.hangUp();
    _retry?.cancel(); _seen?.cancel(); _rest?.cancel(); _ending?.cancel(); _fading?.cancel();
    stories = const [];
    walls.clear();
    keep.clear();
    stars.clear();
    reminders.clear();
    sharing.drop();
    _pages.clear();
    final shelf = _shelf;
    _secretKey = _shelfKey = username = name = about = publicKey = '';
    _profile = {}; email = null; _keptMine = false; usage = null;
    _self = Uint8List(0); photo = null; look = null; _list = null; _shelf = null; current = null; offline = false;
    people = {}; chats.clear(); requests = sent = const [];
    for (final w in _waiting) { w.dropped = true; if (!w.stop.isCompleted) w.stop.complete(); }
    _waiting.clear();
    server.sid = null;
    goodbye = why;
    phase = Phase.out;
    notifyListeners();
    await vault.write('login', dev == null ? null : jsonText({'dev': dev}));
    await player.stop();
    await files.clear();
    await shelf?.clear();
  }

  // ---------- list ----------
  static const _whole = 'me?gone=1&self=1';
  int _turn = 0, _shown = 0;
  Future<void> _refresh() => _holding(_refreshNow);
  Future<void> _refreshNow() async {
    final turn = ++_turn;
    final token = _list?['token'];
    var fresh = await server.get(token is String ? '$_whole&since=${Uri.encodeQueryComponent(token)}' : _whole);
    var merged = _merge(_list, fresh);
    if (merged == null) { fresh = await server.get(_whole); merged = _merge(null, fresh)!; }
    if (turn < _shown || username.isEmpty) return;
    _shown = turn;
    final (list, changed) = merged;
    _apply(list);
    for (final id in changed) { chats[id]?.loaded = false; }
    unawaited(_shelf?.write('list', list));
    notifyListeners();
    // Naya dost aaya: meri photo aur baat us ke liye bhi band karo.
    final has = names((list['me'] as Json)['profileFor']).toSet();
    if (_profile.isNotEmpty && _profileReaders().any((u) => !has.contains(u))) unawaited(saveProfile(const {}, quiet: true).then((_) {}, onError: (_) {}));
    unawaited(_keepMyDevice());
    unawaited(loadStories());
    unawaited(walls.count(also: true));
    keep.at((list['things'] as num?)?.toInt());
  }

  /// "Sirf badli hui" list ko hamari poori list ke sath milana. null: mel nahi khata, poori mangwao.
  static (Json, Set<String>)? _merge(Json? old, Json fresh) {
    List<Json> of(Json l, String k) => (l[k] as List).cast<Json>();
    Set<String> all() => {for (final c in [...?(old == null ? null : of(old, 'chats')), ...of(fresh, 'chats')]) c['id'] as String};
    if (fresh['base'] == null) return (fresh, all());
    if (old == null || old['token'] != fresh['base']) return null;
    final people = {for (final m in of(old, 'members')) m['username']: m}, was = {for (final c in of(old, 'chats')) c['id']: c};
    final members = <Json>[], chats = <Json>[], changed = {for (final c in was.keys) c as String};
    for (final m in of(fresh, 'members')) {
      if (m['same'] != true) { members.add(m); continue; }
      final before = people[m['username']];
      if (before == null) return null;
      members.add({...m, 'profile': before['profile']}..remove('same'));
    }
    for (final c in of(fresh, 'chats')) {
      if (c['same'] != true) { chats.add(c); changed.add(c['id'] as String); continue; }
      final before = was[c['id']];
      if (before == null) return null;
      chats.add({...before, 'unread': c['unread']});
      changed.remove(c['id']);
    }
    final me = fresh['me'] as Json;
    String keys(List<Json> l) => (l.map((m) => '${m['username']} ${m['publicKey']}').toList()..sort()).join(',');
    return ({...fresh, 'me': me['same'] == true ? ({...me, 'profile': (old['me'] as Json)['profile']}..remove('same')) : me, 'members': members, 'chats': chats}..remove('base'),
        keys(members) == keys(of(old, 'members')) ? changed : all());
  }

  void _apply(Json data) {
    final me = data['me'] as Json;
    if (me['username'] != username || crypt.publicKeyOf(_secretKey) != me['publicKey']) throw const Failure('signed_out');
    _list = data;
    name = me['name'] as String;
    if (publicKey != me['publicKey']) _self = crypt.sharedKey(publicKey = me['publicKey'] as String, _secretKey);
    final mine = readProfile(me['profile'], username, _self);
    photo = mine?.photo; about = mine?.about ?? ''; look = mine?.look; _profile = mine?.raw ?? {};
    email = me['email'] as String?;
    privacy = (hidePresence: me['hidePresence'] == true, noReceipts: me['noReceipts'] == true, hideTyping: me['hideTyping'] == true);

    var newPins = false, newGroups = false;
    final now = <String, Person>{};
    for (final m in (data['members'] as List).cast<Json>()) {
      final who = m['username'] as String, key = m['publicKey'] as String;
      if (_pins[who] is! String) { _pins[who] = key; newPins = true; }
      final changed = _pins[who] != key;
      final was = people[who];
      final shared = was != null && was.publicKey == key ? was.shared : crypt.sharedKey(key, _secretKey);
      // Nayi chabi abhi maani nahi: pichhle messages purani se khulte hain.
      final past = [
        if (changed) (shared: crypt.sharedKey(_pins[who] as String, _secretKey), until: double.infinity as num),
        for (final o in (_past[who] is List ? _past[who] as List : const []).whereType<Json>()) (shared: crypt.sharedKey(o['key'] as String, _secretKey), until: o['until'] as num),
      ];
      final seen = changed ? null : readProfile(m['profile'], who, shared);
      now[who] = Person(username: who, realName: m['name'] as String, nick: keep.nickname(who), publicKey: key, shared: shared, friend: m['friend'] == true, online: m['online'] == true, lastSeen: (m['lastSeen'] as num?)?.toInt(), keyChanged: changed, past: past, photo: seen?.photo, about: seen?.about ?? '', look: seen?.look, mood: readMood(seen?.raw['mood']), birthday: readBirthday(seen?.raw['birthday']));
    }
    people = now;

    final here = <String>{};
    for (final raw in (data['chats'] as List).cast<Json>()) {
      final id = raw['id'] as String;
      here.add(id);
      final c = chats.putIfAbsent(id, () => Chat(id, raw['kind'] == 'group'));
      c
        ..members = {for (final m in (raw['members'] as List).cast<Json>()) m['username'] as String: Member(m['username'] as String, (m['read'] as num? ?? 0).toInt(), (m['delivered'] as num? ?? 0).toInt())}
        ..unread = (raw['unread'] as num).toInt()
        ..last = raw['last'] is Json ? _read(raw['last'] as Json) : null
        ..announce = raw['announce'] == true
        ..ttl = (raw['ttl'] as num? ?? 0).toInt()
        ..slow = (raw['slow'] as num? ?? 0).toInt()
        ..asking = names(raw['asking'])
        ..pinned = [for (final m in (raw['pinned'] as List? ?? const []).whereType<Json>()) _read(m)]
        ..unused = false;
      if (raw['last'] == null && c.items.values.any((i) => i.id != null)) _empty(c); // doosre phone se chat khali ki gayi
      if (c.isGroup) {
        final known = GroupInfo.read(_groups[id]);
        final info = readGroup(eyes, raw, takeOver(raw, known));
        if (info != null && '${info.toJson()}' != '${known?.toJson()}') { _groups[id] = info.toJson(); newGroups = true; }
        c..group = info..photo = picture(info?.photo);
      }
    }
    // Jin doston se abhi baat nahi hui woh bhi list mein; apni chat sirf talash aur + mein.
    for (final who in [...people.values.where((p) => p.friend).map((p) => p.username), username]) {
      final id = directId(username, who);
      if (!here.add(id)) continue;
      chats.putIfAbsent(id, () => Chat(id, false))..members = {for (final u in {username, who}) u: Member(u, 0, 0)}..unused = who == username;
    }
    chats.removeWhere((id, _) => !here.contains(id));
    List<Stub> stubs(String k) => [for (final r in (data[k] as List? ?? const []).cast<Json>()) Stub(r['username'] as String, r['name'] as String)];
    requests = stubs('requests'); sent = stubs('sent');
    if (newPins) unawaited(vault.write('pins', jsonText(_pins)));
    if (newGroups) unawaited(vault.write('groups', jsonText(_groups)));
    for (final w in _waiting) { chats[w.item.chat]?.last = w.item; }
    for (final c in chats.values) { c.changed(); }
    _expire();
  }

  // ---------- khud mitne wale messages ----------
  Timer? _ending;
  static int Function() now = () => DateTime.now().millisecondsSinceEpoch;
  static bool _over(Object? expires) => expires is num && expires <= now();
  @visibleForTesting void expireNow() => _expire();
  /// Jin ka waqt guzar gaya woh screen, phone ki nakal aur files, teeno se jate hain; phir agle ke waqt tak intezar.
  void _expire() {
    _ending?.cancel();
    num? next;
    for (final c in chats.values) {
      final gone = [for (final i in c.items.values) if (_over(i.expires)) i];
      if (gone.isNotEmpty) {
        for (final i in gone) { c.items.remove(i.cid); if (i.content?.file case final f?) files.forget(f.id); }
        this.gone.add((chat: c.id, ids: {for (final i in gone) ?i.id}));
        c.pinned = [for (final i in c.pinned) if (!_over(i.expires)) i];
        final page = _pages[c.id];
        if (page != null) unawaited(_shelf?.write('chat ${c.id}', page..removeWhere((m) => _over(m['expires']))));
      }
      if (_over(c.last?.expires)) { c.last = c.newest; notifyListeners(); }
      if (gone.isNotEmpty) c.changed();
      for (final i in [...c.items.values, ?c.last]) { if (i.expires case final e? when next == null || e < next) next = e; }
    }
    if (next != null) _ending = Timer(Duration(milliseconds: (next - now()).clamp(50, 3600000).toInt()), _expire);
  }
  /// Jo chats abhi khuli nahi un ki rakhi hui nakal se bhi. App khulne par aik dafa.
  Future<void> _expireKept() async {
    for (final c in [...chats.values]) {
      if (c.ttl == 0 || _pages[c.id] != null) continue;
      final kept = await _shelf?.read('chat ${c.id}');
      if (kept is! List || !kept.any((m) => m is Json && _over(m['expires']))) continue;
      for (final m in kept.whereType<Json>()) { if (_over(m['expires'])) { if (_read(m).content?.file case final f?) files.forget(f.id); } }
      if (_pages[c.id] == null) await _shelf?.write('chat ${c.id}', [for (final m in kept) if (m is Json && !_over(m['expires'])) m]);
    }
  }
  void _empty(Chat c) {
    for (final i in c.items.values) { if (i.id != null) { if (i.content?.file case final f?) files.forget(f.id); } }
    c.items.removeWhere((_, i) => i.id != null);
    _pages.remove(c.id);
    c..loaded = false..last = null;
    gone.add((chat: c.id, ids: null));
    unawaited(_shelf?.write('chat ${c.id}', null));
  }

  Future<void> acceptKey(Person p) async {
    final old = _pins[p.username];
    if (old is String && old != p.publicKey) _past[p.username] = [{'key': old, 'until': DateTime.now().millisecondsSinceEpoch}, ...(_past[p.username] as List? ?? const []).take(4)];
    _pins[p.username] = p.publicKey;
    await vault.write('past', jsonText(_past));
    await vault.write('pins', jsonText(_pins));
    if (_list != null) _apply(_list!);
    for (final c in chats.values) { c.loaded = false; }
    notifyListeners();
    if (current != null) await load(current!);
  }

  // ---------- apna profile ----------
  /// Contacts aur group ke saathi. Block kiye hue nahi.
  List<String> _profileReaders() {
    final hidden = {for (final b in (_list?['blocked'] as List? ?? const []).whereType<Json>()) b['username']};
    return ([for (final p in people.values) if (!p.keyChanged && !hidden.contains(p.username)) p]..sort((a, b) => (b.friend ? 1 : 0) - (a.friend ? 1 : 0))).take(900).map((p) => p.username).toList();
  }
  Future<void> _saving = Future.value();
  /// Sirf jo badla woh dein (photo: base64 ya null). Baqi, mood aur salgirah samet, jaisa tha waisa rehta hai.
  Future<void> saveProfile(Json change, {String? newName, bool quiet = false}) {
    final job = _saving.then((_) async {
      final next = {..._profile, ...change, 'kind': 'profile'}..removeWhere((k, v) => v == null && k != 'photo');
      next.putIfAbsent('photo', () => null);
      next.putIfAbsent('about', () => '');
      await server.post('profile', {'name': newName ?? name, 'quiet': quiet,
        ...crypt.seal(next, from: username, chat: 'profile', cid: crypt.randomId(), to: eyes.lockFor([username, ..._profileReaders()]))});
      _profile = next;
      name = newName ?? name;
      photo = picture(next['photo']); about = next['about'] as String? ?? ''; look = Look.read(next['look']);
      notifyListeners();
    });
    _saving = job.then((_) {}, onError: (_) {});
    return job;
  }

  Future<void> setPrivacy({bool? hidePresence, bool? noReceipts, bool? hideTyping}) async {
    final was = privacy, now = (hidePresence: hidePresence ?? was.hidePresence, noReceipts: noReceipts ?? was.noReceipts, hideTyping: hideTyping ?? was.hideTyping);
    privacy = now;
    notifyListeners();
    try { await server.post('privacy', {'hidePresence': now.hidePresence, 'noReceipts': now.noReceipts, 'hideTyping': now.hideTyping}); } catch (_) { privacy = was; notifyListeners(); rethrow; }
  }

  // ---------- password ----------
  static const leastPassword = 10;
  /// Baqi sab devices log out ho jate hain. Jawab: kitne.
  Future<int> changePassword(String now, String next) async {
    if (next.length < leastPassword) throw const Failure('local', text: 'Use a new password of at least 10 characters.');
    if (next == now) throw const Failure('local', text: 'Choose a password different from the current one.');
    final salt = (await server.post('salt', {'username': username}))['salt'] as String;
    final keys = await crypt.deriveAway(now, salt), fresh = await crypt.rewrapAway(next, _secretKey);
    try {
      return ((await server.post('password', {'authKey': keys.authKey, 'salt': fresh['salt'], 'newAuthKey': fresh['authKey'], 'wrappedKey': fresh['wrappedKey']}))['loggedOut'] as num? ?? 0).toInt();
    } on Failure catch (e) {
      throw e.code == 'bad_login' || e.code == 'bad_password' ? const Failure('local', text: 'The current password is not right.') : e;
    }
  }

  /// "Mera phone": log out ke baad bhi chabi yahan band rehti hai. Kholne ka doosra aadha server ke paas hai aur sirf email ke code ke baad milta hai.
  var _keeping = false, _keptMine = false;
  String _tag(String secret) => crypt.b64(sodium.hash(16, utf8.encode('enclave-mine-v1|$secret')));
  Future<void> _keepMyDevice() async {
    if (_keeping || _keptMine || email == null || _secretKey.isEmpty) return;
    _keeping = true;
    final secret = _secretKey, who = username;
    try {
      final all = await vault.map('mine'), had = all[_tag(secret)];
      final r = await server.post('my-device', {'id': had is Json ? had['id'] : null});
      if (_secretKey != secret) return; // is dauran log out
      if (r['share'] is String) {
        all[_tag(secret)] = {'id': r['id'], 'box': crypt.shut({'username': who, 'secretKey': secret}, r['share'] as String)};
        await vault.write('mine', jsonText(all));
      }
      _keptMine = true;
    } on Failure { /* agli dafa */ } finally { _keeping = false; }
  }

  Future<String> forgot(String who) async => (await server.post('forgot', {'who': who.trim().toLowerCase(), 'devices': [for (final m in (await vault.map('mine')).values) if (m is Json) m['id']]}))['ticket'] as String;
  /// secret null: chabi is phone par nahi, purane messages yahan nahi khulenge.
  Future<({String ticket, String username, String publicKey, String? secret})> forgotCode(String ticket, String code) async {
    final r = await server.post('forgot-code', {'ticket': ticket, 'code': code});
    String? secret;
    if (r['device'] case final Json d) {
      for (final m in (await vault.map('mine')).values) {
        if (m is! Json || m['id'] != d['id']) continue;
        try {
          final inside = jsonDecode(utf8.decode(crypt.decryptFile(crypt.unb64(m['box'] as String), d['share'] as String)));
          if (inside is Json && inside['username'] == r['username'] && crypt.publicKeyOf(inside['secretKey'] as String) == r['publicKey']) secret = inside['secretKey'] as String;
        } catch (_) { /* kisi aur ka ya kharab dabba */ }
      }
    }
    // Isi phone par login hai aur sirf password yaad nahi: chabi samne hi hai.
    if (secret == null && _secretKey.isNotEmpty && crypt.publicKeyOf(_secretKey) == r['publicKey']) secret = _secretKey;
    return (ticket: r['ticket'] as String, username: r['username'] as String, publicKey: r['publicKey'] as String, secret: secret);
  }
  Future<void> resetPassword(({String ticket, String username, String publicKey, String? secret}) proof, String password) async {
    if (password.length < leastPassword) throw const Failure('local', text: 'Use a password of at least 10 characters.');
    if (proof.secret case final secret?) {
      await server.post('reset', {'ticket': proof.ticket, ...await crypt.rewrapAway(password, secret), 'publicKey': proof.publicKey});
      return _enter(proof.username, secret);
    }
    final made = await crypt.createAccountAway(password);
    await server.post('reset', {'ticket': proof.ticket, ...made.upload, 'fresh': true});
    await _enter(proof.username, made.secretKey);
  }

  // ---------- Settings ke liye ----------
  Json get _me => _list?['me'] as Json? ?? const {};
  String? get role => _me['role'] as String?;
  bool get hasMail => _me.containsKey('email'); // server email bhejta hi nahi to email ka zikr bhi nahi
  int get ttlDays => (_list?['ttlDays'] as num? ?? 0).toInt();
  bool get unsent => _waiting.isNotEmpty;
  bool get bugNews => ((_list?['bugs'] as Json?)?['news'] as num? ?? 0) > 0;

  /// Server par meri files: kis chat mein kitni.
  ({int used, int most, List<({String chat, int files, int bytes, int mine})> chats})? usage;
  Future<void> loadUsage() async {
    final who = username, r = await server.get('storage');
    if (who != username) return;
    usage = (used: (r['used'] as num).toInt(), most: (r['most'] as num).toInt(), chats: [for (final c in (r['chats'] as List).cast<Json>()) (chat: c['chat'] as String, files: (c['files'] as num).toInt(), bytes: (c['bytes'] as num? ?? 0).toInt(), mine: (c['mine'] as num? ?? 0).toInt())]);
    notifyListeners();
  }
  /// Phone par rakhi chats ki nakal. Saaf karne ke baad list dobara server se aati hai.
  Future<int> keptSize() async => await _shelf?.size() ?? 0;
  Future<void> clearKept() async { await _shelf?.clear(); _pages.clear(); _keepUnsent(); if (_list != null) unawaited(_shelf?.write('list', _list)); }

  Future<String> _proof(String password) async => (await crypt.deriveAway(password, (await server.post('salt', {'username': username}))['salt'] as String)).authKey;
  /// Email lagana: password dobara, phir naye pate par aaya hua code. Jawab: aglay qadam ki parchi.
  Future<({String ticket, Future<String> Function() again})> emailCode(String to, String password) async {
    final key = await _proof(password);
    Future<String> send() async => (await server.post('email-code', {'email': to, 'authKey': key}))['ticket'] as String;
    return (ticket: await send(), again: send);
  }
  Future<void> emailSet(String ticket, String code) async { await server.post('email-set', {'ticket': ticket, 'code': code}); await resync(); }
  Future<void> deleteAccount(String password) async { await server.post('delete-account', {'authKey': await _proof(password)}); await signOut(why: 'Your account is deleted.'); await Pocket.wipe(this); }
  Future<({List<({int id, int ts, String what, String ip, String place, String device, bool known})> rows, int days})> myLog() async {
    final r = await server.get('my-log');
    return (days: (r['days'] as num).toInt(), rows: [for (final x in (r['rows'] as List).cast<Json>()) (id: (x['id'] as num).toInt(), ts: (x['ts'] as num).toInt(), what: '${x['what']}', ip: '${x['ip'] ?? ''}', place: '${x['place'] ?? ''}', device: '${x['device'] ?? ''}', known: x['known'] == true || x['known'] == 1)]);
  }

  // ---------- login ki fehrist ----------
  Future<List<({String id, int created, String device, bool here})>> devices() async => [
    for (final d in ((await server.get('devices'))['devices'] as List).cast<Json>()) (id: d['id'] as String, created: (d['created'] as num? ?? 0).toInt(), device: d['device'] as String? ?? '', here: d['current'] == true)];
  Future<void> endDevice(String? id) => server.post('device-end', id == null ? {'others': true} : {'id': id});

  // ---------- live connection ----------
  Timer? _retry, _seen, _rest;
  var _tries = 0, _joining = false;
  Future<void> _connect() async {
    _retry?.cancel();
    if (username.isEmpty || server.isLive || _joining || !_awake) return;
    _joining = true;
    try {
      await server.connect(onEvent: _onEvent, onLost: _lost);
      _joining = false;
      _tries = 0;
      if (username.isEmpty || !_awake) return server.hangUp();
      if (calls.busy) server.say({'calls': true});
      await resync();
      server.say({'calls': true}); // baj rahi ghanti list ke baad: tab pata hota hai kaun hai
    } on Object {
      _joining = false;
      if (username.isEmpty) return;
      try { await server.get('me?brief=1'); } on Failure catch (e) { if (e.code == 'signed_out') return await signOut(why: '$e'); }
      _lost();
    }
  }

  void _lost() {
    if (username.isEmpty || !_awake) return;
    _retry?.cancel();
    final wait = _tries == 0 ? 300 : (500 * (1 << _tries.clamp(0, 5))).clamp(0, calls.busy ? 3000 : 15000);
    _tries++;
    _retry = Timer(Duration(milliseconds: wait), _connect);
    if (_tries > 1 && !offline) { offline = true; notifyListeners(); }
  }

  /// Call ke dauran phone Wi-Fi se mobile data par gaya, ya wapas: purana connection chhor kar foran naya.
  void netMoved() {
    if (username.isEmpty) return;
    _tries = 0;
    if (server.isLive) return server.moved(); // wahan se _lost: naya banta hai
    server.moved();
    unawaited(_connect());
  }

  Future<void> resync() async {
    try {
      await _refresh();
      if (offline) { offline = false; notifyListeners(); }
      final c = current;
      if (c != null && chats[c.id] == c && !c.loaded) await load(c);
      _saw();
      _flush();
    } on Failure catch (e) {
      if (e.code == 'signed_out') return await signOut(why: '$e');
      if (!server.isLive) _lost();
    }
  }

  var _syncing = false, _onceMore = false;
  /// Kayi khabrein aik sath aayen to aik hi chakkar, aur us ke baad sirf aik aur.
  Future<void> _resyncSoon() async {
    if (_syncing) { _onceMore = true; return; }
    _syncing = true;
    await resync();
    _syncing = false;
    if (_onceMore) { _onceMore = false; if (username.isNotEmpty) unawaited(_resyncSoon()); }
  }

  /// App saamne aayi ya peeche gayi.
  void front(bool yes) {
    if (_front == yes) return;
    _front = yes;
    if (username.isEmpty) return;
    _retry?.cancel();
    _rest?.cancel();
    if (!yes) {
      // Peeche: "online" foran khatam, connection aik minute rehta hai taake wapsi foran ho.
      server.say({'away': true});
      if (!calls.busy) _rest = Timer(const Duration(minutes: 1), server.hangUp);
      return;
    }
    _tries = 0;
    unawaited(update.check());
    unawaited(notices.look());
    if (!server.isLive) { unawaited(_connect()); return; }
    server.say({'away': false});
    unawaited(resync());
    if (current != null) markRead(current!);
  }

  /// Call khatam. App peeche ho to connection ab aam qaide par.
  void callOver() { if (_front || username.isEmpty) return; _rest?.cancel(); _rest = Timer(const Duration(minutes: 1), server.hangUp); }

  void _saw() {
    if (_seen?.isActive ?? false) return;
    _seen = Timer(const Duration(milliseconds: 1500), () { if (_front) server.say({'got': true}); });
  }

  // List ya messages aate waqt live khabrein ruk kar lagti hain: warna thora purana jawab naye message ko mita deta.
  var _loading = 0;
  final _held = <Json>[];
  Future<T> _holding<T>(Future<T> Function() work) async {
    _loading++;
    try { return await work(); } finally {
      if (--_loading == 0) { final all = [..._held]; _held.clear(); all.forEach(_onEvent); }
    }
  }

  void _onEvent(Json e) {
    if (username.isEmpty) return;
    if (_loading > 0 && !calls.urgent(e)) { _held.add(e); return; }
    switch (e['type']) {
      case 'members' || 'chats': unawaited(_resyncSoon()); return;
      case 'stories': unawaited(loadStories()); return;
      case 'note': if (e['note'] is Json) walls.came(e['note'] as Json); return;
      case 'things': return keep.at((e['n'] as num?)?.toInt());
      case 'note-gone': return walls.gone(e['chat'] as String, (e['id'] as num).toInt());
      case 'presence':
        final p = people[e['username']];
        if (p == null) return;
        p..online = e['online'] == true..lastSeen = (e['lastSeen'] as num?)?.toInt() ?? p.lastSeen;
        chats[directId(username, p.username)]?.changed();
        return notifyListeners();
      case 'message': return _add(e['message'] as Json);
      case 'call' || 'room' || 'rooms' || 'room-signal': return calls.came(e);
      case 'update': return _change(e['message'] as Json);
    }
    final c = chats[e['chat']];
    if (c == null) return;
    switch (e['type']) {
      case 'deleted':
        if (e['message'] is Json) return _change(e['message'] as Json);
        for (final Pocket kept in [stars, reminders]) { kept.dropId((e['id'] as num).toInt()); }
        c.items.removeWhere((_, i) => i.id == e['id']);
        gone.add((chat: c.id, ids: {(e['id'] as num).toInt()}));
        c.changed();
        if (c.last?.id == e['id']) unawaited(_resyncSoon());
      case 'hidden':
        final ids = (e['ids'] as List).toSet();
        c.items.removeWhere((_, i) => ids.contains(i.id));
        gone.add((chat: c.id, ids: {for (final n in ids) (n as num).toInt()}));
        c.changed();
        if (ids.contains(c.last?.id)) unawaited(_resyncSoon());
      case 'pins':
        c.pinned = [for (final m in (e['pinned'] as List).whereType<Json>()) _read(m)];
        c.changed();
      case 'receipt':
        final m = c.members[e['username']];
        if (m == null) return;
        final read = (e['read'] as num? ?? 0).toInt(), got = (e['delivered'] as num? ?? 0).toInt();
        if (read > m.read) m.read = read;
        if (got > m.delivered) m.delivered = got;
        c.changed();
      case 'read':
        if ((c.last?.id ?? 0) > (e['id'] as num) && c.last?.from != username) return;
        c.unread = 0;
        c.changed();
        notifyListeners();
      case 'typing':
        final who = e['username'] as String;
        c.typing[who]?.end.cancel();
        c.typing[who] = (voice: e['kind'] == 'voice', end: Timer(const Duration(seconds: 5), () { c.typing.remove(who); c.changed(); }));
        c.changed();
    }
  }

  void _add(Json raw) {
    final c = chats[raw['chat']];
    if (c == null) { unawaited(_resyncSoon()); return; }
    final item = _read(raw);
    final isNew = (c.last?.id ?? 0) < item.id!;
    c.items[item.cid] = item;
    c.typing.remove(item.from)?.end.cancel();
    if (isNew) { c..last = item..unused = false; if (item.from != username) c.unread++; }
    c.changed();
    if (isNew) notifyListeners();
    _saw();
    if (current == c && _front) markRead(c);
    _keepPage(c, raw);
    if (item.expires != null) _expire();
  }

  /// Server ka message khola hua. Bhejne wale ne mita diya ho (chahe yeh phone tab band tha) to us ka sitara aur yaad dihani bhi jati hai.
  Item _read(Json raw) { final i = readMessage(eyes, raw); if (i.content?.deleted == true) _letGo(i.cid); return i; }
  void _letGo(String cid) { stars.drop([cid]); reminders.drop([cid]); }
  void _change(Json raw) {
    final c = chats[raw['chat']];
    if (c == null) return;
    final item = _read(raw);
    final was = c.items[item.cid];
    if (was != null) c.items[item.cid] = item;
    if (item.content?.deleted == true) { if (was?.content?.file case final f?) files.forget(f.id); c.pinned = [for (final i in c.pinned) if (i.cid != item.cid) i]; _letGo(item.cid); gone.add((chat: c.id, ids: {item.id!})); }
    if (c.last?.id == item.id) { c.last = item; notifyListeners(); }
    c.changed();
    _keepPage(c, raw);
  }

  // ---------- aik chat ----------
  final _pages = <String, List<Json>>{}; // server ki shakal mein, band: yehi phone par rakhi jati hai
  void _keepPage(Chat c, Json raw) {
    final page = _pages[c.id];
    if (page == null) return;
    page..removeWhere((m) => m['id'] == raw['id'])..add(raw)..sort((a, b) => (a['id'] as num).compareTo(b['id'] as num));
    if (page.length > 50) page.removeRange(0, page.length - 50);
    unawaited(_shelf?.write('chat ${c.id}', page));
  }

  Future<void> enter(Chat c) async {
    current = c;
    if (keep.isMarked(c.id)) keep.mark(c.id, false);
    if (!c.loaded && c.items.isEmpty) {
      final kept = await _shelf?.read('chat ${c.id}');
      if (kept is List && c.items.isEmpty && current == c) {
        for (final m in kept.whereType<Json>()) { if (_over(m['expires'])) continue; final i = _read(m); c.items[i.cid] = i; }
        c.changed();
      }
    }
    if (!c.loaded) await load(c);
    markRead(c);
  }

  /// Screen band ho rahi hoti hai: usi waqt khabar dena mana hai, is liye awaz aik pal baad rukti hai.
  void leave(Chat c) { if (current == c) current = null; if (player.cid != null) scheduleMicrotask(() => unawaited(player.stop())); }

  Future<void> load(Chat c, {bool older = false}) => _holding(() => _load(c, older));
  Future<void> _load(Chat c, bool older) async {
    if (c.busy || (older && !c.more)) return;
    c.busy = true;
    try {
      final before = older ? c.oldest?.id : null;
      final r = await server.get('messages?gone=1&chat=${Uri.encodeQueryComponent(c.id)}${before == null ? '' : '&before=$before'}');
      final list = (r['messages'] as List).cast<Json>();
      if (username.isEmpty) return;
      if (!older) {
        // Is safhe ke daire mein jo ab server par nahi woh yahan bhi nahi. Jo abhi bheje nahi gaye woh rehte hain.
        final from = list.isEmpty || r['more'] != true ? 0 : (list.first['id'] as num).toInt();
        final ids = {for (final m in list) m['id']};
        c.items.removeWhere((_, i) => i.id != null && i.id! >= from && !ids.contains(i.id));
        c.loaded = true;
        _pages[c.id] = [...list];
        unawaited(_shelf?.write('chat ${c.id}', list));
      }
      for (final m in list) { final i = _read(m); c.items[i.cid] = i; }
      c._sorted = null; // warna oldest pichhli tarteeb se jawab deta hai
      // Jis ke paas pehle se purane safhe hain us ka nishan wahi rehta hai; naya safha sirf tab batata hai jab woh sab se purana ho.
      if (older || r['more'] != true || c.oldest?.id == list.first['id']) c.more = r['more'] == true;
    } on Failure catch (e) {
      if (e.code == 'signed_out') return await signOut(why: '$e');
    } finally {
      c.busy = false;
      c.changed();
      _expire();
    }
  }

  void markRead(Chat c) {
    final last = c.newest;
    if (c.unread == 0 || last == null || !_front || notices.over.value || current != c) return;
    c.unread = 0;
    c.changed();
    notifyListeners();
    unawaited(server.post('read', {'chat': c.id, 'id': last.id}).then((_) {}, onError: (_) {}));
  }

  /// Bina khole parha hua.
  Future<void> readAll(Chat c) async {
    final id = c.last?.id;
    if (id == null) return;
    await server.post('read', {'chat': c.id, 'id': id});
    c.unread = 0;
    c.changed();
    notifyListeners();
  }

  DateTime _typed = DateTime(0);
  void typing(Chat c, {String how = 'text'}) {
    final now = DateTime.now();
    if (isOwn(c) || now.difference(_typed).inMilliseconds < 2500) return;
    _typed = now;
    server.say({'typing': how, 'chat': c.id});
  }

  // ---------- bhejna ----------
  // Do alag qatarein: photo ki wajah se likha hua nahi rukta.
  final _waiting = <Unsent>[];
  void _keepUnsent() => unawaited(_shelf?.write('unsent', _waiting.isEmpty ? null : [for (final w in _waiting) {'chat': w.chat.id, 'cid': w.item.cid, 'ts': w.item.ts, 'content': w.content}]));
  /// App band hone se pehle jo na ja sake thay. Pohanch chuke hon to wohi cid server par double nahi hota.
  Future<void> _takeUnsent() async {
    final kept = await _shelf?.read('unsent');
    if (kept is! List || username.isEmpty) return;
    for (final k in kept.whereType<Json>()) {
      final c = chats[k['chat']], cid = k['cid'], content = k['content'];
      if (c == null || cid is! String || content is! Json || _waiting.any((w) => w.item.cid == cid)) continue;
      final item = Item(chat: c.id, cid: cid, from: username, ts: k['ts'] as int, content: checked(content, mine: true));
      c..items[cid] = item..last = item;
      c.changed();
      _waiting.add(Unsent(c, item, content));
    }
    _flush();
  }

  /// Kyun nahi likh sakta; null: likh sakta hai.
  String? cannotWrite(Chat c) => personOf(c)?.keyChanged == true ? 'Check the new security key first' : !c.isGroup && !isOwn(c) && personOf(c)?.friend != true ? 'You are not contacts any more' : c.announce && !runs(c) ? 'Only admins can send messages in this group' : null;

  Json? _takeReply(Chat c) {
    final to = c.reply;
    if (to == null) return null;
    c.reply = null;
    final said = saidIn(to);
    return Quote(to.cid, to.from, said.length > 160 ? said.substring(0, 160) : said).toJson();
  }

  void _queue(Chat c, Json content, {String? cid}) {
    if (username.isEmpty) return;
    if (c.hush) content = {...content, 'silent': true};
    final item = Item(chat: c.id, cid: cid ?? crypt.randomId(), from: username, ts: DateTime.now().millisecondsSinceEpoch, content: checked(content, mine: true));
    c..items[item.cid] = item..last = item..unused = false;
    c.changed();
    notifyListeners();
    _waiting.add(Unsent(c, item, content));
    _keepUnsent();
    _flush();
  }

  void sendText(Chat c, String text, {bool silent = false}) {
    text = text.trim();
    if (text.isEmpty || cannotWrite(c) != null) return;
    _queue(c, {'kind': 'text', 'text': text, 'reply': _takeReply(c), if (silent) 'silent': true});
  }

  // ---------- baad mein bhejna ----------
  /// Abhi band, waqt par server bhejta hai, chahe yeh phone band ho. Sirf likhai. (web: actions.ts scheduleMessage)
  Future<void> schedule(Chat c, String text, int due) async {
    if (cannotWrite(c) case final why?) throw Failure('local', text: '$why.');
    await server.post('schedule', {'chat': c.id, 'due': due, 'silent': c.hush, ..._seal(c, {'kind': 'text', 'text': text.trim(), if (c.hush) 'silent': true})});
  }
  /// Is chat ke mere intezar karte messages, jo pehle jana hai woh pehle.
  Future<List<Later>> scheduled(Chat c) async => [
    for (final m in ((await server.get('scheduled?chat=${Uri.encodeQueryComponent(c.id)}'))['scheduled'] as List).cast<Json>())
      (id: (m['id'] as num).toInt(), due: (m['due'] as num).toInt(), content: checked(crypt.unseal(m, from: username, chat: c.id, shared: eyes.self))),
  ];
  Future<void> unschedule(int id) => server.post('unschedule', {'id': id});

  /// Group mein likhne wale ko akele mein jawab: us ki chat, jis mein woh message jawab ke liye laga hua hai. null: woh contact nahi.
  Chat? replyAlone(Item i) {
    final to = chats[directId(username, i.from)];
    if (to == null || to.isGroup || cannotWrite(to) != null) return null;
    return to..editing = null..reply = i;
  }

  /// Call khatam hone par bulane wala likhta hai. Baat ho chuki ho to khamosh: us ki notification ki zaroorat nahi.
  void sendCall(String chat, String how, int seconds, {int? people}) {
    final c = chats[chat];
    if (c != null) _queue(c, {'kind': 'call', 'text': '', 'call': {'how': how, 'seconds': seconds, 'people': ?people}, if (how != 'missed') 'silent': true});
  }
  void sendSticker(Chat c, String id) { if (cannotWrite(c) == null) _queue(c, {'kind': 'sticker', 'text': '', 'sticker': id, 'reply': _takeReply(c)}); }
  void sendPoll(Chat c, String question, List<String> options, {bool multi = false}) { if (cannotWrite(c) == null) _queue(c, {'kind': 'poll', 'text': question, 'options': options, 'reply': _takeReply(c), if (multi) 'multi': true}); }

  /// Tayyar file: pehle yahin band hoti hai, phir qatar mein. shape: thumb, w, h, seconds, peaks.
  Future<void> sendFile(Chat c, {required String kind, required Uint8List bytes, required String name, required String mime, String text = '', Json shape = const {}, bool once = false, String? album, bool forwarded = false}) async {
    if (cannotWrite(c) != null) return;
    if (bytes.length > maxFile) throw Failure('local', text: 'Files can be up to ${maxFile ~/ 1048576} MB.');
    final reply = _takeReply(c), cid = crypt.randomId();
    final key = await files.prepare(cid, bytes);
    _queue(c, {'kind': kind, 'text': text, 'reply': reply, if (once) 'once': true, 'album': ?album, if (forwarded) 'forwarded': true,
      'file': {'name': name.length > 120 ? name.substring(0, 120) : name, 'type': mime, 'size': bytes.length, ...shape, 'key': key}}, cid: cid);
  }

  Future<void> forward(Item item, Chat to) async {
    final m = item.content;
    if (m == null || m.deleted || m.once || m.kind == 'game' || m.kind == 'call') return;
    final f = m.file;
    if (f == null) {
      if (cannotWrite(to) != null) return;
      return _queue(to, {'kind': m.kind, 'text': m.text, 'forwarded': true, 'reply': null, if (m.kind == 'poll') 'options': m.options, if (m.multi) 'multi': true, 'sticker': ?m.sticker});
    }
    await sendFile(to, kind: m.kind, bytes: await bytesOf(item), name: f.name, mime: f.type, text: m.text, forwarded: true,
        shape: {if (f.thumb != null) 'thumb': base64Encode(f.thumb!), if (f.w > 0) 'w': f.w, if (f.h > 0) 'h': f.h, if (f.seconds > 0) 'seconds': f.seconds, if (f.peaks.isNotEmpty) 'peaks': f.peaks});
  }

  void again(Item item) {
    final at = _waiting.where((w) => w.item.cid == item.cid).firstOrNull;
    if (at == null) return;
    item.failed = null;
    at.chat.changed();
    _flush();
  }

  /// Jo abhi gaya nahi: wapas le lo.
  void drop(Item item) {
    final at = _waiting.where((w) => w.item.cid == item.cid).firstOrNull;
    if (at == null) return;
    at.dropped = true;
    if (!at.stop.isCompleted) at.stop.complete();
    _waiting.remove(at);
    _keepUnsent();
    if (at.item.content?.file != null) unawaited(files.sent(item.cid, null));
    at.chat.items.remove(item.cid);
    at.chat.last = at.chat.newest;
    at.chat.changed();
    notifyListeners();
  }

  void _flush() { unawaited(_fly(false)); unawaited(_fly(true)); }
  final _flying = {false: false, true: false};
  Iterable<String> _readers(Chat c) => {username, ...c.isGroup ? (c.group?.members ?? const <String>[]).where(c.members.containsKey) : c.id.split(':')};
  Json _seal(Chat c, Json content, {String? cid}) => crypt.seal(content, from: username, chat: c.id, cid: cid ?? crypt.randomId(), to: eyes.lockFor(_readers(c)));

  Json sealFor(Chat c, Json content, {String? cid}) => _seal(c, content, cid: cid);

  /// Aik ke baad aik, tarteeb na toote. Wohi cid dobara jaye to server double nahi karta.
  Future<void> _fly(bool lane) async {
    if (_flying[lane]!) return;
    _flying[lane] = true;
    try {
      while (username.isNotEmpty) {
        final at = _waiting.where((w) => w.item.failed == null && w.hasFile == lane).firstOrNull;
        if (at == null) return;
        try {
          final c = chats[at.chat.id];
          if (c == null) throw const Failure('no_chat');
          final file = at.content['file'];
          if (file is Json && file['id'] == null) {
            final job = files.track(at.item.cid);
            try {
              final data = await files.toSend(at.item.cid);
              file['id'] = await server.upload(c.id, data, moved: (n) => job.value = n, stop: at.stop.future);
            } finally { files.untrack(at.item.cid); }
            if (at.dropped) continue;
            _keepUnsent(); // dobara koshish ho to file phir se na jaye
          }
          final once = at.content['once'] == true;
          final r = await server.post('send', {'chat': c.id, ..._seal(c, at.content, cid: at.item.cid), if (file is Json) 'file': file['id'], if (once) 'once': true, 'silent': at.content['silent'] == true});
          final sent = r['message'] as Json;
          if (at.dropped) { await server.post('delete', {'id': sent['id']}); continue; } // raste mein tha jab wapas liya
          if (file is Json) await files.sent(at.item.cid, once ? null : file['id'] as String);
          _waiting.remove(at);
          _keepUnsent();
          _add(sent);
        } on Failure catch (e) {
          if (at.dropped) continue;
          if (e.code == 'signed_out') return await signOut(why: '$e');
          if (e.offline) { Timer(const Duration(seconds: 3), _flush); return; }
          // Server par rakhi file mit chuki: agli koshish mein dobara jaye.
          if (e.code == 'no_file' && at.content['file'] is Json) (at.content['file'] as Json).remove('id');
          at.item.failed = '$e';
          at.chat.changed();
        }
      }
    } finally {
      _flying[lane] = false;
    }
  }

  Future<void> edit(Item item, String text) async {
    final m = item.content, c = chats[item.chat];
    text = text.trim();
    if (c == null || item.id == null || m == null || text.isEmpty || text == m.text) return;
    final f = m.file;
    await server.post('edit', {'id': item.id, ..._seal(c, {
      'kind': m.kind, 'text': text, 'reply': m.reply?.toJson(), if (m.forwarded) 'forwarded': true, 'album': ?m.album,
      if (f != null) 'file': {'id': f.id, 'key': f.key, 'name': f.name, 'type': f.type, 'size': f.size, if (f.thumb != null) 'thumb': base64Encode(f.thumb!), 'w': f.w, 'h': f.h, 'seconds': f.seconds, 'peaks': f.peaks},
    }, cid: item.cid)});
  }

  Future<void> hide(Item item) => hideAll([item]);
  /// Server aik dafa mein 100 leta hai.
  Future<void> hideAll(Iterable<Item> all) async {
    final ids = [for (final i in all) ?i.id];
    for (var at = 0; at < ids.length; at += 100) { await server.post('hide', {'ids': ids.sublist(at, min(at + 100, ids.length))}); }
  }
  Future<void> pin(Item item, bool on) => server.post('pin', {'id': item.id, 'pinned': on});

  /// Wohi jawab dobara: vote wapas. Screen par foran, server par peeche se.
  Future<void> vote(Item item, int choice) async {
    final c = chats[item.chat], now = c?.items[item.cid], m = now?.content;
    if (c == null || now?.id == null || m == null || cannotWrite(c) != null) return;
    final before = [for (final v in now!.votes) if (v.from == username) v.choice];
    final after = before.contains(choice) ? before.where((n) => n != choice).toList() : m.multi ? [...before, choice] : [choice];
    void show(List<int> mine) {
      final i = c.items[item.cid];
      if (i != null) c.items[item.cid] = i.copy(votes: [...i.votes.where((v) => v.from != username), for (final n in mine) (from: username, choice: n)]);
      c.changed();
    }
    show(after);
    final job = _voting.then((_) => server.post('vote', {'id': now.id, if (after.isNotEmpty) ..._seal(c, {'kind': 'vote', 'target': item.cid, if (m.multi) 'choices': after else 'choice': choice})}));
    _voting = job.then((_) {}, onError: (_) {});
    try { await job; } catch (_) { show(before); rethrow; }
  }
  Future<void> _voting = Future.value();

  // ---------- files ----------
  late final files = Files(server, home == null ? null : Directory('${home!.path}-files'), home == null ? null : Directory('${home!.path}-open'));
  late final player = Player(files);
  int get maxFile => (_list?['maxFile'] as num? ?? 26214400).toInt();
  Future<Uint8List> bytesOf(Item i) { final f = i.content!.file!; return i.id == null ? files.ownOr(i.cid, f.key) : files.open(f); }
  /// Aik dafa wali photo: pehle mangwao, phir server ko batao ke khul gayi. Is ke baad kisi ko dobara nahi milti.
  Future<Uint8List> openOnce(Item i) async {
    final data = await files.open(i.content!.file!, once: true);
    await server.post('open', {'id': i.id});
    return data;
  }

  Future<void> react(Chat c, Item item, String emoji) async {
    if (item.id == null) return;
    // Wohi emoji dobara: reaction wapas. Bina dabbe ki request server par mitane ka hukm hai.
    if (item.reactions.any((r) => r.from == username && r.emoji == emoji)) { await server.post('react', {'id': item.id}); return; }
    await server.post('react', {'id': item.id, ..._seal(c, {'kind': 'react', 'target': item.cid, 'emoji': emoji})});
  }

  Future<void> deleteForAll(Item item) => server.post('delete', {'id': item.id});

  // ---------- log ----------
  Future<({String name, String state})> find(String who) async {
    if (!isUsername(who)) throw const Failure('bad_username');
    final r = await server.post('find', {'username': who});
    return (name: r['name'] as String, state: r['state'] as String);
  }
  Future<void> relate(String how, String who) async { await server.post(how, {'username': who}); await resync(); }
  List<Stub> get blocked => [for (final b in (_list?['blocked'] as List? ?? const []).whereType<Json>()) Stub(b['username'] as String, b['name'] as String? ?? b['username'] as String)];

  late final walls = Walls(this);
  late final keep = Keep(this);
  /// Naam ya folder badla: jahan jahan dikhta hai wahan foran.
  void renamed() { for (final p in people.values) { p.name = keep.nickname(p.username) ?? p.realName; } for (final c in chats.values) { c.changed(); } notifyListeners(); }
  void told() => notifyListeners();

  // ---------- stories ----------
  var stories = const <Story>[];
  var hidden = const <String>{}; // jin se meri stories chhupi hain; sirf is phone par
  var _asking = false, _askAgain = false;
  Timer? _fading;
  List<Story> storiesOf(String who) => [for (final s in stories) if (s.from == who) s];
  /// Kin ki stories hain: nayi wale pehle, phir jo abhi abhi lagi. Main shamil nahi.
  List<({String who, bool fresh})> get tellers {
    final last = <String, int>{}, fresh = <String>{};
    for (final s in stories) { if (s.from == username) continue; last[s.from] = s.ts; if (!s.seen) fresh.add(s.from); }
    final all = last.keys.toList()..sort((a, b) { final by = (fresh.contains(b) ? 1 : 0) - (fresh.contains(a) ? 1 : 0); return by != 0 ? by : last[b]!.compareTo(last[a]!); });
    return [for (final w in all) (who: w, fresh: fresh.contains(w))];
  }
  Future<void> loadStories() async {
    if (_asking) { _askAgain = true; return; }
    _asking = true;
    try {
      do {
        _askAgain = false;
        final who = username, list = (await server.get('stories'))['stories'] as List;
        if (username != who || who.isEmpty) return;
        final seen = {for (final s in stories) if (s.seen) s.id};
        stories = [for (final raw in list.whereType<Json>()) ?readStory(eyes, raw)]..sort((a, b) => a.id - b.id);
        for (final s in stories) { if (seen.contains(s.id)) s.seen = true; }
        _fade();
        notifyListeners();
      } while (_askAgain);
    } on Failure { /* agli dafa jurne par phir aati hain */ } finally { _asking = false; }
  }
  void _fade() {
    _fading?.cancel();
    final left = [for (final s in stories) if (!_over(s.expires)) s];
    for (final s in stories) { if (_over(s.expires) && s.file != null) files.forget(s.file!.id); }
    if (left.length != stories.length) { stories = left; notifyListeners(); }
    if (left.isNotEmpty) _fading = Timer(Duration(milliseconds: (left.map((s) => s.expires).reduce(min) - now()).clamp(1000, 86400000)), _fade);
  }
  void seenStory(Story s) {
    if (s.seen || s.from == username) return;
    s.seen = true;
    notifyListeners();
    unawaited(server.post('story-seen', {'id': s.id}).then((_) {}, onError: (_) {}));
  }
  Future<void> hideStories(String who, bool yes) async { hidden = {...hidden.where((u) => u != who), if (yes) who}; notifyListeners(); await vault.write('hidden', jsonText(hidden.toList())); }
  /// kind: text, image, video. bytes pehle se saaf aur chhoti ki hui.
  Future<void> shareStory({String? cid, required String kind, String text = '', int tint = 0, Uint8List? bytes, String mime = '', Json shape = const {}, String preview = '', void Function(double)? moved}) async {
    if (bytes != null && bytes.length > maxFile) throw const Failure('too_big');
    Json? file;
    if (bytes != null) {
      final locked = await files.lock(bytes), id = await server.upload('stories', locked.data, moved: moved);
      files.know(id, bytes);
      file = {'id': id, 'key': locked.key, 'name': 'story', 'type': mime, 'size': bytes.length, 'w': shape['w'], 'h': shape['h'], 'seconds': shape['seconds'] ?? 0};
    }
    final content = {'kind': 'story', 'form': kind, 'text': text.trim(), 'tint': tint, 'file': ?file, if (file != null) 'preview': preview};
    await server.post('story', {...crypt.seal(content, from: username, chat: 'stories', cid: cid ?? crypt.randomId(), to: eyes.lockFor({username, for (final p in contacts) if (!hidden.contains(p.username)) p.username})), 'file': ?file?['id']});
    await loadStories();
  }
  Future<void> deleteStory(Story s) async { await server.post('story-delete', {'id': s.id}); stories = [for (final x in stories) if (x.id != s.id) x]; if (s.file case final f?) files.forget(f.id); notifyListeners(); }
  bool answerStory(Story s, String text) {
    final c = chats[directId(username, s.from)];
    if (c == null || text.trim().isEmpty || cannotWrite(c) != null) return false;
    final label = s.label;
    _queue(c, {'kind': 'text', 'text': text.trim(), 'reply': {'cid': s.cid, 'from': s.from, 'text': 'Story: ${label.length > 100 ? label.substring(0, 100) : label}'}});
    return true;
  }

  // ---------- group aur chat ki settings ----------
  Future<void> _changing = Future.value();
  /// Group ki poori maloomat har dafa jati hai. Is liye tabdeeliyan aik ke baad aik, hamesha taaza haal par: warna do admin jaldi mein aik doosre ka kaam mita dete.
  /// c null: naya group. photo '' : hata do, null: jaisi hai.
  Future<Chat?> saveGroup(Chat? c, {String? newName, String? photo, String? about, Iterable<String> add = const [], Iterable<String> remove = const [], List<String>? admins}) {
    final job = _changing.then((_) async {
      final now = c == null ? null : chats[c.id], old = now?.group;
      if (c != null && now == null) throw const Failure('local', text: 'You are no longer in this group.');
      final title = (newName ?? old?.name ?? '').trim(), owner = old?.owner ?? username;
      if (title.isEmpty) throw const Failure('local', text: 'Enter a group name.');
      // Server ka khud dala hua koi naam admin ki muhar nahi pata: andar wohi rehte hain jo pehle ki maani hui fehrist mein bhi hain.
      final all = {username, ...?now?.members.keys.where((u) => old == null || old.members.contains(u)), ...add}.where((u) => !remove.contains(u)).toList();
      if (all.length < 2) throw const Failure('local', text: 'Choose at least one person.');
      if (!all.contains(owner)) throw const Failure('local', text: 'The owner cannot be removed.');
      // Jis ki chabi yahan nahi (ya badli hui hai) usay chup chaap nikalna nahi: pehle us ki tasdeeq ho.
      final to = eyes.lockFor(all), missing = all.where((u) => !to.any((r) => r.username == u)).toList();
      if (missing.isNotEmpty) throw Failure('local', text: people[missing.first]?.keyChanged == true ? 'Check the new security key of ${nameOf(missing.first)} first. Open your chat with them.' : 'The key of ${nameOf(missing.first)} is not on this phone yet. Try again in a moment.');
      final kept = (admins ?? old?.admins ?? const <String>[]).where((a) => all.contains(a) && a != owner).toList(), id = c?.id ?? 'g:${crypt.randomId()}';
      // Group ki maloomat yahan khuli hi nahi: doosron ke paas kaun sa number hai pata nahi, to waqt se itna bara ke peeche na reh jaye.
      final version = now != null && (old == null || old.version == 0) ? DateTime.now().millisecondsSinceEpoch ~/ 1000 : (old?.version ?? 0) + 1;
      final text = (about ?? old?.about ?? '').trim();
      await server.post('group', {'id': id, if (owner == username) 'admins': kept, ...crypt.seal({
        'kind': 'group', 'version': version, 'name': title, 'photo': photo == '' ? null : photo ?? old?.photo, 'members': all, 'owner': owner, 'admins': kept, 'about': text.length > 300 ? text.substring(0, 300) : text,
      }, from: username, chat: id, cid: crypt.randomId(), to: to)});
      await resync();
      return chats[id];
    });
    _changing = job.then((_) {}, onError: (_) {});
    return job;
  }
  Future<void> setAdmin(Chat c, String who, bool on) => saveGroup(c, admins: [...(c.group?.admins ?? const <String>[]).where((a) => a != who), if (on) who]);
  Future<void> setRules(Chat c, {bool? announce, int? slow}) async { await server.post('group-settings', {'chat': c.id, 'announce': announce ?? c.announce, 'slow': slow ?? c.slow}); await resync(); }
  Future<void> setTimer(Chat c, int ttl) async { await server.post('timer', {'chat': c.id, 'ttl': ttl}); await resync(); }
  Future<String> groupLink(Chat c) async => '${server.base}/#group=${(await server.post('group-link', {'chat': c.id}))['code']}';
  Future<void> stopGroupLink(Chat c) => server.post('group-link', {'chat': c.id, 'off': true});
  /// true: pehle se andar hoon. Warna darkhwast gayi.
  Future<bool> joinGroup(String code) async => (await server.post('join-group', {'code': code}))['member'] == true;
  Future<void> keepOut(Chat c, String who) async { await server.post('group-decline', {'chat': c.id, 'username': who}); await resync(); }
  /// Malik nikle to group sab ke liye khatam.
  Future<void> leaveGroup(Chat c) async { await server.post('leave', {'chat': c.id}); _empty(c); _groups.remove(c.id); await vault.write('groups', jsonText(_groups)); await resync(); }
  Future<void> clearChat(Chat c) async { await server.post('clear', {'chat': c.id}); _empty(c); c.changed(); await resync(); if (current == c) await load(c); }
  /// Chat mere liye khatam: messages saaf, aur list se bhi, jab tak naya message na aaye.
  Future<void> dropChat(Chat c) async {
    final top = c.last?.id ?? 0;
    if (top > 0) await server.post('clear', {'chat': c.id});
    _empty(c);
    keep.removed(c.id, top);
    c.changed();
    unawaited(resync());
  }
  Future<void>? _everything;
  /// Har chat ke saare messages, talash ke liye. Server parh nahi sakta, is liye sab yahin utarte hain.
  Future<void> loadAll([void Function()? more]) => _everything ??= () async {
    final list = chats.values.where((c) => c.last != null).toList()..sort((a, b) => b.last!.ts.compareTo(a.last!.ts));
    Future<void> lane() async {
      while (list.isNotEmpty && username.isNotEmpty) {
        final c = list.removeAt(0);
        if (!c.loaded) await load(c);
        for (var n = 0; n < 30 && c.more && username.isNotEmpty; n++) { await load(c, older: true); }
        more?.call();
      }
    }
    try { await Future.wait([lane(), lane(), lane()]); } finally { _everything = null; }
  }();
  Future<String> connectTo(String code) async { final who = (await server.post('connect', {'code': code}))['username'] as String; await resync(); return who; }
}

/// Abhi gaya nahi.
class Unsent {
  Unsent(this.chat, this.item, this.content);
  final Chat chat;
  final Item item;
  final Json content;
  final stop = Completer<void>();
  var dropped = false;
  bool get hasFile => content['file'] is Json;
}
