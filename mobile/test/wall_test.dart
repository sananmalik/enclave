// Wall: hisaab wohi jo web ka (web/test/board.test.ts), phir asal server ke khilaf lagana, tick, jagah, khat, utarna.
import 'dart:io';
import 'dart:typed_data';

import 'package:enclave/crypto/crypt.dart' show Json;
import 'package:enclave/net/server.dart';
import 'package:enclave/state/board.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/kit.dart';

Note note(int id, {NoteBody body = const NoteBody(Form.note, text: 'x'), Map<String, Mark> marks = const {}, String? letter}) => Note(id: id, cid: 'c$id', chat: 'ali:sara', from: 'ali', ts: id * 1000, body: body, marks: marks, letter: letter);

void main() {
  test('note ki shakal: khaali, ghalat ya hadd se bara kuch andar nahi aata', () {
    final good = readBody({'kind': 'note', 'form': 'note', 'text': '  salam ', 'tint': 99})!;
    expect((good.form, good.text, good.tint), (Form.note, 'salam', 0));
    for (final bad in <Object?>[null, 'x', <String, dynamic>{}, {'kind': 'note'}, {'kind': 'text', 'form': 'note', 'text': 'x'}, {'kind': 'note', 'form': 'note', 'text': ' '}, {'kind': 'note', 'form': 'days', 'text': 'x', 'day': '2027-02-31'}, {'kind': 'note', 'form': 'list', 'items': 'x'}]) { expect(readBody(bad), isNull); }
    final long = readBody({'kind': 'note', 'form': 'list', 'text': 'a' * 900, 'items': [for (var i = 0; i < 60; i++) {'id': 'i${i % 30}', 'text': 'doodh'}, {'id': '__proto__ !', 'text': 'x'}]})!;
    expect((long.text.length, long.items.length), (400, 25));
    final file = {'id': 'a' * 22, 'key': 'k' * 43, 'type': 'image/webp', 'size': 5, 'w': 40, 'h': 30};
    Json body(Json more) => {'kind': 'note', 'form': 'photo', 'text': '', 'file': file, 'preview': 'QUJD', ...more};
    expect(readBody(body({}))!.preview, [65, 66, 67]);
    for (final p in ['x' * 18004, '<svg>', 5]) { expect(readBody(body({'preview': p}))!.preview, isNull); }
    for (final f in [null, 'x', {...file, 'id': '../etc'}, {...file, 'type': 'image/svg+xml'}, {...file, 'w': 0}, {...file, 'h': '9'}]) { expect(readBody(body({'file': f})), isNull); }
  });
  test('nishan sirf usi note ka, aur kharab hisse nikal jate hain', () {
    expect(readMark({'kind': 'mark', 'target': 'doosra'}, 'c1'), isNull);
    final m = readMark({'kind': 'mark', 'target': 'c1', 'done': {'a': [true, 5], 'b': 'x', 'c': [true, 'x']}, 'place': ['x', 1], 'emoji': 5, 'more': [{'id': 'n', 'text': 'anday', 'ts': 9}, {'id': 'm'}]}, 'c1')!;
    expect((m.done['a'], m.done.length, m.place, m.emoji, m.more.single), ((on: true, ts: 5), 1, null, '', (id: 'n', text: 'anday', ts: 9)));
  });
  test('list: aik hi cheez par baad wala chalta hai; jori hui cheez aakhir mein', () {
    const items = [(id: 'a', text: 'doodh'), (id: 'b', text: 'roti')];
    final n = note(1, body: const NoteBody(Form.list, items: items), marks: {'ali': const Mark(done: {'a': (on: true, ts: 10), 'b': (on: true, ts: 10)}), 'sara': const Mark(done: {'b': (on: false, ts: 20)}, more: [(id: 'c', text: 'chai', ts: 5)])});
    expect([for (final l in linesOf(n)) (l.text, l.by, l.done)], [('doodh', 'ali', 'ali'), ('roti', 'ali', null), ('chai', 'sara', null)]);
  });
  test('tarteeb: naya pehle; rakha hua wahin rehta hai. Eentein aik doosre par nahi', () {
    final list = [note(1), note(2), note(3)];
    expect([for (final n in arranged(list)) n.id], [3, 2, 1]);
    for (final at in [0, 1, 2]) {
      final others = [for (final n in arranged(list)) if (n.id != 1) n];
      final moved = note(1, marks: {'sara': Mark(place: (rank: rankAt(others, at), ts: 50)), 'ali': const Mark(place: (rank: 999999, ts: 40))});
      expect(arranged([...others, moved]).indexWhere((n) => n.id == 1), at);
    }
    const heights = [120.0, 300.0, 90.0, 200.0, 150.0, 80.0, 260.0];
    for (final columns in [1, 2, 5]) {
      final (:seats, :height) = seatsOf(heights, columns, 100, 10);
      for (final (i, a) in seats.indexed) {
        expect(a.x + 100 <= columns * 110 - 10 && a.y + heights[i] <= height, isTrue);
        for (final (j, b) in seats.indexed) { if (i < j && a.x == b.x) expect(a.y + heights[i] <= b.y || b.y + heights[j] <= a.y, isTrue); }
      }
    }
    expect(seatsOf(const [], 3, 100, 10).height, 0);
  });
  test('din aur lifafe ka waqt', () {
    final now = DateTime(2026, 12, 25, 23, 59).millisecondsSinceEpoch;
    expect([for (final d in ['2026-12-25', '2026-12-26', '2027-01-01', '2026-12-24', '2028-02-29']) daysTo(d, now)], [0, 1, 7, -1, 431]);
    expect([dayOf('2027-02-29'), dayOf('x'), dayOf(5)], [null, null, null]);
    const s = 1000, h = 3600000, d = 86400000;
    expect([for (final n in [0, s, 59 * s, 60 * s, 61 * s, h, 47 * h, 48 * h, 7 * d - 5000]) opensText(n, 0)], ['Opens any moment now', 'Opens in 1 second', 'Opens in 59 seconds', 'Opens in 1 minute', 'Opens in 2 minutes', 'Opens in 1 hour', 'Opens in 47 hours', 'Opens in 2 days', 'Opens in 7 days']);
    expect((leftOf(2 * d + 3 * h + 61000, 0), leftOf(0, 5)), ((2, 3, 1, 1), (0, 0, 0, 0)));
    const body = NoteBody(Form.letter, text: 'Sara', opens: 5000);
    expect([canOpen(note(1, body: body), 'sara', 9000), canOpen(note(1, body: body, letter: 'salam'), 'sara', 10), canOpen(note(1, body: body, letter: 'salam'), 'ali', 4999), canOpen(note(1, body: body, letter: 'salam'), 'ali', 5000)], [false, true, false, true]);
    expect([readLetter({'kind': 'letter', 'target': 'c1', 'text': ' salam '}, 'c1'), readLetter({'kind': 'letter', 'target': 'c2', 'text': 'x'}, 'c1')], ['salam', null]);
    bool f(int last, int due, Json seen) => freshWall((notes: 1, last: last, due: due, next: null), seen, 'a');
    expect([f(3, 0, {}), f(3, 0, {'a': 3}), f(3, 50, {'a': 3}), f(3, 50, {'a': 3, letterKey('a'): 50})], [true, false, true, false]);
  });

  group('asal server', () {
    late TestServer server;
    late Directory box;
    late Store ali, sara;
    const id = 'ali:sara';
    Store phone(String name) => Store(server: Server(server.place), vault: MemoryVault(), home: Directory('${box.path}/$name/kept'));
    List<Note> on(Store s) => arranged(s.walls.notes[id] ?? const []);
    setUpAll(() async {
      server = await TestServer.start();
      box = await Directory.systemTemp.createTemp('enclave-wall-');
      ali = phone('ali'); sara = phone('sara');
      await ali.signUp(who: 'ali', fullName: 'Ali', password: 'kaafi lamba password', invite: server.invite);
      await sara.signUp(who: 'sara', fullName: 'Sara', password: 'kaafi lamba password', invite: (await ali.server.post('invite', {}))['code'] as String);
      await until(() => ali.contacts.length == 1 && [ali, sara].every((s) => s.server.isLive), 'dosti');
      for (final s in [ali, sara]) { await s.walls.load(id); }
    });
    tearDownAll(() async { for (final s in [ali, sara]) { s.front(false); s.server.hangUp(); s.walls.clear(); } await server.close(); await box.delete(recursive: true); });

    test('list: lagti hai, dono tick karte aur jorte hain, "naya" dekhne par jata hai', () async {
      await ali.walls.stick(id, 'l' * 22, const NoteBody(Form.list, text: 'Bazar', tint: 2, items: [(id: 'a', text: 'doodh'), (id: 'b', text: 'roti')]));
      final c = sara.chats[id]!;
      await until(() => on(sara).length == 1 && sara.walls.fresh(c), 'deewar par naya');
      sara.walls.saw(c);
      expect((sara.walls.fresh(c), ali.walls.fresh(ali.chats[id]!)), (false, false));
      sara.walls.tick(on(sara).single, 'a', true);
      ali.walls.tick(on(ali).single, 'b', true);
      sara.walls.addItem(on(sara).single, ' chai ');
      String look(Store s) => [for (final l in linesOf(on(s).single)) '${l.text}:${l.done ?? ''}'].join(' ');
      await until(() => look(ali) == 'doodh:sara roti:ali chai:' && look(sara) == look(ali), 'donon ke tick');
      sara.walls.tick(on(sara).single, 'b', false);
      await until(() => look(ali) == 'doodh:sara roti: chai:', 'wapas');
    });
    test('photo, jagah, reaction, badalna aur utarna', () async {
      final data = Uint8List.fromList(List.generate(50000, (i) => i * 5 % 256));
      final made = await ali.walls.putPhoto(id, bytes: data, mime: 'image/webp', w: 40, h: 30, preview: Uint8List.fromList([1, 2, 3]));
      await ali.walls.stick(id, 'p' * 22, NoteBody(Form.photo, text: 'Hum', file: made.file, preview: made.preview));
      await until(() => on(sara).length == 2, 'photo');
      expect(on(sara).first.body.preview, [1, 2, 3]);
      expect(await sara.files.open(on(sara).first.body.file!), data);
      sara.walls.toTop(on(sara).last);
      sara.walls.mark(on(sara).first, (m) => m.but(emoji: '❤️'));
      await until(() => on(ali).first.body.form == Form.list && reactionsOf(on(ali).first).length == 1, 'upar aur dil');
      await ali.walls.stick(id, 'p' * 22, NoteBody(Form.photo, text: 'Badla', file: made.file, preview: made.preview), edit: true);
      await until(() => on(sara).last.body.text == 'Badla' && on(sara).last.edited, 'badla');
      await expectLater(sara.walls.takeDown(on(sara).last), throwsA(anything)); // doosre ka nahi utar sakta
      await ali.walls.takeDown(on(ali).last);
      await until(() => on(sara).length == 1, 'utar gaya');
    });
    test('khat: waqt se pehle doosre ke phone par hota hi nahi, likhne wale ke paas hota hai', () async {
      await ali.walls.stick(id, 'k' * 22, NoteBody(Form.letter, text: 'Sara', opens: Store.now() + 3600000), letter: 'Naya saal mubarak');
      await until(() => on(sara).any((n) => n.body.form == Form.letter), 'lifafa');
      final hers = on(sara).firstWhere((n) => n.body.form == Form.letter), his = on(ali).firstWhere((n) => n.body.form == Form.letter);
      expect((hers.letter, his.letter, canOpen(his, 'ali', Store.now())), (null, 'Naya saal mubarak', false));
      await until(() => sara.walls.news[id]?.next == his.body.opens, 'agla kab khulega');
      await expectLater(ali.walls.stick(id, 'z' * 22, NoteBody(Form.letter, opens: Store.now() - 5), letter: 'x'), throwsA(anything));
    });
    test('na ja sake to nishan wapas, aur bataya jata hai', () async {
      final wrong = <String>[];
      sara.walls.onWrong = wrong.add;
      final n = on(sara).firstWhere((n) => n.body.form == Form.list);
      sara.walls.mark(Note(id: 99999, cid: n.cid, chat: id, from: n.from, ts: n.ts, body: n.body), (m) => m.but(emoji: '👍'));
      await until(() => wrong.isNotEmpty, 'ghalti');
      expect(wrong.single, 'This is no longer on the wall.');
    });
  });
}
