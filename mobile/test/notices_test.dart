// Notifications asal server ke khilaf: pata server tak pohanchna, ishara kab aata hai aur kab nahi, dabayi hui notification, aur "Answer". Phone (Kotlin) aur Google nakli hain.
import 'dart:convert';
import 'dart:io';

import 'package:enclave/net/server.dart';
import 'package:enclave/state/calls.dart';
import 'package:enclave/state/lock.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/fakecall.dart';
import 'tools/kit.dart';

const pass = 'kaafi lamba password';

/// Kotlin ki taraf: jo poocha gaya woh yaad rakhta hai.
class FakePhone {
  final asked = <MethodCall>[];
  var allowed = true, n = 0;
  String? address; // Google bar bar wohi pata deta hai, jab tak chhora na jaye
  Iterable<MethodCall> of(String what) => asked.where((c) => c.method == what);
  Future<Object?> answer(MethodCall c) async {
    asked.add(c);
    return switch (c.method) {
      'health' => {'allowed': allowed, 'google': true, 'free': true, 'calls': true},
      'ask' => allowed = true,
      'register' => address ??= 'https://fcm.googleapis.com/fcm/send/phone-${++n}-aaaaaaaaaaaaaaaaaaaa',
      'drop' => address = null,
      _ => null,
    };
  }
  /// Notification dabayi gayi, jaisa News.kt batata hai.
  Future<void> tap(Map<String, Object?> what) => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.handlePlatformMessage('enclave/notices', const StandardMethodCodec().encodeMethodCall(MethodCall('opened', what)), (_) {});
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  HttpOverrides.global = null;
  final phone = FakePhone();
  late TestServer server;
  late Store ali, sara;
  Future<Store> person(String who, String invite) async {
    final s = Store(server: Server(server.place), vault: MemoryVault(), sound: FakeSound());
    s.calls.tell = (_) {};
    await s.signUp(who: who, fullName: '${who[0].toUpperCase()}${who.substring(1)} Khan', password: pass, invite: invite);
    return s;
  }
  Chat chat(Store s, String who) => s.chats[Store.directId(s.username, who)]!;
  Future<void> rest([int ms = 1200]) => Future<void>.delayed(Duration(milliseconds: ms));

