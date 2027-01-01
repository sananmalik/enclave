// Call ka woh hisse jo phone ka hai: do apps ke darmiyan awaz ka seedha rasta (WebRTC), mic, ghanti, aur awaz kis se nikle (kaan, speaker, Bluetooth).
// state/calls.dart sirf in do cheezon ko janta hai: Wire (aik rasta) aur Sound (phone). Tests mein dono nakli hain.
import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart' as rtc;

import '../crypto/crypt.dart' show Json;
import 'phone.dart';

enum Link { fresh, connected, broken, failed, closed }
enum Tone { ring, back, on, off }
/// Awaz kahan se nikle. kind: ear, speaker, wired, bluetooth.
typedef Outlet = ({String id, String kind, String name});

/// Aik shakhs tak awaz ka rasta.
abstract class Wire {
  void Function(Json ice)? onIce;
  void Function(Link link)? onLink;
  void Function(Json said)? onSay; // seedhi doosri app se, server ke baghair
  void Function()? onOpen;
  Link link = Link.fresh;
  bool asked = false; // mera offer gaya, jawab nahi aaya
  bool knows = false; // doosri taraf ka SDP lag chuka: ab us ke pate lag sakte hain
  Future<String> offer({bool again = false});
  Future<String> answer(String offer);
  Future<void> accept(String answer);
  Future<void> reach(Json ice);
  Future<void> road(List<Json> servers, {required bool relay});
  Future<void> thin(int most);
  Future<List<Json>> stats();
  void say(Json what);
  Future<void> close();
  /// Khatam hone wala hai: ab koi khabar nahi.
  void deaf() { onIce = null; onLink = null; onSay = null; onOpen = null; }
}

/// Phone: mic, ghanti, aur awaz ka rasta. Aik waqt mein aik hi call.
abstract class Sound {
  final outlets = ValueNotifier<({List<Outlet> all, String now})>((all: const [], now: ''));
  void Function()? onEnd;   // notification ka "End"
  void Function()? onMoved; // Wi-Fi se mobile data, ya wapas
  /// Ijazat maangna aur mic kholna. false: ijazat nahi mili.
  Future<bool> open(String title);
  /// Sirf ijazat: pehle se ho to foran jawab, warna phone poochta hai.
  Future<bool> allowed();
  /// Mic abhi na khula ho to us ki jagah khali rehti hai, aur [open] khud bhar deta hai. Aisa rasta sirf offer bhejne wale ka ho sakta hai.
  Wire wire(List<Json> servers, {required bool relay});
  void mute(bool on);
  /// who: app peeche ho to notification par. id: ghanti isi call ki hai, taake band app wali ghanti ke sath do dafa na baje.
  void play(Tone? tone, {String? who, String? id, bool group = false});
  Future<void> pick(String id);
  /// Kaan par ho to screen chehre se band ho jaye.
  void close(bool on);
  Future<void> shut();
  /// App peeche jaye, band na ho.
  void behind();
}

class PhoneSound extends Sound {
  PhoneSound() { _to.setMethodCallHandler(_heard); }
  static const _to = MethodChannel('enclave/call');
  rtc.MediaStream? _mic;
  var _muted = false, _turn = 0; // _turn: band hui call ka mic der se khul kar agli call mein na aa jaye
  final _mute = <_PhoneWire>[]; // jin raston ko abhi mic nahi mila
  void _do(String what, [Map<String, Object?>? how]) => unawaited(_to.invokeMethod<void>(what, how).then((_) {}, onError: (_) {}));

  Future<void> _heard(MethodCall call) async {
    switch (call.method) {
      case 'outlets':
        final m = call.arguments as Map;
        outlets.value = (all: [for (final o in (m['all'] as List).cast<Map>()) (id: o['id'] as String, kind: o['kind'] as String, name: o['name'] as String)], now: m['now'] as String);
      case 'end': onEnd?.call();
      case 'moved': onMoved?.call();
    }
  }

  @override
  Future<bool> allowed() async => await Phone.mic(call: true) != 'no';
  @override
  Future<bool> open(String title) async {
    final turn = ++_turn;
    if (!await allowed()) return false;
    if (turn != _turn) return true; // call khatam ho chuki: bulane wala khud dekh leta hai
    await _to.invokeMethod<void>('begin', {'title': title}); // pehle phone ko "call" par lao: mic isi tarteeb se khulta hai
    if (turn != _turn) return true;
    final old = _mic;
    _mic = null;
    if (old != null) await old.dispose();
    final mic = await rtc.navigator.mediaDevices.getUserMedia({'audio': {'echoCancellation': true, 'noiseSuppression': true, 'autoGainControl': true}, 'video': false});
    if (turn != _turn) { for (final t in mic.getTracks()) { await t.stop(); } await mic.dispose(); return true; }
    _mic = mic;
    mute(_muted);
    final late = [..._mute];
    _mute.clear();
    for (final w in late) { await w.hear(mic); }
    return true;
  }

  @override
  Wire wire(List<Json> servers, {required bool relay}) { final w = _PhoneWire(_mic, servers, relay); if (_mic == null) _mute.add(w); return w; }
  @override
  void mute(bool on) { _muted = on; for (final t in _mic?.getAudioTracks() ?? const <rtc.MediaStreamTrack>[]) { t.enabled = !on; } }
  @override
  void play(Tone? tone, {String? who, String? id, bool group = false}) => _do('play', {'tone': tone?.name, 'who': who, 'id': id, 'group': group});
  @override
  Future<void> pick(String id) => _to.invokeMethod<void>('pick', {'id': id});
  @override
  void close(bool on) => _do('near', {'on': on});
  @override
  void behind() => _do('back');
  @override
  Future<void> shut() async {
    final mic = _mic;
    _turn++;
    _mic = null; _muted = false; _mute.clear();
    _do('end');
    if (mic == null) return;
    for (final t in mic.getTracks()) { await t.stop(); }
    await mic.dispose();
  }
}

