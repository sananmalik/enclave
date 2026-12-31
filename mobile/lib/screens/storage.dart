// Settings > Storage and data: kitni jagah, kahan, aur kya khud utarna hai. (web: dialogs/SetStorage.tsx, AutoDownload.tsx)
import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart' show Quality;
import '../state/format.dart';
import '../state/skin.dart';
import '../state/store.dart';
import 'account.dart';
import 'home.dart' show openChat;
import 'info.dart' show sure;
import 'library.dart';

const _top = 4;
const _quality = {
  Quality.saver: ('Data saver', 'Smallest size, good for slow internet. Videos in 720p.'),
  Quality.standard: ('Standard', 'Clear on phones and small in size. Videos in 720p.'),
  Quality.high: ('High', 'More detail for zooming in, and videos in 1080p. Takes more space.'),
  Quality.original: ('Original', 'The full photo, not compressed, and videos in 1080p. Takes the most space and data, for you and for everyone who opens it.'),
};
const _auto = [('photos', 'photo', 300, 'Photos'), ('videos', 'video', 25, 'Videos'), ('voice', 'mic', 185, 'Voice notes'), ('files', 'file', 255, 'Documents and other files')];

class Storage extends StatefulWidget {
  const Storage({super.key});
  @override
  State<Storage> createState() => _StorageState();
}

class _StorageState extends State<Storage> with Work {
  late final _s = Home.of(context);
  int? _chats, _files;
  var _every = false;
  @override
  void initState() { super.initState(); scheduleMicrotask(() { if (!mounted) return; _s.loadUsage().ignore(); _measure(); }); }
  Future<void> _measure() async { final c = await _s.keptSize(), f = await _s.files.keptSize(); if (mounted) setState(() { _chats = c; _files = f; }); }
  Future<void> _clear(String title, String text, Future<void> Function() job, String done) async {
    if (!await sure(context, title, text, 'Clear')) return;
    await work(() async { await job(); if (mounted) say(context, done); });
    await _measure();
  }

