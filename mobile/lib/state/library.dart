// Aik chat ki saari photos, files, voice notes aur links: safha safha mangwana, chunna aur mitana. Khulne par hi kuch aata hai. (web: lib/library.ts, state/library.ts)
import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../crypto/crypt.dart' show Json;
import '../net/failure.dart';
import 'links.dart';
import 'models.dart';
import 'read.dart';
import 'store.dart';

enum Part { media, files, voice, links }
/// size: server par asli jagah. link: sirf links ke khane mein.
typedef Filed = ({Item item, int size, String? link});

/// Photo, aur woh video jis ki tasveer hai, khano mein; baghair tasveer wali video files mein. null: yahan nahi dikhti.
Part? partOf(Item i) {
  final c = i.content, f = c?.file;
  if (i.id == null || c == null || f == null || f.id.isEmpty || c.once || c.deleted) return null;
  if (c.kind == 'image' || (c.kind == 'video' && f.thumb != null)) return Part.media;
  return c.kind == 'voice' ? Part.voice : Part.files;
}

const _months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/// Kis waqt ki hai: aaj, kal, yeh hafta, phir mahine ka naam.
String spanOf(int ts, [DateTime? at]) {
  final now = at ?? DateTime.now(), d = DateTime.fromMillisecondsSinceEpoch(ts);
  final days = DateTime.utc(now.year, now.month, now.day).difference(DateTime.utc(d.year, d.month, d.day)).inDays;
  return days <= 0 ? 'Today' : days == 1 ? 'Yesterday' : days < 7 ? 'Last 7 days' : '${_months[d.month - 1]}${d.year == now.year ? '' : ' ${d.year}'}';
}
/// Lagataar aik hi waqt wali cheezein aik unwan ke neeche.
List<(String, List<Filed>)> inSpans(List<Filed> list, [DateTime? at]) {
  final out = <(String, List<Filed>)>[];
  for (final x in list) {
    final name = spanOf(x.item.ts, at);
    if (out.lastOrNull?.$1 == name) { out.last.$2.add(x); } else { out.add((name, [x])); }
  }
  return out;
}

class Library extends ChangeNotifier {
  Library(this.s, this.c) : _start = c.last?.id ?? 0 {
    c.addListener(_moved);
    _gone = s.gone.stream.listen(_left);
    unawaited(s.loadUsage().then((_) {}, onError: (_) {}));
  }
  final Store s;
  final Chat c;
  final int _start; // khulte waqt ka aakhri message: is ke baad wale khuli chat se khud aate hain
  late final StreamSubscription<({String chat, Set<int>? ids})> _gone;
  static const _look = 20; // links: itne safhe khali nikal jayein to ruk kar poochte hain

  var _files = <Filed>[];
  var bySize = false, more = true, busy = false, _off = false;
  String failed = '';
  var linkBusy = false, _empty = 0;
  String linkFailed = '';
  Map<String, Filed>? picked; // null: chun nahi rahe
  var _turn = 0; // tarteeb badli: purane jawab be-kaar

  @override
  void dispose() { _off = true; _turn++; c.removeListener(_moved); unawaited(_gone.cancel()); super.dispose(); }
  void _told() { _shown.clear(); if (!_off) notifyListeners(); }
  void _moved() => _told();

  // ---------- kya dikhana hai ----------
  final _shown = <Part, List<Filed>>{};
  List<Filed> of(Part p) => _shown[p] ??= p == Part.links ? _links() : [for (final f in _every()) if (partOf(f.item) == p) f];
  List<Filed> _every() {
    final had = {for (final f in _files) f.item.cid};
    final all = [..._files, for (final i in c.items.values) if ((i.id ?? 0) > _start && !had.contains(i.cid) && partOf(i) != null) (item: i, size: i.content!.file!.size, link: null)];
    return all..sort((a, b) { final by = bySize ? b.size.compareTo(a.size) : 0; return by != 0 ? by : b.item.id!.compareTo(a.item.id!); });
  }
  List<Filed> _links() => [for (final i in c.sorted) if (i.id != null) for (final l in linksOf(i, s.server.base.origin)) (item: i, size: 0, link: l)];

  bool moreOf(Part p) => p == Part.links ? !c.loaded || c.more : more;
  bool busyOf(Part p) => p == Part.links ? linkBusy : busy;
  String failedOf(Part p) => p == Part.links ? linkFailed : failed;
  bool get tired => _empty >= _look;
  void lookFurther() { _empty = 0; _told(); }
  Future<void> loadMore(Part p) => p == Part.links ? _loadLinks() : _loadFiles();
  void again(Part p) { if (p == Part.links) { linkFailed = ''; } else { failed = ''; } unawaited(loadMore(p)); }

  void order(bool size) {
    if (bySize == size) return;
    _turn++;
    bySize = size; _files = []; more = true; busy = false; failed = '';
    _told();
  }

