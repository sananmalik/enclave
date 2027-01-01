// Aage ka waqt chunna: wapas call, yaad dihani, aur baad mein jane wala message.
import 'package:material_ui/material_ui.dart';

import '../state/format.dart';
import '../state/store.dart' show Store;
import 'buzz.dart';
import 'page.dart' show Press;
import 'theme.dart';

typedef Quick = ({String name, String note, int at, String words});
/// Teen waqt, abhi ke hisaab se: guzra hua waqt kabhi nahi, aur do aik jaise bhi nahi. (web: lib/quick.ts)
List<Quick> quickTimes([DateTime? from]) {
  final now = from ?? DateTime.now(), h = now.hour + now.minute / 60;
  int day(int add, int hour) => DateTime(now.year, now.month, now.day + add, hour).millisecondsSinceEpoch;
  Quick make(String name, int at, [String? words]) => (name: name, note: clock(at), at: at, words: words ?? '${name.toLowerCase()} at ${clock(at)}');
  final tomorrow = make('Tomorrow', day(1, 9));
  if (h < 8) return [make('This morning', day(0, 9)), make('Tonight', day(0, 21)), tomorrow];
  const five = 300000;
  final first = h < 20.5 ? make('Tonight', day(0, 21)) : make('In an hour', ((now.millisecondsSinceEpoch + 3600000) / five).ceil() * five, 'in an hour');
  final today = now.weekday % 7; // 0: itwar
  if (today == 0) return [first, tomorrow, make('Tomorrow night', day(1, 21))];
  final monday = today == 1 ? 'Next Monday' : 'Monday', at = day(8 - today, 9);
  return [first, tomorrow, make(monday, at, '${today == 1 ? 'next Monday' : monday} at ${clock(at)}')];
}

/// Do do karke khane. pick: chuna hua, null: dabate hi kaam ho jata hai.
class TimeChips extends StatelessWidget {
  const TimeChips(this.all, {super.key, this.pick, required this.onPick});
  final List<(String name, String note)> all;
  final int? pick;
  final ValueChanged<int> onPick;
  Widget _chip(BuildContext context, int i) {
    final p = Palette.of(context), on = i == pick;
    final (name, note) = all[i];
    return Press(label: '$name, $note', chosen: pick == null ? null : on, by: .96, onTap: () { Buzz.selectionClick(); onPick(i); }, child: AnimatedContainer(
      duration: const Duration(milliseconds: 150), padding: const EdgeInsets.fromLTRB(15, 11, 12, 8), decoration: BoxDecoration(color: on ? p.lamp : p.field, borderRadius: BorderRadius.circular(19)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w600, height: 1.25, colour: on ? p.onLamp : p.ink)), Text(note, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14.5, height: 1.25, colour: on ? p.onLamp : p.soft))]),
    ));
  }
  @override
  Widget build(BuildContext context) => Column(children: [
        for (var i = 0; i < all.length; i += 2) Padding(padding: const EdgeInsets.only(bottom: 8), child: Row(children: [Expanded(child: _chip(context, i)), const SizedBox(width: 8), if (i + 1 < all.length) Expanded(child: _chip(context, i + 1)) else const Spacer()])),
      ]);
}

/// Apna waqt: pehle din, phir ghanta. null: wapas.
Future<int?> pickTime(BuildContext context, int from) async {
  final now = DateTime.fromMillisecondsSinceEpoch(Store.now()), today = DateTime(now.year, now.month, now.day), was = DateTime.fromMillisecondsSinceEpoch(from);
  final day = await showDatePicker(context: context, initialDate: was.isBefore(today) ? today : was, firstDate: today, lastDate: today.add(const Duration(days: 29)));
  if (day == null || !context.mounted) return null;
  final t = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(was),
    builder: (context, child) => MediaQuery(data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: true), child: child!)); // app mein har jaga 24 ghante wala waqt hai
  return t == null ? null : DateTime(day.year, day.month, day.day, t.hour, t.minute).millisecondsSinceEpoch;
}
/// Agla poora ghanta, paanch minute par gol.
int inAnHour() => ((Store.now() + 3600000) / 300000).ceil() * 300000;
