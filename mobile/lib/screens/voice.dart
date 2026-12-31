// Voice note: sunna, aur mic daba kar bolna. Chhorne par jati hai, baayein khenchne par radd, upar khenchne par ungli uthane ke baad bhi chalti hai.
import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../look/character.dart' show PentagonBorder;
import '../look/ico.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/format.dart';
import '../state/models.dart';
import '../state/store.dart';
import '../look/buzz.dart';

class VoiceBubble extends StatelessWidget {
  const VoiceBubble(this.i, {super.key, required this.tint, required this.room, required this.meta});
  final Item i;
  final int tint; // bolne wale ka rang
  final Color room;
  final Widget meta; // waqt aur nishan, isi satar ke aakhir mein
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), s = Home.of(context), f = i.content!.file!, player = s.player, ink = p.say(tint), soft = Color.lerp(p.soft, p.ink, .32)!;
    final wide = (MediaQuery.textScalerOf(context).scale(156)).clamp(136.0, max(136.0, MediaQuery.sizeOf(context).width - 190)).toDouble();
    Future<void> play([num? from]) async {
      Buzz.selectionClick();
      try { await player.toggle(i, () => s.bytesOf(i)); if (from != null) await player.seek(from.toDouble()); } catch (e) { if (context.mounted) say(context, e is Failure ? '$e' : 'This voice note could not be played.'); }
    }
    return ListenableBuilder(listenable: Listenable.merge([player, s.files]), builder: (context, _) {
      final mine = player.cid == i.cid, playing = mine && player.playing, busy = (mine && player.loading) || (i.id == null && s.files.moving.containsKey(i.cid));
      final total = f.seconds > 0 ? f.seconds : 1.0, gone = mine ? (player.at.inMilliseconds / 1000 / total).clamp(0.0, 1.0) : 0.0;
      return Padding(padding: const EdgeInsets.only(top: 3), child: Row(mainAxisSize: MainAxisSize.min, children: [
        Press(label: playing ? 'Pause' : 'Play voice note', by: .9, onTap: busy ? () {} : play, child: Container(width: 46, height: 44, alignment: const Alignment(0, .18), decoration: ShapeDecoration(shape: const PentagonBorder(), color: ink), child: busy ? Dots(colour: room, size: 5) : Ico(playing ? 'pause' : 'play', size: 22, colour: room, lit: room))),
        const SizedBox(width: 11),
        SizedBox(width: wide, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapUp: (d) => mine ? player.seek(d.localPosition.dx / wide) : play(d.localPosition.dx / wide), onHorizontalDragUpdate: mine ? (d) => player.seek(d.localPosition.dx / wide) : null,
            child: CustomPaint(size: Size(wide, 28), painter: Wave(f.peaks.isEmpty ? const [.3] : f.peaks, gone, ink, ink.withValues(alpha: .34), knob: mine)),
          ),
          const SizedBox(height: 1),
          Row(children: [
            Text(mine && (playing || gone > 0) ? spoken(player.at.inMilliseconds / 1000) : spoken(f.seconds), style: type(context, 13, colour: soft).copyWith(fontFeatures: const [FontFeature.tabularFigures()])),
            if (mine) Semantics(button: true, label: 'Playback speed', child: GestureDetector(onTap: () { Buzz.selectionClick(); player.nextSpeed(); }, child: Container(margin: const EdgeInsets.only(left: 6), padding: const EdgeInsets.fromLTRB(7, 2, 7, 0), decoration: BoxDecoration(color: ink.withValues(alpha: .16), borderRadius: BorderRadius.circular(9)), child: Text('${player.speed == player.speed.roundToDouble() ? player.speed.round() : player.speed}x', style: type(context, 12.5, weight: FontWeight.w700, colour: ink, height: 1.25))))),
            Expanded(child: Align(alignment: Alignment.centerRight, child: FittedBox(fit: BoxFit.scaleDown, child: meta))),
          ]),
        ])),
      ]));
    });
  }
}

