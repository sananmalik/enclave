// Eenton wali deewar: har cheez sab se chhote khane mein. Naap aik hi dafa hota hai aur jagah badalne par cheezein dobara banti
// nahi, sirf un ki pehle se bani tasveer khisakti hai. Is liye bhari deewar bhi ungli ke saath chalti hai.
import 'dart:math';

import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:material_ui/material_ui.dart';

import '../state/board.dart' show seatsOf;

/// Jo cheez abhi haath mein hai, aur kahan (deewar ke andar ka upar-baayan kona).
class Carry extends ChangeNotifier {
  int? id;
  var at = Offset.zero;
  void to(int? who, Offset where) { id = who; at = where; notifyListeners(); }
}

class _Seat extends ContainerBoxParentData<RenderBox> {
  int? id;
  Offset? to;
  var from = Offset.zero;
}

class Brick extends ParentDataWidget<_Seat> {
  Brick(this.id, {required super.child}) : super(key: ValueKey(id));
  final int id;
  @override
  void applyParentData(RenderObject renderObject) => (renderObject.parentData! as _Seat).id = id;
  @override
  Type get debugTypicalAncestorWidgetClass => Bricks;
}

class Bricks extends MultiChildRenderObjectWidget {
  const Bricks({super.key, required this.move, required this.carry, this.gap = 20, this.least = 146, required super.children});
  final AnimationController move;
  final Carry carry;
  final double gap, least;
  @override
  RenderBricks createRenderObject(BuildContext context) => RenderBricks(move, carry, gap, least);
  @override
  void updateRenderObject(BuildContext context, RenderBricks renderObject) => renderObject..gap = gap..least = least;
}

class RenderBricks extends RenderBox with ContainerRenderObjectMixin<RenderBox, _Seat> {
  RenderBricks(this._move, this._carry, this._gap, this._least);
  final AnimationController _move;
  final Carry _carry;
  double _gap, _least;
  set gap(double v) { if (_gap != v) { _gap = v; markNeedsLayout(); } }
  set least(double v) { if (_least != v) { _least = v; markNeedsLayout(); } }
  static const _curve = Cubic(.2, .8, .2, 1);
  var _waiting = false; // naap ke beech harkat shuru nahi ho sakti: agle frame par
  double? _wide;

  @override
  void setupParentData(RenderBox child) { if (child.parentData is! _Seat) child.parentData = _Seat(); }
  void _again() { markNeedsPaint(); if (_move.isCompleted) markNeedsSemanticsUpdate(); }
  @override
  void attach(PipelineOwner owner) { super.attach(owner); _move.addListener(_again); _carry.addListener(markNeedsPaint); }
  @override
  void detach() { _move.removeListener(_again); _carry.removeListener(markNeedsPaint); super.detach(); }

  double get _t => _waiting ? 0 : _move.isAnimating ? _curve.transform(_move.value) : 1;
  Offset _shown(_Seat d) => d.id != null && d.id == _carry.id ? _carry.at : Offset.lerp(d.from, d.to, _t)!;
  void _go() {
    if (_waiting) return;
    _waiting = true;
    SchedulerBinding.instance.addPostFrameCallback((_) { _waiting = false; if (attached) { _move.forward(from: 0); markNeedsPaint(); } });
  }
  Iterable<RenderBox> get _all sync* { for (var c = firstChild; c != null; c = childAfter(c)) { yield c; } }
  _Seat _of(RenderBox c) => c.parentData! as _Seat;

  /// Haath se chhooti: jahan hai wahan se apni jagah tak khud jati hai.
  void letGo() {
    for (final c in _all) { final d = _of(c); if (d.to != null) d.from = _shown(d); }
    _go();
  }
  Rect? seatOf(int id) { for (final c in _all) { final d = _of(c); if (d.id == id && d.to != null) return _shown(d) & c.size; } return null; }
  /// Ungli kis ki jagah par hai (jo haath mein hai us ke siwa).
  int? over(Offset p, int except) { for (final c in _all) { final d = _of(c); if (d.id != except && d.to != null && (d.to! & c.size).contains(p)) return d.id; } return null; }

  (List<RenderBox>, double, int) _shape(double wide) {
    final columns = max(1, ((wide + _gap) / (_least + _gap)).floor());
    return (_all.toList(), min(290, (wide - _gap * (columns - 1)) / columns), columns);
  }
  @override
  void performLayout() {
    final wide = constraints.maxWidth, same = _wide == wide;
    final (all, width, columns) = _shape(wide);
    for (final c in all) { c.layout(BoxConstraints.tightFor(width: width), parentUsesSize: true); }
    final (:seats, :height) = seatsOf([for (final c in all) c.size.height], columns, width, _gap);
    size = constraints.constrain(Size(wide, height));
    var moved = false;
    for (final (i, c) in all.indexed) { final d = _of(c); if (d.to != null && d.to != Offset(seats[i].x, seats[i].y)) moved = true; }
    for (final (i, c) in all.indexed) {
      final d = _of(c), to = Offset(seats[i].x, seats[i].y);
      if (d.to == null || !same) { d.from = to; } else if (moved) { d.from = _shown(d); }
      d.to = to;
    }
    _wide = wide;
    if (moved && same) _go();
  }
  @override
  Size computeDryLayout(BoxConstraints constraints) {
    final (all, width, columns) = _shape(constraints.maxWidth);
    return constraints.constrain(Size(constraints.maxWidth, seatsOf([for (final c in all) c.getDryLayout(BoxConstraints.tightFor(width: width)).height], columns, width, _gap).height));
  }

  @override
  void paint(PaintingContext context, Offset offset) {
    RenderBox? held;
    for (final c in _all) { final d = _of(c); if (d.id != null && d.id == _carry.id) { held = c; } else { context.paintChild(c, offset + _shown(d)); } }
    if (held != null) context.paintChild(held, offset + _carry.at);
  }
  @override
  void applyPaintTransform(RenderBox child, Matrix4 transform) { final at = _shown(_of(child)); transform.translateByDouble(at.dx, at.dy, 0, 1); }
  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) {
    for (final c in _all.toList().reversed) { if (result.addWithPaintOffset(offset: _shown(_of(c)), position: position, hitTest: (r, at) => c.hitTest(r, position: at))) return true; }
    return false;
  }
}
