part of 'calls.dart';
// Do logon ki call.
// Tarteeb: ghanti (sirf "main bula raha hoon", koi pata nahi) > jawab > jawab dene wala offer bhejta hai > doosra answer > jur gaye.
// Uthane se pehle kisi ka internet ka pata doosre ko nahi jata. Rasta toote to hamesha jawab dene wala hi naya offer bhejta hai: dono aik sath nahi takrate.

class _Two {
  _Two(this.id, this.chat, this.who, {required this.out}) : rang = !out;
  final String id, chat, who, seat = crypt.randomId();
  final bool out;
  bool rang;            // server ne ghanti qubool kar li
  var mic = false;
  Wire? wire;
  var last = 0;         // server ka aakhri suna hua number
  var turn = 0;         // kaun sa offer: purane ka jawab naye par na lage
  Future<void> jobs = Future.value(), posts = Future.value();
  final found = <Json>[], early = <Json>[];
  Timer? finding, timer;
  var beat = _now(), troubled = 0, roadAt = 0, began = _now();
  final effort = Effort();
  var relay = false;    // relay ki ijazat mili hai
  bool? relayed;        // server isay sirf ginta hai
  final gauge = _Gauge();
  var best = double.infinity, asking = false, mine = false;
  var theirs = 0;       // dost ki app ne kab bataya ke us ka internet kamzor hai. 0: theek
}

extension _TwoCalls on Calls {
  _Two _openTwo(String id, String chat, String who, {required bool out}) {
    final w = _two = _Two(id, chat, who, out: out);
    _start(Call(id: id, chat: chat, who: who, out: out, stage: out ? Stage.calling : Stage.incoming));
    w.timer = Timer.periodic(const Duration(seconds: 1), (_) => _watchTwo(w));
    return w;
  }

  // ---------- ghanti ----------
  Future<void> _startTwo(Chat c) async {
    final already = now;
    if (already != null && !already.over) { if (already.chat == c.id) { shrink(false); } else { _say('You are already on a call.'); } return; }
    if (!can(c)) return;
    final who = _s.peerOf(c), w = _openTwo(crypt.randomId(), c.id, who, out: true);
    if (!await _openMic(_s.nameOf(who))) { if (_two == w) _finishTwo(w, 'quiet'); return; }
    if (_two != w) { if (!busy) _rest(); return; }
    w.mic = true;
    try {
      final r = await _s.server.post('call-ring', {'chat': c.id, 'id': w.id, 'seat': w.seat, ..._seal(c.id, who, {'kind': 'ring'}, cid: w.id)});
      w.rang = true;
      if (_two != w) { unawaited(_end(w, 'cancelled')); return; } // ghanti raste mein thi ke band kar di
      if (now?.stage != Stage.calling) return; // jawab is se pehle aa chuka
      _show((c) => c.stage = r['there'] == true ? Stage.ringing : Stage.calling);
      sound.play(Tone.back);
      unawaited(_prepareTwo(w));
    } on Failure catch (e) {
      if (_two != w) return;
      if (e.code == 'calling_you') return unawaited(_meetTwo(w));
      if (e.code == 'busy') return _finishTwo(w, 'busy');
      if (e.code != 'in_call' && !e.offline) _say('$e');
      _finishTwo(w, 'quiet', note: e.code == 'in_call' ? 'You are on a call on another device' : e.offline ? 'No internet connection' : '');
    }
  }
  /// Dono ne aik doosre ko aik sath call ki: us ki call utha lo, ghanti ki zaroorat nahi.
  Future<void> _meetTwo(_Two w) async {
    _s.server.say({'calls': true});
    for (var i = 0; i < 30 && _crossing == null && _two == w; i++) { await Future<void>.delayed(const Duration(milliseconds: 100)); }
    final ring = _crossing;
    _crossing = null;
    if (_two != w) return;
    if (ring == null || ring['from'] != w.who) return _finishTwo(w, 'busy');
    _dropWire(w);
    _openTwo(ring['id'] as String, w.chat, w.who, out: false).mic = true;
    await _answerTwo();
  }

