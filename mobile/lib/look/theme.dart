// Rang aur likhai aik jagah. Usool: rang sirf logon ke, baqi siyahi aur safed. Peela sirf wahan jahan kuch naya hai ya naya banana hai.
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// oklch se aam rang. Screen par na dikhne wala rang apni tezi kam kar ke qareeb tareen banta hai, rang nahi badalta.
Color oklch(double l, double c, double h) {
  List<double> line(double c) {
    final a = c * cos(h * pi / 180), b = c * sin(h * pi / 180);
    final x = pow(l + .3963377774 * a + .2158037573 * b, 3), y = pow(l - .1055613458 * a - .0638541728 * b, 3), z = pow(l - .0894841775 * a - 1.291485548 * b, 3);
    return [4.0767416621 * x - 3.3077115913 * y + .2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - .3413193965 * z, -.0041960863 * x - .7034186147 * y + 1.707614701 * z];
  }
  bool fits(List<double> v) => v.every((x) => x > -.0005 && x < 1.0005);
  var v = line(c);
  if (!fits(v)) { var low = 0.0, up = c; for (var i = 0; i < 12; i++) { final mid = (low + up) / 2; if (fits(line(mid))) { low = mid; } else { up = mid; } } v = line(low); }
  double out(double x) { final y = x.clamp(0.0, 1.0); return y <= .0031308 ? 12.92 * y : 1.055 * pow(y, 1 / 2.4) - .055; }
  return Color.from(alpha: 1, red: out(v[0]), green: out(v[1]), blue: out(v[2]));
}

/// App ke rang: apna neela aur paanch aur. (rang ka zaviya, chamak ka zaviya)
const paints = {'ocean': (218.0, 62.0), 'forest': (155.0, 98.0), 'grape': (305.0, 82.0), 'rose': (6.0, 58.0), 'clay': (48.0, 84.0)};

class Palette extends ThemeExtension<Palette> {
  const Palette._({required this.isDark, required this.ground, required this.sheet, required this.ink, required this.soft, required this.field, required this.line, required this.brand, required this.theirs, required this.nap, required this.button, required this.onButton, required this.wrong,
    required this.lamp, required this.onLamp, required this.own, required this.accent, required this.deepest, this.paint = 'enclave', this.black = false});
  final bool isDark, black;
  final String paint;
  final Color ground, sheet, ink, soft, field, line, brand, theirs, nap, button, onButton, wrong;
  /// lamp: naya, chuna hua, ya banane wala button. own: meri apni cheez (vote). deepest: jis par kisi ka rang chadhta hai.
  final Color lamp, onLamp, own, accent, deepest;

  // Kirdaar, email aur logo ke pakke rang. Screen ke button in se nahi, `lamp` aur `button` se rang lete hain.
  static const yellow = Color(0xffffc83d), blue = Color(0xff3056d3), dark = Color(0xff1e2547);
  static const friends = [Color(0xfff58075), Color(0xfff4a761), Color(0xff7cc67f), Color(0xff5cc6b9), Color(0xff76a1ef), Color(0xffb69ae9), Color(0xffef93bc), Color(0xff70c7ed)];

  // ground: safha. sheet: us par rakha card, neeche se aane wala dabba, aur dost ka message.
  static const day = Palette._(isDark: false, ground: Color(0xffeef3fa), sheet: Color(0xffffffff), ink: dark, soft: Color(0xff555f82), field: Color(0xffdfe7f3), line: Color(0xffd8e1ef), brand: blue, theirs: Color(0xffffffff), nap: Color(0xfff4f6fb), button: blue, onButton: Color(0xffffffff), wrong: Color(0xffb82b3c),
      lamp: yellow, onLamp: dark, own: Color(0xffffe29a), accent: blue, deepest: Color(0xffffffff));
  static const night = Palette._(isDark: true, ground: Color(0xff131a33), sheet: Color(0xff1c2444), ink: Color(0xffeff2fb), soft: Color(0xffa5afd0), field: Color(0xff2a3459), line: Color(0xff2c3658), brand: Color(0xffffffff), theirs: Color(0xff1f284b), nap: Color(0xff4b568c), button: Color(0xff4467e0), onButton: Color(0xffffffff), wrong: Color(0xffff9ea6),
      lamp: yellow, onLamp: dark, own: Color(0xff5a4a1c), accent: Color(0xffffd05c), deepest: Color(0xff111831));