class Wave extends CustomPainter {
  const Wave(this.peaks, this.gone, this.on, this.off, {this.knob = false});
  final List<double> peaks;
  final double gone;
  final Color on, off;
  final bool knob; // yahan tak suna
  @override
  void paint(Canvas canvas, Size size) {
    const n = 32;
    final step = size.width / n;
    for (var i = 0; i < n; i++) {
      final v = peaks[(i * peaks.length ~/ n).clamp(0, peaks.length - 1)], h = max(4.0, v * size.height);
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromCenter(center: Offset(step * (i + .5), size.height / 2), width: 3, height: h), const Radius.circular(2)), Paint()..color = i / n < gone ? on : off);
    }
    if (knob) canvas.drawCircle(Offset((size.width * gone).clamp(5, size.width - 5), size.height / 2), 5.5, Paint()..color = on);
  }
  @override
  bool shouldRepaint(Wave o) => o.gone != gone || o.peaks != peaks || o.on != on;
}

/// Unchi neechi awaz ko 48 lakeeron mein. (web: media.ts ka squeeze)
List<double> squeeze(List<double> levels, [int count = 48]) {
  final top = levels.fold(.05, max);
  return [for (var i = 0; i < count; i++) (() {
    final from = i * levels.length ~/ count, to = max((i + 1) * levels.length ~/ count, from + 1);
    final part = levels.sublist(min(from, levels.length), min(to, levels.length));
    return (part.fold(0.0, max) / top * 100).round() / 100;
  })()];
}

class Recording extends ChangeNotifier {
  Recording(this._store, this._chat) { _store.calls.began.addListener(_call); }
  void _call() { if (on) unawaited(finish(false)); } // call ko mic chahiye
  final Store _store;
  final Chat _chat;
  static const limit = 900.0, cancelAt = 110.0, lockAt = 80.0;
  var on = false, locked = false, paused = false;
  var left = 0.0, up = 0.0;
  final levels = <double>[];
  final _clock = Stopwatch();
  double get seconds => _clock.elapsedMilliseconds / 1000;
  Timer? _tick;
  File? _file;
  var _wanted = false, _starting = false;
  String? wrong; // aik dafa dikhane wali baat

  void _fail(String why) { wrong = why; notifyListeners(); wrong = null; }

  /// Mic par ungli rakhi.
  Future<void> press() async {
    if (on || _starting) return;
    if (_store.calls.busy) return _fail('You cannot record while you are on a call.');
    _starting = _wanted = true;
    left = up = 0;
    try {
      final may = await Phone.mic();
      if (may == 'no') return _fail('Enclave may not use the microphone. Allow it in your phone’s settings.');
      if (may == 'now') return; // ijazat abhi mili: ungli hat chuki hai, dobara dabaye
      await _store.player.stop();
      final f = _file = await _store.files.empty('m4a');
      await Phone.record(f.path);
      Buzz.mediumImpact();
      on = true; paused = false; locked = !_wanted; levels.clear();
      _clock..reset()..start();
      _tick = Timer.periodic(const Duration(milliseconds: 100), (_) async {
        if (paused) return;
        levels.add(min(1, await Phone.level() / 24000));
        _store.typing(_chat, how: 'voice');
        if (seconds > limit) unawaited(finish(true));
        notifyListeners();
      });
      notifyListeners();
    } catch (_) {
      await _end();
      _fail('The microphone could not be started. Another app may be using it.');
    } finally { _starting = false; }
  }

  void move(Offset by) {
    if (!on || locked) return;
    left = max(0, -by.dx); up = max(0, -by.dy);
    if (left > cancelAt) { Buzz.heavyImpact(); unawaited(finish(false)); return; }
    if (up > lockAt && left < cancelAt / 2) { Buzz.selectionClick(); locked = true; }
    notifyListeners();
  }

  /// Ungli uthi.
  void release() {
    _wanted = false;
    if (!on || locked) return;
    if (seconds < .35) { locked = true; notifyListeners(); return; } // sirf dabaya tha: khuli rahe
    if (seconds < .7) { unawaited(finish(false)); return _fail('Hold the button while you speak, then let go to send.'); }
    unawaited(finish(true));
  }

  Future<void> pauseOrGo() async { if (!on) return; if (paused) { await Phone.resume(); _clock.start(); } else { await Phone.pause(); _clock.stop(); } paused = !paused; notifyListeners(); }