  void _callCame(Json e) {
    if (e['what'] == 'ring') return _rang(e);
    final w = _two;
    if (w == null || w.id != e['id']) return;
    switch (e['what']) {
      case 'taken': if (e['seat'] != w.seat) _finishTwo(w, 'quiet'); return;
      case 'end':
        final why = '${e['why']}';
        return _finishTwo(w, why == 'ended' && now?.since == 0 && now?.stage == Stage.joining ? 'failed' : why);
    }
    final n = _int(e['n']);
    if (n <= w.last) return; // connection dobara bana to server chhoote hue phir bhejta hai
    w.last = n;
    _laterTwo(w, () => _takeTwo(w, e));
  }
  void _laterTwo(_Two w, Future<void> Function() job) => w.jobs = w.jobs.then((_) => _two == w ? job() : null).catchError((Object x) { debugPrint('call: $x'); });

  void _rang(Json e) {
    if (_hall != null || e['id'] is! String || e['from'] is! String) return; // group ki call mein: server ne bulane wale ko "masroof" bata diya
    final from = e['from'] as String, p = _s.people[from];
    if (p == null || !p.friend || p.keyChanged || e['chat'] != Store.directId(_s.username, from) || e['cid'] != e['id']) return;
    if (crypt.unseal(e, from: from, chat: e['chat'] as String, shared: p.shared)?['kind'] != 'ring') return; // server ki banayi hui, dost ki nahi
    if (now?.id == e['id']) return;
    final busy = _two;
    if (busy != null) { if (busy.out && !busy.rang && busy.who == from) _crossing = e; return; }
    final w = _openTwo(e['id'] as String, e['chat'] as String, from, out: false);
    w.began = _now() - 45000 + _int(e['left']);
    unawaited(_prepareTwo(w));
    sound.play(Tone.ring, who: _knock(_s.nameOf(from)), id: w.id);
    _s.notices.picked();
  }

  Future<void> _answerTwo() async {
    final w = _two;
    if (w == null || w.out || now?.stage != Stage.incoming) return;
    sound.play(null);
    _show((c) => c.stage = Stage.joining);
    if (_isReady(w) && _s.server.isLive && !w.mic && await sound.allowed()) {
      if (_two != w || now?.stage != Stage.joining) return;
      return _answerFast(w);
    }
    if (_two != w || now?.stage != Stage.joining) return;
    if (!w.mic) {
      if (!await _openMic(_s.nameOf(w.who))) { if (_two == w) _hangTwo(); return; }
      if (_two != w) { if (!busy) _rest(); return; }
      w.mic = true;
    }
    try {
      final r = await _s.server.post('call-answer', {'id': w.id, 'seat': w.seat}), road = _road(r['road']);
      if (_two != w) return;
      w.began = _now();
      if (_isReady(w, road) || _build(w, road)) await _offerTwo(w);
    } catch (e) {
      if (_two == w) _finishTwo(w, 'quiet', note: e is Failure && e.offline ? 'No internet connection' : 'This call is over');
    }
  }

  /// Rasta tayar hai: mic, jawab aur offer aik sath. Aik ke baad aik karte to har qadam server ka poora chakkar leta.
  Future<void> _answerFast(_Two w) async {
    w..mic = true..began = _now();
    try {
      final said = _s.server.post('call-answer', {'id': w.id, 'seat': w.seat}); // pehle yeh nikalta hai, offer is ke peeche
      await Future.wait([said, _offerTwo(w).whenComplete(() => _micLate(w))]);
    } catch (e) {
      if (_two == w) _finishTwo(w, 'quiet', note: e is Failure && e.offline ? 'No internet connection' : 'This call is over');
    }
  }

  /// Phone ko "call" par lana usay aadha second rok deta hai. Offer pehle nikal jaye, warna woh bhi itni der ruki rehti hai.
  void _micLate(_Two w) => Timer(const Duration(milliseconds: 10), () {
    if (_two != w) return;
    unawaited(_openMic(_s.nameOf(w.who)).then((ok) { if (_two != w) { if (!busy) _rest(); } else if (!ok) { _hangTwo(); } }));
  });

