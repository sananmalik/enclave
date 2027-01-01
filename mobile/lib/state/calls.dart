// Awaz ki call: do logon ki (calls_two.dart) aur group ki (calls_room.dart). Tarteeb aur waqt bilkul web jaise (state/call.ts, state/room.ts): dono apps aik doosre se baat karti hain.
// Awaz seedhi aik phone se doosre tak jati hai, hamare server se nahi guzarti. Raste ki baat message ki tarah dost ki chaabi se lock hoti hai, is liye beech mein koi nahi baith sakta.
import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../crypto/crypt.dart' as crypt;
import '../crypto/crypt.dart' show Json, Recipient;
import '../native/wire.dart';
import '../net/failure.dart';
import 'lock.dart';
import 'store.dart';

part 'calls_room.dart';
part 'calls_two.dart';

/// calling: ghanti bhej rahe hain. ringing: wahan baj rahi hai. joining: utha li, jur rahe hain. again: rasta toota, dobara.
enum Stage { calling, ringing, incoming, joining, on, again, over }
/// Awaz kahan kat rahi hai: mere internet se, dost ke, ya pata nahi.
enum Weak { no, me, them, line }
/// ringing: ghanti ja rahi hai. apart: us se rasta nahi bana.
enum MateStage { ringing, joining, on, again, apart }
typedef Mate = ({String who, MateStage stage, bool hushed, bool rough});

/// Jo screen dikhati hai.
class Call {
  Call({required this.id, required this.chat, required this.who, required this.out, required this.stage, this.folk});
  final String id, chat;
  String who;      // dost; group mein jis ne shuru ki
  final bool out;
  Stage stage;
  var since = 0;        // kab jure. 0: abhi nahi
  var muted = false;
  var hushed = false;   // doosre ne apna mic band kiya hua hai
  var small = false;    // patti: sath sath chat
  var note = '', tip = '';
  var laughed = 0;      // kisi ne hansi bheji, kab
  var broke = false;    // jur na saki ya toot gayi: report ka mauqa
  var again = false;    // khatam, magar dobara call ya message ka mauqa
  var weak = Weak.no;
  List<Mate>? folk;     // group ki call: baqi log. null: do logon ki
  bool get isGroup => folk != null;
  bool get over => stage == Stage.over;
  bool get coming => stage == Stage.incoming;
}

/// Kisi group ki chalti call, jaisi server ne batayi. Chat aur Calls ka safha isi se "Join" dikhate hain.
class Room {
  Room(this.chat, this.id, this.v, this.by, this.folk, this.ring) : got = _now();
  final String chat, id, by;
  final int v, got;
  final List<({String u, String seat, int n})> folk;
  final List<({String u, int left})> ring;
  static Room? read(Object? r) {
    if (r is! Json || r['chat'] is! String || r['id'] is! String) return null;
    List<Json> of(String k) => (r[k] as List? ?? const []).whereType<Json>().toList();
    return Room(r['chat'] as String, r['id'] as String, _int(r['v']), '${r['by']}', [for (final f in of('folk')) (u: '${f['u']}', seat: '${f['seat']}', n: _int(f['n']))], [for (final x in of('ring')) (u: '${x['u']}', left: _int(x['left']))]);
  }
}

int _now() => DateTime.now().millisecondsSinceEpoch;
int _int(Object? v) => v is num && v.isFinite ? v.toInt() : 0;
double _amount(Object? v) => v is num ? (v.isFinite ? v.toDouble() : 0) : v is String ? double.tryParse(v) ?? 0 : 0;

const roomMost = 8;
const _beatEvery = 20000;
const _joinTime = 30000;  // itni der mein na jure to nahi jurega
const _lostTime = 45000;  // toota hua rasta itni der dhoondte hain
const _freshTime = 44 * 60000; // relay ki ijazat ghante bhar ki hai: us se pehle nayi

// ---------- toota rasta dobara jorna (web: lib/signal.ts) ----------
/// Har koshish pehli se zyada waqt paati hai. Har paanch second baad nayi shuru karte to kamzor internet par koi bhi poori na hoti: jawab aane tak naya offer ja chuka hota.
const _gaps = [5000, 8000, 12000, 15000];
class Effort {
  Effort([this.tried = 0]);
  int tried;      // aakhri koshish kab
  var tries = 0;  // is masle mein us se pehle kitni ho chukin
  bool isDue(int now) => now - tried >= _gaps[min(tries, _gaps.length - 1)] - 500;
  void strive(int now) { tries = now - tried > 30000 ? 0 : tries + 1; tried = now; } // itni der se koshish nahi hui: naya masla
}
/// Nayi ijazat maangein? Dono apps ki ghari zara aage peeche hoti hai: aik nayi le to doosri bhi le. Shuru mein relay mila hi na ho to har koshish par.
bool needsRoad(int at, {required bool got, required bool offered, required int now}) => got ? now - at > _freshTime - 4 * 60000 : offered;
/// Nayi na mile to purani hi chalne dein, aur paanch minute baad phir poochein.
int _askLater() => _now() - _freshTime + 5 * 60000;

