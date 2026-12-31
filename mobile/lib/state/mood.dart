// Mood, saalgirah aur Eid: kirdaar par aaj kya nazar aaye. Mood aur saalgirah profile ke andar, usi taale mein jate hain jahan character jata hai:
// server ko pata nahi chalta. Eid ki tareekh phone khud jaanta hai. (web: lib/mood.ts)
const moods = {'happy': 'Happy', 'tired': 'Tired', 'busy': 'Busy', 'chai': 'Chai break', 'rain': 'Rainy day'};

typedef Mood = ({String id, int? until}); // until null: jab tak khud na badlein
typedef Birthday = ({int day, int month}); // saal jaan boojh kar nahi: umar kisi ko nahi batate

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
String birthdayText(Birthday b) => '${b.day} ${months[b.month - 1]}';

/// Doosre ke bheje hue par bharosa nahi: anjaan mood (jaise naye version ka) na hone ke barabar hai.
Mood? readMood(Object? v) {
  if (v is! Map) return null;
  final id = v['id'], until = v['until'];
  if (id is! String || !moods.containsKey(id)) return null;
  return until == null && v.containsKey('until') ? (id: id, until: null) : until is num && until.isFinite ? (id: id, until: until.toInt()) : null;
}
String? moodNow(Mood? m, [int? now]) => m != null && (m.until == null || m.until! > (now ?? DateTime.now().millisecondsSinceEpoch)) ? m.id : null;

int daysIn(int month) => DateTime(2024, month + 1, 0).day; // 2024: 29 February bhi maujood
Birthday? readBirthday(Object? v) {
  if (v is! Map) return null;
  final d = v['day'], m = v['month'];
  return d is int && m is int && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(m) ? (day: d, month: m) : null;
}
/// 29 February wale ki saalgirah aam saal mein 28 ko.
bool isBirthday(Birthday? b, [DateTime? today]) {
  if (b == null) return false;
  final now = today ?? DateTime.now(), last = DateTime(now.year, b.month + 1, 0).day;
  return now.month == b.month && now.day == (b.day < last ? b.day : last);
}

/// Dono Eidon ka pehla din, Saudi hisaab (Umm al-Qura) se, 2060 tak. Jahan chaand aik din baad nazar aaye woh bhi teen dinon mein aa jata hai.
const _eids = {20260320, 20260527, 20270309, 20270516, 20280226, 20280505, 20290214, 20290424, 20300204, 20300413, 20310124, 20310402, 20320114, 20320322, 20330103, 20330312, 20331223, 20340301, 20341212, 20350219, 20351201, 20360208, 20361119, 20370127, 20371109, 20380116, 20381029, 20390105, 20391019, 20391226, 20401007, 20401215, 20410927, 20411204, 20420916, 20421123, 20430905, 20431112, 20440824, 20441101, 20450814, 20451021, 20460804, 20461011, 20470724, 20470930, 20480713, 20480919, 20490702, 20490908, 20500621, 20500828, 20510610, 20510817, 20520530, 20520806, 20530519, 20530726, 20540509, 20540716, 20550428, 20550705, 20560416, 20560624, 20570405, 20570613, 20580326, 20580602, 20590315, 20590522, 20600304, 20600511};
({int day, bool eid}) _known = (day: 0, eid: false);
bool isEid([DateTime? today]) {
  final t = today ?? DateTime.now(), day = t.year * 10000 + t.month * 100 + t.day;
  if (_known.day == day) return _known.eid; // har kirdaar poochta hai, jawab din mein aik dafa nikalta hai
  final eid = [for (var i = 0; i < 3; i++) DateTime(t.year, t.month, t.day - i)].any((d) => _eids.contains(d.year * 10000 + d.month * 100 + d.day));
  _known = (day: day, eid: eid);
  return eid;
}
