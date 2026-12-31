import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';

import 'look/theme.dart';
import 'native/phone.dart';
import 'screens/call.dart';
import 'screens/gate.dart';
import 'screens/lock.dart';
import 'state/skin.dart';
import 'state/store.dart';
import 'state/trouble.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  watchErrors();
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  LicenseRegistry.addLicense(() async* { yield LicenseEntryWithLineBreaks(const ['Baloo Bhaijaan 2'], await rootBundle.loadString('fonts/OFL.txt')); yield LicenseEntryWithLineBreaks(const ['libsodium'], await rootBundle.loadString('LICENSE-libsodium.txt')); yield LicenseEntryWithLineBreaks(const ['emojibase-data'], await rootBundle.loadString('LICENSE-emojibase.txt')); });
  final store = Store(home: Directory('${(await getApplicationSupportDirectory()).path}/kept'));
  runApp(EnclaveApp(store));
  await store.sharing.begin();
  await store.notices.begin(); // kis notification ne app kholi: chats dikhne se pehle
  await store.open();
}

/// Store aur is phone ki pasand (rang, likhai) neeche har screen ko milte hain.
class Home extends InheritedWidget {
  const Home({super.key, required this.store, required this.skin, required super.child});
  final Store store;
  final Skin skin;
  static Home _of(BuildContext c) => c.getInheritedWidgetOfExactType<Home>()!;
  static Store of(BuildContext c) => _of(c).store;
  static Skin skinOf(BuildContext c) => _of(c).skin;
  @override
  bool updateShouldNotify(Home old) => false;
}

class EnclaveApp extends StatefulWidget {
  const EnclaveApp(this.store, {super.key, this.mode = ThemeMode.system, this.home, this.skin});
  final Store store;
  final ThemeMode mode;
  final Widget? home; // sirf tests
  final Skin? skin;
  @override
  State<EnclaveApp> createState() => _EnclaveAppState();
}

class _EnclaveAppState extends State<EnclaveApp> with WidgetsBindingObserver, SingleTickerProviderStateMixin {
  late final _skin = widget.skin ?? Skin(widget.store.vault, mode: widget.mode);
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _skin.before = _keepOld;
    if (widget.skin == null) _skin.load().ignore();
  }

  @override
  void dispose() { WidgetsBinding.instance.removeObserver(this); _skin.before = null; if (widget.skin == null) _skin.dispose(); _fade.dispose(); _old?.dispose(); super.dispose(); }
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) widget.store.front(true);
    if (state == AppLifecycleState.paused) widget.store.front(false);
  }

  // Back: khuli hui call pehle patti banti hai, neeche ka safha apni jagah rehta hai.
  final _nav = GlobalKey<NavigatorState>();
  @override
  Future<bool> didPopRoute() async {
    final call = widget.store.calls.now;
    if (widget.store.notices.over.value) { if (call?.coming ?? false) widget.store.calls.silence(); return true; } // phone ke taale ke upar: call ke siwa kuch nahi
    if (call == null || call.small || LockGuard.shut) return false;
    widget.store.calls.putDown();
    return true;
  }

  // Khulte waqt neela, aur pehli screen ke baad safhe ka rang: keyboard ke hilne par neela na jhalke.
  Color? _ground;
  void _behind(Color c) { if (c == _ground) return; _ground = c; Future<void>.delayed(const Duration(seconds: 2), () => Phone.ground(c.toARGB32())); }

  // Rang badalna: puri app sirf aik dafa naye rang mein banti hai, aur purani screen ki tasveer us ke upar se narmi se mit jati hai.
  // Har frame par rang badalte jana puri app ko baar baar banata, is liye harkat atakti.
  final _whole = GlobalKey();
  late final _fade = AnimationController(vsync: this, duration: const Duration(milliseconds: 320));
  ui.Image? _old;
  void _keepOld() {
    final from = _whole.currentContext;
    if (from == null || calm(from)) return;
    try {
      final shot = (from.findRenderObject()! as RenderRepaintBoundary).toImageSync(pixelRatio: MediaQuery.devicePixelRatioOf(from));
      _old?.dispose();
      setState(() => _old = shot);
      _fade.forward(from: 0).whenComplete(() { if (!mounted || !identical(_old, shot)) return; setState(() => _old = null); shot.dispose(); });
    } catch (_) { /* tasveer na bane to rang seedha badal jata hai */ }
  }

  @override
  Widget build(BuildContext context) => Home(
        store: widget.store, skin: _skin,
        child: ListenableBuilder(
          listenable: _skin,
          builder: (context, _) => MaterialApp(
            title: 'Enclave', debugShowCheckedModeBanner: false, themeAnimationDuration: Duration.zero,
            theme: themeOf(_skin.palette(false)), darkTheme: themeOf(_skin.palette(true)), themeMode: _skin.mode,
            navigatorKey: _nav, home: widget.home ?? const Gate(),
            builder: (context, child) {
              if (widget.home == null) _behind(Palette.of(context).ground);
              final own = MediaQuery.textScalerOf(context), old = _old, app = Overlay.wrap(child: CallHost(store: widget.store, nav: _nav, child: child!)); // Overlay: chhoti baat (say) call ke upar bhi dikhe
              return Stack(fit: StackFit.expand, children: [
                RepaintBoundary(key: _whole, child: MediaQuery(
                  data: MediaQuery.of(context).copyWith(textScaler: _skin.text == 1 ? own : TextScaler.linear(own.scale(16) / 16 * _skin.text)),
                  child: widget.home == null ? LockGuard(store: widget.store, child: app) : app,
                )),
                if (old != null) IgnorePointer(child: ExcludeSemantics(child: FadeTransition(opacity: Tween(begin: 1.0, end: 0.0).animate(CurvedAnimation(parent: _fade, curve: Curves.easeOut)), child: RawImage(image: old, fit: BoxFit.fill)))),
              ]);
            },
          ),
        ),
      );
}
