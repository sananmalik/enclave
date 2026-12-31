// Settings: is phone ki pasand, mood, salgirah, ghalti ki saaf likhai, aur asli photo se chhupi baatein nikalna.
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:enclave/look/buzz.dart';
import 'package:enclave/look/theme.dart';
import 'package:enclave/native/phone.dart' show Quality;
import 'package:enclave/state/fresh.dart' show appVersion;
import 'package:enclave/screens/security.dart';
import 'package:enclave/state/mood.dart';
import 'package:enclave/state/skin.dart';
import 'package:enclave/state/strip.dart';
import 'package:enclave/state/trouble.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart' hide paints;
import 'package:material_ui/material_ui.dart';

double _light(Color c) { double f(double v) => v <= .04045 ? v / 12.92 : (((v + .055) / 1.055)).clamp(0, 1).toDouble(); double g(double v) { final x = f(v); return v <= .04045 ? x : x * x * (x * .305306011 + .682171111) + .012522878 * x; } return .2126 * g(c.r) + .7152 * g(c.g) + .0722 * g(c.b); }
double _apart(Color a, Color b) { final x = _light(a), y = _light(b); return ((x > y ? x : y) + .05) / ((x > y ? y : x) + .05); }

void main() {
  test('version har jagah aik: app, pubspec, aur website', () {
    final [a, b, c] = [for (final n in appVersion.split('.')) int.parse(n)];
    expect(File('pubspec.yaml').readAsStringSync(), contains('version: $appVersion+${a * 10000 + b * 100 + c}\n'), reason: 'Android isi ginti se naya pehchanta hai');
    expect((jsonDecode(File('${Platform.environment['ENCLAVE_ROOT'] ?? '..'}/package.json').readAsStringSync()) as Map)['version'], appVersion);
  });

  test('pasand yaad rehti hai, aur purani app ki cheezein saath aati hain', () async {
    final vault = MemoryVault();
    await vault.write('theme', 'dark');
    await vault.write('home-large', 'yes');
    final a = Skin(vault);
    await a.load();
    expect((a.mode, a.large, a.paint, a.quality), (ThemeMode.dark, true, 'enclave', Quality.standard));
    a..set(paint: 'ocean', size: 'large', black: true, large: false)..set(quality: Quality.original, auto: ('videos', true))..set(buzz: false);
    await Future<void>.delayed(Duration.zero);
    final b = Skin(vault);
    await b.load();
    expect((b.mode, b.paint, b.text, b.black, b.large, b.quality, b.autoOn('videos'), Buzz.on), (ThemeMode.dark, 'ocean', 1.12, true, false, Quality.original, true, false));
    b.set(saver: true);
    expect((b.autoOn('photos'), b.autoSet('photos')), (false, true), reason: 'kam data sab se upar, magar chunao yaad');
    b.set(buzz: true);
    await vault.write('skin', '{"paint":"kuch","size":7,"quality":"x","auto":[]}');
    final c = Skin(vault);
    await c.load();
    expect((c.paint, c.size, c.quality, c.autoOn('photos')), ('enclave', 'normal', Quality.standard, true));
  });

  test('har rang mein likhai saaf parhi jati hai', () {
    for (final paint in ['enclave', ...paints.keys]) {
      for (final (dark, black) in const [(false, false), (true, false), (true, true)]) {
        final p = Palette.make(paint, dark: dark, black: black), at = '$paint ${dark ? 'dark' : 'light'}${black ? ' black' : ''}';
        for (final (what, a, b) in [('ink', p.ink, p.ground), ('soft', p.soft, p.ground), ('soft/box', p.soft, p.box), ('button', p.onButton, p.button), ('lamp', p.onLamp, p.lamp), ('wrong', p.wrong, p.box)]) { expect(_apart(a, b), greaterThan(4.4), reason: '$at: $what'); }
        expect(identical(p, Palette.make(paint, dark: dark, black: black)), isTrue);
      }
    }
  });

  test('mood waqt par khud hatta hai; salgirah aur 29 February', () {
    final now = DateTime.now().millisecondsSinceEpoch;
    expect(moodNow((id: 'chai', until: now + 60000)), 'chai');
    expect(moodNow((id: 'chai', until: now - 1)), isNull);
    expect(moodNow((id: 'chai', until: null)), 'chai');
    expect(readMood({'id': 'anjaan', 'until': null}), isNull);
    expect((readBirthday({'month': 2, 'day': 31}), readBirthday('x'), readBirthday({'month': 2, 'day': 29})), (null, null, (day: 29, month: 2)));
    expect((isBirthday((day: 29, month: 2), DateTime(2027, 2, 28)), isBirthday((day: 29, month: 2), DateTime(2028, 2, 28)), isBirthday((day: 29, month: 2), DateTime(2028, 2, 29))), (true, false, true));
  });

  test('ghalti ki likhai mein naam, message ya pata nahi jata', () {
    expect(plainError(StateError('No user "ali raza" at https://enclaveweb.app/x and a@b.com')), 'StateError: Bad state: No user … at … and …');
    expect(plainError(const FormatException('Unexpected character', 'raaz ki baat')), 'FormatException');
    expect(plainError(ArgumentError('x'), StackTrace.fromString('#0 f (package:enclave/screens/chat.dart:12:7)')), contains('(screens/chat.dart:12:7)'));
    expect(plainError(Exception('سلام دوست')), isNot(contains('سلام')));
  });

  test('device ka naam', () {
    expect(deviceName('Enclave app (Android)'), 'Enclave app on Android');
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/159.0 Safari/537.36 Edg/159.0'), 'Edge on Windows');
    expect(deviceName(''), 'Unknown device');
  });

  test('asli JPEG: GPS, phone ka naam aur peeche lagi video nikal jati hai, tasveer aur rukh waise hi', () {
    List<int> part(int kind, List<int> inside) => [0xff, kind, (inside.length + 2) >> 8, (inside.length + 2) & 255, ...inside];
    // Exif: aik hi khana, rukh = 6, aur us ke baad GPS ki likhai.
    final exif = [...ascii.encode('Exif'), 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, ...ascii.encode('GPS 33.6844 73.0479 Infinix')];
    final icc = part(0xe2, [...ascii.encode('ICC_PROFILE'), 0, 1, 1, 9, 9]), table = part(0xdb, [1, 2, 3]), scan = [...part(0xda, [1, 1, 0]), 5, 0xff, 0, 6, 0xff, 0xd0, 7];
    final photo = Uint8List.fromList([0xff, 0xd8, ...part(0xe1, exif), ...icc, ...part(0xfe, ascii.encode('note')), ...table, ...scan, 0xff, 0xd9, ...ascii.encode('ftypmp4 motion video')]);
    final got = strip(photo)!, text = latin1.decode(got.bytes);
    expect(got.mime, 'image/jpeg');
    for (final gone in ['GPS', 'Infinix', 'note', 'motion']) { expect(text.contains(gone), isFalse, reason: gone); }
    expect(got.bytes.length, 2 + 36 + icc.length + table.length + scan.length + 2);
    expect(got.bytes[2 + 29], 6, reason: 'rukh bacha');
    expect(got.bytes.sublist(38), [...icc, ...table, ...scan, 0xff, 0xd9]);
    expect(strip(Uint8List.sublistView(photo, 0, 60)), isNull, reason: 'adhoori file');
    expect(strip(Uint8List.fromList(List.filled(40, 1))), isNull);
  });

  test('PNG aur WebP se bhi likhi baatein nikalti hain', () {
    List<int> chunk(String kind, List<int> d) => [0, 0, 0, d.length, ...ascii.encode(kind), ...d, 0, 0, 0, 0];
    final png = Uint8List.fromList([0x89, ...ascii.encode('PNG\r\n'), 0x1a, 0x0a, ...chunk('IHDR', [1]), ...chunk('tEXt', ascii.encode('Islamabad')), ...chunk('eXIf', [1]), ...chunk('IDAT', [2]), ...chunk('IEND', [])]);
    final a = strip(png)!;
    expect((a.mime, latin1.decode(a.bytes).contains('Islamabad'), latin1.decode(a.bytes).contains('eXIf'), latin1.decode(a.bytes).contains('IDAT')), ('image/png', false, false, true));
    List<int> riff(String kind, List<int> d) => [...ascii.encode(kind), d.length, 0, 0, 0, ...d, if (d.length.isOdd) 0];
    final body = [...riff('VP8X', [0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0]), ...riff('VP8 ', [1, 2, 3]), ...riff('EXIF', ascii.encode('GPS here'))];
    final b = strip(Uint8List.fromList([...ascii.encode('RIFF'), body.length + 4, 0, 0, 0, ...ascii.encode('WEBP'), ...body]))!;
    expect((b.mime, latin1.decode(b.bytes).contains('GPS'), b.bytes[20] & 0xc, b.bytes[4]), ('image/webp', false, 0, b.bytes.length - 8));
  });
}
