// Photo bhejne se pehle badalna: ghumana, katna, likhna aur lakeerein. Sirf hisaab, taake test ho sake. (web: lib/edit.ts, lib/zoom.ts)
// Har jagah 0 se 1 tak ke hisse: ghumai hui poori tasveer ki chaurai aur unchai ke mutabiq.
import 'dart:math';
import 'dart:ui';

const wholePhoto = Rect.fromLTWH(0, 0, 1, 1), minCrop = .05, mostZoom = 5.0;

/// pen aur marker: ungli ka rasta. arrow: pehle se aakhri nuqte tak. hide: us jagah ko bare khanon se dhakna.
enum Stroke { pen, marker, arrow, hide }

sealed class Mark {
  const Mark();
  Mark moved(Offset Function(Offset) to);
}
/// width: tasveer ki chhoti taraf ka hissa.
class LineMark extends Mark {
  LineMark(this.stroke, this.colour, this.width, this.points);
  final Stroke stroke;
  final Color colour;
  final double width;
  final List<Offset> points;
  @override
  LineMark moved(Offset Function(Offset) to) => LineMark(stroke, colour, width, [for (final p in points) to(p)]);
}
/// Likhai ya emoji: beech ka nuqta, size (chhoti taraf ka hissa), jhukao. plate: likhai ke peeche rang.
class LabelMark extends Mark {
  const LabelMark(this.text, this.colour, this.size, this.at, {this.angle = 0, this.emoji = false, this.plate = false});
  final String text;
  final Color colour;
  final double size, angle;
  final Offset at;
  final bool emoji, plate;
  LabelMark copy({String? text, Color? colour, double? size, Offset? at, double? angle, bool? plate}) => LabelMark(text ?? this.text, colour ?? this.colour, size ?? this.size, at ?? this.at, angle: angle ?? this.angle, emoji: emoji, plate: plate ?? this.plate);
  @override
  LabelMark moved(Offset Function(Offset) to) => copy(at: to(at));
}

/// Tasveer pehle ghoomti hai (turns, 90 darje seedhi taraf), phir aaine ki tarah ulti hoti hai (flip).
class Edit {
  const Edit({this.turns = 0, this.flip = false, this.crop = wholePhoto, this.marks = const []});
  final int turns;
  final bool flip;
  final Rect crop;
  final List<Mark> marks;
  Edit copy({int? turns, bool? flip, Rect? crop, List<Mark>? marks}) => Edit(turns: turns ?? this.turns, flip: flip ?? this.flip, crop: crop ?? this.crop, marks: marks ?? this.marks);
  /// Na badla ho to asal file hi jati hai.
  bool get changed => turns != 0 || flip || marks.isNotEmpty || crop != wholePhoto;

  /// Katna aur sab nishan sath ghoomte hain, likhai seedhi rehti hai. Ulti tasveer ko seedhi taraf ghumana = asal ko ulti taraf.
  Edit turned() => Edit(turns: (turns + (flip ? 3 : 1)) % 4, flip: flip, crop: Rect.fromLTWH(1 - crop.top - crop.height, crop.left, crop.height, crop.width), marks: [for (final m in marks) m.moved((p) => Offset(1 - p.dy, p.dx))]);
  Edit mirrored() => Edit(turns: turns, flip: !flip, crop: Rect.fromLTWH(1 - crop.left - crop.width, crop.top, crop.width, crop.height), marks: [for (final m in marks) switch (m.moved((p) => Offset(1 - p.dx, p.dy))) { final LabelMark l => l.copy(angle: l.angle == 0 ? 0 : -l.angle), final x => x }]);
}

