// Calls asal server ke khilaf, do aur teen phone: ghanti, jawab, mana karna, masroof, dono ka aik sath call karna, rasta tootna, aur group. Sirf awaz ka rasta nakli hai (tools/fakecall.dart).
import 'package:enclave/crypto/crypt.dart' as crypt;
import 'package:enclave/native/wire.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/state/calls.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/fakecall.dart';
import 'tools/kit.dart';

const pass = 'kaafi lamba password';
void main() {
  late TestServer server;
  late Store ali, sara, omar;
  final sounds = <Store, FakeSound>{}, said = <Store, List<String>>{};
  Future<Store> person(String who, String invite, {MemoryVault? vault}) async {
    final f = FakeSound(), s = Store(server: Server(server.place), vault: vault ?? MemoryVault(), sound: f);
    sounds[s] = f; said[s] = [];
    s.calls.tell = said[s]!.add;
    await s.signUp(who: who, fullName: '${who[0].toUpperCase()}${who.substring(1)} Khan', password: pass, invite: invite);
    return s;
  }
  Chat chat(Store s, String who) => s.chats[Store.directId(s.username, who)]!;
  Stage? at(Store s) => s.calls.now?.stage;
  FakeWire wireOf(Store s) => sounds[s]!.wires.last;
  Future<void> calm() async { for (final s in [ali, sara, omar]) { s.calls.hangUp(); } await until(() => [ali, sara, omar].every((s) => !s.calls.busy), 'sab farigh'); for (final s in [ali, sara, omar]) { s.calls.leave(); said[s]!.clear(); sounds[s]!..played.clear()..blocked = false; } }
  Future<void> joined() async {
    try { await until(() => at(ali) == Stage.on && at(sara) == Stage.on, 'jur gaye'); } catch (_) {
      String of(Store s) => '${s.username}: ${at(s)} "${s.calls.now?.note}" live ${s.server.isLive} raste ${[for (final w in sounds[s]!.wires) '${w.id} ${w.link.name} offers ${w.offers} asked ${w.asked} knows ${w.knows} to ${w.other?.id}']} kaha ${said[s]}';
      throw StateError('Nahi jure. ${of(ali)} | ${of(sara)}');
    }
  }
  String? lastCall(Store s, String who) => chat(s, who).last?.content?.how;

  setUpAll(() async {
    server = await TestServer.start();
    ali = await person('ali', server.invite);
    sara = await person('sara', (await ali.server.post('invite', {}))['code'] as String);
    omar = await person('omar', (await ali.server.post('invite', {}))['code'] as String);
    await until(() => ali.contacts.length == 2 && [ali, sara, omar].every((s) => s.server.isLive), 'dosti');
  });
  tearDown(calm);
  tearDownAll(() async { for (final s in [ali, sara, omar]) { s.front(false); s.server.hangUp(); } await server.close(); });

  test('call lagti hai, chup karna doosre ko dikhta hai, aur khatam par chat mein likha jata hai', () async {
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(ali) == Stage.ringing && at(sara) == Stage.incoming, 'ghanti');
    expect((sounds[sara]!.last, sounds[ali]!.last, sounds[sara]!.opened), (Tone.ring, Tone.back, false), reason: 'uthane se pehle mic band');
    await until(() => sounds[ali]!.wires.length == 1 && sounds[sara]!.wires.length == 1, 'dono ka rasta ghanti mein hi tayar');
    expect([for (final s in [ali, sara]) (wireOf(s).offers, wireOf(s).reached.length, wireOf(s).other)], [(0, 0, null), (0, 0, null)], reason: 'uthane se pehle kisi ka pata nahi jata');
    final ready = (wireOf(ali), wireOf(sara));
    await sara.calls.answer();
    expect((wireOf(ali), wireOf(sara)), ready, reason: 'wohi tayar rasta kaam aaya');
    await joined();
    await until(() => wireOf(ali).reached.isNotEmpty && wireOf(sara).reached.isNotEmpty, 'pate dono taraf');
    expect((wireOf(sara).offers, wireOf(ali).offers), (1, 0), reason: 'offer hamesha jawab dene wala bhejta hai');
    expect((sounds[ali]!.last, sounds[ali]!.ear), (Tone.on, true));
    ali.calls.toggleMute();
    await until(() => sara.calls.now!.hushed, 'chup');
    expect(sounds[ali]!.muted, true);
    ali.calls.laugh();
    await until(() => sara.calls.laughs.value.who == 'ali', 'hansi');
    // Dono call mein: teesre ko masroof.
    omar.calls.start(chat(omar, 'ali'));
    await until(() => omar.calls.now?.note == 'On another call', 'masroof');
    expect(omar.calls.now!.again, true);
    await until(() => ali.chats[Store.directId('ali', 'omar')]!.last?.content?.how == 'missed', 'missed ka nishan');
    ali.calls.hangUp();
    await until(() => at(sara) == Stage.over && at(ali) == Stage.over, 'khatam');
    expect((ali.calls.now!.note, sara.calls.now!.note, sounds[ali]!.opened), ('Call ended', 'Call ended', false));
    await until(() => lastCall(sara, 'ali') == 'ended', 'record');
    expect(chat(sara, 'ali').last!.content!.seconds, greaterThan(0));
    expect(chat(sara, 'ali').last!.from, 'ali', reason: 'sirf bulane wala likhta hai');
  });

  test('mana karna, bulane wale ka khud band karna, aur mic ki ijazat na milna', () async {
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'ghanti');
    sara.calls.hangUp();
    await until(() => at(ali) == Stage.over, 'mana');
    expect((ali.calls.now!.note, ali.calls.now!.again, sara.calls.now), ('Declined', true, null));
    await until(() => lastCall(sara, 'ali') == 'declined', 'record');
    await calm();
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'ghanti');
    ali.calls.hangUp();
    await until(() => sara.calls.now == null, 'ghanti rukna');
    expect(sounds[sara]!.last, null);
    await until(() => lastCall(sara, 'ali') == 'missed', 'missed');
    await calm();
    sounds[ali]!.may = false;
    ali.calls.start(chat(ali, 'sara'));
    await until(() => ali.calls.now == null, 'band');
    expect(said[ali], ['Enclave may not use the microphone. Allow it in your phone’s settings.']);
    sounds[ali]!.may = true;
    expect(sara.calls.now, null);
  });

  test('dono aik sath call karein to seedha jur jate hain', () async {
    ali.calls.start(chat(ali, 'sara')); sara.calls.start(chat(sara, 'ali'));
    await joined();
    expect({ali.calls.now!.out, sara.calls.now!.out}, {true, false});
    expect(ali.calls.now!.id, sara.calls.now!.id);
    sara.calls.hangUp();
    await until(() => at(ali) == Stage.over, 'khatam');
  });

  test('rasta toote to dobara judta hai, aur connection dobara bane to call bachi rehti hai', () async {
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'ghanti');
    // Ghanti ke dauran internet gaya aur aaya: ghanti phir milti hai, do dafa nahi.
    sara.server.hangUp(); sara.front(false); sara.front(true);
    await until(() => sara.server.isLive, 'wapas');
    await sara.calls.answer();
    await joined();
    await Future<void>.delayed(const Duration(milliseconds: 4600)); // offer ke foran baad dobara koshish nahi
    wireOf(ali).cut();
    await until(() => wireOf(sara).offers == 2, 'naya offer');
    await until(() => wireOf(ali).link == Link.connected, 'phir jura');
    expect((at(ali), at(sara)), (Stage.on, Stage.on));
    // App peeche jaye to call ke dauran connection nahi chhoot-ta.
    ali.front(false);
    ali.server.hangUp(); // jaise internet badla
    ali.front(true); ali.front(false);
    await until(() => ali.server.isLive, 'peeche bhi connection');
    ali.front(true);
    ali.calls.hangUp();
    await until(() => at(sara) == Stage.over, 'khatam');
  });

  test('phone Wi-Fi se mobile data par gaya: connection foran naya, aur call phir jur jati hai', () async {
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'ghanti');
    await sara.calls.answer();
    await joined();
    final was = wireOf(sara).offers;
    wireOf(ali).cut(Link.broken);
    sounds[ali]!.onMoved!();
    expect(ali.server.isLive, false, reason: 'purana connection mar chuka: us par intezar nahi');
    await until(() => ali.server.isLive, 'naya connection', seconds: 3);
    await until(() => wireOf(sara).offers > was && wireOf(ali).link == Link.connected, 'phir jura', seconds: 8);
    await until(() => at(ali) == Stage.on && at(sara) == Stage.on, 'baat');
    ali.calls.hangUp();
    await until(() => at(sara) == Stage.over, 'khatam');
  });

  test('foran uthayi: rasta tayar na ho to bhi call lagti hai, aur mic na mile to band', () async {
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'ghanti');
    await sara.calls.answer();
    await joined();
    expect([for (final s in [ali, sara]) sounds[s]!.opened], [true, true]);
    ali.calls.hangUp();
    await until(() => at(sara) == Stage.over, 'khatam');
    await calm();
    final before = sounds[sara]!.wires.length;
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming && sounds[sara]!.wires.length > before, 'rasta tayar');
    sounds[sara]!.opened = false;
    await sara.calls.answer();
    await joined();
    await until(() => sounds[sara]!.opened, 'mic khula');
    expect(sounds[sara]!.asked, 1); // offer pehle, mic baad mein: mic phone ko rok deta hai
    ali.calls.hangUp();
    await until(() => at(sara) == Stage.over, 'khatam');
    await calm();
    final again = sounds[sara]!.wires.length;
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming && sounds[sara]!.wires.length > again, 'rasta phir tayar');
    sounds[sara]!.may = false;
    await sara.calls.answer();
    await until(() => !sara.calls.busy && at(ali) == Stage.over, 'dono band');
    sounds[sara]!.may = true;
  });

  test('awaz ke packets rukna: aik khamoshi par aik hi dafa', () {
    final f = Flow(), seen = <int>[];
    for (final (i, got) in [0, 0, 50, 100, 100, 100, 100, 100, 150, 150, 150].indexed) { f.see(got.toDouble(), i * 1000); if (f.isCut) seen.add(i); }
    expect(seen, [5, 10]); // web/test/signal.test.ts jaisa
  });

  test('har koshish pehli se zyada waqt paati hai, aur relay ki ijazat waqt se pehle nayi', () {
    final e = Effort(-1000000), at = <int>[];
    for (var t = 0; t <= 45000; t += 500) { if (e.isDue(t)) { e.strive(t); at.add(t); } }
    expect(at, [0, 4500, 12000, 23500, 38000]); // web/test/signal.test.ts jaisa
    e.strive(200000);
    expect((e.tries, e.isDue(204000), e.isDue(204500)), (0, false, true));
    bool road(double minutes, {bool got = true, bool offered = true}) => needsRoad(0, got: got, offered: offered, now: (minutes * 60000).round());
    expect([road(39), road(43.9), road(0, got: false), road(0, got: false, offered: false)], [false, true, true, false]);
  });

  test('kamzor internet dono ko pata chalta hai', () async {
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'ghanti');
    await sara.calls.answer();
    await joined();
    wireOf(sara).loss = .4;
    await until(() => sara.calls.now!.weak == Weak.line, 'line kamzor');
    expect(ali.calls.now!.weak, Weak.no);
    sara.calls.hangUp();
    await until(() => at(ali) == Stage.over, 'khatam');
  });

  test('ajnabi ya server ki banayi hui ghanti nahi bajti', () async {
    final id = crypt.randomId(), shared = ali.people['sara']!.shared;
    Map<String, dynamic> ring(Map<String, dynamic> inside, {String from = 'sara', String? cid, String? chat}) => {'type': 'call', 'what': 'ring', 'id': id, 'from': from, 'chat': chat ?? 'ali:sara', 'left': 40000, ...crypt.seal(inside, from: from, chat: 'ali:sara', cid: cid ?? id, to: [crypt.Recipient('ali', shared)])};
    Map<String, dynamic> opened(Map<String, dynamic> e) => {...e, 'key': (e['keys'] as Map)['ali']};
    ali.calls.came(opened(ring({'kind': 'text'})));
    ali.calls.came(opened(ring({'kind': 'ring'}, cid: crypt.randomId())));
    ali.calls.came(opened(ring({'kind': 'ring'}, chat: 'ali:omar')));
    ali.calls.came(opened(ring({'kind': 'ring'}, from: 'koi')));
    ali.calls.came({...opened(ring({'kind': 'ring'})), 'box': 'AAAA'});
    expect(ali.calls.now, null);
    ali.calls.came(opened(ring({'kind': 'ring'})));
    expect(at(ali), Stage.incoming, reason: 'sahi wali bajti hai');
    ali.calls.hangUp();
  });

  test('internet ka pata chhupana: relay na ho to call lagti hi nahi', () async {
    await ali.calls.setHide(true);
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'ghanti');
    await sara.calls.answer();
    await until(() => at(ali) == Stage.over, 'ruk gayi');
    expect(ali.calls.now!.note, 'The relay is off right now, and you hide your internet address in calls');
    expect(sounds[ali]!.wires.where((w) => !w.closed && w.link == Link.fresh && w.offers > 0), isEmpty);
    await ali.calls.setHide(false);
    await until(() => !sara.calls.busy, 'sara bhi');
  });

  test('group: teen log, der se aana, jana, mana karna, aur aakhri wala likhta hai', () async {
    final id = (await ali.saveGroup(null, newName: 'Dost', add: ['sara', 'omar']))!.id;
    await until(() => [ali, sara, omar].every((s) => s.chats.containsKey(id)), 'group');
    List<String> on(Store s) => [for (final m in s.calls.now?.folk ?? const <Mate>[]) if (m.stage == MateStage.on) m.who];
    ali.calls.start(ali.chats[id]!);
    await until(() => at(sara) == Stage.incoming && at(omar) == Stage.incoming, 'dono ko ghanti');
    expect(ali.calls.now!.folk!.every((m) => m.stage == MateStage.ringing), true);
    await sara.calls.answer();
    await until(() => on(ali).contains('sara') && on(sara).contains('ali'), 'do log');
    expect(omar.calls.now!.folk!.length, 2, reason: 'ghanti par bhi dikhta hai kaun andar hai');
    omar.calls.hangUp();
    expect(omar.calls.now, null);
    expect(omar.calls.rooms[id], isNotNull, reason: 'mana kiya, magar Join baqi hai');
    omar.calls.start(omar.chats[id]!);
    await until(() => [ali, sara, omar].every((s) => on(s).length == 2), 'teen log');
    ali.calls.toggleMute();
    await until(() => sara.calls.now!.folk!.firstWhere((m) => m.who == 'ali').hushed, 'chup');
    await until(() => omar.calls.now!.folk!.firstWhere((m) => m.who == 'ali').hushed, 'chup');
    // Doosri call nahi.
    ali.calls.start(chat(ali, 'sara'));
    expect(said[ali], ['You are already on a call.']);
    // Aik ka rasta toote to baqi call chalti rehti hai.
    ali.calls.hangUp();
    await until(() => on(sara).length == 1 && !on(sara).contains('ali'), 'ali gaya');
    // Usi ko phir ghanti.
    await sara.calls.ringMate('ali');
    await until(() => at(ali) == Stage.incoming, 'phir ghanti');
    await ali.calls.answer();
    await until(() => [ali, sara, omar].every((s) => on(s).length == 2), 'phir teen');
    // Internet ja kar aaya: usi jagah wapas.
    omar.server.hangUp(); omar.front(false); omar.front(true);
    await until(() => omar.server.isLive, 'omar wapas');
    await Future<void>.delayed(const Duration(milliseconds: 800));
    expect(on(omar).length, 2);
    for (final s in [ali, sara, omar]) { s.calls.hangUp(); await Future<void>.delayed(const Duration(milliseconds: 150)); }
    await until(() => ali.chats[id]!.last?.content?.kind == 'call', 'record');
    final last = ali.chats[id]!.last!;
    expect((last.from, last.content!.how, last.content!.people), ('omar', 'ended', 3));
    await until(() => [ali, sara, omar].every((s) => s.calls.rooms.isEmpty), 'group ki call khatam');
  });

  test('log out par call chup chaap khatam', () async {
    ali.calls.start(chat(ali, 'omar'));
    await until(() => at(omar) == Stage.incoming, 'ghanti');
    await omar.calls.answer();
    await until(() => at(ali) == Stage.on && at(omar) == Stage.on, 'jur gaye');
    await omar.signOut();
    expect((omar.calls.now, sounds[omar]!.opened), (null, false));
    await until(() => at(ali) == Stage.over, 'doosre ko pata');
  });

  test('awaz ka hisaab', () {
    Tally t(double lost, double got, [double gaps = 0, double heard = 0]) => (lost: lost, got: got, gaps: gaps, heard: heard);
    expect(isRough(t(0, 0), t(1, 99)), false);
    expect(isRough(t(0, 0), t(10, 90)), true);
    expect(isRough(t(0, 0), t(0, 100, 10, 100)), true);
    expect(isRough(t(0, 0), t(0, 100), trip: 1.2), true);
    expect(stillRough(false, heat(0, true)), false);
    expect(stillRough(false, heat(1, true)), true);
    expect(isMine([40, 50, 45], 40), false);
    expect(isMine([40, double.infinity], 40), true);
    expect(isMine([900, 800, 40], 40), true);
  });
}
