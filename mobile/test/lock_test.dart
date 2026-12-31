// App lock: band hone par chat kahin se nazar na aaye, aur PIN ya ungli ke baghair koi rasta na ho.
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/lock.dart';
import 'package:enclave/state/lock.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:local_auth/local_auth.dart';

class Fake implements LocalAuthentication {
  var asked = 0, works = true, only = false;
  Object answer = false;
  @override
  Future<bool> isDeviceSupported() async => works;
  @override
  Future<List<BiometricType>> getAvailableBiometrics() async => [BiometricType.strong];
  @override
  Future<bool> authenticate({required String localizedReason, Iterable<Object> authMessages = const [], bool biometricOnly = false, bool sensitiveTransaction = true, bool persistAcrossBackgrounding = false}) async {
    asked++; only = biometricOnly;
    final a = answer;
    if (a is bool) return a;
    throw a;
  }
  @override
  dynamic noSuchMethod(Invocation i) => super.noSuchMethod(i);
}

void main() {
  late Fake phone;
  late Store store;
  final lock = AppLock.it;
  setUp(() { Finger.auth = phone = Fake(); store = Store(server: Server('http://127.0.0.1:9'), vault: MemoryVault())..phase = Phase.inside; });
  tearDown(() => Store.now = () => DateTime.now().millisecondsSinceEpoch);
  Future<void> beat(WidgetTester t, [int n = 10]) async { for (var i = 0; i < n; i++) { await t.pump(const Duration(milliseconds: 60)); } }
  Future<void> show(WidgetTester t) async { t.view..physicalSize = const Size(400, 800)..devicePixelRatio = 1; await t.pumpWidget(Directionality(textDirection: TextDirection.ltr, child: MediaQuery(data: const MediaQueryData(size: Size(400, 800)), child: LockGuard(store: store, child: const Text('raaz'))))); await beat(t); }
  Future<void> bye(WidgetTester t) async { await t.pumpWidget(const SizedBox()); await t.pump(const Duration(minutes: 6)); }
  final secret = find.text('raaz'), shut = find.text('Enclave is locked'), forgot = find.text('Forgot PIN?');
  Future<void> away(WidgetTester t, Duration d) async {
    for (final s in const [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused]) { t.binding.handleAppLifecycleStateChanged(s); }
    final then = Store.now();
    Store.now = () => then + d.inMilliseconds;
    for (final s in const [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) { t.binding.handleAppLifecycleStateChanged(s); }
    await beat(t);
  }
  Future<void> withPin(WidgetTester t, {bool finger = false}) => t.runAsync(() async { await lock.load(store.vault); await lock.set('2580'); if (finger) await lock.setFinger(true); });
  /// Hash aik alag isolate mein banta hai: asal waqt chahiye.
  Future<void> press(WidgetTester t, String pin) async {
    for (final n in pin.split('')) { await t.tap(find.text(n)); await t.pump(const Duration(milliseconds: 40)); }
    for (var i = 0; i < 14; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 60))); await t.pump(const Duration(milliseconds: 60)); }
  }

  testWidgets('lock nahi laga to seedha andar', (t) async {
    await show(t);
    expect((secret.evaluate().length, shut.evaluate().length, phone.asked), (1, 0, 0));
    await bye(t);
  });

  testWidgets('PIN: khulte hi band, ghalat par band hi, sahi par khulti hai', (t) async {
    await withPin(t);
    await show(t);
    expect((secret.evaluate().length, forgot.evaluate().length, phone.asked), (0, 1, 0), reason: 'ungli nahi lagayi to poochhna bhi nahi');
    await press(t, '1111');
    expect(secret, findsNothing);
    await press(t, '2580');
    expect(secret, findsOneWidget);
    await away(t, const Duration(seconds: 30));
    expect(secret, findsOneWidget, reason: 'aik minute se kam: khuli rahe');
    await away(t, const Duration(seconds: 90));
    expect(secret, findsNothing);
    await bye(t);
  });

  testWidgets('PIN sirf hash ki shakal mein rehta hai, aur ghalat koshishon ki ginti app band karne se nahi mitti', (t) async {
    await withPin(t);
    final kept = (store.vault as MemoryVault).data['lock']!;
    expect(kept.contains('2580'), isFalse);
    await t.runAsync(() async { for (var i = 0; i < 4; i++) { await lock.wrong(); } });
    expect(lock.waiting, inInclusiveRange(9000, 10000));
    await t.runAsync(() => lock.load(store.vault)); // jaise app dobara khuli
    expect(lock.waiting, greaterThan(8000));
    expect(await t.runAsync(() => lock.check('2580')), isFalse, reason: 'intezar ke dauran sahi PIN bhi nahi chalta');
    await t.runAsync(lock.right);
    expect(await t.runAsync(() => lock.check('2580')), isTrue);
    expect([for (final n in const [1, 2, 3, 4, 5, 9, 30]) waitAfter(n)], [0, 0, 5000, 10000, 20000, 300000, 300000]);
  });

  testWidgets('ungli: sirf ungli poochhi jati hai, phone ka PIN nahi; foran wapas aane par "At once" band karta hai', (t) async {
    await withPin(t, finger: true);
    await t.runAsync(() => lock.setAfter(0));
    phone.answer = true;
    await show(t);
    expect((phone.asked, phone.only, secret.evaluate().length), (1, true, 1));
    phone.answer = false;
    await away(t, const Duration(milliseconds: 10));
    expect(secret, findsNothing);
    await bye(t);
  });

  testWidgets('log out: PIN bhi saath jata hai', (t) async {
    await withPin(t);
    await show(t);
    store.phase = Phase.out;
    store.renamed();
    await beat(t);
    expect((lock.on, (store.vault as MemoryVault).data.containsKey('lock')), (false, false));
    await bye(t);
  });

  testWidgets('pehli app ka taala (bina PIN) phone ke lock se chalta rehta hai', (t) async {
    await store.vault.write('lock', 'yes');
    await show(t);
    expect((secret.evaluate().length, shut.evaluate().length, phone.asked, phone.only), (0, 1, 1, false));
    phone.answer = LocalAuthException(code: LocalAuthExceptionCode.uiUnavailable);
    await t.tap(find.text('Unlock'));
    await beat(t);
    expect((secret.evaluate().length, store.phase), (0, Phase.inside));
    phone.answer = true;
    await t.tap(find.text('Unlock'));
    await beat(t);
    expect((secret.evaluate().length, shut.evaluate().length), (1, 0));
    await bye(t);
  });

  testWidgets('phone ka apna lock hata diya gaya: andar nahi, log out', (t) async {
    await store.vault.write('lock', 'yes');
    phone..answer = LocalAuthException(code: LocalAuthExceptionCode.noCredentialsSet)..works = false;
    await show(t);
    await t.pump(const Duration(milliseconds: 100));
    expect(store.phase, Phase.out);
    expect(store.goodbye, isNotNull);
    await bye(t);
  });
}
