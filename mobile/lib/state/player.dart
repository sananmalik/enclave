// Aik waqt mein aik hi awaz. Chat band ho ya app peeche jaye to awaz bhi ruk jati hai aur khuli file phone se mit jati hai.
import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:video_player/video_player.dart';

import 'files.dart';
import 'models.dart';

class Player extends ChangeNotifier {
  Player(this._files);
  final Files _files;
  String? cid;
  var playing = false, loading = false, speed = 1.0;
  var at = Duration.zero;
  VideoPlayerController? _on;
  File? _file;
  var _turn = 0;

  Future<void> toggle(Item i, Future<Uint8List> Function() bytes) async {
    if (cid == i.cid && _on != null) {
      if (playing) return _on!.pause();
      if (_on!.value.position >= _on!.value.duration) await _on!.seekTo(Duration.zero);
      return _on!.play();
    }
    if (cid == i.cid && loading) return;
    await stop();
    final turn = ++_turn;
    cid = i.cid; loading = true; notifyListeners();
    File? file;
    try {
      file = await _files.plain(i.content!.file!, bytes: await bytes());
      final v = VideoPlayerController.file(file);
      await v.initialize();
      if (turn != _turn) { await v.dispose(); return await Files.dropPlain(file); } // is dauran kuch aur chala diya
      _on = v; _file = file; loading = false;
      v.addListener(_look);
      await v.setPlaybackSpeed(speed);
      await v.play();
    } catch (_) {
      if (file != null) await Files.dropPlain(file);
      if (turn == _turn) await stop();
      rethrow;
    }
  }

  void _look() {
    final v = _on?.value;
    if (v == null) return;
    playing = v.isPlaying;
    at = v.isCompleted ? Duration.zero : v.position;
    notifyListeners();
  }
  Future<void> seek(double part) async { final v = _on; if (v != null) await v.seekTo(v.value.duration * part.clamp(0, 1)); }
  Future<void> nextSpeed() async { speed = speed == 1 ? 1.5 : speed == 1.5 ? 2 : 1; notifyListeners(); await _on?.setPlaybackSpeed(speed); }
  void pause() => unawaited(_on?.pause());

  Future<void> stop() async {
    _turn++;
    final v = _on, f = _file;
    _on = null; _file = null; cid = null; playing = loading = false; at = Duration.zero;
    notifyListeners();
    v?.removeListener(_look);
    await v?.dispose();
    if (f != null) await Files.dropPlain(f);
  }
}