  // ---------- rasta ----------
  bool get _isRinging => const {Stage.calling, Stage.ringing, Stage.incoming}.contains(now?.stage);
  /// Ghanti ke dauran apna rasta tayar: relay se ijazat aur apne pate. Dost ko in mein se kuch nahi jata jab tak call uthayi na jaye.
  Future<void> _prepareTwo(_Two w) async {
    final _Road road;
    try { road = _road((await _s.server.post('call-road', {'id': w.id, 'seat': w.seat}))['road']); } catch (_) { return; } // purana server mana karta hai: tab sab kuch uthane ke baad
    if (_two != w || w.wire != null || !_isRinging) return;
    if (road.relay || !(hideAddress || _s.hasRelay)) _build(w, road);
  }
  /// Ghanti wala rasta ab bhi kaam ka hai? road: jawab ke sath aayi ijazat.
  bool _isReady(_Two w, [_Road? road]) => w.wire != null && (w.relay || !(road?.relay ?? _s.hasRelay));
  void _scrap(_Two w) {
    final wire = w.wire;
    w.wire = null;
    w.found.clear();
    if (wire != null) { wire.deaf(); unawaited(wire.close()); }
  }
  bool _build(_Two w, _Road road) {
    if (hideAddress && !road.relay) { // chhupana maanga hai: chup chaap seedha nahi jorte
      unawaited(_end(w, 'failed'));
      _finishTwo(w, 'failed', note: 'The relay is off right now, and you hide your internet address in calls');
      return false;
    }
    _scrap(w);
    final wire = w.wire = sound.wire(road.servers, relay: hideAddress && road.relay);
    w..roadAt = _now()..relay = road.relay;
    wire.onOpen = () { if (now?.muted ?? false) wire.say({'mute': true}); };
    wire.onSay = (m) {
      if (_two != w) return;
      if (m['bye'] == true) { unawaited(_end(w, 'ended')); _finishTwo(w, 'ended'); } // us ki apni khabar server tak na pohanchi ho to agli call "masroof" na mile
      else if (m['mute'] is bool) { _show((c) => c.hushed = m['mute'] as bool); }
      else if (m['weak'] is bool) { w.theirs = m['weak'] == true ? _now() : 0; _blame(w); }
      else if (m['laugh'] == true && _now() - _laughedAt > 700) { _laughedAt = _now(); laughs.value = (who: w.who, at: _laughedAt); }
    };
    wire.onIce = (ice) {
      w.found.add(ice);
      w.finding ??= Timer(const Duration(milliseconds: 60), () { w.finding = null; final some = [...w.found]; w.found.clear(); _postTwo(w, {'ice': some}); }); // chand aik sath: har pate par alag request nahi
    };
    wire.onLink = (link) { if (_two == w && w.wire == wire) _turnedTwo(w, link); };
    return true;
  }
  void _turnedTwo(_Two w, Link link) {
    if (link == Link.connected) {
      w.troubled = 0;
      w.gauge.tally = null;
      final first = now?.since == 0;
      _show((c) { c.stage = Stage.on; if (first) { c.since = _now(); c.tip = ''; } });
      if (first) { sound..play(Tone.on)..close(true); w.wire!.thin(40000).ignore(); }
      unawaited(_relayTwo(w));
    } else if (link == Link.failed || link == Link.broken) {
      if (w.troubled == 0) w.troubled = _now();
      _mendTwo(w);
    }
  }
  Future<void> _relayTwo(_Two w) async { try { w.relayed = _relayedIn(await w.wire!.stats()) ?? w.relayed; } catch (_) { /* rasta band */ } }

