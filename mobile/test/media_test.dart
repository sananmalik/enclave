// Text ke ilawa sab kuch, asal server ke khilaf: files, voice, poll, edit, forward, tikana, aik dafa wali photo, sirf apne liye mitana.
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:enclave/net/failure.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/photo.dart' show saveName;
import 'package:enclave/screens/voice.dart' show squeeze;
import 'package:enclave/state/models.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/kit.dart';

void main() {
  late TestServer server;
  late Directory box;
  late Store ali, sara;
  final vault = MemoryVault();
  Store phone(String name, [Vault? v]) => Store(server: Server(server.place), vault: v ?? MemoryVault(), home: Directory('${box.path}/$name/kept'));
  Chat chat(Store s, String who) => s.chats[Store.directId(s.username, who)]!;
  Uint8List bytes(int n) { final r = Random(n); return Uint8List.fromList([for (var i = 0; i < n; i++) r.nextInt(256)]); }
  Future<Item> arrive(String kind) async { await until(() => chat(sara, 'ali').last?.content?.kind == kind && chat(sara, 'ali').last?.from == 'ali', kind); return chat(sara, 'ali').last!; }

  setUpAll(() async {
    server = await TestServer.start();
    box = await Directory.systemTemp.createTemp('enclave-media-');
    ali = phone('ali', vault); sara = phone('sara');
    await ali.signUp(who: 'ali', fullName: 'Ali', password: 'kaafi lamba password', invite: server.invite);
    final invite = (await ali.server.post('invite', {}))['code'] as String;
    await sara.signUp(who: 'sara', fullName: 'Sara', password: 'kaafi lamba password', invite: invite);
    await until(() => ali.contacts.length == 1 && ali.server.isLive && sara.server.isLive, 'dosti');
  });
  tearDownAll(() async { for (final s in [ali, sara]) { s.server.hangUp(); s.front(false); } await server.close(); await box.delete(recursive: true); });

  test('photo: band jati hai, wohi khulti hai, dobara mangwani nahi parti', () async {
    final data = bytes(300000), c = chat(ali, 'sara');
    final sending = ali.sendFile(c, kind: 'image', bytes: data, name: 'x.webp', mime: 'image/webp', text: 'dekho', shape: {'w': 1200, 'h': 800, 'thumb': base64Encode(bytes(40))}, album: 'a1');
    ali.sendText(c, 'photo se pehle bhi pohanch sakta hai');
    await sending;
    await until(() => chat(sara, 'ali').items.values.any((i) => i.content?.kind == 'image'), 'photo');
    final i = chat(sara, 'ali').items.values.firstWhere((i) => i.content?.kind == 'image'), f = i.content!.file!;
    expect((i.content!.text, f.w, f.h, f.thumb!.length, i.content!.album), ('dekho', 1200, 800, 40, 'a1'));
    expect(await sara.bytesOf(i), data);
    await until(() => c.items[i.cid]?.id != null, 'apni photo ka number');
    // Phone par rakhi nakal band hai, aur usi se dobara khulti hai.
    final kept = File('${box.path}/sara/kept-files/${f.id}');
    await until(kept.existsSync, 'nakal');
    expect(kept.readAsBytesSync().sublist(24 + 16), isNot(data));
    expect(await phone('sara').files.open(f), data);
    expect(File('${box.path}/ali/kept-files/${f.id}').existsSync(), isTrue);
    expect(Directory('${box.path}/ali/kept-files').listSync().where((x) => x.path.contains('out-')), isEmpty);
  });

  test('voice, sticker, poll aur vote', () async {
    final c = chat(ali, 'sara');
    await ali.sendFile(c, kind: 'voice', bytes: bytes(5000), name: 'voice', mime: 'audio/mp4', shape: {'seconds': 3.4, 'peaks': squeeze([.1, .4, .2])});
    final v = await arrive('voice');
    expect((v.content!.file!.seconds, v.content!.file!.peaks.length, v.content!.file!.peaks.reduce(max)), (3.4, 48, 1.0));
    ali.sendSticker(c, 'chai');
    expect((await arrive('sticker')).content!.sticker, 'chai');

    ali.sendPoll(c, 'Kahan?', ['Ghar', 'Bahar', 'Kahin nahi'], multi: true);
    final p = await arrive('poll');
    await sara.vote(p, 0);
    await sara.vote(p, 2);
    List<int> of(Store s, String who) => [for (final x in chat(s, s == ali ? 'sara' : 'ali').items[p.cid]!.votes) if (x.from == who) x.choice];
    await until(() => of(ali, 'sara').length == 2, 'do vote');
    expect(of(ali, 'sara'), [0, 2]);
    await sara.vote(p, 0);
    await until(() => of(ali, 'sara').length == 1, 'vote wapas');
    expect(of(sara, 'sara'), [2]);
  });

  test('edit, tikana, forward, sirf apne liye mitana', () async {
    final c = chat(ali, 'sara');
    ali.sendText(c, 'ghlat likha');
    await until(() => c.last?.id != null && c.last!.content!.text == 'ghlat likha', 'gaya');
    final i = c.last!;
    await ali.edit(i, 'ghalat likha');
    await until(() => chat(sara, 'ali').items[i.cid]?.content?.text == 'ghalat likha', 'edit');
    expect(chat(sara, 'ali').items[i.cid]!.edited, isTrue);

    await ali.pin(i, true);
    await until(() => chat(sara, 'ali').pinned.length == 1 && c.pinned.length == 1, 'tika');
    expect(chat(sara, 'ali').pinned.single.content!.text, 'ghalat likha');

    // Photo aage bhejna: nayi chabi, nayi file, wohi tasveer. "Kis ne bheji thi" nahi jata.
    final photo = chat(sara, 'ali').items.values.firstWhere((x) => x.content?.kind == 'image');
    await sara.forward(photo, chat(sara, 'ali'));
    await until(() => c.items.values.any((x) => x.content?.forwarded == true && x.from == 'sara'), 'forward');
    final f = c.items.values.firstWhere((x) => x.content?.forwarded == true);
    expect(f.content!.file!.id == photo.content!.file!.id || f.content!.file!.key == photo.content!.file!.key, isFalse);
    expect(await ali.bytesOf(f), await sara.bytesOf(photo));

    await sara.hide(chat(sara, 'ali').items[i.cid]!);
    await until(() => !chat(sara, 'ali').items.containsKey(i.cid), 'chhupa');
    expect(c.items.containsKey(i.cid), isTrue);
    await ali.deleteForAll(i);
    await until(() => c.pinned.isEmpty, 'mitate hi tika hua bhi gaya');
  });

  test('aik dafa wali photo aik hi dafa khulti hai', () async {
    final c = chat(ali, 'sara'), data = bytes(9000);
    await ali.sendFile(c, kind: 'image', bytes: data, name: 'x.webp', mime: 'image/webp', shape: {'w': 10, 'h': 10, 'thumb': ''}, once: true);
    await until(() => chat(sara, 'ali').last?.content?.once == true, 'aik dafa wali');
    final i = chat(sara, 'ali').last!;
    expect(i.content!.file!.thumb, isNull);
    expect(await sara.openOnce(i), data);
    await until(() => c.items[i.cid]!.opened.contains('sara'), 'khul gayi');
    await expectLater(sara.openOnce(i), throwsA(isA<Failure>()));
    for (final who in ['ali', 'sara']) { expect(File('${box.path}/$who/kept-files/${i.content!.file!.id}').existsSync(), isFalse, reason: 'nakal nahi rehti'); }
    final before = c.items.length;
    await ali.forward(c.items[i.cid]!, c);
    expect(c.items.length, before);
  });

  test('bina internet ki photo app dobara khulne par jati hai, aur wapas li hui kabhi nahi', () async {
    ali.front(false); ali.server.hangUp();
    await Future<void>.delayed(const Duration(milliseconds: 300));
    final off = Store(server: Server('http://127.0.0.1:9'), vault: vault, home: Directory('${box.path}/ali/kept')), data = bytes(70000);
    await off.open();
    final c = chat(off, 'sara');
    await off.sendFile(c, kind: 'image', bytes: data, name: 'der.webp', mime: 'image/webp', shape: {'w': 5, 'h': 5});
    await off.sendFile(c, kind: 'file', bytes: bytes(200), name: 'na jaye.txt', mime: 'text/plain');
    off.drop(c.last!);
    await Future<void>.delayed(const Duration(milliseconds: 300));
    off.front(false);
    ali = phone('ali', vault);
    await ali.open();
    await until(() => chat(ali, 'sara').items.values.any((i) => i.content?.file?.name == 'der.webp'), 'phone par rakhi hui');
    expect(await ali.bytesOf(chat(ali, 'sara').items.values.firstWhere((i) => i.content?.file?.name == 'der.webp')), data);
    await until(() => chat(sara, 'ali').items.values.any((i) => i.content?.file?.name == 'der.webp'), 'der wali photo');
    expect(await sara.bytesOf(chat(sara, 'ali').items.values.firstWhere((i) => i.content?.file?.name == 'der.webp')), data);
    expect(chat(sara, 'ali').items.values.any((i) => i.content?.file?.name == 'na jaye.txt'), isFalse);
    expect(Directory('${box.path}/ali/kept-files').listSync().where((x) => x.path.contains('out-')), isEmpty);
    await ali.signOut();
    expect(Directory('${box.path}/ali/kept-files').existsSync(), isFalse, reason: 'log out ke baad files bhi nahi');
  });

  test('dost ka diya hua file ka naam phone ki kisi aur jagah nahi likh sakta', () {
    FileInfo named(String n) => FileInfo(id: 'a', key: 'b', name: n, type: '', size: 1);
    expect(saveName(named('../../data/x.txt')), '_.._data_x.txt');
    expect(saveName(named('...')), 'Enclave file');
  });
}
