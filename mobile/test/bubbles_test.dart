// Har qisam ka message screen par bane: mera aur doosre ka, din aur raat, chhoti screen aur bari likhai par bhi.
import 'package:enclave/look/sticker.dart';
import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/message.dart';
import 'package:enclave/state/models.dart';
import 'package:enclave/state/read.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  final key = 'A' * 43, file = {'id': 'x' * 22, 'key': key, 'name': 'Bohat lamba naam wali file jo aik satar mein nahi aati.pdf', 'type': 'application/pdf', 'size': 123456};
  final kinds = <String, Map<String, dynamic>>{
    'text': {'kind': 'text', 'text': 'Salam! *mota* aur https://example.com'},
    'lamba': {'kind': 'text', 'text': 'lafz ' * 80, 'forwarded': true, 'reply': {'cid': 'a', 'from': 'sara', 'text': 'purani baat ' * 12}},
    'baghair jagah': {'kind': 'text', 'text': 'a' * 300},
    'emoji': {'kind': 'text', 'text': '😂'},
    'photo': {'kind': 'image', 'text': 'dekho', 'file': {...file, 'type': 'image/webp', 'w': 800, 'h': 600}},
    'aik dafa': {'kind': 'image', 'text': '', 'once': true, 'file': {...file, 'type': 'image/webp', 'w': 800, 'h': 600}},
    'video': {'kind': 'video', 'text': '', 'file': {...file, 'type': 'video/mp4', 'w': 600, 'h': 1200, 'seconds': 12}},
    'voice': {'kind': 'voice', 'text': '', 'file': {...file, 'type': 'audio/mp4', 'seconds': 7.5, 'peaks': List.filled(48, .4)}},
    'file': {'kind': 'file', 'text': '', 'file': file},
    'sticker': {'kind': 'sticker', 'text': '', 'sticker': stickerNames.keys.first},
    'poll': {'kind': 'poll', 'text': 'Kahan chalein?', 'options': ['Ghar', 'Bahar ' * 12, 'Kahin nahi']},
    'call': {'kind': 'call', 'text': '', 'call': {'how': 'missed', 'seconds': 0}},
    'bulawa': {'kind': 'text', 'text': '@ali aur @everyone, ||raaz|| dekho'},
    'mita hua': {'kind': 'text', 'deleted': true},
  };
  for (final dark in const [false, true]) {
    testWidgets('bubbles${dark ? ', raat, chhoti screen, bari likhai' : ''}', (t) async {
      t.view..physicalSize = dark ? const Size(320, 640) : const Size(412, 915)..devicePixelRatio = 1;
      addTearDown(t.view.reset);
      final store = Store(server: Server('http://127.0.0.1:9'), vault: MemoryVault())..username = 'ali'..phase = Phase.inside;
      final c = Chat('g:${'x' * 22}', true)..loaded = true..more = false..members = {for (final u in ['ali', 'sara']) u: Member(u, 0, 0)};
      store.chats[c.id] = c;
      final room = Room(store, c, goTo: (_) async {})..tints = store.tintsIn(c);
      Widget page(Widget body, String key) => EnclaveApp(store, key: ValueKey(key), mode: dark ? ThemeMode.dark : ThemeMode.light, home: MediaQuery.withClampedTextScaling(minScaleFactor: dark ? 1.6 : 1, maxScaleFactor: dark ? 1.6 : 1, child: Scaffold(body: body)));
      for (final count in const [2, 3, 4, 7]) {
        for (final picking in const [false, true]) {
          room.picked = picking ? {} : null;
          final items = [for (var n = 0; n < count; n++) Item(id: 5 + n, chat: c.id, cid: 'a$n', from: count.isEven ? 'ali' : 'sara', ts: 1767000000000, content: checked({...kinds['photo']!, 'text': n == 0 ? 'dekho' : '', 'album': 'p' * 22}), reactions: const [(from: 'sara', emoji: '❤️')])];
          await t.pumpWidget(page(SingleChildScrollView(padding: const EdgeInsets.symmetric(horizontal: 20), child: MessageView(room, items, first: true)), 'album$count$picking'));
          await t.pump(const Duration(milliseconds: 300));
          expect(t.takeException(), isNull, reason: 'album $count');
          expect(find.text('+3'), count == 7 && !picking ? findsOneWidget : findsNothing);
        }
      }
      room.picked = null;
      for (final MapEntry(key: name, :value) in kinds.entries) {
        final content = checked(value);
        expect(content != null || name == 'mita hua', isTrue, reason: '$name parha nahi gaya');
        for (final from in const ['ali', 'sara']) {
          final i = Item(id: 5, chat: c.id, cid: '$name$from', from: from, ts: 1767000000000, content: content, reactions: const [(from: 'sara', emoji: '❤️')], votes: const [(from: 'sara', choice: 1)]);
          await t.pumpWidget(EnclaveApp(store, key: ValueKey('$name$from'), mode: dark ? ThemeMode.dark : ThemeMode.light, home: MediaQuery.withClampedTextScaling(minScaleFactor: dark ? 1.6 : 1, maxScaleFactor: dark ? 1.6 : 1, child: Scaffold(body: ListView(padding: const EdgeInsets.symmetric(horizontal: 20), children: [for (final first in const [true, false]) MessageView(room, [i], first: first)])))));
          await t.pump(const Duration(milliseconds: 300));
          expect(t.takeException(), isNull, reason: '$name ($from)');
        }
      }
      await t.pumpWidget(const SizedBox());
      await t.pump(const Duration(minutes: 1));
    });
  }
}
