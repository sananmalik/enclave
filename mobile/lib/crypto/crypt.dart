// Saari encryption yahan, phone ke andar. web/src/lib/crypto.ts ka hu-ba-hu jorr: shaklein, naam aur ginti wohi, warna web aur app aik doosre ke message na khol sakein.
// Dono ka milna test/crypt_test.dart jaanchta hai (test/tools/vectors.mjs web wale code se banata hai).
import 'dart:convert';
import 'dart:isolate';
import 'dart:typed_data';

import 'package:unorm_dart/unorm_dart.dart' as unorm;

import 'sodium.dart';

typedef Json = Map<String, dynamic>;

String b64(Uint8List bytes) => base64Url.encode(bytes).replaceAll('=', '');
Uint8List unb64(String text) => base64Url.decode(base64Url.normalize(text));
Uint8List _utf8(String text) => utf8.encode(text);
Uint8List _join(List<Uint8List> parts) => (BytesBuilder(copy: false)..let((b) => parts.forEach(b.add))).takeBytes();

extension _Let<T> on T {
  void let(void Function(T it) act) => act(this);
}

String randomId() => b64(sodium.random(16));
String randomSecret() => b64(sodium.random(32));

/// Password se do alag chabiyan: aik login ke liye server ko jati hai, doosri secret key ko lock karti hai aur phone se bahar nahi jati.
({String authKey, Uint8List wrapKey}) derive(String password, String salt) {
  final master = sodium.argon2id(_utf8(unorm.nfkc(password)), unb64(salt), rounds: 3, memory: 64 * 1024 * 1024);
  return (
    authKey: b64(sodium.hash(32, _utf8('baithak-auth-v1'), master)),
    wrapKey: sodium.hash(32, _utf8('baithak-wrap-v1'), master),
  );
}

/// Wohi, magar alag isolate mein: harkatein is dauran bhi rawan rehti hain.
Future<({String authKey, Uint8List wrapKey})> deriveAway(String password, String salt) => Isolate.run(() => derive(password, salt));

({String secretKey, Json upload}) createAccount(String password) {
  final salt = b64(sodium.random(Sodium.salt));
  final (:authKey, :wrapKey) = derive(password, salt);
  final pair = sodium.pair();
  final nonce = sodium.random(Sodium.nonce);
  return (
    secretKey: b64(pair.secret),
    upload: {
      'salt': salt,
      'authKey': authKey,
      'publicKey': b64(pair.public),
      'wrappedKey': b64(_join([nonce, sodium.lock(pair.secret, nonce, wrapKey)])),
    },
  );
}

Future<({String secretKey, Json upload})> createAccountAway(String password) => Isolate.run(() => createAccount(password));

/// Wohi secret key, naye password se band.
Json rewrap(String password, String secretKey) {
  final salt = b64(sodium.random(Sodium.salt));
  final (:authKey, :wrapKey) = derive(password, salt);
  final nonce = sodium.random(Sodium.nonce);
  return {'salt': salt, 'authKey': authKey, 'wrappedKey': b64(_join([nonce, sodium.lock(unb64(secretKey), nonce, wrapKey)]))};
}
Future<Json> rewrapAway(String password, String secretKey) => Isolate.run(() => rewrap(password, secretKey));

String unwrapSecretKey(String wrappedKey, Uint8List wrapKey) => b64(_open(unb64(wrappedKey), wrapKey, sodium.unlock));

String publicKeyOf(String secretKey) => b64(sodium.publicOf(unb64(secretKey)));
Uint8List sharedKey(String theirPublic, String mySecret) => sodium.shared(unb64(theirPublic), unb64(mySecret));

Uint8List _open(Uint8List raw, Uint8List key, Uint8List Function(Uint8List, Uint8List, Uint8List) how) {
  if (raw.length < Sodium.nonce + Sodium.mac) throw const SodiumError('short');
  return how(Uint8List.sublistView(raw, Sodium.nonce), Uint8List.sublistView(raw, 0, Sodium.nonce), key);
}