typedef _Road = ({List<Json> servers, bool relay});
_Road _road(Object? r) => r is Json ? (servers: (r['servers'] as List? ?? const []).whereType<Json>().toList(), relay: r['relay'] == true) : (servers: const [], relay: false);

// ---------- awaz kitni kat rahi hai (web: lib/signal.ts) ----------
/// Shuru se ab tak ki ginti.
typedef Tally = ({double lost, double got, double gaps, double heard});
const _bad = .08; // is se zyada gire to baat samajh nahi aati
/// out: meri bheji hui awaz ka kitna hissa raste mein gir raha hai. trip: jane aur aane ka waqt, second.
bool isRough(Tally was, Tally now, {double out = 0, double trip = 0}) {
  final lost = now.lost - was.lost, got = now.got - was.got, gaps = now.gaps - was.gaps, heard = now.heard - was.heard;
  return (lost + got >= 20 && lost / (lost + got) > _bad) || (heard > 0 && gaps / heard > _bad) || out > _bad || trip > .9;
}
/// Aik jhatke par shor nahi: do dafa kharab ho to bataate hain, aur theek hone par bhi zara thehr kar hataate hain.
int heat(int n, bool rough) => rough ? min(3, n + 1) : max(0, n - 1);
bool stillRough(bool shown, int n) => shown ? n > 0 : n >= 2;
/// Hamare server tak ka waqt (ms) mera apna internet batata hai. Infinity: jawab hi nahi aaya.
bool isMine(List<double> trips, double best) {
  if (trips.isEmpty) return false;
  if (trips.contains(double.infinity)) return true;
  final mid = ([...trips]..sort())[trips.length ~/ 2];
  return mid > best * 2 + 150 || trips.reduce(max) > best * 2 + 600;
}

/// Aane wali awaz ke packets ruk gaye? Chup hone par bhi aate rehte hain, is liye rukna matlab rasta toota. Phone khud yeh paanch chhe second baad batata hai.
class Flow {
  var _got = 0.0, _at = 0, _nudged = false, _cut = false;
  void see(double got, int now) {
    if (got != _got || got == 0) { _got = got; _at = now; _nudged = false; return; }
    if (!_nudged && now - _at >= 2000) _nudged = _cut = true;
  }
  /// Aik khamoshi par aik hi dafa haan: dost ka mic phone ne rok diya ho to rasta baar baar na badle.
  bool get isCut { final was = _cut; _cut = false; return was; }
}
/// Naap aik raste ka: ab tak ki ginti, aur kitni dafa kharab nikla.
class _Gauge {
  Tally? tally;
  final flow = Flow();
  var checked = 0, hot = 0, rough = false;
  /// false: abhi naap ka waqt nahi, ya pehla naap hai.
  bool take(List<Json> all) {
    Tally now = (lost: 0, got: 0, gaps: 0, heard: 0);
    var out = 0.0, trip = 0.0;
    for (final r in all) {
      if ((r['kind'] ?? 'audio') != 'audio') continue;
      if (r['type'] == 'inbound-rtp') now = (lost: _amount(r['packetsLost']), got: _amount(r['packetsReceived']), gaps: _amount(r['concealedSamples']) - _amount(r['silentConcealedSamples']), heard: _amount(r['totalSamplesReceived']));
      if (r['type'] == 'remote-inbound-rtp') { out = _amount(r['fractionLost']); trip = _amount(r['roundTripTime']); }
    }
    flow.see(now.got, _now());
    final was = tally;
    if (was != null && now.got - was.got < 60 && now.got >= was.got && _now() - checked < 2000) return false; // do second ka hissa
    tally = now;
    checked = _now();
    if (was == null) return false;
    hot = heat(hot, isRough(was, now, out: out, trip: trip));
    rough = stillRough(rough, hot);
    return true;
  }
}
/// Awaz relay se ja rahi hai? null: abhi koi rasta chuna hi nahi gaya.
bool? _relayedIn(List<Json> all) {
  final by = {for (final r in all) r['id']: r};
  final pair = all.where((r) => r['type'] == 'candidate-pair' && r['nominated'].toString() == 'true' && r['state'] == 'succeeded').firstOrNull;
  return pair == null ? null : [pair['localCandidateId'], pair['remoteCandidateId']].any((id) => by[id]?['candidateType'] == 'relay');
}

