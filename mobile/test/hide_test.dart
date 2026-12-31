// Screenshot mein chhupayi hui jagah asal mein mit jaye: bheji jane wali tasveer mein us ke neeche ka kuch na bache.
import 'dart:io';
import 'dart:ui' as ui;

import 'package:enclave/main.dart';
import 'package:enclave/net/server.dart';
import 'package:enclave/screens/hide.dart';
import 'package:enclave/state/store.dart';
import 'package:enclave/state/vault.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() => testWidgets('ungli pheri hui jagah pakki dhak jati hai, baqi tasveer waise hi', (t) async {
      final dir = Directory.systemTemp.createTempSync('enclave-hide'), from = File('${dir.path}/a.png');
      await t.runAsync(() async {
        final pen = ui.PictureRecorder();
        Canvas(pen).drawRect(const Rect.fromLTWH(0, 0, 400, 400), Paint()..color = const Color(0xffff0000));
        final img = await pen.endRecording().toImage(400, 400);
        from.writeAsBytesSync((await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
      final store = Store(server: Server('http://127.0.0.1:9'), vault: MemoryVault());
      String? made;
      await t.pumpWidget(EnclaveApp(store, home: Builder(builder: (context) => TextButton(onPressed: () async => made = await Navigator.of(context).push(MaterialPageRoute<String>(builder: (_) => HidePage(from.path))), child: const Text('kholo')))));
      Future<void> beat() async { for (var i = 0; i < 10; i++) { await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 30))); await t.pump(const Duration(milliseconds: 100)); } }
      await beat();
      await t.tap(find.text('kholo'));
      await beat();
      final box = t.getRect(find.byWidgetPredicate((w) => w is CustomPaint && w.size == Size.infinite));
      await t.dragFrom(box.topLeft + box.size.bottomRight(Offset.zero) * .25, Offset(box.width * .25, box.height * .25));
      await beat();
      await t.tap(find.text('Done'));
      await beat();
      expect(made, isNotNull);
      await t.runAsync(() async {
        final img = (await (await ui.instantiateImageCodec(File(made!).readAsBytesSync())).getNextFrame()).image, d = (await img.toByteData())!;
        int at(int x, int y) => d.getUint32((y * img.width + x) * 4);
        expect((img.width, at(150, 150), at(300, 300), at(40, 40)), (400, 0x1e2547ff, 0xff0000ff, 0xff0000ff));
      });
      await t.pumpWidget(const SizedBox());
      await t.pump(const Duration(minutes: 1));
    });
