part of 'calls.dart';
// Group ki call. Har shakhs har doosre se alag aur seedha jurta hai: awaz kisi server se ho kar nahi bantti.
// Har jore ki baat unhi do ki chaabi se lock hoti hai, aur us mein call aur dono ki kursi (seat) ka nishan bhi: purani baat dobara chala kar koi nahi ghus sakta.
// Tarteeb: andar aao > server batata hai kaun kaun hai > baad mein aane wala har aik ko offer bhejta hai > awaz.

class _Peer {
  _Peer(this.who, this.seat, this.wire, {required this.first, required this.roadAt});
  final String who, seat, key = crypt.randomId();
  final Wire wire;
  bool first;           // offer main bhejta hoon: main us ke baad aaya
  var their = '';       // us ke raste ka nishan. Us ne naya banaya ho to purane par jorna mumkin nahi
  var left = false;     // us ne khuda hafiz keh diya
  var last = 0, turn = 0;
  Future<void> jobs = Future.value(), posts = Future.value();
  final found = <Json>[], early = <Json>[];
  Timer? finding;
  var met = false, hushed = false, began = _now(), troubled = 0, roadAt = 0;
  final effort = Effort(_now());
  bool? relayed;
  final gauge = _Gauge();
}
class _Hall {
  _Hall(this.chat, this.id);
  final String chat;
  String id, seat = crypt.randomId();
  var talked = false;   // koi aur mila: ghari tab se chalti hai
  var inside = false;   // server ne andar le liya
  var busy = false;     // andar jane ki koshish chal rahi hai
  var rang = false;     // maine shuru ki aur ghanti gayi
  _Road road = (servers: const [], relay: false);
  var roadAt = 0, asked = _now(); // asked: ijazat aakhri dafa kab maangi
  bool? way;            // meri taraf se kisi jore ki awaz relay se gayi? Server isay sirf ginta hai
  final peers = <String, _Peer>{};
  final held = <Json>[]; // jis se abhi taaruf nahi hua us ki baat
  var began = _now(), lost = 0, alone = 0, beat = _now();
  Future<void>? fetching;
  Timer? timer;
}
/// Sab chale gaye: akele itni der, phir khud band.
@visibleForTesting var aloneTime = 3 * 60000;

extension _RoomCalls on Calls {
  _Hall _openRoom(String chat, String id, String by, Stage stage) {
    final h = _hall = _Hall(chat, id);
    _start(Call(id: 'room:$chat', chat: chat, who: by, out: stage != Stage.incoming, stage: stage, folk: const []));
    h.timer = Timer.periodic(const Duration(seconds: 1), (_) => _watchRoom(h));
    return h;
  }
  /// Ghanti abhi baj rahi hai? Internet ja chuka ho to server ki khabar ka intezar nahi.
  List<({String u, int left})> _rung(Room? r) => [for (final x in r?.ring ?? const <({String u, int left})>[]) if (_now() - r!.got < x.left + 6000) x];

  // ---------- server ki khabrein ----------
  void _roomCame(Json e) {
    final r = Room.read(e);
    if (r == null || (rooms[r.chat]?.v ?? 0) > r.v) return;
    if (r.folk.isEmpty) { rooms.remove(r.chat); } else { rooms[r.chat] = r; }
    _show();
    _lookRoom(r.chat);
  }
  /// Connection naya bana: jo call is fehrist mein nahi woh khatam ho chuki.
  void _roomsCame(List<Room> list) {
    final was = {...rooms};
    rooms..clear()..addAll({for (final r in list) r.chat: (was[r.chat]?.v ?? 0) > r.v ? was[r.chat]! : r});
    _show();
    for (final chat in {...was.keys, ...rooms.keys, ?_hall?.chat}) { _lookRoom(chat); }
  }
  void _lookRoom(String chat) {
    final me = _s.username, room = rooms[chat], h = _hall;
    if (me.isEmpty) return;
    if (h?.chat == chat) {
      if (h!.inside) return _settle(h);
      if (now?.stage != Stage.incoming) return; // andar ja raha hoon: jawab aane par
      if (!(room?.ring.any((x) => x.u == me) ?? false)) return _finishRoom(h);
      return _mates(h);
    }
    final mine = room?.ring.where((x) => x.u == me).firstOrNull;
    if (room != null && mine == null) _dismissed.remove(room.id); // agli ghanti nayi hai
    if (room == null || mine == null || mine.left <= 0 || _dismissed.contains(room.id) || _s.keep.isQuiet(chat) || !_s.chats.containsKey(chat) || talking) return;
    final next = _openRoom(chat, room.id, room.by, Stage.incoming);
    next.began = _now() - 45000 + mine.left;
    _mates(next);
    sound.play(Tone.ring, who: _knock(_s.titleOf(_s.chats[chat]!)), id: room.id, group: true);
    _s.notices.picked();
  }

