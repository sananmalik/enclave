// Is phone ki apni pasand: rang, likhai, taare, aur kitna data kharch karna hai. Server ko nahi jati. (web: state/look.ts, lib/auto.ts)
import 'dart:convert';

import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/theme.dart';
import '../native/phone.dart' show Quality;
import 'vault.dart';

class Skin extends ChangeNotifier {
  Skin(this.vault, {this._mode = ThemeMode.system});
  final Vault vault;
  /// Rang badalne se theek pehle: purani tasveer rakh li jati hai, taake naya rang narmi se aaye.
  VoidCallback? before;

  ThemeMode _mode;
  var _paint = 'enclave', _size = 'normal', _black = false, _stars = true, _large = false, _buzz = true, _saver = false, _quality = Quality.standard;
  final _auto = {'photos': true, 'videos': false, 'voice': true, 'files': false};

  ThemeMode get mode => _mode;
  String get paint => _paint;
  String get size => _size;
  bool get black => _black;
  bool get stars => _stars;
  bool get large => _large;
  bool get buzz => _buzz;
  bool get saver => _saver;
  Quality get quality => _quality;
  static const sizes = {'small': .92, 'normal': 1.0, 'large': 1.12, 'huge': 1.25};
  double get text => sizes[_size]!;
  /// Kya yeh cheez khud aa jaye? "Kam data" sab se upar.
  bool autoOn(String what) => !_saver && (_auto[what] ?? false);
  bool autoSet(String what) => _auto[what] ?? false;

  Palette palette(bool dark) => Palette.make(_paint, dark: dark, black: _black);

  Future<void> load() async {
    final m = await vault.map('skin');
    // Pehle wali app ki do alag cheezein.
    final oldMode = m['mode'] ?? await vault.read('theme'), oldLarge = m['large'] ?? (await vault.read('home-large') == 'yes');
    _mode = ThemeMode.values.asNameMap()[oldMode] ?? _mode;
    _large = oldLarge == true;
    if (paints.containsKey(m['paint']) || m['paint'] == 'enclave') _paint = m['paint'] as String;
    if (sizes.containsKey(m['size'])) _size = m['size'] as String;
    _black = m['black'] == true; _stars = m['stars'] != false; _buzz = m['buzz'] != false; _saver = m['saver'] == true;
    _quality = Quality.values.asNameMap()[m['quality']] ?? _quality;
    if (m['auto'] case final Map<String, dynamic> a) { for (final k in _auto.keys) { if (a[k] is bool) _auto[k] = a[k] as bool; } }
    Buzz.on = _buzz;
    notifyListeners();
  }

  void set({ThemeMode? mode, String? paint, String? size, bool? black, bool? stars, bool? large, bool? buzz, bool? saver, Quality? quality, (String, bool)? auto}) {
    if (mode != null || paint != null || size != null || black != null) before?.call();
    _mode = mode ?? _mode; _paint = paint ?? _paint; _size = size ?? _size; _black = black ?? _black; _stars = stars ?? _stars; _large = large ?? _large; _buzz = buzz ?? _buzz; _saver = saver ?? _saver; _quality = quality ?? _quality;
    if (auto case (final k, final v)) _auto[k] = v;
    Buzz.on = _buzz;
    notifyListeners();
    vault.write('skin', jsonEncode({'mode': _mode.name, 'paint': _paint, 'size': _size, 'black': _black, 'stars': _stars, 'large': _large, 'buzz': _buzz, 'saver': _saver, 'quality': _quality.name, 'auto': _auto})).ignore();
  }
}