class Calls extends ChangeNotifier {
  Calls(this._s, {Sound? sound}) : _given = sound;
  final Store _s;
  final Sound? _given;
  late final Sound sound = (_given ?? PhoneSound())..onEnd = hangUp..onMoved = _moved;
  Call? now;
  final rooms = <String, Room>{};
  /// Chhoti baat jo screen aik dafa dikhaye.
  void Function(String text)? tell;
  /// Call shuru hui: bharti hui awaz aur bajta hua paigham rukein.
  final began = ValueNotifier(0);
  _Two? _two;
  _Hall? _hall;
  Json? _crossing; // dono ne aik sath call ki
  Timer? _clearing;
  bool get busy => _two != null || _hall != null;
  bool get talking => now != null && !now!.over;

  // ---------- pasand ----------
  var hideAddress = false; // sirf is phone ki
  Future<void> load() async => hideAddress = await _s.vault.read('hide-address') == 'yes';
  Future<void> setHide(bool on) async { hideAddress = on; notifyListeners(); await _s.vault.write('hide-address', on ? 'yes' : null); }

  /// App par taala ho to notification mein naam nahi.
  String? _knock(String name) => AppLock.it.on ? null : name;
  void _say(String text) => tell?.call(text);
  void _show([void Function(Call c)? change]) { final c = now; if (c != null) change?.call(c); notifyListeners(); }
  void _set(Call? c) { _clearing?.cancel(); now = c; notifyListeners(); }
  void _clearAfter(int ms) { final c = now; _clearing?.cancel(); _clearing = Timer(Duration(milliseconds: ms), () { if (identical(now, c)) _set(null); }); }
  void _start(Call c) { _set(c); _ears(); }
  /// Awaz ka samaan wapas, aur store ko khabar ke ab connection ki khaas zaroorat nahi.
  void _rest() { _ears(); unawaited(sound.shut().then((_) {}, onError: (_) {})); _s.callOver(); }
  Future<bool> _openMic(String title) async {
    began.value++;
    await _s.player.stop();
    try {
      if (await sound.open(title)) return true;
      _say('Enclave may not use the microphone. Allow it in your phone’s settings.');
    } catch (_) { _say('The microphone could not be started. Another app may be using it.'); }
    return false;
  }

  // ---------- screen ke button ----------
  /// Dost ko call, ya group ki call mein shamil.
  void start(Chat c) => c.isGroup ? _startRoom(c) : unawaited(_startTwo(c));
  bool can(Chat c) {
    if (c.isGroup) return c.members.length > 1 && (rooms.containsKey(c.id) || !c.announce || _s.runs(c));
    final p = _s.personOf(c);
    return !_s.isOwn(c) && p != null && p.friend && !p.keyChanged;
  }
  Future<void> answer() async => _hall != null ? _enter() : _answerTwo();
  void hangUp() { if (_hall != null) { _hangRoom(); } else { _hangTwo(); } }
  void toggleMute() {
    final c = now;
    if (c == null || !busy) return;
    c.muted = !c.muted;
    sound.mute(c.muted);
    for (final w in _wires) { w.say({'mute': c.muted}); }
    notifyListeners();
  }
  void shrink(bool small) { final c = now; if (c == null || c.over || c.small == small) return; _show((c) => c.small = small); }
  /// Ghanti chup, magar call baqi.
  void silence() { if (now?.coming ?? false) sound.play(null); shrink(true); }
  /// Back, ya neeche wala teer: ghanti chup, baat patti mein, khatam shuda band.
  void putDown() { final c = now; if (c == null) return; if (c.coming) { silence(); } else if (c.over) { leave(); } else { shrink(true); } }
  /// Khatam hui call ka safha foran band.
  void leave() { if (now?.over ?? false) _set(null); }
  /// Awaz ka paigham bhar rahe hain: screen khud band na ho.
  void hold(bool on) { if (!(now?.over ?? false)) return; if (on) { _clearing?.cancel(); } else { _clearAfter(15000); } }