  /// Mera naya offer ban chuka ho to purane ki baat chhor do.
  void _postTwo(_Two w, Json word) {
    final turn = w.turn;
    w.posts = w.posts.then((_) => _post('call-signal', () => {'id': w.id, 'seat': w.seat, ..._seal(w.chat, w.who, {'kind': 'signal', 'call': w.id, ...word})}, () => _two == w && w.turn == turn && _s.people[w.who] != null)).catchError((Object x) { debugPrint('call: $x'); });
  }
  Future<void> _offerTwo(_Two w) async {
    w.effort.tried = _now();
    final wire = w.wire!, sdp = await wire.offer(again: w.turn > 0), ice = await _handful(w);
    if (_two == w && w.wire == wire) _postTwo(w, {'sdp': {'type': 'offer', 'sdp': sdp}, 'turn': ++w.turn, 'ice': ice});
  }
  /// Jo pate pehle se tayar hain woh offer ya jawab ke sath hi jayein: alag jate to server ka aik chakkar aur lagta.
  Future<List<Json>> _handful(_Two w) async {
    await Future<void>.delayed(const Duration(milliseconds: 30));
    w.finding?.cancel(); w.finding = null;
    final some = [...w.found];
    w.found.clear();
    return some;
  }
  Future<void> _takeTwo(_Two w, Json e) async {
    if (e['what'] == 'answer') {
      sound.play(null);
      _show((c) => c.stage = Stage.joining);
      w.began = _now();
      final road = _road(e['road']);
      if (!_isReady(w, road)) _build(w, road);
      return;
    }
    final p = _s.people[w.who], wire = w.wire, c = p == null ? null : crypt.unseal(e, from: w.who, chat: w.chat, shared: p.shared);
    if (wire == null || c?['kind'] != 'signal' || c!['call'] != w.id) return;
    final sdp = c['sdp'];
    if (sdp is Json && sdp['sdp'] is String) {
      if (sdp['type'] == 'offer' && w.out) {
        await _freshenTwo(w);
        final back = await wire.answer(sdp['sdp'] as String), ice = await _handful(w);
        _postTwo(w, {'sdp': {'type': 'answer', 'sdp': back}, 'turn': c['turn'], 'ice': ice});
      } else if (sdp['type'] == 'answer' && !w.out && c['turn'] == w.turn && wire.asked) { await wire.accept(sdp['sdp'] as String); }
    }
    if (c['ice'] is List) w.early.addAll((c['ice'] as List).whereType<Json>());
    if (wire.knows) await _reachAll(wire, w.early);
    if (c['again'] == true && !w.out && w.effort.isDue(_now())) { w.effort.strive(_now()); await _restartTwo(w); }
  }
  Future<void> _reachAll(Wire wire, List<Json> early) async { final some = [...early]; early.clear(); for (final ice in some) { try { await wire.reach(ice); } catch (_) { /* purane raste ka pata: ab kisi kaam ka nahi */ } } }
  /// Relay ki ijazat purani ho rahi ho, ya shuru mein mili hi na ho, to nayi.
  Future<void> _freshenTwo(_Two w) async {
    if (!needsRoad(w.roadAt, got: w.relay, offered: _s.hasRelay, now: _now())) return;
    try {
      final road = _road((await _s.server.post('call-road', {'id': w.id, 'seat': w.seat}))['road']);
      if (_two != w) return;
      if (!road.relay) { if (w.relay) w.roadAt = _askLater(); return; }
      w..roadAt = _now()..relay = true;
      await w.wire?.road(road.servers, relay: hideAddress);
    } catch (_) { /* agli dafa */ }
  }
  Future<void> _restartTwo(_Two w) async { await _freshenTwo(w); if (_two == w && w.wire != null) await _offerTwo(w); }
  /// Rasta toota: naya dhoondo. Call band nahi hoti.
  void _mendTwo(_Two w) {
    if (!w.effort.isDue(_now())) return;
    w.effort.strive(_now());
    if (w.out) { _postTwo(w, {'again': true}); } else { _laterTwo(w, () => _restartTwo(w)); }
  }
  /// Har second: khamosh ghanti, na jurne wali call, toota rasta, aur server ko "main hoon".
  void _watchTwo(_Two w) {
    final call = now, t = _now();
    if (_two != w || call == null) return;
    if (call.stage == Stage.incoming || call.stage == Stage.ringing || call.stage == Stage.calling) {
      if (t - w.began > 50000) { if (w.out && w.rang) unawaited(_end(w, 'cancelled')); _finishTwo(w, 'missed'); } // server ki khabar raste mein kho gayi
      return;
    }
    if (call.since == 0) {
      if (t - w.began > _joinTime) { unawaited(_end(w, 'failed')); return _finishTwo(w, 'failed'); }
      if (w.wire?.link != Link.connected && t - w.began > (w.relay || !_s.hasRelay ? 9000 : 4000)) _mendTwo(w); // relay abhi mila hi nahi: intezar ka faida nahi
    } else if (w.troubled > 0) {
      if (t - w.troubled > _lostTime) { unawaited(_end(w, 'ended')); return _finishTwo(w, 'lost'); }
      if (t - w.troubled > 1800) { if (call.stage != Stage.again) _show((c) => c.stage = Stage.again); _mendTwo(w); }
    } else if ((w.relayed ?? false) && !w.out && t - w.roadAt > _freshTime) { _mendTwo(w); }
    if (call.since > 0) unawaited(_checkTwo(w));
    if (t - w.beat > _beatEvery) { w.beat = t; unawaited(_relayTwo(w)); unawaited(_askTwo(w)); }
  }