  // ---------- shuru karna aur andar aana ----------
  /// Is group ki call: chal rahi ho to shamil, warna shuru.
  void _startRoom(Chat c) {
    final was = now, room = rooms[c.id];
    if (was != null && !was.over) {
      if (was.chat != c.id) return _say('You are already on a call.');
      shrink(false);
      if (was.stage == Stage.incoming) unawaited(_enter());
      return;
    }
    if (c.members.length < 2) return _say('Add someone to this group first.');
    if (!can(c)) return;
    final h = _openRoom(c.id, room?.id ?? '', room?.by ?? _s.username, Stage.joining);
    if (room != null) _mates(h);
    unawaited(_enter());
  }
  static const _whyNot = {
    'room_full': 'This call is full. Up to $roomMost people can talk at once.', 'in_call': 'You are on a call on another device', 'forbidden': 'Only admins can start a call here',
    'offline': 'No internet connection', 'no_chat': 'You are no longer in this group',
  };
  Future<void> _enter() async {
    final h = _hall;
    if (h == null || h.busy || h.inside) return;
    h.busy = true;
    sound.play(null);
    _show((c) => c.stage = Stage.joining);
    final c = _s.chats[h.chat];
    if (!await _openMic(c == null ? 'Group' : _s.titleOf(c))) { if (_hall == h) _finishRoom(h); return; }
    if (_hall != h) { if (!busy) _rest(); return; }
    try {
      final r = await _s.server.post('room-join', {'chat': h.chat, 'seat': h.seat}), room = Room.read(r['room'])!, road = _road(r['road']);
      if (_hall != h) { await _bye(h); return; }
      if (hideAddress && !road.relay) { unawaited(_bye(h)); return _finishRoom(h, 'The relay is off right now, and you hide your internet address in calls'); }
      h..id = room.id..inside = true..busy = false..road = road..roadAt = _now()..beat = _now()..rang = room.by == _s.username && room.ring.isNotEmpty;
      _show((c) => c..stage = Stage.on..since = _now()..who = room.by);
      sound..play(Tone.on)..close(true);
      _roomCame(r['room'] as Json);
      if (_hall == h) _settle(h);
    } catch (e) { if (_hall == h) _finishRoom(h, _whyNot[e is Failure ? e.code : ''] ?? 'Could not join the call'); }
  }
  /// Server ya internet wapas aaya aur woh mujhe andar nahi ginta: usi kursi par wapas. Awaz is dauran bhi seedhi chalti rehti hai.
  Future<void> _back(_Hall h) async {
    if (h.busy) return;
    h.busy = true;
    if (h.lost == 0) h.lost = _now();
    // Jin se rasta zinda hai woh wahin rehte hain. Koi bhi na bacha ho to nayi kursi: sab ke liye nayi shuruaat.
    for (final p in [...h.peers.values]) { if (p.wire.link != Link.connected) _part(h, p); }
    if (h.peers.isEmpty) h.seat = crypt.randomId();
    try {
      final r = await _s.server.post('room-join', {'chat': h.chat, 'seat': h.seat, 'again': true, 'id': h.id}), room = Room.read(r['room'])!;
      if (_hall != h) { await _bye(h); return; }
      h.lost = 0;
      if (room.id != h.id) { h.id = room.id; for (final p in [...h.peers.values]) { _part(h, p); } }
      _roomCame(r['room'] as Json);
      if (_hall == h) _settle(h);
    } catch (e) {
      if (_hall != h) return;
      final code = e is Failure ? e.code : '';
      if (const {'no_chat', 'room_full', 'in_call'}.contains(code)) { _finishRoom(h, _whyNot[code]!); } else if (_now() - h.lost > _lostTime) { _finishRoom(h, 'The connection was lost'); }
    } finally { h.busy = false; }
  }

