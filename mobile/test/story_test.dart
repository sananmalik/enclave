// Stories asal server ke khilaf: lagana, dekhna, chhupana, jawab, mitana.
import 'dart:io';
import 'dart:typed_data';

import 'package:enclave/net/server.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/kit.dart';

void main() {
  late TestServer server;
  late Directory box;
  late Store ali, sara, omar;
  Store phone(String name) => Store(server: Server(server.place), vault: MemoryVault(), home: Directory('${box.path}/$name/kept'));
  setUpAll(() async {
    server = await TestServer.start();
    box = await Directory.systemTemp.createTemp('enclave-story-');
    ali = phone('ali'); sara = phone('sara'); omar = phone('omar');
    await ali.signUp(who: 'ali', fullName: 'Ali', password: 'kaafi lamba password', invite: server.invite);
    for (final (s, who) in [(sara, 'sara'), (omar, 'omar')]) { await s.signUp(who: who, fullName: who, password: 'kaafi lamba password', invite: (await ali.server.post('invite', {}))['code'] as String); }
    await until(() => ali.contacts.length == 2 && [ali, sara, omar].every((s) => s.server.isLive), 'dosti');
  });
  tearDownAll(() async { Store.now = () => DateTime.now().millisecondsSinceEpoch; for (final s in [ali, sara, omar]) { s.server.hangUp(); s.front(false); } await server.close(); await box.delete(recursive: true); });

  test('likhi hui: dikhti hai, dekhi ka nishan, aur jis se chhupai us ko nahi', () async {
    await ali.hideStories('omar', true);
    await ali.shareStory(kind: 'text', text: ' Chai? ', tint: 3);
    await until(() => sara.stories.length == 1, 'story');
    final x = sara.stories.single;
    expect((x.text, x.tint, x.kind, x.seen, sara.tellers.single), ('Chai?', 3, 'text', false, (who: 'ali', fresh: true)));
    await omar.loadStories();
    expect(omar.stories, isEmpty);
    sara.seenStory(x);
    await until(() => ali.stories.single.views.length == 1, 'kis ne dekhi');
    expect((ali.stories.single.views.single.username, sara.tellers.single.fresh, ali.tellers.length), ('sara', false, 0));
    expect(sara.answerStory(x, 'Abhi aayi'), isTrue);
    await until(() => ali.chats[Store.directId('ali', 'sara')]!.last?.content?.text == 'Abhi aayi', 'jawab');
    expect(ali.chats[Store.directId('ali', 'sara')]!.last!.content!.reply!.text, 'Story: Chai?');
    await ali.hideStories('omar', false);
  });

  test('photo: wohi khulti hai; mitane aur waqt guzarne par jati hai', () async {
    final data = Uint8List.fromList(List.generate(90000, (i) => i * 7 % 256));
    await ali.shareStory(kind: 'image', bytes: data, mime: 'image/webp', shape: {'w': 100, 'h': 200}, preview: 'AAAA');
    await until(() => omar.stories.any((s) => s.kind == 'image'), 'photo');
    final x = omar.stories.last;
    expect((x.file!.w, x.preview!.length, x.label), (100, 3, 'Photo'));
    expect(await omar.files.open(x.file!), data);
    await ali.deleteStory(ali.stories.last);
    await until(() => omar.stories.isEmpty, 'mit gayi');
    expect(sara.stories.length, 1);
    Store.now = () => DateTime.now().millisecondsSinceEpoch + 25 * 3600000;
    await sara.loadStories();
    expect(sara.stories, isEmpty);
  });
}