Size turnedSize(Size s, int turns) => turns.isOdd ? s.flipped : s;
/// Dabbe mein poora aaye, beech mein.
Rect fitIn(Size what, Rect box) {
  final by = min(box.width / what.width, box.height / what.height);
  return Rect.fromCenter(center: box.center, width: what.width * by, height: what.height * by);
}
Rect moveCrop(Rect r, Offset by) => Rect.fromLTWH((r.left + by.dx).clamp(0.0, max(0.0, 1 - r.width)), (r.top + by.dy).clamp(0.0, max(0.0, 1 - r.height)), r.width, r.height);
/// Kona ya kinara kheenchna, saamne wala apni jagah. x: -1 baayan, 1 daayan; y: -1 upar, 1 neeche. shape: chaurai / unchai (hisson mein) jo qaim rahe.
Rect dragCrop(Rect r, int x, int y, Offset by, [double? shape]) {
  var Rect(:left, :top, :right, :bottom) = r;
  if (shape != null && x != 0 && y != 0) {
    final room = min(x < 0 ? right : 1 - left, (y < 0 ? bottom : 1 - top) * shape), least = min(room, minCrop * max(1.0, shape));
    final w = max(r.width + x * by.dx, (r.height + y * by.dy) * shape).clamp(least, room), h = w / shape;
    return Rect.fromLTWH(x < 0 ? right - w : left, y < 0 ? bottom - h : top, w, h);
  }
  if (x < 0) { left = (left + by.dx).clamp(0.0, max(0.0, right - minCrop)); } else if (x > 0) { right = (right + by.dx).clamp(min(1.0, left + minCrop), 1.0); }
  if (y < 0) { top = (top + by.dy).clamp(0.0, max(0.0, bottom - minCrop)); } else if (y > 0) { bottom = (bottom + by.dy).clamp(min(1.0, top + minCrop), 1.0); }
  return Rect.fromLTRB(left, top, right, bottom);
}
/// Is shakal ka sab se bara dabba, beech mein.
Rect cropTo(double shape) => Rect.fromCenter(center: const Offset(.5, .5), width: shape >= 1 ? 1 : shape, height: shape >= 1 ? 1 / shape : 1);
/// Bani hui photo ka size: lambi taraf most se zyada nahi.
Size outSize(Size s, double most) { final by = min(1.0, most / s.longestSide); return Size(max(1, (s.width * by).roundToDouble()), max(1, (s.height * by).roundToDouble())); }
/// Seedhe ke qareeb ho to bilkul seedha.
double straight(double angle) { final near = (angle / (pi / 2)).round() * pi / 2; return (angle - near).abs() < .07 ? near : angle; }

class History {
  History([this._now = const Edit()]);
  Edit _now;
  final _past = <Edit>[], _next = <Edit>[];
  Edit get now => _now;
  bool get canUndo => _past.isNotEmpty;
  bool get canRedo => _next.isNotEmpty;
  void keep(Edit e) { if (identical(e, _now)) return; _past.add(_now); if (_past.length > 60) _past.removeAt(0); _next.clear(); _now = e; }
  void undo() { if (!canUndo) return; _next.add(_now); _now = _past.removeLast(); }
  void redo() { if (!canRedo) return; _past.add(_now); _now = _next.removeLast(); }
}

/// Do ungliyon se bara karna: s kitna bara, at kitna khiska hua. Dabbe ka beech asal nuqta hai.
typedef Zoom = ({double s, Offset at});
const noZoom = (s: 1.0, at: Offset.zero);
Zoom withinZoom(Zoom z, Size box) { final s = z.s.clamp(1.0, mostZoom), x = box.width * (s - 1) / 2, y = box.height * (s - 1) / 2; return (s: s, at: Offset(z.at.dx.clamp(-x, x), z.at.dy.clamp(-y, y))); }
/// focus: dabbe ke beech se naapa hua nuqta jo apni jagah rahe.
Zoom zoomAt(Zoom z, double by, Offset focus, Size box) { final s = (z.s * by).clamp(1.0, mostZoom), k = s / z.s; return withinZoom((s: s, at: focus - (focus - z.at) * k), box); }