  static final _made = <String, Palette>{};
  /// Har joray ka aik hi palette: wohi cheez dobara mile to screen dobara nahi banti.
  static Palette make(String paint, {required bool dark, bool black = false}) {
    black = black && dark;
    final tones = paints[paint];
    if (tones == null && !black) return dark ? night : day;
    return _made['$paint$dark$black'] ??= _mix(paint, tones, dark, black);
  }
  static Palette _mix(String paint, (double, double)? tones, bool dark, bool black) {
    const white = Color(0xffffffff), none = Color(0xff000000);
    final base = dark ? night : day, t = tones?.$1 ?? 268, g = tones?.$2, own = tones != null;
    Color c(double l, double ch) => oklch(l, ch, t);
    return Palette._(
      isDark: dark, paint: paint, black: black, brand: dark ? white : (own ? c(.48, .125) : blue), onButton: white, wrong: base.wrong,
      ground: black ? none : dark ? c(.22, .034) : c(.965, .012), sheet: black ? c(.2, .022) : dark ? c(.28, .042) : white, theirs: black ? c(.21, .024) : dark ? c(.29, .044) : white,
      ink: !own ? base.ink : dark ? c(.96, .01) : c(.26, .05), soft: !own ? base.soft : dark ? c(.76, .04) : c(.47, .05),
      field: black ? c(.26, .03) : dark ? c(.32, .045) : c(.925, .022), line: black ? c(.31, .032) : dark ? c(.35, .042) : c(.88, .026), nap: !own ? base.nap : dark ? c(.47, .07) : c(.97, .008),
      button: !own ? base.button : dark ? c(.52, .125) : c(.48, .125), deepest: black ? none : dark ? c(.21, .034) : white,
      lamp: g == null ? yellow : oklch(.86, .13, g), onLamp: own ? c(.26, .05) : Palette.dark,
      own: g == null ? base.own : dark ? oklch(.42, .07, g) : oklch(.92, .08, g), accent: g == null ? base.accent : dark ? oklch(.87, .11, g) : c(.48, .125),
    );
  }
  static Palette of(BuildContext context) { final t = Theme.of(context); return t.extension<Palette>() ?? (t.brightness == Brightness.dark ? night : day); }
  @override
  Palette copyWith() => this;
  @override
  Palette lerp(Palette? other, double t) => t < .5 ? this : other ?? this;

  /// Aasman jab apna rang chuna ho, warna null: tab waqt ke hisaab se.
  ({Color top, Color low, Color hill, Color ink})? get sky {
    if (black) return (top: const Color(0xff000000), low: Color.lerp(const Color(0xff000000), button, .3)!, hill: Color.lerp(const Color(0xff000000), button, .42)!, ink: const Color(0xffffffff));
    final t = paints[paint]?.$1;
    if (t == null) return null;
    final low = isDark ? oklch(.21, .035, t) : oklch(.9, .045, t);
    return (top: Color.lerp(low, button, .32)!, low: low, hill: Color.lerp(low, button, .45)!, ink: ink);
  }