  /// Hansi: seedhi doosri apps ko, server ke baghair. Screen ise [laughs] se dekhti hai.
  final laughs = ValueNotifier<({String who, int at})>((who: '', at: 0));
  var _laughedAt = 0;
  void laugh() {
    if (_hall != null ? !_hall!.inside : now?.stage != Stage.on) return;
    if (_now() - _laughedAt < 700) return;
    _laughedAt = _now();
    laughs.value = (who: _s.username, at: _laughedAt);
    for (final w in _wires) { w.say({'laugh': true}); }
  }

  // ---------- kaun kitna ooncha bol raha hai ----------
  Iterable<Wire> get _wires => [?_two?.wire, ...?_hall?.peers.values.map((p) => p.wire)];
  final _loud = <String, double>{};
  /// 0 se 1. Sirf tab naapte hain jab screen saamne ho (watch).
  double loud(String who) => _loud[who] ?? 0;
  var _watching = 0, _measuring = false;
  Timer? _ear;
  void watch(bool on) { _watching += on ? 1 : -1; _ears(); }
  void _ears() {
    if (_watching <= 0 || !busy) { _ear?.cancel(); _ear = null; _loud.clear(); return; }
    _ear ??= Timer.periodic(const Duration(milliseconds: 130), (_) => unawaited(_measure()));
  }
  Future<void> _measure() async {
    if (_measuring || _s.inBack) return;
    _measuring = true;
    try {
      final all = {if (_two case final t? when t.wire != null) t.who: (t.wire!, now?.hushed ?? false), for (final p in _hall?.peers.values ?? const <_Peer>[]) p.who: (p.wire, p.hushed)};
      _loud.removeWhere((who, _) => who != _s.username && !all.containsKey(who));
      double? mine;
      await Future.wait([for (final e in all.entries) if (e.value.$1.link == Link.connected) () async {
        for (final r in await e.value.$1.stats()) {
          if (r['type'] == 'inbound-rtp' && (r['kind'] ?? 'audio') == 'audio') _loud[e.key] = e.value.$2 ? 0 : _level(r['audioLevel']);
          if (r['type'] == 'media-source' && r['kind'] == 'audio') mine = _level(r['audioLevel']);
        }
      }()]);
      _loud[_s.username] = (now?.muted ?? true) ? 0 : mine ?? 0;
    } catch (_) { /* rasta isi waqt band hua */ } finally { _measuring = false; }
  }
  static double _level(Object? v) => min(1, _amount(v) * 2.4);

  // ---------- server ki khabrein ----------
  /// List ke aane ka intezar nahi karti: kamzor internet par list kayi second leti hai, aur itni der mein ghanti ya jawab be-maani ho jata hai.
  bool urgent(Json e) => switch (e['type']) { 'call' => e['what'] == 'ring' ? _s.people.containsKey(e['from']) : _two != null, 'room-signal' => _hall != null, 'room' => _s.chats.containsKey(e['chat']), _ => false };
  void came(Json e) {
    switch (e['type']) {
      case 'call': _callCame(e);
      case 'room': _roomCame(e);
      case 'rooms': _roomsCame([for (final r in e['list'] as List? ?? const []) ?Room.read(r)]);
      case 'room-signal': _signalCame(e);
    }
  }
  /// Internet badla ya wapas aaya. Purana connection mar chuka hai, magar phone ko yeh aadhe minute baad pata chalta: itni der mein call toot jati.
  void _moved() {
    _s.netMoved();
    _movedTwo();
    _movedRoom();
  }
  /// Log out: chup chaap, chat mein kuch likhe baghair.
  void drop() { _dropRoom(); _dropTwo(); rooms.clear(); _dismissed.clear(); _set(null); }
  @override
  void dispose() { _clearing?.cancel(); _ear?.cancel(); super.dispose(); }

  /// Aik ke baad aik, taake pate offer se pehle na pohanchein. Internet na ho to wohi baat dobara: server double nahi karta.
  Future<void> _post(String path, Json Function() body, bool Function() ok) async {
    if (!ok()) return;
    final said = body();
    while (ok()) {
      try { await _s.server.post(path, said); return; } on Failure catch (e) {
        if (!e.offline) return;
        await Future<void>.delayed(const Duration(milliseconds: 700));
      }
    }
  }
  Json _seal(String chat, String who, Json content, {String? cid}) => crypt.seal(content, from: _s.username, chat: chat, cid: cid ?? crypt.randomId(), to: [Recipient(who, _s.people[who]!.shared)]);

  final _dismissed = <String>{}; // yeh ghanti chup kara di
}