class Recipient {
  const Recipient(this.username, this.shared);
  final String username;
  final Uint8List shared;
}

/// Content aik nayi chabi se lock hota hai; woh chabi, content ke hash samet, har shakhs ke liye alag. Tafseel web ki crypto.ts mein.
Json seal(Json content, {required String from, required String chat, required String cid, required List<Recipient> to}) {
  final k = sodium.random(32);
  final n1 = sodium.random(Sodium.nonce);
  final plain = sodium.pad(_utf8(jsonEncode({'v': 2, 'from': from, 'chat': chat, 'cid': cid, 'content': content})), 256);
  final box = _join([n1, sodium.lock(plain, n1, k)]);
  final inner = _join([k, sodium.hash(32, box)]);
  final keys = <String, String>{};
  for (final r in to) {
    final n2 = sodium.random(Sodium.nonce);
    keys[r.username] = b64(_join([n2, sodium.box(inner, n2, r.shared)]));
  }
  return {'cid': cid, 'box': b64(box), 'keys': keys};
}

/// Andar ka data kisi ne bhi banaya ho sakta hai: istemal se pehle shakal jaanchein. null: nahi khula.
Json? unseal(Json sealed, {required String from, required String chat, required Uint8List shared}) {
  try {
    final inner = _open(unb64(sealed['key'] as String), shared, sodium.unbox);
    final box = unb64(sealed['box'] as String);
    if (inner.length != 64 || !sodium.same(Uint8List.sublistView(inner, 32), sodium.hash(32, box))) return null;
    final p = jsonDecode(utf8.decode(sodium.unpad(_open(box, Uint8List.sublistView(inner, 0, 32), sodium.unlock), 256)));
    if (p is! Json || p['v'] != 2 || p['from'] != from || p['chat'] != chat || p['cid'] != sealed['cid']) return null;
    final content = p['content'];
    return content is Json ? content : null;
  } catch (_) {
    return null;
  }
}

/// Pehle version ke messages.
Json? openV1(Json message, {required String to, required Uint8List shared}) {
  try {
    final p = jsonDecode(utf8.decode(sodium.unpad(_open(unb64(message['box'] as String), shared, sodium.unbox), 256)));
    final genuine = p is Json && p['v'] == 1 && p['from'] == message['from'] && p['to'] == to && p['cid'] == message['cid'];
    return genuine && p['text'] is String ? {'kind': 'text', 'text': p['text']} : null;
  } catch (_) {
    return null;
  }
}

Uint8List decryptFile(Uint8List data, String key) => _open(data, unb64(key), sodium.unlock);
({String key, Uint8List data}) encryptFile(Uint8List bytes) {
  final key = sodium.random(32), nonce = sodium.random(Sodium.nonce);
  return (key: b64(key), data: _join([nonce, sodium.lock(bytes, nonce, key)]));
}

/// Is phone par rakhi cheezein (list, messages) bhi band rehti hain. Chabi Keystore wali tijori mein hai.
String shut(Object what, String secret) => b64(encryptWith(_utf8(jsonEncode(what)), secret));
Uint8List encryptWith(Uint8List bytes, String secret) {
  final nonce = sodium.random(Sodium.nonce);
  return _join([nonce, sodium.lock(bytes, nonce, unb64(secret))]);
}

/// Dono doston ke phone par yeh number aik jaisa hona chahiye.
List<String> safetyNumber(({String username, String publicKey}) a, ({String username, String publicKey}) b) {
  final (x, y) = a.username.compareTo(b.username) < 0 ? (a, b) : (b, a);
  final hash = sodium.hash(60, _utf8(jsonEncode([x.username, x.publicKey, y.username, y.publicKey])));
  return [
    for (var i = 0; i < 60; i += 5)
      (hash.sublist(i, i + 5).fold(0, (n, byte) => n * 256 + byte) % 100000).toString().padLeft(5, '0'),
  ];
}