  // ---------- kaun kaun hai ----------
  /// Fehrist mein nahi. Awaz ab bhi aa rahi ho to na katein: server dobara chala hai aur woh bhi abhi wapas aa raha hoga. Group se nikala gaya ho to foran.
  bool _isGone(_Hall h, _Peer p) => p.left || p.wire.link != Link.connected || !(_s.chats[h.chat]?.members.containsKey(p.who) ?? false);
  /// Server ki fehrist ke mutabiq: naye se jurna, gaye hue ko chhorna.
  void _settle(_Hall h) {
    final room = rooms[h.chat], me = _s.username, mine = room?.folk.where((f) => f.u == me).firstOrNull;
    if (room == null || mine == null) { unawaited(_back(h)); return; }
    if (mine.seat != h.seat) return _finishRoom(h, 'You joined on another device');
    final here = {for (final f in room.folk) f.u: f};
    for (final p in [...h.peers.values]) { final f = here[p.who]; if (f != null ? f.seat != p.seat : _isGone(h, p)) _part(h, p); }
    for (final f in room.folk) { if (f.u != me && !h.peers.containsKey(f.u)) _meet(h, f.u, f.seat, mine.n > f.n); }
    final held = [...h.held];
    h.held.clear();
    held.forEach(_signalCame);
    _mates(h);
  }
  /// Main us ke baad andar aaya? null: fehrist mein nahi.
  bool? _isLater(_Hall h, String who) {
    int? n(String u) => rooms[h.chat]?.folk.where((f) => f.u == u).firstOrNull?.n;
    final mine = n(_s.username), theirs = n(who);
    return mine != null && theirs != null ? mine > theirs : null;
  }
  /// Sirf relay kab: main pata chhupata hoon, ya yeh saathi mera contact nahi. Us ka internet ka pata mujhe, ya mera usay, kyun mile? null: us se jorna hi nahi.
  bool? _relayFor(_Hall h, String who) {
    final p = _s.people[who];
    if (p == null || p.keyChanged) return null; // chaabi badli hui: pehle tasdeeq
    if (p.friend && !hideAddress) return false;
    if (h.road.relay) return true;
    return !hideAddress && !_s.hasRelay && !_s.blocked.any((b) => b.username == who) ? false : null; // jis server par relay hai hi nahi
  }
  _Peer? _meet(_Hall h, String who, String seat, bool first) {
    final relay = _relayFor(h, who);
    if (relay == null) return null;
    final wire = sound.wire(h.road.servers, relay: relay), p = h.peers[who] = _Peer(who, seat, wire, first: first, roadAt: h.roadAt);
    wire.onOpen = () { if (now?.muted ?? false) wire.say({'mute': true}); };
    wire.onSay = (m) {
      if (_hall != h) return;
      if (m['bye'] == true) { p.left = true; _settle(h); }
      else if (m['mute'] is bool) { p.hushed = m['mute'] as bool; _mates(h); }
      else if (m['laugh'] == true) { laughs.value = (who: who, at: _now()); }
    };
    wire.onIce = (ice) {
      p.found.add(ice);
      p.finding ??= Timer(const Duration(milliseconds: 60), () { p.finding = null; final some = [...p.found]; p.found.clear(); _postRoom(h, p, {'ice': some}); });
    };
    wire.onLink = (link) { if (_alive(h, p)) _turnedRoom(h, p, link); };
    if (first) _laterRoom(h, p, () => _offerRoom(h, p));
    return p;
  }
  /// Rasta naye siray se: jab doosri taraf ka naya ho, ya purana uth hi na raha ho.
  _Peer? _remake(_Hall h, _Peer p) {
    _part(h, p);
    return _meet(h, p.who, p.seat, p.first)?..last = p.last..met = p.met..troubled = !p.met ? 0 : p.troubled > 0 ? p.troubled : _now()..hushed = p.hushed;
  }
  bool _alive(_Hall h, _Peer p) => _hall == h && h.peers[p.who] == p;
  /// Aik shakhs ke kaam aik ke baad aik.
  void _laterRoom(_Hall h, _Peer p, Future<void> Function() job) => p.jobs = p.jobs.then((_) => _alive(h, p) ? job() : null).catchError((Object x) { if (_alive(h, p)) debugPrint('room: $x'); });
  void _part(_Hall h, _Peer p) {
    if (h.peers[p.who] == p) h.peers.remove(p.who);
    p.finding?.cancel();
    p.wire.deaf();
    Timer(const Duration(milliseconds: 400), () => unawaited(p.wire.close())); // "khuda hafiz" nikal jaye
  }
  MateStage _stageOf(_Peer p) {
    final t = _now();
    if (p.troubled > 0 && p.met) return t - p.troubled > _lostTime ? MateStage.apart : t - p.troubled > 1800 ? MateStage.again : MateStage.on;
    return p.met ? MateStage.on : t - p.began > _joinTime ? MateStage.apart : MateStage.joining;
  }
  /// Screen ke liye fehrist. Naam ki tarteeb se, taake ghanti se andar aane tak kisi ki jagah na badle. Kuch na badla ho to chup.
  void _mates(_Hall h) {
    final c = now;
    if (_hall != h || c == null || c.folk == null) return;
    final room = rooms[h.chat], me = _s.username, names = {...?room?.folk.map((f) => f.u), ...h.peers.keys}.where((u) => u != me && !(h.peers[u]?.left ?? false)).toList();
    final folk = <Mate>[for (final who in names) (who: who, stage: h.peers[who] != null ? _stageOf(h.peers[who]!) : !h.inside ? MateStage.on : MateStage.apart, hushed: h.peers[who]?.hushed ?? false, rough: h.peers[who]?.gauge.rough ?? false)];
    if (h.inside) { for (final x in _rung(room)) { if (x.u != me && !names.contains(x.u) && folk.length < roomMost - 1) folk.add((who: x.u, stage: MateStage.ringing, hushed: false, rough: false)); } }
    folk.sort((a, b) => a.who.compareTo(b.who));
    final on = folk.where((m) => m.stage == MateStage.on || m.stage == MateStage.again), bad = on.where((m) => m.rough || m.stage == MateStage.again).length;
    final weak = on.length > 1 && bad * 2 > on.length ? Weak.me : Weak.no; // aik se zyada se kharab: masla mere internet ka
    final met = !h.talked && on.isNotEmpty && h.inside;
    if (met) h.talked = true;
    if (!met && c.weak == weak && listEquals(c.folk, folk)) return;
    _show((c) { c..folk = folk..weak = weak; if (met) c.since = _now(); });
  }