  setUpAll(() async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('enclave/notices'), phone.answer);
    server = await TestServer.start(null, false, null, true);
    ali = await person('ali', server.invite);
    await until(() => ali.notices.on == true, 'ali ka pata');
    phone.address = null; // sara ka phone alag hai
    sara = await person('sara', (await ali.server.post('invite', {}))['code'] as String);
    await sara.notices.begin(); // aik phone par aik hi app sunti hai
    await until(() => ali.contacts.isNotEmpty && sara.contacts.isNotEmpty && sara.server.isLive && ali.server.isLive, 'dosti');
    await until(() => sara.notices.on == true && ali.notices.on == true, 'pata server par');
  });
  tearDownAll(() async { for (final s in [ali, sara]) { s.front(false); s.server.hangUp(); } await server.close(); });

  test('pata sirf isi server ki chabi se banta hai, aur Kotlin ko sirf zaroorat ki baatein milti hain', () async {
    expect(phone.of('register').map((c) => (c.arguments as Map)['key']).toSet(), {sara.pushKey});
    await until(() => phone.of('keep').any((c) => '${c.arguments}'.contains('Ali Khan')), 'naam');
    final kept = [for (final c in phone.of('keep')) jsonDecode((c.arguments as Map)['all'] as String) as Map].lastWhere((m) => m['sid'] == sara.server.sid);
    expect(kept.keys.toSet(), {'server', 'sid', 'hide', 'chats'}, reason: 'chabiyan aur messages kabhi nahi');
    expect(((kept['chats'] as List).first as Map).keys.toSet(), {'id', 'name', 'muted'});
  });

  test('app saamne ho to ishara nahi, peeche ho to hai, mute ki hui chat par nahi', () async {
    final mine = sara.notices.address!;
    int woken() => server.wakes.where((w) => w == mine).length;
    ali.sendText(chat(ali, 'sara'), 'saamne');
    await until(() => chat(sara, 'ali').last?.content?.text == 'saamne', 'message');
    await rest(3500);
    expect(woken(), 0);
    sara.front(false);
    await rest(300);
    ali.sendText(chat(ali, 'sara'), 'peeche');
    await until(() => woken() == 1, 'ishara');
    // Baghair awaz: aik dafa wala, phir chat par laga hua. Dono pohanchte hain, ishara koi nahi.
    final c = chat(ali, 'sara');
    ali.sendText(c, 'chupke', silent: true);
    c.hush = true;
    ali.sendSticker(c, 'chai');
    await until(() => c.last?.content?.kind == 'sticker' && c.last?.id != null, 'gaye');
    c.hush = false;
    await rest();
    expect(woken(), 1);
    sara.keep.quiet(chat(sara, 'ali').id, true);
    Future<void> told() async { phone.asked.clear(); await until(() => phone.of('register').isNotEmpty, 'mute badla'); await rest(400); }
    await told();
    final after = server.wakes.length;
    ali.sendText(chat(ali, 'sara'), 'mute');
    await rest();
    expect(server.wakes.skip(after).where((w) => w == mine), isEmpty);
    sara.keep.quiet(chat(sara, 'ali').id, false);
    await told();
    expect(sara.notices.address, mine);
    sara.front(true);
  });

  test('parhi hui chat ki notification hat jati hai', () async {
    await until(() => sara.server.isLive, 'wapas');
    ali.sendText(chat(ali, 'sara'), 'parho');
    await until(() => chat(sara, 'ali').unread > 0, 'na parha');
    phone.asked.clear();
    await until(() => phone.of('seen').any((c) => ((c.arguments as Map)['open'] as List).contains(chat(sara, 'ali').id)), 'abhi baqi');
    phone.asked.clear();
    await sara.readAll(chat(sara, 'ali'));
    await until(() => phone.of('seen').any((c) => !((c.arguments as Map)['open'] as List).contains(chat(sara, 'ali').id)), 'hat gayi');
  });

  test('dabayi hui notification aik hi dafa khulti hai', () async {
    await phone.tap({'open': 'ali:sara', 'over': false, 'n': 1});
    expect(sara.notices.open.value, 'ali:sara');
    sara.notices.open.value = null;
    await phone.tap({'open': 'ali:sara', 'over': false, 'n': 1});
    expect(sara.notices.open.value, null, reason: '"take" se bhi wohi khabar aati hai');
  });

  test('"Answer": ghanti pohanchte hi uth jati hai, magar app ke taale ke peeche nahi', () async {
    Stage? at(Store s) => s.calls.now?.stage;
    Future<void> over() async { ali.calls.hangUp(); await until(() => !ali.calls.busy && !sara.calls.busy, 'farigh'); for (final s in [ali, sara]) { s.calls.leave(); } }
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'ghanti');
    await phone.tap({'call': sara.calls.now!.id, 'answer': false, 'over': false, 'n': 2});
    await rest(200);
    expect(at(sara), Stage.incoming, reason: 'sirf kholi, uthayi nahi');
    AppLock.it.shut = true;
    await phone.tap({'call': sara.calls.now!.id, 'answer': true, 'over': false, 'n': 3});
    await rest(200);
    expect(at(sara), Stage.incoming, reason: 'taala laga hua hai');
    AppLock.it.shut = false;
    sara.notices.picked();
    await until(() => at(sara) == Stage.on && at(ali) == Stage.on, 'jur gaye');
    await over();
    // Kisi aur (purani) call ka "Answer" nayi call ko nahi uthata.
    await phone.tap({'call': 'koi-aur-call', 'answer': true, 'over': false, 'n': 4});
    ali.calls.start(chat(ali, 'sara'));
    await until(() => at(sara) == Stage.incoming, 'nayi ghanti');
    await rest(300);
    expect(at(sara), Stage.incoming);
    await over();
  });

  test('phone ke taale ke upar khuli app message ko parha hua nahi karti', () async {
    final c = chat(sara, 'ali');
    await sara.enter(c);
    await phone.tap({'over': true});
    expect(sara.notices.over.value, true);
    ali.sendText(chat(ali, 'sara'), 'taala');
    await until(() => c.last?.content?.text == 'taala', 'message');
    expect(c.unread, 1);
    await phone.tap({'over': false});
    await until(() => c.unread == 0, 'khulte hi parha');
    sara.leave(c);
  });

  test('Google ne pata band kar diya: app khud naya leti hai', () async {
    final old = sara.notices.address!;
    await server.shut(old);
    phone.asked.clear();
    expect(await sara.notices.test(), true);
    expect(phone.of('drop'), hasLength(1));
    expect(sara.notices.address, isNot(old));
  });

  test('ijazat na ho to na pata, na shor; log out par sab saaf', () async {
    phone..allowed = false..asked.clear();
    await sara.notices.look();
    expect((sara.notices.health!.allowed, sara.notices.shouldAsk), (false, true));
    sara.notices.notNow();
    expect(sara.notices.shouldAsk, false);
    phone.allowed = true;
    await sara.signOut();
    await until(() => phone.of('forget').isNotEmpty, 'bhool gaya');
    expect((phone.of('forget').first.arguments as Map)['key'], isNotNull);
    phone.asked.clear();
    await rest();
    expect(phone.of('keep').where((c) => '${c.arguments}'.contains('Ali Khan')), isEmpty, reason: 'log out ke baad kuch wapas nahi likha jata');
  });
}