class _PhoneWire extends Wire {
  _PhoneWire(rtc.MediaStream? mic, List<Json> servers, bool relay) { _ready = _build(mic, servers, relay); _ready.ignore(); }
  late final Future<rtc.RTCPeerConnection> _ready;
  rtc.RTCDataChannel? _side;
  rtc.RTCRtpTransceiver? _seat; // mic ki khali jagah
  var _over = false;
  static Map<String, dynamic> _setup(List<Json> servers, bool relay) => {'iceServers': servers, 'iceTransportPolicy': relay ? 'relay' : 'all', 'bundlePolicy': 'max-bundle', 'sdpSemantics': 'unified-plan', 'iceCandidatePoolSize': 1}; // 1: pate offer ka intezar nahi karte, pehle se dhoondh liye jate hain

  Future<rtc.RTCPeerConnection> _build(rtc.MediaStream? mic, List<Json> servers, bool relay) async {
    final pc = await rtc.createPeerConnection(_setup(servers, relay));
    pc.onIceCandidate = (c) { if (c.candidate?.isNotEmpty ?? false) onIce?.call({'candidate': c.candidate, 'sdpMid': c.sdpMid, 'sdpMLineIndex': c.sdpMLineIndex}); };
    pc.onConnectionState = (s) {
      final to = switch (s) {
        rtc.RTCPeerConnectionState.RTCPeerConnectionStateConnected => Link.connected, rtc.RTCPeerConnectionState.RTCPeerConnectionStateDisconnected => Link.broken,
        rtc.RTCPeerConnectionState.RTCPeerConnectionStateFailed => Link.failed, rtc.RTCPeerConnectionState.RTCPeerConnectionStateClosed => Link.closed, _ => null,
      };
      if (to == null || _over) return;
      link = to;
      onLink?.call(to);
    };
    if (mic == null) { _seat = await pc.addTransceiver(kind: rtc.RTCRtpMediaType.RTCRtpMediaTypeAudio, init: rtc.RTCRtpTransceiverInit(direction: rtc.TransceiverDirection.SendRecv)); }
    else { for (final t in mic.getAudioTracks()) { await pc.addTrack(t, mic); } }
    final side = _side = await pc.createDataChannel('side', rtc.RTCDataChannelInit()..negotiated = true..id = 0);
    side.onDataChannelState = (s) { if (s == rtc.RTCDataChannelState.RTCDataChannelOpen) onOpen?.call(); };
    side.onMessage = (m) {
      if (m.isBinary || m.text.length > 500) return;
      try { final said = jsonDecode(m.text); if (said is Json) onSay?.call(said); } on FormatException { /* hamari app ki baat nahi */ }
    };
    return pc;
  }

  Future<void> hear(rtc.MediaStream mic) async { try { await _ready; if (!_over) await _seat?.sender.replaceTrack(mic.getAudioTracks().first); } catch (_) { /* rasta band */ } }

  // Bina is ke package video ki lakeer bhi maangta hai.
  static Map<String, dynamic> _only({bool again = false}) => {'mandatory': {'OfferToReceiveAudio': true, 'OfferToReceiveVideo': false, if (again) 'IceRestart': true}, 'optional': const <dynamic>[]};
  @override
  Future<String> offer({bool again = false}) async {
    final pc = await _ready, d = await pc.createOffer(_only(again: again));
    await pc.setLocalDescription(d);
    asked = true;
    return d.sdp!;
  }
  @override
  Future<String> answer(String offer) async {
    final pc = await _ready;
    await pc.setRemoteDescription(rtc.RTCSessionDescription(offer, 'offer'));
    knows = true;
    final d = await pc.createAnswer(_only());
    await pc.setLocalDescription(d);
    return d.sdp!;
  }
  @override
  Future<void> accept(String answer) async { await (await _ready).setRemoteDescription(rtc.RTCSessionDescription(answer, 'answer')); asked = false; knows = true; }
  @override
  Future<void> reach(Json ice) async {
    final to = ice['candidate'], mid = ice['sdpMid'], line = ice['sdpMLineIndex'];
    if (to is! String || to.isEmpty) return;
    await (await _ready).addCandidate(rtc.RTCIceCandidate(to, mid is String ? mid : null, line is int ? line : null));
  }
  @override
  Future<void> road(List<Json> servers, {required bool relay}) async => (await _ready).setConfiguration(_setup(servers, relay));
  @override
  Future<void> thin(int most) async {
    for (final s in await (await _ready).getSenders()) {
      if (s.track?.kind != 'audio') continue;
      final p = s.parameters;
      if (p.encodings?.isEmpty ?? true) continue;
      for (final e in p.encodings!) { e.maxBitrate = most; }
      await s.setParameters(p);
    }
  }
  @override
  Future<List<Json>> stats() async => _over ? const [] : [for (final r in await (await _ready).getStats()) {'id': r.id, 'type': r.type, for (final e in r.values.entries) '${e.key}': e.value}];
  @override
  void say(Json what) { if (_side?.state == rtc.RTCDataChannelState.RTCDataChannelOpen) unawaited(_side!.send(rtc.RTCDataChannelMessage(jsonEncode(what))).then((_) {}, onError: (_) {})); }
  @override
  Future<void> close() async {
    if (_over) return;
    _over = true;
    link = Link.closed;
    deaf();
    try { final pc = await _ready; await pc.close(); await pc.dispose(); } catch (_) { /* bana hi nahi tha */ }
  }
}
