// Chat ka parda: chhe namoone, dabate hi peeche chat badal jati hai. Sirf mujhe dikhta hai, mere sab devices par. (web: ChatInfo.tsx Wallpaper)
import 'package:material_ui/material_ui.dart';

import '../look/buzz.dart';
import '../look/page.dart' show Press;
import '../look/room.dart';
import '../look/sheets.dart';
import '../look/theme.dart';
import '../main.dart';
import '../state/keep.dart' show wallpapers;
import '../state/store.dart';

Future<void> wallpaperOf(BuildContext context, Chat c) => menuSheet<void>(context, (context) {
      final s = Home.of(context);
      return ListenableBuilder(listenable: s, builder: (context, _) {
        final p = Palette.of(context), tint = s.tintOf(c), now = s.keep.wallpaper(c.id);
        Widget bubble(Color c, double wide, Alignment at) => Align(alignment: at, child: Container(width: wide, height: 17, decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(8))));
        return Padding(padding: const EdgeInsets.fromLTRB(8, 0, 8, 4), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Semantics(header: true, child: Text('Wallpaper', style: type(context, 23, weight: FontWeight.w700))),
          Text('Only you see it, on all your devices.', style: type(context, 16, colour: p.soft)), const SizedBox(height: 14),
          for (final row in const [['', 'dots', 'grid'], ['waves', 'stars', 'sun']]) Padding(padding: const EdgeInsets.only(bottom: 10), child: Row(children: [
            for (final (n, id) in row.indexed) Expanded(child: Padding(padding: EdgeInsets.only(left: n == 0 ? 0 : 10), child: Press(label: wallpapers[id]!, chosen: id == now, by: .95, onTap: () { Buzz.selectionClick(); s.keep.paper(c.id, id); }, child: Column(children: [
              AnimatedContainer(
                duration: const Duration(milliseconds: 150), height: 104, padding: const EdgeInsets.all(3), decoration: BoxDecoration(borderRadius: BorderRadius.circular(21), border: Border.all(width: 2.5, color: id == now ? p.ink : p.line)),
                child: ClipRRect(borderRadius: BorderRadius.circular(15), child: ColoredBox(color: p.room(tint), child: Stack(fit: StackFit.expand, children: [
                  Wallpaper(id),
                  Padding(padding: const EdgeInsets.all(10), child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [bubble(p.sheet, 46, Alignment.centerLeft), const SizedBox(height: 6), bubble(p.mine(tint), 38, Alignment.centerRight)])),
                  if (id == now) Positioned(right: 7, top: 7, child: Pick(true, colour: p.button, size: 24)),
                ]))),
              ),
              const SizedBox(height: 5), Text(wallpapers[id]!, maxLines: 1, style: type(context, 15.5, weight: FontWeight.w600)),
            ])))),
          ])),
        ]));
      });
    });

/// Settings ya menu mein: abhi kaunsa.
String wallpaperName(Store s, Chat c) => wallpapers[s.keep.wallpaper(c.id)]!;
