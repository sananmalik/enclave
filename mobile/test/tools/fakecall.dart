// Nakli mic aur nakli rasta: do Store aik hi test mein asal server ke zariye call karte hain, sirf awaz asli nahi.
import 'dart:async';

import 'package:enclave/crypto/crypt.dart' show Json;
import 'package:enclave/native/wire.dart';

var _n = 0;
class FakeWire extends Wire {
  FakeWire(this.owner, this.servers, this.relay) { all[id] = this; }
  static final all = <String, FakeWire>{};
  final String id = 'w${++_n}';
  final FakeSound owner;
  List<Json> servers;
  bool relay;
  FakeWire? other;
  var offers = 0, thinTo = 0, closed = false;
  final reached = <Json>[];
  var loss = 0.0, at = 0.0;

  @override
  Future<String> offer({bool again = false}) async { offers++; asked = true; _ice(); return 'offer $id'; }
  @override
  Future<String> answer(String offer) async { other = all[offer.split(' ')[1]]; knows = true; _ice(); return 'answer $id'; }
  @override
  Future<void> accept(String answer) async {
    other = all[answer.split(' ')[1]];
    asked = false; knows = true;
    if (owner.blocked || (other!.owner.blocked)) return;
    Timer(const Duration(milliseconds: 30), () { if (closed || other!.closed) return; _turn(Link.connected); other!._turn(Link.connected); onOpen?.call(); other!.onOpen?.call(); });
  }
  void _ice() => Timer(const Duration(milliseconds: 5), () => onIce?.call({'candidate': 'candidate:$id', 'sdpMid': '0', 'sdpMLineIndex': 0}));
  void _turn(Link to) { link = to; onLink?.call(to); }
  /// Rasta toota, dono taraf.
  void cut([Link to = Link.failed]) { final o = other; _turn(to); o?._turn(to); }
  @override
  Future<void> reach(Json ice) async => reached.add(ice);
  @override
  Future<void> road(List<Json> to, {required bool relay}) async { servers = to; this.relay = relay; }
  @override
  Future<void> thin(int most) async => thinTo = most;
  @override
  Future<List<Json>> stats() async {
    at += 100;
    return [{'id': 'i', 'type': 'inbound-rtp', 'kind': 'audio', 'packetsReceived': at * (1 - loss), 'packetsLost': at * loss, 'audioLevel': other?.owner.voice ?? 0}, {'id': 'm', 'type': 'media-source', 'kind': 'audio', 'audioLevel': owner.voice}];
  }
  @override
  void say(Json what) { final o = other; if (link == Link.connected && o != null && !o.closed) scheduleMicrotask(() => o.onSay?.call(what)); }
  @override
  Future<void> close() async { closed = true; link = Link.closed; all.remove(id); }
}

class FakeSound extends Sound {
  var may = true, opened = false, muted = false, blocked = false, ear = false, voice = 0.0;
  var asked = 0; // mic khulte waqt kitne offer ja chuke the
  final played = <Tone?>[], wires = <FakeWire>[], picked = <String>[];
  Tone? get last => played.lastOrNull;
  @override
  Future<bool> open(String title) async { if (may) opened = true; asked = wires.lastOrNull?.offers ?? 0; return may; }
  @override
  Future<bool> allowed() async => may;
  @override
  Wire wire(List<Json> servers, {required bool relay}) { final w = FakeWire(this, servers, relay); wires.add(w); return w; }
  @override
  void mute(bool on) => muted = on;
  @override
  void play(Tone? tone, {String? who, String? id, bool group = false}) => played.add(tone);
  @override
  Future<void> pick(String id) async { picked.add(id); outlets.value = (all: outlets.value.all, now: id); }
  @override
  void close(bool on) => ear = on;
  @override
  void behind() {}
  @override
  Future<void> shut() async { opened = false; ear = false; }
}
