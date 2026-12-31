// Library aur sitare, asal server ke khilaf: khane, safhe, tarteeb, mitana (sab ke liye, sirf mere liye), aur sitara phone band hone ke baad bhi.
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/library.dart';
import 'package:enclave/screens/starred.dart';
import 'package:enclave/state/library.dart';
import 'package:enclave/state/models.dart';
import 'package:enclave/state/stars.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'tools/kit.dart';

void main() {
  late TestServer server;
  late Directory box;
  late Store ali, sara;
  final vault = MemoryVault(), made = <Store>[];
  Store phone(String name, [Vault? v]) { final s = Store(server: Server(server.place), vault: v ?? MemoryVault(), home: Directory('${box.path}/$name/kept')); made.add(s); return s; }
  Chat chat(Store s, String who) => s.chats[Store.directId(s.username, who)]!;
  Future<void> file(Store s, String to, String kind, int size, {String name = 'x', bool once = false, bool thumb = true}) async {
    final c = chat(s, to);
    await s.sendFile(c, kind: kind, bytes: Uint8List(size), name: name, mime: kind == 'image' ? 'image/webp' : 'application/pdf', shape: {'w': 4, 'h': 3, if (thumb) 'thumb': base64Encode([1, 2, 3])}, once: once);
    await until(() => c.items.values.every((i) => i.id != null), 'gaya $name');
  }
  const pass = 'kaafi lamba password';

  setUpAll(() async {
    server = await TestServer.start();
    box = await Directory.systemTemp.createTemp('enclave-library-');
    ali = phone('ali', vault); sara = phone('sara');
    await ali.signUp(who: 'ali', fullName: 'Ali', password: pass, invite: server.invite);
    await sara.signUp(who: 'sara', fullName: 'Sara', password: pass, invite: (await ali.server.post('invite', {}))['code'] as String);
    await until(() => ali.contacts.length == 1 && ali.server.isLive && sara.server.isLive, 'dosti');
    await file(ali, 'sara', 'image', 9000, name: 'bari');
    await file(ali, 'sara', 'video', 4000, name: 'jhalak wali');
    await file(ali, 'sara', 'video', 5000, name: 'sada.mp4', thumb: false);
    await file(ali, 'sara', 'voice', 700);
    await file(ali, 'sara', 'image', 800, name: 'aik dafa', once: true);
    await until(() => chat(sara, 'ali').last?.id == chat(ali, 'sara').last?.id, 'sab pohancha');
    await file(sara, 'ali', 'file', 2000, name: 'hisaab.pdf');
    sara.sendText(chat(sara, 'ali'), 'yeh dekho https://a.example/one-two-three aur ||https://raaz.example/x||');
    await until(() => chat(ali, 'sara').last?.content?.text.startsWith('yeh') ?? false, 'link');
  });
  tearDownAll(() async { for (final s in made) { s.server.hangUp(); s.front(false); } await server.close(); await box.delete(recursive: true).then((_) {}, onError: (_) {}); }); // Windows kabhi file pakre rakhta hai

  List<String> names(Library l, Part p) => [for (final f in l.of(p)) f.item.content!.file!.name];

  test('har cheez apne khane mein, aik dafa wali kahin nahi, bari pehle', () async {
    final l = Library(ali, chat(ali, 'sara'));
    await l.loadMore(Part.media);
    expect([names(l, Part.media), names(l, Part.files), l.of(Part.voice).length, l.more], [['jhalak wali', 'bari'], ['hisaab.pdf', 'sada.mp4'], 1, false]);
    l.order(true);
    expect(l.of(Part.files), isEmpty);
    await l.loadMore(Part.files);
    expect([names(l, Part.media), names(l, Part.files)], [['bari', 'jhalak wali'], ['sada.mp4', 'hisaab.pdf']]);
    while (l.moreOf(Part.links)) { await l.loadMore(Part.links); }
    expect([for (final f in l.of(Part.links)) f.link], ['https://a.example/one-two-three']);
    await until(() => ali.usage != null, 'jagah');
    final use = ali.usage!.chats.single;
    expect((use.files >= 5, use.mine > 15000, use.bytes - use.mine >= 2000), (true, true, true));
    l.dispose();
  });

  test('mitana: khuli library se foran jaye, sab ke liye sirf apni, mere liye doosre ke paas rahe', () async {
    final l = Library(ali, chat(ali, 'sara')), theirs = Library(sara, chat(sara, 'ali'));
    await l.loadMore(Part.media); await theirs.loadMore(Part.media);
    await file(sara, 'ali', 'image', 1500, name: 'sara wali');
    await until(() => names(l, Part.media).length == 3, 'nayi photo khud aa gayi');
    l..startChoosing()..chooseAll(Part.media);
    var steps = 0;
    final all = l.picked!.values.toList();
    expect(await l.remove(all, everyone: true, step: (n) => steps = n), 2);
    expect([steps, names(l, Part.media)], [2, ['sara wali']]);
    await until(() => names(theirs, Part.media).length == 1, 'us ki khuli library se bhi');
    expect(await l.remove(l.of(Part.media), everyone: false), 1);
    expect([names(l, Part.media), names(theirs, Part.media)], [<String>[], ['sara wali']]);
    // Sirf is phone se: chat mein rehti hai.
    final voice = l.of(Part.voice);
    expect(l.keptHere(voice), hasLength(1));
    l.free(voice);
    await until(() => l.keptHere(voice).isEmpty, 'nakal gayi');
    expect(l.of(Part.voice), hasLength(1));
    l.dispose(); theirs.dispose();
  });

  test('sitara: band hoti hai, phone dobara khulne par bhi, mita hua message fehrist se bhi', () async {
    final i = chat(ali, 'sara').items.values.firstWhere((i) => i.content?.file?.name == 'hisaab.pdf');
    await ali.keptSize();
    expect(ali.stars.toggle(i), isTrue);
    expect((ali.stars.has(i.cid), ali.stars.count), (true, 1));
    final photo = chat(ali, 'sara').items.values.firstWhere((i) => i.content?.once ?? false);
    expect((ali.stars.toggle(photo), Stars.can(photo)), (false, false), reason: 'aik dafa wali');
    final kept = Directory('${box.path}/ali/kept-stars');
    await until(() => kept.existsSync() && kept.listSync().any((f) => !f.path.endsWith('.new')), 'file');
    final raw = kept.listSync().whereType<File>().map((f) => '${f.path} ${f.readAsStringSync()}').join();
    for (final word in ['hisaab', 'sara', i.content!.file!.key]) { expect(raw.contains(word), isFalse, reason: word); }
    // Phone dobara khula.
    final again = phone('ali', vault);
    await again.open();
    expect((again.stars.open().single.content!.file!.name, again.stars.open().single.from, again.stars.open().single.id), ('hisaab.pdf', 'sara', i.id));
    // Bhejne wale ne sab ke liye mitaya: sitara bhi jaye.
    await sara.deleteForAll(chat(sara, 'ali').items[i.cid]!);
    await until(() => !ali.stars.has(i.cid), 'sitara gaya');
    await again.load(chat(again, 'sara')); // yeh phone us waqt band tha: page aate hi pata chalta hai
    expect(again.stars.has(i.cid), isFalse);
    // Log out ke baad wapas aane par apne sitare wahin, kisi aur ke aane par nahi.
    final own = phone('ali');
    await own.logIn('ali', pass);
    await own.load(chat(own, 'sara'));
    expect(own.stars.toggle(chat(own, 'sara').items.values.firstWhere((i) => i.content?.text.startsWith('yeh') ?? false)), isTrue);
    await own.signOut();
    expect(own.stars.count, 0);
    await own.logIn('ali', pass);
    expect(own.stars.open().single.content!.text, startsWith('yeh dekho'));
    await own.signOut();
    await own.logIn('sara', pass);
    expect((own.stars.count, kept.existsSync()), (0, false));
  });

  testWidgets('screen: khane, chunna, aur sitaron ka safha', (t) async {
    Future<void> beat([int n = 12]) async { for (var i = 0; i < n; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 40))); await t.pump(const Duration(milliseconds: 100)); } }
    Item? shown;
    await t.pumpWidget(EnclaveApp(ali, home: Builder(builder: (context) => Center(child: TextButton(onPressed: () async => shown = await openLibrary(context, chat(ali, 'sara')), child: const Text('kholo'))))));
    await beat(3);
    await t.tap(find.text('kholo'));
    await beat();
    expect(find.text('No photos or videos'), findsOneWidget);
    await t.tap(find.text('Links')); await beat();
    expect((find.text('One two three').evaluate().length, find.textContaining('a.example').evaluate().length), (1, 1));
    await t.tap(find.text('Files')); await beat();
    expect(find.text('sada.mp4'), findsOneWidget);
    await t.longPress(find.text('sada.mp4')); await beat(4);
    expect(find.text('1 selected'), findsOneWidget);
    await t.tap(find.bySemanticsLabel('Delete')); await beat(5);
    expect((find.text('Delete for everyone').evaluate().length, find.text('Delete for me').evaluate().length), (1, 1));
    await t.tapAt(const Offset(20, 60)); await beat(5);
    await t.tap(find.bySemanticsLabel('Show in chat')); await beat(5);
    expect(shown?.content?.file?.name, 'sada.mp4');
    await t.runAsync(() async => ali.stars.toggle(shown!));
    await t.pumpWidget(EnclaveApp(ali, key: const ValueKey(2), home: const Starred()));
    await beat(3);
    expect(find.textContaining('You to Sara'), findsOneWidget);
    await t.tap(find.bySemanticsLabel('Unstar this message')); await beat(3);
    expect(find.text('No stars yet'), findsOneWidget);
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(minutes: 2));
  });
}