  /// Har shakhs ka kamra: chat us ke halke rang mein, mere messages thore gehre, aur us ki likhai usi rang ki siyahi mein.
  Color room(int tint) => black ? deepest : Color.lerp(deepest, friends[tint], isDark ? .15 : .17)!;
  Color mine(int tint) => Color.lerp(sheet, friends[tint], isDark ? .26 : .4)!;
  /// Group mein har shakhs ka message us ke apne halke rang mein; kamre ki patti; aur kamre ka bara paanch-kona.
  Color them(int tint) => Color.lerp(sheet, friends[tint], isDark ? .17 : .15)!;
  Color deepRoom(int tint) => Color.lerp(deepest, friends[tint], isDark ? .09 : .32)!;
  Color get rug => isDark ? const Color(0x09ffffff) : const Color(0x80ffffff);
  Color card(int tint) => isDark ? Color.lerp(sheet, friends[tint], .3)! : Color.lerp(sheet, friends[tint], .34)!;
  /// Naye message wali qatar, naye message ka card, aur story ka card. Raat mein apna gehra rang, warna kala padta hai.
  Color fresh(int tint) => isDark ? Color.lerp(sheet, _dim[tint], .5)! : Color.lerp(sheet, friends[tint], .24)!;
  Color news(int tint) => isDark ? Color.lerp(sheet, _dim[tint], .6)! : Color.lerp(const Color(0xffffffff), friends[tint], .3)!;
  Color tale(int tint) => isDark ? Color.lerp(sheet, _dim[tint], .62)! : Color.lerp(const Color(0xffffffff), friends[tint], .42)!;
  static const _dim = [Color(0xff83423c), Color(0xff7d4a1e), Color(0xff356537), Color(0xff00685f), Color(0xff3c578a), Color(0xff604b83), Color(0xff7d415d), Color(0xff00617f)];
  /// Neeche ka menu, aur chuna hua hissa.
  Color get dock => isDark ? Color.lerp(sheet, const Color(0xffffffff), .04)! : sheet;
  Color get chosen => isDark ? Color.lerp(sheet, const Color(0xffffffff), .12)! : sheet;
  Color get box => isDark ? Color.lerp(ground, sheet, .82)! : sheet;
  static const green = Color(0xff1c8259);
  Color say(int tint) => (isDark ? _sayNight : _sayDay)[tint];
  static const _sayDay = [Color(0xff862723), Color(0xff7e3400), Color(0xff045e17), Color(0xff006256), Color(0xff234993), Color(0xff593888), Color(0xff7e2754), Color(0xff005784)];
  static const _sayNight = [Color(0xffffbfb6), Color(0xffffc79d), Color(0xffb2e4b2), Color(0xff91e7db), Color(0xffb6d5ff), Color(0xffdcc8ff), Color(0xffffbeda), Color(0xff97e0ff)];
  static const deep = [Color(0xffa83630), Color(0xff9f4600), Color(0xff107823), Color(0xff007c6e), Color(0xff305eb7), Color(0xff724aab), Color(0xff9f366c), Color(0xff0070a5)];
  /// Wall: deewar, us par laga kaghaz, aur kaghaz ke rang ki pin, mohar aur tick. Raat mein kaghaz zara dheema.
  Color wall(int tint) => Color.lerp(deepest, friends[tint], black ? .12 : isDark ? .2 : .21)!;
  Color paper(int tint, [double? much]) => dimmed(Color.lerp(const Color(0xffffffff), friends[tint], much ?? (isDark ? .56 : .32))!);
  Color dimmed(Color c) => isDark ? Color.lerp(const Color(0xff000000), c, .9)! : c;
  static const pins = [Color(0xffc67067), Color(0xffbe7a43), Color(0xff5f9e61), Color(0xff12a195), Color(0xff678ccf), Color(0xff977cc5), Color(0xffbf6f93), Color(0xff2f99c0)];
  static const waxes = [Color(0xffbd330b), Color(0xffad4c00), Color(0xff008732), Color(0xff008888), Color(0xff455ed2), Color(0xff8946ba), Color(0xffb82d67), Color(0xff0075c4)];
  static const ticks = [Color(0xff93332d), Color(0xff8b4000), Color(0xff186a23), Color(0xff006d62), Color(0xff2d54a0), Color(0xff644395), Color(0xff8b3360), Color(0xff006390)];
  List<BoxShadow> get lift => [BoxShadow(color: isDark ? const Color(0x59000000) : const Color(0x21182046), blurRadius: 22, offset: const Offset(0, 6))];
}

/// Phone ki setting: harkat kam.
bool calm(BuildContext context) => MediaQuery.disableAnimationsOf(context);