  // ---------- rasta ----------
  /// Mera naya offer ban chuka ho to purane ki baat chhor do.
  void _postRoom(_Hall h, _Peer p, Json word) {
    final turn = p.turn;
    p.posts = p.posts.then((_) => _post('room-signal', () => {'chat': h.chat, 'seat': h.seat, 'to': p.who, 'toSeat': p.seat, ..._seal(h.chat, p.who, {'kind': 'signal', 'call': h.id, 'seat': h.seat, 'to': p.seat, 'pc': p.key, ...word})}, () => _alive(h, p) && p.turn == turn && _s.people[p.who] != null)).catchError((Object x) { debugPrint('room: $x'); });
  }
  Future<void> _offerRoom(_Hall h, _Peer p) async {
    p.effort.tried = _now();
    final sdp = await p.wire.offer(again: p.turn > 0);
    if (_alive(h, p)) _postRoom(h, p, {'sdp': {'type': 'offer', 'sdp': sdp}, 'turn': ++p.turn});
  }
  void _signalCame(Json e) {
    final h = _hall;
    if (h == null || e['chat'] != h.chat || e['toSeat'] != h.seat) return;
    final p = h.peers[e['from']], n = _int(e['n']);
    if (!h.inside || p == null || p.seat != e['seat']) { if (h.held.length < 200 && !h.held.contains(e) && !(h.inside && (rooms[h.chat]?.folk.any((f) => f.seat == e['seat']) ?? false))) h.held.add(e); return; }
    if (n <= p.last) return; // connection dobara bana to server chhoote hue phir bhejta hai
    p.last = n;
    _laterRoom(h, p, () => _takeRoom(h, p, e));
  }
  Future<void> _takeRoom(_Hall h, _Peer p, Json e) async {
    final person = _s.people[p.who], c = person == null ? null : crypt.unseal(e, from: p.who, chat: h.chat, shared: person.shared);
    if (c == null || c['kind'] != 'signal' || c['call'] != h.id || c['seat'] != p.seat || c['to'] != h.seat || c['pc'] is! String) return;
    final sdp = c['sdp'] is Json ? c['sdp'] as Json : null, again = c['again'] == true, first = _isLater(h, p.who) ?? p.first;
    if (first != p.first && ((again && first) || (sdp?['type'] == 'offer' && !first))) { p.first = first; if (p.their.isEmpty) p.their = '-'; } // server dobara chala aur bari badal gayi
    if (p.their.isNotEmpty && c['pc'] != p.their) { // us ka rasta naya hai: mera bhi naya ho. Offer mera kaam ho to naya khud bhejta hai
      if (sdp == null && !again) return;
      final next = _remake(h, p);
      if (next != null && sdp?['type'] == 'offer') _laterRoom(h, next, () => _takeRoom(h, next, e));
      return;
    }
    p.their = c['pc'] as String;
    if (sdp != null && sdp['sdp'] is String) {
      if (sdp['type'] == 'offer' && !p.first) {
        await _freshenRoom(h, p);
        final back = await p.wire.answer(sdp['sdp'] as String);
        _postRoom(h, p, {'sdp': {'type': 'answer', 'sdp': back}, 'turn': c['turn']});
      } else if (sdp['type'] == 'answer' && p.first && c['turn'] == p.turn && p.wire.asked) { await p.wire.accept(sdp['sdp'] as String); }
    }
    if (c['ice'] is List) p.early.addAll((c['ice'] as List).whereType<Json>());
    if (p.wire.knows) await _reachAll(p.wire, p.early);
    if (again && p.first && p.effort.isDue(_now())) { p.effort.strive(_now()); await _restartRoom(h, p); }
  }
  /// Relay ki ijazat purani ho rahi ho, ya shuru mein mili hi na ho, to nayi: aik hi dafa sab ke liye.
  bool _needy(_Hall h) => needsRoad(h.roadAt, got: h.road.relay, offered: _s.hasRelay, now: _now());
  Future<void> _renew(_Hall h) {
    h.asked = _now();
    return h.fetching ??= _s.server.post('room-road', {'chat': h.chat, 'seat': h.seat}).then((r) {
      final road = _road(r['road']);
      if (road.relay) { h..road = road..roadAt = _now(); } else if (h.road.relay) { h.roadAt = _askLater(); }
    }, onError: (_) {}).whenComplete(() => h.fetching = null);
  }
  Future<void> _freshenRoom(_Hall h, _Peer p) async {
    if (_needy(h)) await _renew(h);
    if (!_alive(h, p) || p.roadAt >= h.roadAt) return;
    p.roadAt = h.roadAt;
    final relay = _relayFor(h, p.who);
    if (relay != null) await p.wire.road(h.road.servers, relay: relay);
  }
  Future<void> _restartRoom(_Hall h, _Peer p) async { await _freshenRoom(h, p); if (_alive(h, p)) await _offerRoom(h, p); }
  void _mendRoom(_Hall h, _Peer p) {
    if (!p.effort.isDue(_now())) return;
    p.effort.strive(_now());
    if (p.first) { _laterRoom(h, p, () => _restartRoom(h, p)); } else { _postRoom(h, p, {'again': true}); }
  }
  void _turnedRoom(_Hall h, _Peer p, Link link) {
    if (link == Link.connected) {
      p..troubled = 0..met = true;
      p.gauge.tally = null;
      p.wire.thin(h.peers.length > 4 ? 28000 : 40000).ignore(); // zyada log: har aik ko thori halki awaz
      if (now?.tip.isNotEmpty ?? false) _show((c) => c.tip = '');
      unawaited(_relayRoom(h, p));
    } else if (link == Link.failed || link == Link.broken) {
      if (p.troubled == 0) p.troubled = _now();
      if (p.met || link == Link.failed) _mendRoom(h, p);
    }
    _mates(h);
  }
  Future<void> _relayRoom(_Hall h, _Peer p) async {
    try { p.relayed = _relayedIn(await p.wire.stats()) ?? p.relayed; } catch (_) { return; }
    if (p.relayed != null) h.way = (h.way ?? false) || p.relayed!;
  }