  // ---------- awaz kat rahi hai? ----------
  /// Server ko "main hoon", aur sath hi apne internet ka naap. Server dobara chala ho to woh is call ko nahi janta. Awaz phir bhi chal rahi hai: na katein.
  Future<double> _askTwo(_Two w) async {
    final clock = Stopwatch()..start();
    final back = await _s.server.post('call-beat', {'id': w.id, 'seat': w.seat, 'relayed': ?w.relayed}).then((_) => true, onError: (Object e) => e is Failure && !e.offline).timeout(const Duration(seconds: 3), onTimeout: () => false);
    final ms = back ? clock.elapsedMicroseconds / 1000 : double.infinity;
    w.best = min(w.best, ms);
    return ms;
  }
  Future<void> _checkTwo(_Two w) async {
    final lost = w.troubled > 0; // rasta hi toota hua hai
    if (!lost) {
      final fresh = w.gauge.tally == null;
      try { final all = await w.wire!.stats(); if (_two != w) return; final news = w.gauge.take(all); if (w.gauge.flow.isCut) _mendTwo(w); if (!news && !fresh) return; } catch (_) { return; }
      if (fresh) { if (w.best == double.infinity) unawaited(_askTwo(w)); return; } // pehla naap: baat theek chal rahi hai
    }
    if (w.gauge.rough || lost) { unawaited(_whose(w)); } else if (w.mine) { w.mine = false; w.wire?.say({'weak': false}); }
    _blame(w);
  }
  /// Dono apne apne internet se poochte hain aur aik doosre ko batate hain: warna sirf awaz se pata nahi chalta ke kis taraf ka masla hai.
  Future<void> _whose(_Two w) async {
    if (w.asking) return;
    w.asking = true;
    final best = min(w.best, 1000.0), trips = <double>[];
    for (var i = 0; i < 3 && _two == w; i++) { trips.add(await _askTwo(w)); }
    if (_two != w) return;
    w.mine = isMine(trips, best);
    w.wire?.say({'weak': w.mine});
    _blame(w);
    Timer(const Duration(seconds: 5), () => w.asking = false);
  }
  void _blame(_Two w) {
    final weak = w.mine ? Weak.me : w.theirs > 0 && _now() - w.theirs < 20000 ? Weak.them : w.gauge.rough && w.troubled == 0 ? Weak.line : Weak.no;
    if (now?.weak != weak) _show((c) => c.weak = weak);
  }