final _themes = <Palette, ThemeData>{};
/// Aik palette ki aik hi theme: dobara banane mein waqt lagta hai.
ThemeData themeOf(Palette p) => _themes[p] ??= _theme(p);
ThemeData _theme(Palette p) {
  final scheme = ColorScheme.fromSeed(seedColor: p.button, brightness: p.isDark ? Brightness.dark : Brightness.light)
      .copyWith(surface: p.ground, onSurface: p.ink, primary: p.ink, onPrimary: p.ground, error: p.wrong, outline: p.line);
  return ThemeData(
    extensions: [p],
    colorScheme: scheme,
    scaffoldBackgroundColor: p.ground,
    fontFamily: 'Baloo', fontFamilyFallback: const ['Noto Color Emoji'],
    splashFactory: InkSparkle.splashFactory,
    textSelectionTheme: TextSelectionThemeData(cursorColor: p.ink, selectionColor: Palette.friends[4].withValues(alpha: .35), selectionHandleColor: p.button),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {TargetPlatform.android: PredictiveBackPageTransitionsBuilder()}),
    appBarTheme: AppBarTheme(systemOverlayStyle: barsOf(p)),
    datePickerTheme: _dates(p), timePickerTheme: _times(p),
  );
}

// Calendar aur ghari: app ke apne rang aur harf, Android ke sada nahi.
TextStyle _word(Palette p, double size, [FontWeight weight = FontWeight.w600]) => TextStyle(fontFamily: 'Baloo', fontSize: size, fontWeight: weight, color: p.ink, height: 1.25);
const _round = RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(28)));
ButtonStyle _plain(Palette p) => TextButton.styleFrom(foregroundColor: p.accent, textStyle: _word(p, 17.5, FontWeight.w700), padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12));
WidgetStateColor _when(Color chosen, [Color? off, Color? other]) => WidgetStateColor.resolveWith((s) => s.contains(WidgetState.selected) ? chosen : (s.contains(WidgetState.disabled) ? off : other) ?? Colors.transparent);
DatePickerThemeData _dates(Palette p) => DatePickerThemeData(
      backgroundColor: p.sheet, surfaceTintColor: Colors.transparent, elevation: 0, shape: _round, dividerColor: Colors.transparent,
      headerBackgroundColor: p.sheet, headerForegroundColor: p.ink, headerHeadlineStyle: _word(p, 30, FontWeight.w800), headerHelpStyle: _word(p, 15.5).copyWith(color: p.soft),
      weekdayStyle: _word(p, 15, FontWeight.w700).copyWith(color: p.soft), dayStyle: _word(p, 17), yearStyle: _word(p, 17),
      dayForegroundColor: _when(p.onButton, p.soft.withValues(alpha: .45), p.ink), dayBackgroundColor: _when(p.button), todayForegroundColor: _when(p.onButton, p.soft, p.accent), todayBackgroundColor: _when(p.button), todayBorder: BorderSide(color: p.accent, width: 2),
      yearForegroundColor: _when(p.onButton, p.soft.withValues(alpha: .45), p.ink), yearBackgroundColor: _when(p.button), cancelButtonStyle: _plain(p), confirmButtonStyle: _plain(p),
    );
TimePickerThemeData _times(Palette p) => TimePickerThemeData(
      backgroundColor: p.sheet, elevation: 0, shape: _round, helpTextStyle: _word(p, 15.5).copyWith(color: p.soft), entryModeIconColor: p.soft,
      hourMinuteColor: _when(p.button, null, p.field), hourMinuteTextColor: _when(p.onButton, null, p.ink), hourMinuteTextStyle: _word(p, 46, FontWeight.w800), hourMinuteShape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(18))),
      dayPeriodColor: _when(p.button, null, p.sheet), dayPeriodTextColor: _when(p.onButton, null, p.ink), dayPeriodTextStyle: _word(p, 16, FontWeight.w700), dayPeriodBorderSide: BorderSide(color: p.line, width: 2), dayPeriodShape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(14))),
      dialBackgroundColor: p.field, dialHandColor: p.button, dialTextColor: _when(p.onButton, null, p.ink), dialTextStyle: _word(p, 17), cancelButtonStyle: _plain(p), confirmButtonStyle: _plain(p),
    );

SystemUiOverlayStyle barsOf(Palette p) => (p.isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark)
    .copyWith(statusBarColor: Colors.transparent, systemNavigationBarColor: Colors.transparent, systemNavigationBarContrastEnforced: false);

TextStyle type(BuildContext context, double size, {FontWeight weight = FontWeight.w500, Color? colour, double height = 1.3}) =>
    TextStyle(fontSize: size, fontWeight: weight, color: colour ?? Palette.of(context).ink, height: height, letterSpacing: size > 26 ? -.4 : 0);
