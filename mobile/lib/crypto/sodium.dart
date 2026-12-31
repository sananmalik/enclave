// libsodium ka chhota sa pul. Yahan koi apni encryption nahi: har kaam libsodium khud karta hai, wohi jo web app mein chalta hai.
// Android par libsodium.so app ke sath banti hai (android/app/src/main/cpp). Test ke liye SODIUM mein library ka pata dein.
import 'dart:ffi';
import 'dart:io';
import 'dart:typed_data';

import 'package:ffi/ffi.dart';

typedef _P = Pointer<Uint8>;

class SodiumError implements Exception {
  const SodiumError(this.what);
  final String what;
  @override
  String toString() => 'SodiumError: $what';
}

final Sodium sodium = Sodium._(_open());

DynamicLibrary _open() {
  final given = Platform.environment['SODIUM'];
  if (given != null && !Platform.isAndroid) return DynamicLibrary.open(given);
  return DynamicLibrary.open(Platform.isWindows ? 'libsodium.dll' : 'libsodium.so');
}

class Sodium {
  Sodium._(DynamicLibrary lib)
      : _random = lib.lookupFunction<Void Function(_P, Size), void Function(_P, int)>('randombytes_buf'),
        _wipe = lib.lookupFunction<Void Function(_P, Size), void Function(_P, int)>('sodium_memzero'),
        _same = lib.lookupFunction<Int Function(_P, _P, Size), int Function(_P, _P, int)>('sodium_memcmp'),
        _pad = lib.lookupFunction<Int Function(Pointer<Size>, _P, Size, Size, Size), int Function(Pointer<Size>, _P, int, int, int)>('sodium_pad'),
        _unpad = lib.lookupFunction<Int Function(Pointer<Size>, _P, Size, Size), int Function(Pointer<Size>, _P, int, int)>('sodium_unpad'),
        _pwhash = lib.lookupFunction<Int Function(_P, UnsignedLongLong, _P, UnsignedLongLong, _P, UnsignedLongLong, Size, Int), int Function(_P, int, _P, int, _P, int, int, int)>('crypto_pwhash'),
        _hash = lib.lookupFunction<Int Function(_P, Size, _P, UnsignedLongLong, _P, Size), int Function(_P, int, _P, int, _P, int)>('crypto_generichash'),
        _lock = lib.lookupFunction<Int Function(_P, _P, UnsignedLongLong, _P, _P), int Function(_P, _P, int, _P, _P)>('crypto_secretbox_easy'),
        _unlock = lib.lookupFunction<Int Function(_P, _P, UnsignedLongLong, _P, _P), int Function(_P, _P, int, _P, _P)>('crypto_secretbox_open_easy'),
        _pair = lib.lookupFunction<Int Function(_P, _P), int Function(_P, _P)>('crypto_box_keypair'),
        _base = lib.lookupFunction<Int Function(_P, _P), int Function(_P, _P)>('crypto_scalarmult_base'),
        _shared = lib.lookupFunction<Int Function(_P, _P, _P), int Function(_P, _P, _P)>('crypto_box_beforenm'),
        _box = lib.lookupFunction<Int Function(_P, _P, UnsignedLongLong, _P, _P), int Function(_P, _P, int, _P, _P)>('crypto_box_easy_afternm'),
        _unbox = lib.lookupFunction<Int Function(_P, _P, UnsignedLongLong, _P, _P), int Function(_P, _P, int, _P, _P)>('crypto_box_open_easy_afternm') {
    if (lib.lookupFunction<Int Function(), int Function()>('sodium_init')() < 0) throw const SodiumError('init');
  }

  static const key = 32, nonce = 24, mac = 16, salt = 16;

  final void Function(_P, int) _random, _wipe;
  final int Function(_P, _P, int) _same;
  final int Function(Pointer<Size>, _P, int, int, int) _pad;
  final int Function(Pointer<Size>, _P, int, int) _unpad;
  final int Function(_P, int, _P, int, _P, int, int, int) _pwhash;
  final int Function(_P, int, _P, int, _P, int) _hash;
  final int Function(_P, _P, int, _P, _P) _lock, _unlock, _box, _unbox;
  final int Function(_P, _P) _pair, _base;
  final int Function(_P, _P, _P) _shared;

