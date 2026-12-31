// Asli photo bhejte waqt us mein chhupi baatein nikalna: jagah (GPS), phone ka naam, waqt, photo ke peeche lagi video. Tasveer ka aik nuqta bhi nahi badalta. (web: lib/strip.ts)
// null: yeh shakal hum nahi pehchante, ya file adhoori hai. Tab photo dobara bana kar jati hai.
import 'dart:typed_data';

String _text(Uint8List b, int at, int n) => at + n > b.length ? '' : String.fromCharCodes(b, at, at + n);
Uint8List _join(List<Uint8List> parts) { final out = BytesBuilder(copy: false); for (final p in parts) { out.add(p); } return out.toBytes(); }
Uint8List _cut(Uint8List b, int from, int to) => Uint8List.sublistView(b, from, to);

/// Exif mein se sirf yeh ke photo kis rukh hai (1 se 8).
int _turned(Uint8List b) {
  if (_text(b, 0, 4) != 'Exif' || b.length < 14) return 1;
  final v = ByteData.sublistView(b, 6), end = v.getUint16(0) == 0x4949 ? Endian.little : Endian.big, dir = v.getUint32(4, end);
  if (dir + 2 > v.lengthInBytes) return 1;
  for (var i = 0, n = v.getUint16(dir, end); i < n; i++) {
    final at = dir + 2 + i * 12;
    if (at + 12 > v.lengthInBytes) break;
    if (v.getUint16(at, end) == 0x112) { final way = v.getUint16(at + 8, end); return way >= 1 && way <= 8 ? way : 1; }
  }
  return 1;
}
Uint8List _turnedMark(int way) => Uint8List.fromList([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, way, 0, 0, 0, 0, 0, 0]);

Uint8List? _jpeg(Uint8List b) {
  final keep = <Uint8List>[];
  var way = 1, at = 2;
  while (at + 1 < b.length) {
    if (b[at] != 0xff) return null;
    final kind = b[at + 1];
    if (kind == 0xff) { at++; continue; } // bharti ka byte
    // Tasveer khatam: is ke baad jo ho (motion photo ki video) woh nahi jata.
    if (kind == 0xd9) return _join([_cut(b, 0, 2), if (way > 1) _turnedMark(way), ...keep, _cut(b, at, at + 2)]);
    if (at + 4 > b.length) return null;
    final size = b[at + 2] * 256 + b[at + 3];
    var end = at + 2 + size;
    if (size < 2 || end > b.length) return null;
    final inside = _cut(b, at + 4, end);
    if (kind == 0xda) { while (end + 1 < b.length && !(b[end] == 0xff && b[end + 1] != 0 && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) { end++; } }
    if (kind == 0xe1 && _text(inside, 0, 4) == 'Exif') way = _turned(inside);
    // Rakhte hain: JFIF, rang ki pehchan (ICC), Adobe. Baqi sab nishan aur likhai nahi.
    final app = kind >= 0xe0 && kind <= 0xef, needed = kind == 0xe0 || kind == 0xee || (kind == 0xe2 && _text(inside, 0, 11) == 'ICC_PROFILE');
    if (kind != 0xfe && (!app || needed)) keep.add(_cut(b, at, end));
    at = end;
  }
  return null;
}

Uint8List? _png(Uint8List b) {
  final v = ByteData.sublistView(b), keep = [_cut(b, 0, 8)];
  for (var at = 8; at + 12 <= b.length;) {
    final end = at + 12 + v.getUint32(at), kind = _text(b, at + 4, 4);
    if (end > b.length) return null;
    if (!const {'eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'}.contains(kind)) keep.add(_cut(b, at, end));
    if (kind == 'IEND') return _join(keep);
    at = end;
  }
  return null;
}

Uint8List? _webp(Uint8List b) {
  final v = ByteData.sublistView(b), keep = [_cut(b, 0, 12)], said = 8 + v.getUint32(4, Endian.little), last = said < b.length ? said : b.length;
  for (var at = 12; at + 8 <= last;) {
    final size = v.getUint32(at + 4, Endian.little), kind = _text(b, at, 4);
    if (at + 8 + size > last) return null;
    final whole = at + 8 + size + size % 2, end = whole < last ? whole : last, part = Uint8List.fromList(_cut(b, at, end));
    if (kind == 'VP8X') part[8] &= ~0xc; // "Exif aur XMP hain" wale nishan
    if (kind != 'EXIF' && kind != 'XMP ') keep.add(part);
    at = end;
  }
  if (keep.length < 2) return null;
  final out = _join(keep);
  ByteData.sublistView(out).setUint32(4, out.length - 8, Endian.little);
  return out;
}

({Uint8List bytes, String mime})? strip(Uint8List b) {
  if (b.length < 12) return null;
  final (bytes, mime) = b[0] == 0xff && b[1] == 0xd8 ? (_jpeg(b), 'image/jpeg') : _text(b, 0, 8) == '\x89PNG\r\n\x1a\n' ? (_png(b), 'image/png') : _text(b, 0, 4) == 'RIFF' && _text(b, 8, 4) == 'WEBP' ? (_webp(b), 'image/webp') : (null, '');
  return bytes == null ? null : (bytes: bytes, mime: mime);
}