  Future<void> finish(bool send) async {
    if (!on) return;
    on = false;
    final f = _file, long = seconds, peaks = squeeze(levels);
    await _end();
    if (f == null) return;
    try {
      if (send && long >= .7 && f.existsSync()) await _store.sendFile(_chat, kind: 'voice', bytes: await f.readAsBytes(), name: 'voice', mime: 'audio/mp4', shape: {'seconds': long, 'peaks': peaks});
    } catch (e) { _fail(errorText(e)); } finally { f.delete().ignore(); }
  }
  Future<void> _end() async { _tick?.cancel(); _clock.stop(); on = locked = paused = false; left = up = 0; notifyListeners(); await Phone.stop().then((_) {}, onError: (_) {}); }

  var _gone = false;
  @override
  void notifyListeners() { if (!_gone) super.notifyListeners(); }
  @override
  void dispose() { _store.calls.began.removeListener(_call); unawaited(finish(false)); _gone = true; super.dispose(); }
}

/// Bolte waqt likhne ki jagah yeh patti: likhne wale khane ke andar hi.
class RecordingBar extends StatelessWidget {
  const RecordingBar(this.r, {super.key});
  final Recording r;
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context);
    final last = r.levels.length > 32 ? r.levels.sublist(r.levels.length - 32) : r.levels, stay = (1 - r.left / Recording.cancelAt).clamp(0.0, 1.0);
    Widget tool(String icon, String label, VoidCallback onTap, Color colour) => Press(label: label, by: .86, onTap: onTap, child: SizedBox(width: 42, height: 42, child: Center(child: Ico(icon, size: 24, colour: colour))));
    return SizedBox(height: 42, child: Row(children: [
      if (r.locked) tool('bin', 'Delete the recording', () => r.finish(false), p.wrong) else const SizedBox(width: 12),
      _Beat(on: !r.paused, colour: r.paused ? p.soft : p.wrong), const SizedBox(width: 9),
      Semantics(liveRegion: false, child: Text(spoken(r.seconds), style: type(context, 17.5, weight: FontWeight.w600, colour: r.seconds > Recording.limit - 60 ? p.wrong : p.ink).copyWith(fontFeatures: const [FontFeature.tabularFigures()]))),
      const SizedBox(width: 12),
      if (r.locked) Expanded(child: ClipRect(child: CustomPaint(size: const Size(double.infinity, 28), painter: Wave([for (var i = last.length; i < 32; i++) 0, for (final v in last) min(1, v * 2.2)], 1, p.ink, p.ink))))
      else Expanded(child: Opacity(opacity: stay, child: Transform.translate(offset: Offset(-r.left * .5, 0), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Ico('back', size: 18, colour: p.soft), const SizedBox(width: 4), Flexible(child: Text('Slide to cancel', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16, colour: p.soft)))])))),
      if (r.locked) tool(r.paused ? 'mic' : 'pause', r.paused ? 'Continue recording' : 'Pause recording', r.pauseOrGo, r.paused ? p.wrong : p.ink),
    ]));
  }
}

/// Awaz bhari ja rahi hai: laal paanch-kona dhadakta hai.
class _Beat extends StatefulWidget {
  const _Beat({required this.on, required this.colour});
  final bool on;
  final Color colour;
  @override
  State<_Beat> createState() => _BeatState();
}

class _BeatState extends State<_Beat> with SingleTickerProviderStateMixin {
  late final _t = AnimationController(vsync: this, duration: const Duration(milliseconds: 700), value: 1);
  void _run() { if (widget.on && !calm(context)) { if (!_t.isAnimating) _t.repeat(reverse: true); } else { _t.stop(); _t.value = 1; } }
  @override
  void didChangeDependencies() { super.didChangeDependencies(); _run(); }
  @override
  void didUpdateWidget(_Beat o) { super.didUpdateWidget(o); _run(); }
  @override
  void dispose() { _t.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => FadeTransition(opacity: Tween(begin: .35, end: 1.0).animate(_t), child: Container(width: 13, height: 12.4, decoration: ShapeDecoration(shape: const PentagonBorder(), color: widget.colour)));
}