  /// Har second.
  void _watchRoom(_Hall h) {
    final call = now, t = _now();
    if (_hall != h || call == null) return;
    if (call.stage == Stage.incoming) { if (t - h.began > 50000) _finishRoom(h); return; }
    if (!h.inside) return;
    if (h.lost > 0) unawaited(_back(h));
    if (!h.road.relay && t - h.asked > 6000 && _needy(h)) unawaited(_renew(h)); // kuch saathi sirf relay se jur sakte hain (_relayFor)
    final room = rooms[h.chat], here = {...?room?.folk.map((f) => f.u)};
    for (final p in [...h.peers.values]) {
      if (!here.contains(p.who) && h.lost == 0 && _isGone(h, p)) { _part(h, p); continue; }
      if (p.first && t - max(p.began, p.troubled) > _joinTime && (p.troubled > 0 || !p.met)) { _remake(h, p); continue; }
      if (!p.met) { if (t - p.began > 9000) _mendRoom(h, p); }
      else if (p.troubled > 0) { if (t - p.troubled > 1800) _mendRoom(h, p); }
      else if ((p.relayed ?? false) && p.first && t - p.roadAt > _freshTime) { _mendRoom(h, p); }
      else { p.wire.stats().then((all) { if (!_alive(h, p)) return; p.gauge.take(all); if (p.gauge.flow.isCut) _mendRoom(h, p); }).ignore(); }
    }
    if (room?.folk.any((f) => f.seat != h.seat && !h.peers.containsKey(f.u) && _relayFor(h, f.u) != null) ?? false) _settle(h); // naya member, jis ki chaabi abhi abhi aayi
    if (_hall != h) return;
    _mates(h);
    if (h.peers.isNotEmpty || (room?.folk.length ?? 1) > 1 || _rung(room).isNotEmpty || h.lost > 0) { h.alone = 0; } else if (h.alone == 0) { h.alone = t; }
    if (h.alone > 0 && t - h.alone > aloneTime) { unawaited(_leaveRoom(h, 'Everyone else has left')); return; }
    if (t - h.beat > _beatEvery) {
      h.beat = t;
      for (final p in h.peers.values) { unawaited(_relayRoom(h, p)); }
      _s.server.post('room-beat', {'chat': h.chat, 'seat': h.seat, 'relayed': ?h.way}).then((_) {}, onError: (Object e) { if (_hall == h && e is Failure && e.code == 'call_over') unawaited(_back(h)); });
    }
  }

