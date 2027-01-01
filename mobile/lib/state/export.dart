// Poori chat aam likhai mein: isi phone par khulti hai, server ko kuch nahi jata. (web: actions.ts exportChat)
import 'format.dart';
import 'models.dart';
import 'store.dart';

/// Saare purane safhe. Jawab false: beech mein ruk gaye (internet), is liye adhoori file nahi banti.
Future<bool> loadWhole(Store s, Chat c, {void Function(int count)? moved, bool Function()? stop}) async {
  if (!c.loaded) await s.load(c);
  if (!c.loaded) return false;
  for (var idle = 0; c.more; ) {
    if (stop?.call() ?? false) return false;
    final had = c.items.length;
    await s.load(c, older: true);
    if (c.items.length > had) { idle = 0; moved?.call(c.items.length); continue; }
    // Screen bhi purane mangwa rahi ho to apni baari ka thora intezar.
    if (++idle > 20) return false;
    await Future<void>.delayed(Duration(milliseconds: c.busy ? 300 : 120));
  }
  return true;
}

String exportText(Store s, Chat c) {
  String line(Item i) {
    final m = i.content, said = m == null ? '' : s.previewRaw(c, m.text), f = m?.file;
    final text = switch (m) {
      null => '[This message could not be opened]',
      Content(deleted: true) => '[This message was deleted]',
      Content(once: true) => '[View-once photo]${said.isEmpty ? '' : ' $said'}',
      Content(kind: 'poll') => 'Poll: $said${[for (final (n, o) in m.options.indexed) '\n   - $o (${i.votes.where((v) => v.choice == n).length})'].join()}',
      Content(kind: 'sticker' || 'call' || 'game') => '[${previewOf(m)}]',
      _ when f != null => '${m.kind == 'voice' ? '[Voice note ${f.seconds.round()}s]' : '[${m.kind == 'image' ? 'Photo' : m.kind == 'video' ? 'Video' : 'File'}: ${f.name}]'}${said.isEmpty ? '' : ' $said'}',
      _ => said,
    };
    return '[${fullWhen(i.ts)}] ${i.from == s.username ? s.name : s.nameOf(i.from)}: $text${i.edited && m?.deleted != true ? ' (edited)' : ''}';
  }
  return ['Chat: ${s.titleOf(c)}', 'Exported from Enclave on ${fullWhen(Store.now())}', '', for (final i in c.sorted.reversed) if (i.id != null) line(i), ''].join('\n');
}
String exportName(Store s, Chat c) {
  final title = String.fromCharCodes(s.titleOf(c).replaceAll(RegExp(r'[\\/:*?"<>|\x00-\x1f]'), '').trim().runes.take(60));
  return 'Enclave - ${title.isEmpty ? 'chat' : title}.txt';
}