  /// Jo bhi yahan se guzarta hai, chabi samet, kaam ke foran baad memory se mitaya jata hai.
  T _using<T>(T Function(_P Function(int size) room, _P Function(Uint8List bytes) copy) work) {
    final used = <(_P, int)>[];
    _P room(int size) {
      final p = malloc<Uint8>(size == 0 ? 1 : size);
      used.add((p, size));
      return p;
    }

    try {
      return work(room, (bytes) => room(bytes.length)..asTypedList(bytes.length).setAll(0, bytes));
    } finally {
      for (final (p, size) in used) {
        if (size > 0) _wipe(p, size);
        malloc.free(p);
      }
    }
  }

  static Uint8List _out(_P p, int size) => Uint8List.fromList(p.asTypedList(size));
  static void _need(bool ok, String what) {
    if (!ok) throw SodiumError(what);
  }

  Uint8List random(int size) => _using((room, _) {
        final p = room(size);
        _random(p, size);
        return _out(p, size);
      });

  bool same(Uint8List a, Uint8List b) => a.length == b.length && _using((_, copy) => _same(copy(a), copy(b), a.length) == 0);

  Uint8List pad(Uint8List bytes, int block) => _using((room, _) {
        final most = bytes.length + block;
        final p = room(most)..asTypedList(bytes.length).setAll(0, bytes);
        final size = room(sizeOf<Size>()).cast<Size>();
        _need(_pad(size, p, bytes.length, block, most) == 0, 'pad');
        return _out(p, size.value);
      });

  Uint8List unpad(Uint8List bytes, int block) => _using((room, copy) {
        final size = room(sizeOf<Size>()).cast<Size>();
        _need(_unpad(size, copy(bytes), bytes.length, block) == 0, 'unpad');
        return Uint8List.sublistView(bytes, 0, size.value);
      });

  /// Argon2id. Dheema hai (jaan boojh kar): hamesha alag isolate mein bulayein.
  Uint8List argon2id(Uint8List password, Uint8List salt, {required int rounds, required int memory}) {
    _need(salt.length == Sodium.salt, 'salt');
    return _using((room, copy) {
      final out = room(32);
      _need(_pwhash(out, 32, copy(password), password.length, copy(salt), rounds, memory, 2) == 0, 'pwhash');
      return _out(out, 32);
    });
  }

  Uint8List hash(int size, Uint8List message, [Uint8List? key]) => _using((room, copy) {
        final out = room(size);
        _need(_hash(out, size, copy(message), message.length, key == null ? nullptr : copy(key), key?.length ?? 0) == 0, 'hash');
        return _out(out, size);
      });

  Uint8List _easy(int Function(_P, _P, int, _P, _P) how, Uint8List data, Uint8List nonce, Uint8List key, int grow) {
    _need(nonce.length == Sodium.nonce && key.length == Sodium.key && data.length + grow >= 0, 'size');
    return _using((room, copy) {
      final size = data.length + grow;
      final out = room(size);
      _need(how(out, copy(data), data.length, copy(nonce), copy(key)) == 0, 'closed');
      return _out(out, size);
    });
  }

  Uint8List lock(Uint8List data, Uint8List nonce, Uint8List key) => _easy(_lock, data, nonce, key, mac);
  Uint8List unlock(Uint8List data, Uint8List nonce, Uint8List key) => _easy(_unlock, data, nonce, key, -mac);
  Uint8List box(Uint8List data, Uint8List nonce, Uint8List shared) => _easy(_box, data, nonce, shared, mac);
  Uint8List unbox(Uint8List data, Uint8List nonce, Uint8List shared) => _easy(_unbox, data, nonce, shared, -mac);

  ({Uint8List public, Uint8List secret}) pair() => _using((room, _) {
        final public = room(32), secret = room(32);
        _need(_pair(public, secret) == 0, 'pair');
        return (public: _out(public, 32), secret: _out(secret, 32));
      });

  Uint8List publicOf(Uint8List secret) {
    _need(secret.length == 32, 'size');
    return _using((room, copy) {
      final out = room(32);
      _need(_base(out, copy(secret)) == 0, 'public');
      return _out(out, 32);
    });
  }

  Uint8List shared(Uint8List theirs, Uint8List mine) {
    _need(theirs.length == 32 && mine.length == 32, 'size');
    return _using((room, copy) {
      final out = room(32);
      _need(_shared(out, copy(theirs), copy(mine)) == 0, 'shared');
      return _out(out, 32);
    });
  }
}