  // ---------- khatam ----------
  Future<Json?> _bye(_Hall h) async { try { return await _s.server.post('room-leave', {'chat': h.chat, 'seat': h.seat, 'relayed': ?h.way}); } catch (_) { return null; } }
  /// Mic, sab raste, aur screen chhorna. note na ho to screen foran jati hai.
  void _finishRoom(_Hall h, [String note = '']) {
    if (_hall != h) return;
    _hall = null;
    h.timer?.cancel();
    for (final p in [...h.peers.values]) { p.wire.say({'bye': true}); _part(h, p); }
    sound.play(h.inside ? Tone.off : null);
    _rest();
    if (now?.folk == null) return;
    if (note.isEmpty) return _set(null);
    _show((c) => c..stage = Stage.over..note = note..tip = ''..weak = Weak.no);
    _clearAfter(3200);
  }
  /// Main ja raha hoon. Aakhri main tha to chat mein call ka nishan mujhe likhna hai: server ko pata hi nahi ke chat mein kya likha hai.
  Future<void> _leaveRoom(_Hall h, [String note = '']) async {
    _finishRoom(h, note);
    if (!h.inside) return;
    final end = await _bye(h);
    if (end?['last'] != true || _s.username.isEmpty) return;
    final most = max(1, _int(end!['most']));
    if (most > 1) { _s.sendCall(h.chat, 'ended', max(1, _int(end['seconds'])), people: most); } else if (h.rang) { _s.sendCall(h.chat, 'missed', 0); }
  }
  void _hangRoom() {
    final h = _hall!;
    if (now?.stage != Stage.incoming) { unawaited(_leaveRoom(h)); return; }
    _dismissed.add(h.id); // Decline: mere sab devices par khamosh
    _s.server.post('room-hush', {'id': h.id}).ignore();
    _finishRoom(h);
  }
  void _dropRoom() { final h = _hall; if (h == null) return; if (h.inside) unawaited(_bye(h)); _finishRoom(h); }
  void _movedRoom() => Timer(const Duration(milliseconds: 1200), () {
    final h = _hall;
    if (h == null || !h.inside) return;
    for (final p in [...h.peers.values]) { if (p.met && p.wire.link != Link.connected) { p.effort.tried = 0; if (p.troubled == 0) p.troubled = _now(); _mendRoom(h, p); } }
  });
}

extension RoomRing on Calls {
  /// Jo abhi call mein nahi use ghanti.
  Future<void> ringMate(String who) async {
    final h = _hall;
    if (h == null || !h.inside) return;
    final name = _s.nameOf(who).split(' ').first;
    try { await _s.server.post('room-ring', {'chat': h.chat, 'seat': h.seat, 'to': who}); } on Failure catch (e) {
      _say(switch (e.code) { 'busy' => '$name is on another call.', 'room_full' => _RoomCalls._whyNot['room_full']!, 'offline' => 'No internet connection.', _ => '$name was called many times. Try again later.' });
    }
  }
}
