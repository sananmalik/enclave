// Likhai ke nishan, @naam, aur sab devices wali cheezon ka milana: website ke tests hi yahan, taake dono aik jaise samjhein.
import 'dart:convert';

import 'package:enclave/look/emoji.dart';
import 'package:enclave/state/format.dart';
import 'package:enclave/state/things.dart';
import 'package:enclave/state/words.dart';
import 'package:flutter_test/flutter_test.dart';

Folder folder(String name, int at, [List<String> chats = const []]) => Folder(name, at, chats);
Things of(Map<String, (int, Object?)> rows) => {for (final e in rows.entries) e.key: (at: e.value.$1, value: e.value.$2)};
String show(List<Piece> all) => [for (final p in all) switch (p) { Plain(:final text) => text, Styled(:final sign, :final inside) => '<$sign${show(inside)}>' }].join();
String bare(List<Piece> all) => [for (final p in all) switch (p) { Plain(:final text) => text, Styled(:final inside) => bare(inside) }].join();

void main() {
  const now = 1800000000000;
  test('do devices: alag cheezein dono rehti hain, aik hi par baad wali, mitaya hua mita rehta hai', () {
    final phone = of({'nicknames/sara': (10, 'Baji'), 'wallpapers/g:a': (5, 'stars'), 'nicknames/omar': (now, null)});
    final laptop = of({'nicknames/sara': (20, 'Sara Baji'), 'nicknames/omar': (now - 5, 'Omi'), 'folders/f1': (7, folder('Uni', 1, ['g:a']))});
    final a = mergeThings(phone, laptop, now);
    expect(sameThings(a, of({'nicknames/sara': (20, 'Sara Baji'), 'wallpapers/g:a': (5, 'stars'), 'nicknames/omar': (now, null), 'folders/f1': (7, folder('Uni', 1, ['g:a']))})), isTrue);
    expect(sameThings(a, mergeThings(laptop, phone, now)) && sameThings(mergeThings(a, phone, now), a), isTrue);
    expect(mergeThings(of({'nicknames/omar': (5, null)}), {}, now), isEmpty);
  });
  test('dono par "Family" pehle se tha: aik khana, dono ki chats', () {
    final a = of({'folders/x': (1, folder('Family', 100, ['c1', 'c2']))}), b = of({'folders/y': (1, folder('family', 200, ['c2', 'c3'])), 'folders/z': (1, folder('FAMILY', 300, ['c4']))});
    final all = mergeThings(a, b, 1000);
    expect(jsonEncode(all['folders/x']!.value), jsonEncode(folder('Family', 100, ['c1', 'c2', 'c3', 'c4'])));
    expect((all['folders/y']!.value, all['folders/z']!.value), (null, null));
    expect(sameThings(all, mergeThings(b, a, 1000)) && sameThings(mergeThings(all, b, 1000), all), isTrue);
  });
  test('bohat se devices, bohat si tarteebein: aakhir mein sab aik jaise', () {
    var seed = 7;
    int rnd(int n) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }
    for (var round = 0; round < 200; round++) {
      final devices = [for (var d = 0; d < 3; d++) of({for (var k = 0; k < 6; k++) ...(() { final id = rnd(4); return rnd(2) > 0 ? {'nicknames/u$id': (rnd(5) + 1, rnd(3) > 0 ? 'n${rnd(3)}' : null)} : {'folders/f$id': (rnd(5) + 1, rnd(4) > 0 ? folder('F${rnd(3)}', rnd(3), ['c${rnd(4)}']) : null)}; })()})];
      Things server = {};
      for (var pass = 0; pass < 6; pass++) { for (var i = 0; i < 3; i++) { server = devices[i] = mergeThings(server, devices[i], 1000); } }
      for (final d in devices) { expect(sameThings(d, server), isTrue); }
    }
  });
  test('server se aaya dabba: sahi wapas, kharab ya anjaan chhor di jati hai', () {
    final good = of({'nicknames/__proto__': (3, 'Ajeeb'), 'folders/a/b': (4, folder('Uni', 1)), 'wallpapers/g:a': (5, null)});
    expect(sameThings(readThings(jsonDecode(jsonEncode(writeThings(good)))), good), isTrue);
    for (final bad in <Object?>[null, 7, {}, [1], [['nicknames/a', 'x', 'y']], [['nicknames/a', 1, 5]], [['nicknames/a', 1, 'x' * 41]], [['pins/a', 1, 'KEY']], [['folders/a', 1, {'name': 'x'}]], [['folders/a', 1, 'x']], [['nicknames/', 1, 'x']]]) { expect(readThings(bad), isEmpty, reason: '$bad'); }
    expect(splitPlace('folders/a/b'), ('folders', 'a/b'));
  });

  test('nishan: mota, tircha, chhupa, code; aam likhai waisi hi', () {
    expect(show(styledText('yeh *bohat _ahem_* hai')), 'yeh <*bohat <_ahem>> hai');
    expect(show(styledText('ab ||raaz|| hai')), 'ab <|raaz> hai');
    expect(show(styledText('`a *b* c` ~nahi~')), '<`a *b* c> <~nahi>');
    for (final same in ['a || b', '2*3*4', 'mera_naam_ali', '* list *', '**', 'a * b * c', '5 * 3']) { expect((show(styledText(same)), plain(same)), (same, same)); }
    expect(splitLinks('dekho https://a.b/c?d=1 yahan'), [('dekho ', false), ('https://a.b/c?d=1', true), (' yahan', false)]);
  });
  test('hazaron nishan wala message app ko nahi girata, aur likhai rehti hai', () {
    final time = Stopwatch()..start();
    for (final (bad, left) in [('*a* ' * 15000, 54000), ('||a|| ' * 10000, 52000), ('${'*_~' * 10000}a${'~_*' * 10000}', 0), ('||a ' * 15000, 0)]) { expect(bare(styledText(bad)).length, greaterThanOrEqualTo(left)); }
    expect(styledText('*a* ' * 2000).whereType<Styled>(), hasLength(2000));
    expect(time.elapsedMilliseconds, lessThan(4000));
  });
  test('@naam: naam se username, username se naam', () {
    const all = <Named>[(username: 'ali', name: 'Ali Raza'), (username: 'sara_k', name: 'Sara'), (username: 'sara2', name: 'Sara Khan'), (username: 'omar1', name: 'Omar'), (username: 'omar2', name: 'omar'), (username: 'zain', name: 'محمد زین')];
    String send(String text) => toUsernames(text, all);
    expect(send('@Sara Khan aur @sara, suno'), '@sara2 aur @sara_k, suno');
    expect(send('@Omar dekho @omar2'), '@Omar dekho @omar2');
    expect(send('(@محمد زین) @Everyone @ali_ @ALI'), '(@zain) @everyone @ali_ @ali');
    expect(send('sara@Sara.com https://x.y/@Sara Saraa @Saraa'), 'sara@Sara.com https://x.y/@Sara Saraa @Saraa');
    expect(toNames('@sara2 aur @koi https://x.y/@sara2', (u) => all.where((m) => m.username == u).firstOrNull?.name), '@Sara Khan aur @koi https://x.y/@sara2');
    expect(splitMentions('suno @ali!'), [('suno ', false), ('ali', true), ('!', false)]);
    expect([callsMe('oye @ali', 'ali'), callsMe('@everyone', 'ali'), callsMe('@ali2 a@ali https://x.y/@ali', 'ali')], [true, true, false]);
    expect(['@', 'suno @sa', '@Sara Kh', '@Sara ', 'a@b', '@a\n'].map(halfWritten), ['', 'sa', 'Sara Kh', null, null, null]);
    expect([for (final n in choicesFor(all, 'ali', 'sa')) n.username], ['sara_k', 'sara2']);
    expect(choicesFor(all, 'ali', '').last.username, everyone);
  });
  test('emoji ki talash: mashhoor pehle, na mile to khali', () {
    expect(emojiGroups, hasLength(9));
    expect(emojiGroups.fold(0, (n, g) => n + g.list.length), greaterThan(1500));
    expect(findEmoji('heart').first, '❤️');
    expect(findEmoji('laugh'), contains('😂'));
    expect(findEmoji('zzzzqq'), isEmpty);
  });
}
