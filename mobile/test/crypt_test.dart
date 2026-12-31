import 'dart:convert';
import 'dart:io';

import 'package:enclave/crypto/crypt.dart';
import 'package:flutter_test/flutter_test.dart';

import 'tools/kit.dart';

void main() {
  final v = jsonDecode(File('test/vectors.json').readAsStringSync()) as Json;
  final friend = v['friend'] as Json;

  test('web par bana account phone par usi password se khulta hai', () {
    final (:authKey, :wrapKey) = derive(v['password'] as String, v['salt'] as String);
    expect(authKey, v['authKey']);
    expect(unwrapSecretKey(v['wrappedKey'] as String, wrapKey), v['secretKey']);
    expect(publicKeyOf(v['secretKey'] as String), v['publicKey']);
    expect(() => unwrapSecretKey(v['wrappedKey'] as String, derive('ghalat', v['salt'] as String).wrapKey), throwsA(anything));
  });

  test('web se bheje hue messages yahan khulte hain, chhere hue nahi', () {
    final shared = sharedKey(friend['publicKey'] as String, v['secretKey'] as String);
    for (final m in (v['messages'] as List).cast<Json>()) {
      final sealed = {'cid': m['cid'], 'box': m['box'], 'key': (m['keys'] as Json)['naveed']};
      Json? open(Json what, {String from = 'sara', String chat = 'naveed:sara'}) => unseal(what, from: from, chat: chat, shared: shared);
      expect(open(sealed)?['text'], m['text']);
      expect(open(sealed, from: 'hina'), isNull, reason: 'kisi aur ke naam se');
      expect(open(sealed, chat: 'hina:naveed'), isNull, reason: 'kisi aur chat mein');
      expect(open({...sealed, 'cid': randomId()}), isNull, reason: 'badla hua cid');
      final box = unb64(m['box'] as String)..last ^= 1;
      expect(open({...sealed, 'box': b64(box)}), isNull, reason: 'badla hua dabba');
      expect(unseal(sealed, from: 'sara', chat: 'naveed:sara', shared: unb64(randomSecret())), isNull, reason: 'ghalat chabi');
      expect(open({...sealed, 'key': 'kachra'}), isNull);
      expect(open({'cid': m['cid'], 'box': m['box']}), isNull, reason: 'mere liye chabi hi nahi');
    }
  });

  test('file aur safety number bhi wohi', () {
    final file = v['file'] as Json;
    expect(utf8.decode(decryptFile(unb64(file['data'] as String), file['key'] as String)), 'photo ke bytes');
    final me = (username: 'naveed', publicKey: v['publicKey'] as String), her = (username: 'sara', publicKey: friend['publicKey'] as String);
    expect(safetyNumber(me, her), v['safety']);
    expect(safetyNumber(her, me), v['safety']);
  });

  test('yahan ka banaya hua web wale code mein khulta hai', () async {
    const password = 'phone ka password ﬁ ۹', text = 'App se salam 👋';
    final mine = createAccount(password), her = createAccount('x' * 12);
    final cid = randomId();
    final file = encryptFile(utf8.encode('voice'));
    final made = {
      'password': password, 'secretKey': mine.secretKey, 'upload': mine.upload, 'friend': {'publicKey': her.upload['publicKey']}, 'cid': cid, 'text': text, 'plain': 'voice',
      'sealed': seal({'kind': 'text', 'text': text}, from: 'naveed', chat: 'naveed:sara', cid: cid, to: [Recipient('sara', sharedKey(her.upload['publicKey'] as String, mine.secretKey))]),
      'file': {'key': file.key, 'data': b64(file.data)},
    };
    expect(await webChecks(made), contains('"ok": true'));
  });

  test('bhejne wala seal mein sirf 256 ke tukron ka andaza deta hai', () {
    final r = [Recipient('sara', unb64(randomSecret()))];
    int size(String text) => unb64(seal({'kind': 'text', 'text': text}, from: 'a', chat: 'c', cid: randomId(), to: r)['box'] as String).length;
    expect(size('ha'), size('haan bhai kahan ho'));
  });
}
