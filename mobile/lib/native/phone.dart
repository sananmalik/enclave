// Jo sirf Android khud kar sakta hai (Phone.kt): photo chhoti karna, awaz bharna, file save karna.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../net/failure.dart';
import '../state/strip.dart';

/// Bhejne wali photo aur video kitni saaf jaye.
enum Quality { saver, standard, high, original }

typedef ReadyPhoto = ({Uint8List bytes, String mime, Map<String, dynamic> shape});

abstract final class Phone {
  static const _to = MethodChannel('enclave/phone');
  static Future<T?> _ask<T>(String what, [Map<String, Object?>? how]) async {
    try { return await _to.invokeMethod<T>(what, how); } on PlatformException catch (e) { throw Failure('local', text: e.message); }
  }

  /// Bhejne layaq photo. Dobara bante hi us mein likhi jagah (GPS) khud nikal jati hai, asli mein se strip() nikalta hai. GIF waise hi: warna harkat khatam ho jati.
  /// made: hamari apni banayi hui (editor se), PNG: "Original" mein bhi webp ban kar jati hai, warna bohat bari hoti.
  /// most: server is se bari file nahi leta; asli is se bari ho to "High" wali jati hai.
  static Future<ReadyPhoto> photo(String path, {Quality quality = Quality.standard, int? most, bool made = false}) async {
    try {
      final head = await File(path).openRead(0, 4).first;
      final gif = head.length >= 3 && head[0] == 0x47 && head[1] == 0x49 && head[2] == 0x46;
      final whole = quality == Quality.original && !made;
      final (side, how) = switch (quality) { Quality.original when made => (4096, 92), Quality.saver => (1280, 66), Quality.standard => (1600, 78), _ => (2560, 86) };
      final r = (await _to.invokeMapMethod<String, Object?>('photo', {'path': path, 'side': side, 'quality': how}))!, w = r['w']! as int, h = r['h']! as int;
      var bytes = r['bytes']! as Uint8List, mime = 'image/webp';
      if (gif) { bytes = await File(path).readAsBytes(); mime = 'image/gif'; }
      // Pehle se chhoti photo dobara banane se bari ho jaye to asli hi behtar hai.
      else if (whole || (w < side && h < side && await File(path).length() < bytes.length * 1.5)) {
        final bare = await compute(strip, await File(path).readAsBytes());
        if (bare != null && (whole ? bare.bytes.length <= (most ?? bare.bytes.length) : bare.bytes.length <= bytes.length)) (:bytes, :mime) = bare;
      }
      return (bytes: bytes, mime: mime, shape: {'w': w, 'h': h, 'thumb': base64Encode(r['thumb']! as Uint8List)});
    } on PlatformException {
      throw const Failure('local', text: 'This photo could not be opened.');
    }
  }

  static String photoName(String mime) => 'photo.${switch (mime) { 'image/gif' => 'gif', 'image/jpeg' => 'jpg', 'image/png' => 'png', _ => 'webp' }}';

  /// Report ke sath jane wali tasveer: server 280 KB se bari nahi leta.
  static Future<String> shot(String path) async {
    try {
      for (final (side, quality) in const [(1900, 78), (1600, 70), (1300, 60), (1000, 50), (760, 40)]) {
        final r = await _to.invokeMapMethod<String, Object?>('photo', {'path': path, 'side': side, 'quality': quality}), b = r!['bytes']! as Uint8List;
        if (b.length <= 280000) return base64Encode(b);
      }
    } on PlatformException { throw const Failure('local', text: 'This picture cannot be opened here. Try another one.'); }
    throw const Failure('local', text: 'This picture has too much detail. Crop it to the part that matters.');
  }
  /// "Android 16, Infinix X6853".
  static Future<String> about() async { try { return await _to.invokeMethod<String>('about') ?? 'Android'; } catch (_) { return 'Android'; } }

  /// Chhoti si jhalak, base64.
  static Future<String> glimpse(String path) async { final r = await _to.invokeMapMethod<String, Object?>('photo', {'path': path, 'side': 360, 'quality': 60}); return base64Encode(r!['bytes']! as Uint8List); }