  // ---------- khatam ----------
  Future<void> _end(_Two w, String why) async {
    for (var i = 0; i < 2; i++) {
      try { await _s.server.post('call-end', {'id': w.id, 'seat': w.seat, 'why': why, 'relayed': ?w.relayed}); return; } catch (_) { await Future<void>.delayed(const Duration(milliseconds: 1500)); }
    }
  }
  void _hangTwo() {
    final w = _two, call = now;
    if (w == null || call == null) return;
    final why = call.stage == Stage.incoming ? 'declined' : w.out && (call.stage == Stage.calling || call.stage == Stage.ringing) ? 'cancelled' : 'ended';
    w.wire?.say({'bye': true});
    if (w.rang) unawaited(_end(w, why));
    _finishTwo(w, why == 'ended' ? 'ended' : 'quiet', mine: true, log: why == 'cancelled' && w.rang ? 'missed' : null);
  }
  /// Rasta zara der se band, taake "khuda hafiz" nikal jaye.
  void _dropWire(_Two w) {
    if (_two == w) _two = null;
    w.timer?.cancel(); w.finding?.cancel();
    final wire = w.wire;
    if (wire != null) { wire.deaf(); Timer(const Duration(milliseconds: 400), () => unawaited(wire.close())); }
  }
  /// how: quiet = koi wajah batane ki zaroorat nahi. mine: maine band ki. log: chat mein kya likhna hai.
  void _finishTwo(_Two w, String how, {String note = '', bool mine = false, String? log}) {
    final call = now;
    if (_two != w || call == null) return;
    final seconds = call.since > 0 ? max(1, ((_now() - call.since) / 1000).round()) : 0;
    _dropWire(w);
    sound.play(call.since > 0 || (w.out && w.rang && !mine) ? Tone.off : null);
    _rest();
    final wrote = log ?? (seconds > 0 ? 'ended' : switch (how) { 'missed' || 'busy' => 'missed', 'declined' => 'declined', 'failed' || 'ended' || 'lost' => 'failed', _ => null });
    if (w.out && wrote != null) _s.sendCall(w.chat, wrote, seconds);
    // Uthane se pehle hi khatam ho gayi ya mana kar di: screen foran jaye.
    final text = note.isNotEmpty ? note : call.stage == Stage.incoming || (mine && seconds == 0) || how == 'cancelled' || how == 'quiet' ? '' : _notes[how] ?? '';
    if (text.isEmpty) return _set(null);
    final stuck = how == 'failed' && note.isEmpty, again = w.out && note.isEmpty && const {'missed', 'busy', 'declined', 'failed', 'lost'}.contains(how);
    _show((c) => c..stage = Stage.over..again = again..broke = note.isEmpty && (how == 'failed' || how == 'lost')..note = text..weak = Weak.no
      ..tip = !stuck || _s.hasRelay ? '' : 'These two networks did not allow a direct call. Try another Wi-Fi or mobile data.');
    _clearAfter(again ? 15000 : stuck ? 6000 : note.isNotEmpty ? 3200 : 1500);
  }
  void _dropTwo() {
    final w = _two;
    if (w == null) return;
    w.wire?.say({'bye': true});
    if (w.rang) unawaited(_end(w, w.out && now?.since == 0 ? 'cancelled' : 'ended'));
    _dropWire(w);
    sound.play(null);
    _rest();
  }
  void _movedTwo() {
    final w = _two;
    if (w == null) return;
    if (_isRinging && w.wire != null) { _scrap(w); unawaited(_prepareTwo(w)); return; } // tayar rasta purane network ka hai
    if ((now?.since ?? 0) == 0) return;
    Timer(const Duration(milliseconds: 400), () {
      if (_two != w) return;
      w.effort.tried = 0;
      if (w.troubled == 0) w.troubled = _now();
      _mendTwo(w);
      Timer(const Duration(milliseconds: 1500), () { if (_two == w && w.wire?.link == Link.connected) { w.troubled = 0; if (now?.stage == Stage.again) _show((c) => c.stage = Stage.on); } }); // rasta jura raha: "Reconnecting" ki zaroorat nahi
    });
  }
}
const _notes = {'ended': 'Call ended', 'declined': 'Declined', 'missed': 'No answer', 'busy': 'On another call', 'failed': 'Could not connect', 'lost': 'The connection was lost'};