  // ---------- mangwana ----------
  Future<void> _loadFiles() async {
    if (busy || !more || _off) return;
    final mine = _turn, last = _files.lastOrNull;
    busy = true; failed = '';
    _told();
    try {
      final r = await s.server.get('files?chat=${Uri.encodeQueryComponent(c.id)}${bySize ? '&sort=size' : ''}${last == null ? '' : '&before=${last.item.id}&size=${last.size}'}');
      if (mine != _turn || s.username.isEmpty) return;
      _files.addAll([for (final f in (r['files'] as List).cast<Json>()) (item: readMessage(s.eyes, f['message'] as Json), size: (f['size'] as num).toInt(), link: null)]);
      more = r['more'] == true;
    } catch (e) { if (mine == _turn) failed = errorText(e); } finally { if (mine == _turn) { busy = false; _told(); } }
  }
  /// "Select all" se pehle: jo abhi nahi aayin woh bhi.
  Future<bool> loadEvery() async {
    final mine = _turn;
    failed = '';
    while (mine == _turn && more && failed.isEmpty) { if (busy) { await Future<void>.delayed(const Duration(milliseconds: 60)); } else { await _loadFiles(); } }
    return mine == _turn && failed.isEmpty;
  }
  /// Links lock shuda likhai ke andar hain: server dhoond nahi sakta, is liye purane messages yahan khol kar dekhte hain.
  Future<void> _loadLinks() async {
    if (linkBusy || _off || !moreOf(Part.links)) return;
    linkBusy = true; linkFailed = '';
    _told();
    final had = _links().length, items = c.items.length, was = c.loaded;
    await s.load(c, older: c.loaded);
    linkBusy = false;
    if (was == c.loaded && c.items.length == items && moreOf(Part.links)) linkFailed = 'Could not load. Check your internet connection.';
    _empty = _links().length > had ? 0 : _empty + 1;
    _told();
  }

  // ---------- chunna ----------
  static String keyOf(Filed f) => f.item.cid;
  bool isPicked(Filed f) => picked?.containsKey(keyOf(f)) ?? false;
  void startChoosing([Filed? first]) { picked = first == null ? {} : {keyOf(first): first}; _told(); }
  void stopChoosing() { if (picked == null) return; picked = null; _told(); }
  void toggle(Filed f) { final p = picked ??= {}; if (p.remove(keyOf(f)) == null) p[keyOf(f)] = f; _told(); }
  void chooseAll(Part p) { picked = {for (final f in of(p)) keyOf(f): f}; _told(); }

  // ---------- mitana ----------
  bool isMine(Filed f) => f.item.from == s.username;
  /// Sab ke liye sirf apni bheji hui: server par bhi jagah khaali hoti hai. Mere liye: bas mujhe nahi dikhti. Jo likhai sath thi woh bhi jati hai.
  Future<int> remove(List<Filed> list, {required bool everyone, void Function(int done)? step}) async {
    final all = [for (final f in list) if (!everyone || isMine(f)) f.item];
    var done = 0;
    if (!everyone) {
      for (var at = 0; at < all.length; at += 100) {
        final part = all.sublist(at, min(at + 100, all.length));
        await s.hideAll(part);
        _left((chat: c.id, ids: {for (final i in part) i.id!}));
        done += part.length;
        step?.call(done);
      }
      return done;
    }
    final left = [...all];
    Object? stop;
    Future<void> next() async { // chaar aik sath: door ke server par aik aik kar ke bohat der lagti hai
      while (left.isNotEmpty && stop == null) {
        final i = left.removeAt(0);
        try { await s.deleteForAll(i); } on Failure catch (e) { if (e.code != 'no_message') { stop = e; return; } }
        s.files.forget(i.content!.file?.id ?? '');
        _left((chat: c.id, ids: {i.id!}));
        done++;
        step?.call(done);
      }
    }
    await Future.wait([next(), next(), next(), next()]);
    if (stop != null) throw stop!;
    return done;
  }
  List<Filed> keptHere(List<Filed> list) => [for (final f in list) if (f.item.content?.file case final x? when s.files.onPhone(x.id)) f];
  /// Chat mein rehti hain, sirf is phone ki nakal jati hai.
  void free(List<Filed> list) { for (final f in list) { s.files.forget(f.item.content!.file!.id); } _told(); }

  Timer? _count;
  /// Kahin se bhi mite (yahan, chat mein, ya doosre device par): khule safhe se foran hatao.
  void _left(({String chat, Set<int>? ids}) x) {
    if (x.chat != c.id || _off) return;
    bool stays(Item i) => x.ids != null && !x.ids!.contains(i.id);
    _files = [for (final f in _files) if (stays(f.item)) f];
    if (x.ids == null) more = false;
    if (picked case final p? when p.isNotEmpty) { p.removeWhere((_, f) => !stays(f.item)); if (p.isEmpty) picked = null; }
    _told();
    _count?.cancel();
    _count = Timer(const Duration(milliseconds: 400), () { if (!_off) s.loadUsage().then((_) {}, onError: (_) {}); });
  }
}