  /// Deewar ke kaghaz ke andar jane wali: itne huroof se bari na ho.
  static Future<Uint8List?> small(String path, int most) async {
    for (final (side, quality) in const [(320, 68), (260, 60), (200, 55), (120, 50)]) {
      final r = await _to.invokeMapMethod<String, Object?>('photo', {'path': path, 'side': side, 'quality': quality}), b = r!['bytes']! as Uint8List;
      if ((b.length + 2) ~/ 3 * 4 <= most) return b;
    }
    return null;
  }

  /// Profile ke liye chhoti chaukor, base64.
  static Future<String> face(String path) async {
    try { return base64Encode((await _to.invokeMethod<Uint8List>('face', {'path': path}))!); } on PlatformException { throw const Failure('local', text: 'This photo could not be opened.'); }
  }

  static Future<({Map<String, dynamic> shape, Uint8List? first})> video(String path) async {
    final r = (await _to.invokeMapMethod<String, Object?>('video', {'path': path}))!;
    return (shape: {'w': r['w'], 'h': r['h'], 'seconds': r['seconds'], if (r['thumb'] != null) 'thumb': base64Encode(r['thumb']! as Uint8List)}, first: r['first'] as Uint8List?);
  }

  static Completer<void>? _film;
  /// Video ko bhejne layaq chhota karna. Nayi file mein sirf tasveer aur awaz hoti hai, jagah (GPS) nahi. [to] par likhi jati hai.
  static Future<void> film(String path, String to, int most, void Function(int percent) onProgress, {bool sharp = false}) async {
    final done = _film = Completer<void>();
    _to.setMethodCallHandler((call) async {
      if (call.method != 'filmed' || _film == null) return;
      final wrong = call.arguments as String?;
      if (wrong == null) { _film!.complete(); } else { _film!.completeError(Failure('local', text: wrong)); }
      _film = null;
    });
    final tick = Timer.periodic(const Duration(milliseconds: 300), (_) async { final n = await _to.invokeMethod<int>('filming').catchError((_) => 0); if (!done.isCompleted) onProgress(n ?? 0); });
    try { await _ask<void>('film', {'path': path, 'to': to, 'most': most, 'sharp': sharp}); await done.future; } finally { tick.cancel(); if (_film == done) _film = null; }
  }
  static Future<void> stopFilm() async { final f = _film; _film = null; await _ask<void>('filmstop'); if (f != null && !f.isCompleted) f.completeError(const Failure('stopped')); }

  static Future<void> save(String path, String name, String type) => _ask<bool>('save', {'path': path, 'name': name, 'type': type.isEmpty ? 'application/octet-stream' : type});

  /// Naya version Android ke hawale. Wapas tab aata hai jab user ne haan ya na kar di; haan par app khud band ho jati hai.
  static Future<void> install(String path, String sha) async {
    try { await _update.invokeMethod<void>('install', {'path': path, 'sha': sha}); } on PlatformException catch (e) { throw Failure('local', text: e.message); }
  }
  static const _update = MethodChannel('enclave/update');

  /// Link phone ke browser mein.
  static Future<void> open(String link) => _ask<void>('open', {'link': link});

  /// yes: pehle se ijazat; now: abhi mili (ungli button par nahi); no: nahi mili.
  static Future<String> mic({bool call = false}) async => await _ask<String>('mic', {'call': call}) ?? 'no';
  static Future<void> record(String path) => _ask<void>('record', {'path': path});
  static Future<void> pause() => _ask<void>('pause');
  static Future<void> resume() => _ask<void>('resume');
  static Future<void> stop() => _ask<void>('stop');
  static Future<int> level() async => await _ask<int>('level') ?? 0;
  /// Aik dafa wali photo khuli ho to screenshot nahi.
  static Future<void> secret(bool on) => _to.invokeMethod<void>('secret', {'on': on}).then((_) {}, onError: (_) {});
  static Future<void> cover(bool on) => _to.invokeMethod<void>('cover', {'on': on}).then((_) {}, onError: (_) {});
  /// Photo editor: screen ke kinare se shuru lakeer ko Android "wapas" na samjhe.
  static Future<void> edges(bool own) => _to.invokeMethod<void>('edges', {'own': own}).then((_) {}, onError: (_) {});
  /// App ke peeche ka rang. Test mein Android hota hi nahi.
  static Future<void> ground(int colour) => _to.invokeMethod<void>('ground', {'colour': colour}).then((_) {}, onError: (_) {});
}
