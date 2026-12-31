// Apna character banana: har khane mein chehra wohi rehta hai jo ban raha hai, sirf woh hissa badalta hai. Chunne se pehle dikh jata hai. (web: Character.tsx)
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/character.dart';
import '../look/face.dart';
import '../look/look.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/theme.dart';
import '../main.dart';
import 'account.dart' show Work;

Future<void> showMaker(BuildContext context) => showModalBottomSheet<void>(
      context: context, isScrollControlled: true, useSafeArea: true, showDragHandle: true, backgroundColor: Palette.of(context).sheet,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))), builder: (_) => const Maker());

class Maker extends StatefulWidget {
  const Maker({super.key});
  @override
  State<Maker> createState() => _MakerState();
}

class _MakerState extends State<Maker> with Work {
  static const _tabs = {'eyes': 'Eyes', 'mouth': 'Mouth', 'mark': 'Extras', 'hat': 'Hat', 'colour': 'Colour'};
  late final _s = Home.of(context), _born = Look.born(_s.username);
  late var _look = _s.look ?? _born;
  var _tab = 'eyes';
  final _any = Random();
  void _wear(Look l) { if (l == _look) return; Buzz.selectionClick(); setState(() => _look = l); }
  Look _with(int i) => switch (_tab) {
    'eyes' => _look.but(eyes: i), 'mouth' => _look.but(mouth: i), 'mark' => _look.but(mark: i), 'hat' => _look.but(hat: i),
    _ => Look(eyes: _look.eyes, mouth: _look.mouth, mark: _look.mark, hat: _look.hat, colour: i == 0 ? null : i - 1),
  };
  Future<void> _save() => work(() async {
    await _s.saveProfile({'photo': null, 'look': _look == _born ? null : _look.toJson()});
    if (!mounted) return;
    Navigator.pop(context);
    say(context, 'Your character is ready.');
  });

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), names = _tab == 'colour' ? ['Automatic', ...lookColours] : lookParts[_tab]!, still = calm(context);
    final hint = [if (_tab == 'colour') 'Chats with you take this colour too. With Automatic, each chat keeps its own colour.', if (_s.photo != null) 'Saving replaces your profile photo with this character.'];
    return SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(18, 0, 18, 14), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('Your character', style: type(context, 24, weight: FontWeight.w800, height: 1.2)),
      const SizedBox(height: 6),
      Center(child: TweenAnimationBuilder(key: ValueKey(_look), tween: Tween(begin: still ? 1.0 : .92, end: 1.0), duration: const Duration(milliseconds: 420), curve: Curves.easeOutBack, builder: (_, v, child) => Transform.scale(scale: v, child: child), child: Alive(_s.username, look: _look, size: 132))),
      const SizedBox(height: 14),
      Container(padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: p.field, borderRadius: BorderRadius.circular(20)), child: Row(children: [for (final MapEntry(key: id, value: label) in _tabs.entries) Expanded(child: Press(label: label, chosen: _tab == id, onTap: () { if (_tab == id) return; Buzz.selectionClick(); setState(() => _tab = id); }, child: AnimatedContainer(
        duration: const Duration(milliseconds: 160), height: 40, alignment: Alignment.center, padding: const EdgeInsets.only(top: 2), decoration: BoxDecoration(color: _tab == id ? p.lamp : p.field, borderRadius: BorderRadius.circular(16)),
        child: Text(label, maxLines: 1, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.1), style: type(context, 15.5, weight: FontWeight.w600, height: 1.1, colour: _tab == id ? p.onLamp : p.soft)))))])),
      const SizedBox(height: 10),
      // Sab se bara hissa do qataron ka: hisse badalne par sheet upar neeche nahi hoti.
      SizedBox(height: 166, child: GridView.count(key: ValueKey(_tab), crossAxisCount: 5, mainAxisSpacing: 8, crossAxisSpacing: 6, childAspectRatio: ((MediaQuery.sizeOf(context).width - 36 - 24) / 5) / 79, physics: const NeverScrollableScrollPhysics(), padding: EdgeInsets.zero, children: [for (final (i, name) in names.indexed) () {
        final l = _with(i), on = l == _look;
        return Press(label: name, chosen: on, by: .92, onTap: () => _wear(l), child: AnimatedContainer(duration: const Duration(milliseconds: 160), alignment: const Alignment(0, .1), decoration: BoxDecoration(color: on ? Color.lerp(p.sheet, p.field, .6) : p.field, borderRadius: BorderRadius.circular(20), border: Border.all(width: 3, color: on ? p.accent : p.field)), child: Character(_s.username, look: l, size: 50)));
      }()])),
      AnimatedSize(duration: Duration(milliseconds: still ? 0 : 200), alignment: Alignment.topCenter, child: hint.isEmpty ? const SizedBox(width: double.infinity) : Padding(padding: const EdgeInsets.only(top: 6), child: Text(hint.join(' '), style: type(context, 15, colour: p.soft)))),
      const SizedBox(height: 14),
      Row(children: [
        Expanded(flex: 4, child: Big('Save', busy: busy, onTap: _save)), const SizedBox(width: 8),
        Expanded(flex: 5, child: Big('Surprise me', quiet: true, onTap: () => _wear(Look(eyes: _any.nextInt(8), mouth: _any.nextInt(8), mark: _any.nextInt(5), hat: _any.nextInt(10), colour: _any.nextInt(8))))),
      ]),
      const SizedBox(height: 4),
      Opacity(opacity: _look == _born ? .4 : 1, child: Press(label: 'Original', onTap: () => _wear(_born), child: Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text('Back to the original', textAlign: TextAlign.center, style: type(context, 16, weight: FontWeight.w600, colour: p.soft))))),
    ])));
  }
}
