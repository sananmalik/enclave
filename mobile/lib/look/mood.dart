// Naam ke sath chhota nishan: kirdaar soya ho ya photo lagi ho, mood phir bhi nazar aata hai. (web: ui/Mood.tsx)
import 'package:material_ui/material_ui.dart';

import '../state/mood.dart';
import '../state/store.dart';
import 'character.dart' show svgPath;
import 'theme.dart';

class MoodSign extends StatelessWidget {
  const MoodSign(this.s, this.who, {super.key, this.words = false, this.size = 20, this.pad = const EdgeInsets.only(left: 6)});
  final Store s;
  final String? who;
  final bool words;
  final double size;
  final EdgeInsets pad;
  @override
  Widget build(BuildContext context) {
    final w = who;
    if (w == null) return const SizedBox();
    final mood = s.moodOf(w), all = [if (s.hasBirthday(w)) ('cake', 'Birthday today'), if (mood != null) (mood, moods[mood]!)];
    if (all.isEmpty) return const SizedBox();
    final soft = Palette.of(context).soft;
    return Padding(padding: pad, child: Wrap(spacing: words ? 16 : 5, runSpacing: 4, alignment: WrapAlignment.center, children: [for (final (id, name) in all) Row(mainAxisSize: MainAxisSize.min, children: [
      Semantics(label: words ? null : name, child: CustomPaint(size: Size.square(size), painter: _Sign(id, soft))),
      if (words) Padding(padding: const EdgeInsets.only(left: 7, top: 2), child: Text(name, style: type(context, 16))),
    ])]));
  }
}

class _Sign extends CustomPainter {
  const _Sign(this.id, this.soft);
  final String id;
  final Color soft;
  @override
  void paint(Canvas c, Size s) {
    c.scale(s.width / 24);
    void fill(String d, int colour) => c.drawPath(svgPath(d), Paint()..color = Color(colour));
    void line(String d, double w, [Color? colour]) => c.drawPath(svgPath(d), Paint()..color = colour ?? soft..style = PaintingStyle.stroke..strokeWidth = w..strokeCap = StrokeCap.round);
    void slab(double x, double y, double w, double h, double r, int colour) => c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r)), Paint()..color = Color(colour));
    switch (id) {
      case 'happy': c.drawCircle(const Offset(12, 12), 10, Paint()..color = Palette.yellow); line('M6.5 10.5q2 -3 4 0M13.5 10.5q2 -3 4 0', 1.7, Palette.dark); fill('M7 13.5h10q-.6 5 -5 5t-5 -5z', 0xff1e2547);
      case 'tired': c.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(1.5, 6.5, 18, 12), const Radius.circular(3.5)), Paint()..color = soft..style = PaintingStyle.stroke..strokeWidth = 2); line('M22 10.5v4', 2.4); slab(4.2, 9.2, 4.6, 6.6, 1.3, 0xffe2574c);
      case 'busy': slab(4, 4, 16, 12, 2.5, 0xff6f7fd0); slab(6.3, 6.3, 11.4, 7.4, 1, 0xffe8ecff); fill('M1.5 18h21l-1 1.4q-.7 1.1 -2 1.1h-15q-1.3 0 -2 -1.1z', 0xff8f9ce0);
      case 'chai': fill('M4 9h13l-1.2 9.5q-.3 2.5 -2.8 2.5H8q-2.5 0 -2.8 -2.5z', 0xffc98046); line('M16.6 11q4.9 -.6 4.4 2.7t-5.2 3', 2, const Color(0xffc98046)); line('M8 6.5q-1.6 -2 0 -4M12.5 6.5q-1.6 -2 0 -4', 1.7);
      case 'rain': line('M12 3.5v14q0 3.5 3 3.5t3 -2.7', 2); fill('M1.5 13C2 6 7 3 12 3s10 3 10.5 10q-2.6 -2.2 -5.2 0 -2.6 -2.2 -5.3 0 -2.6 -2.2 -5.3 0 -2.6 -2.2 -5.2 0z', 0xffdd4457);
      case 'cake':
        const cream = 'M3 15.5q2.2 2.6 4.5 0 2.2 2.6 4.5 0 2.2 2.6 4.5 0 2.2 2.6 4.5 0V14q0 -2.5 -2.5 -2.5h-13Q3 11.5 3 14z';
        fill('M3 21v-7q0 -2.5 2.5 -2.5h13Q21 11.5 21 14v7z', 0xffff8f8a); fill(cream, 0xffffffff); line(cream, .8, const Color(0xffff8f8a)); line('M12 11.5V7', 2.4, const Color(0xff7b52d6)); fill('M12 6q-2.4 -1.8 0 -4.5 2.4 2.7 0 4.5z', 0xffffc83d);
    }
  }
  @override
  bool shouldRepaint(_Sign o) => o.id != id || o.soft != soft;
}
