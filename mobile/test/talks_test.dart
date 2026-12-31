// Calls ka hisaab: kitni, kitni der, kis din, aur missed kab tak "missed" rehti hai.
import 'package:enclave/state/models.dart';
import 'package:enclave/state/store.dart' show Chat;
import 'package:enclave/state/talks.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final now = DateTime(2026, 12, 31, 18);
  var n = 0;
  Chat chat(List<Item> all, {String id = 'ali:sara', bool group = false}) { final c = Chat(id, group); for (final i in all) { c.items[i.cid] = i; } return c; }
  Item call(String from, Duration ago, String how, [int seconds = 0]) => Item(chat: 'ali:sara', cid: '${n++}', from: from, ts: now.subtract(ago).millisecondsSinceEpoch, content: Content('call', '', how: how, seconds: seconds));
  Item text(String from, Duration ago) => Item(chat: 'ali:sara', cid: '${n++}', from: from, ts: now.subtract(ago).millisecondsSinceEpoch, content: const Content('text', 'Salam'));

  test('ginti, waqt aur din', () {
    final t = talkOf(chat([call('ali', const Duration(hours: 1), 'ended', 60), call('sara', const Duration(hours: 2), 'ended', 120), call('sara', const Duration(days: 2), 'ended', 30), call('ali', const Duration(days: 9), 'ended', 999)]), 'ali', now)!;
    expect((t.who, t.count, t.seconds, t.mine, t.missed), ('sara', 3, 210, true, 0));
    expect(t.days, [0, 0, 0, 0, 1, 0, 2]);
  });
  test('missed tab tak jab tak jawab na diya ho', () {
    final missed = call('sara', const Duration(hours: 3), 'missed');
    expect(talkOf(chat([missed]), 'ali', now)!.missed, missed.ts);
    expect(talkOf(chat([missed, text('sara', const Duration(hours: 1))]), 'ali', now)!.missed, missed.ts); // us ne likha, maine nahi
    expect(talkOf(chat([missed, text('ali', const Duration(hours: 1))]), 'ali', now)!.missed, 0);
    expect(talkOf(chat([missed, call('sara', const Duration(hours: 1), 'ended', 9)]), 'ali', now)!.missed, 0);
    expect(talkOf(chat([call('sara', const Duration(days: 3), 'missed')]), 'ali', now)!.missed, 0); // purani
    expect(talkOf(chat([call('ali', const Duration(hours: 3), 'missed')]), 'ali', now)!.missed, 0); // meri apni
  });
  test('group, purani aur baghair call wali chats nahi; taaza pehle', () {
    expect(talkOf(chat([text('sara', Duration.zero)]), 'ali', now), null);
    expect(talkOf(chat([call('sara', const Duration(days: 8), 'ended', 5)]), 'ali', now), null);
    expect(talkOf(chat([call('sara', Duration.zero, 'ended', 5)], id: 'g1', group: true), 'ali', now), null);
    final old = chat([call('sara', const Duration(days: 2), 'ended', 5)]), fresh = chat([call('omar', const Duration(hours: 1), 'missed')], id: 'ali:omar');
    expect([for (final t in talksOf([old, fresh], 'ali', now)) t.who], ['omar', 'sara']);
  });
  test('alfaaz', () {
    expect([for (final s in [0, 45, 60, 720, 3600, 3900]) spanText(s)], ['1 s', '45 s', '1 min', '12 min', '1 h', '1 h 5 min']);
    expect([for (final l in [['Hina'], ['Hina', 'Omar'], ['Hina', 'Omar', 'Sara', 'Ali', 'Bilal']]) someNames(l)], ['Hina', 'Hina and Omar', 'Hina, Omar and 3 more']);
  });
}