  @override
  Widget build(BuildContext context) {
    final skin = Home.skinOf(context);
    return SetPage(title: 'Storage and data', children: [ListenableBuilder(listenable: Listenable.merge([_s, skin]), builder: (context, _) {
      final p = Palette.of(context), use = _s.usage;
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Spot('quota', round: 28, child: _space(p, use?.used, use?.most ?? 0)),
        if (use != null) _inChats(use.chats),
        Group(title: 'On this phone', hint: 'Kept encrypted, so that Enclave opens quickly and works offline. Up to 300 MB of photos and files, then the oldest are removed. View-once photos are never kept.', children: [
          Spot('kept', child: Opt('save', 155, 'Chats for offline reading', note: _chats == null ? ' ' : _chats == 0 ? 'None' : sizeText(_chats!), end: Pill('Clear', high: 36, onTap: busy || (_chats ?? 0) == 0 ? null : () => _clear(
              'Clear the saved chats?', 'Nothing is deleted from your account. Until you open a chat again with internet, it cannot be read offline.', _s.clearKept, 'Saved chats cleared from this phone.')))),
          Spot('kept-files', child: Opt('photo', 300, 'Photos, videos and files', note: _files == null ? ' ' : _files == 0 ? 'None' : sizeText(_files!), end: Pill('Clear', high: 36, onTap: busy || (_files ?? 0) == 0 ? null : () => _clear(
              'Clear the saved photos and files?', 'They stay in your chats and load again when you open them.', _s.files.clearKept, 'Saved photos and files cleared from this phone.')))),
        ]),
        Spot('quality', child: Group(title: 'Photos and videos you send', children: [Padding(padding: const EdgeInsets.fromLTRB(11, 8, 11, 8), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Photo and video quality', style: type(context, 15.5, colour: p.soft)), const SizedBox(height: 8),
          Seg<Quality>(lamp: true, columns: 2, all: [for (final MapEntry(:key, :value) in _quality.entries) (key, value.$1)], now: skin.quality, onTap: (q) => skin.set(quality: q)), const SizedBox(height: 8),
          AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 200), alignment: Alignment.topCenter, curve: Curves.easeOutCubic, child: Text('${_quality[skin.quality]!.$2} The location saved inside a photo is removed.', style: type(context, 15, colour: p.soft, height: 1.35))),
        ]))])),
        _download(skin),
        Group(title: 'On the server', children: [
          Opt('clock', 60, 'Messages', note: _s.ttlDays > 0 ? 'Deleted automatically after ${_s.ttlDays} days' : 'Kept until you delete them'),
          Opt('file', 255, 'Largest file you can send', note: sizeText(_s.maxFile)),
        ]),
      ]);
    })]);
  }

  Widget _space(Palette p, int? used, int most) => Top(tint: 7, pad: const EdgeInsets.fromLTRB(18, 17, 18, 15), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text.rich(TextSpan(style: type(context, 19, weight: FontWeight.w700, height: 1.25), children: [
          TextSpan(text: used == null ? ' ' : used == 0 ? '0 MB' : sizeText(used)), if (used != null) TextSpan(text: ' of ${sizeText(most).replaceFirst('.0', '')} used', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        ])),
        const SizedBox(height: 10),
        ClipRRect(borderRadius: BorderRadius.circular(6), child: SizedBox(height: 12, child: Stack(fit: StackFit.expand, children: [
          ColoredBox(color: p.ink.withValues(alpha: .13)),
          TweenAnimationBuilder(tween: Tween(begin: 0.0, end: most <= 0 ? 0.0 : ((used ?? 0) / most).clamp(0.0, 1.0)), duration: Duration(milliseconds: calm(context) ? 0 : 600), curve: Curves.easeOutCubic,
              builder: (_, t, _) => Align(alignment: Alignment.centerLeft, child: FractionallySizedBox(widthFactor: t, heightFactor: 1, child: DecoratedBox(decoration: BoxDecoration(color: Color.lerp(Palette.friends[7], p.button, p.isDark ? .25 : .6), borderRadius: BorderRadius.circular(6)))))),
        ]))),
        const SizedBox(height: 9),
        Text('Photos and files you sent, kept on the server.', style: type(context, 16, height: 1.35, colour: p.ink.withValues(alpha: .84))),
      ]));

  Widget _inChats(List<({String chat, int files, int bytes, int mine})> all) {
    final rows = [for (final u in all) if (_s.chats[u.chat] case final Chat c) (c, u.bytes)];
    return Group(title: 'Files in your chats', hint: rows.isEmpty ? null : 'Tap a chat to see its photos and files, save them or delete them.', children: [
      if (rows.isEmpty) const Opt('folder', 255, 'Nothing yet', note: 'Photos and files from your chats are listed here'),
      for (final (c, bytes) in _every ? rows : rows.take(_top)) Material(type: MaterialType.transparency, child: InkWell(borderRadius: BorderRadius.circular(19), onTap: () async { final i = await openLibrary(context, c); if (i != null && mounted) openChat(context, c, at: i); }, child: Padding(padding: const EdgeInsets.fromLTRB(11, 8, 11, 8), child: Row(children: [
        Face.chat(_s, c, size: 42), const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_s.titleOf(c), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w600, height: 1.25)), Text(sizeText(bytes), style: type(context, 14.5, height: 1.3, colour: Palette.of(context).soft)),
        ])),
        Transform.flip(flipX: true, child: Ico('back', size: 17, colour: Palette.of(context).soft)),
      ])))),
      if (rows.length > _top && !_every) Opt('down', 255, 'Show all ${rows.length} chats', arrow: false, onTap: () => setState(() => _every = true)),
    ]);
  }

  Widget _download(Skin skin) => Spot('auto', child: Group(
        title: 'Download automatically', hint: skin.saver ? 'Paused, because "Use less data" is on. Turn it off to choose.' : 'What is switched off loads only when you tap it. This applies to the chats you open, and to this phone only. View-once photos never load by themselves.',
        children: [
          Spot('less', child: Turn('bolt', 80, 'Use less data', note: 'Nothing in chats loads until you tap it', on: skin.saver, onTap: () => skin.set(saver: !skin.saver))),
          for (final (id, icon, tone, name) in _auto) Turn(icon, tone, name, on: skin.autoSet(id), able: !skin.saver, onTap: () => skin.set(auto: (id, !skin.autoSet(id)))),
        ]));
}
