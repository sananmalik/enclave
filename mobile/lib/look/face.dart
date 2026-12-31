// Kisi ka chehra: photo ho to photo, warna kirdaar.
import 'dart:async';
import 'dart:math';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';

import '../state/store.dart';
import 'character.dart';
import 'look.dart';
import 'theme.dart';

class Face extends StatelessWidget {
  const Face({super.key, required this.seed, this.photo, this.look, this.tint, this.size = 54, this.asleep = false, this.group = false, this.mood, this.party = false});
  factory Face.chat(Store s, Chat c, {double size = 54}) => Face(
      seed: c.isGroup ? c.id : s.peerOf(c), photo: s.photoOf(c), look: s.lookOf(c), tint: s.tintOf(c), size: size, group: c.isGroup, asleep: !c.isGroup && !s.isOwn(c) && s.personOf(c)?.online != true, mood: c.isGroup ? null : s.moodOf(s.peerOf(c)), party: !c.isGroup && s.hasBirthday(s.peerOf(c)));
  factory Face.person(Store s, String who, {double size = 54, int? tint, bool awake = false}) {
    final p = s.people[who], me = who == s.username;
    return Face(seed: who, photo: me ? s.photo : p?.photo, look: me ? s.look : p?.look, tint: tint ?? hue(me ? who : Store.directId(s.username, who)), size: size, asleep: !me && !awake && p?.online != true, mood: s.moodOf(who), party: s.hasBirthday(who));
  }
  final String seed;
  final Uint8List? photo;
  final Look? look;
  final int? tint;
  final double size;
  final bool asleep, group, party;
  final String? mood;

  @override
  Widget build(BuildContext context) {
    final p = photo;
    final face = Character(seed, look: look, colour: tint, size: size, asleep: asleep, group: group, mood: mood, party: party);
    if (p == null) return face;
    final px = (size * MediaQuery.devicePixelRatioOf(context)).round();
    return ExcludeSemantics(child: SizedBox(width: size, height: size * .951, child: ClipPath(clipper: const ShapeBorderClipper(shape: PentagonBorder()),
        child: Image.memory(p, fit: BoxFit.cover, cacheWidth: px, gaplessPlayback: true, errorBuilder: (_, _, _) => face))));
  }
}

/// Kabhi kabhi palak jhapakta hai. Sirf bari screens par, list mein nahi.
class Alive extends StatefulWidget {
  const Alive(this.seed, {super.key, this.look, this.colour, required this.size, this.shut = false, this.white = false, this.mood, this.party = false, this.sad = false, this.glad = false});
  /// Koi asal shakhs, aaj ke haal ke sath.
  Alive.of(Store s, String who, {super.key, required this.size, this.colour, this.shut = false, this.white = false, this.sad = false, this.glad = false}) : seed = who, look = who == s.username ? s.look : s.people[who]?.look, mood = s.moodOf(who), party = s.hasBirthday(who);
  final String? mood;
  final String seed;
  final Look? look;
  final int? colour;
  final double size;
  final bool shut, white, party, sad, glad;
  @override
  State<Alive> createState() => _AliveState();
}

class _AliveState extends State<Alive> {
  static final _any = Random();
  Timer? _t;
  var _blink = false;
  @override
  void didChangeDependencies() { super.didChangeDependencies(); _t?.cancel(); if (!calm(context)) _next(); }
  void _next() => _t = Timer(Duration(milliseconds: _blink ? 120 : 1800 + _any.nextInt(4200)), () { setState(() => _blink = !_blink); _next(); });
  @override
  void dispose() { _t?.cancel(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Character(widget.seed, look: widget.look, colour: widget.colour, size: widget.size, shut: widget.shut || _blink, white: widget.white, mood: widget.mood, party: widget.party, sad: widget.sad, glad: widget.glad);
}
