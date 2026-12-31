// Tijori: login ki chabi aur doston ki jani pehchani chabiyan. Android par yeh Keystore ke taale mein rehti hain, jise phone ke bahar koi nahi nikal sakta.
import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

abstract class Vault {
  Future<String?> read(String key);
  Future<void> write(String key, String? value);
  Future<void> clear();

  Future<Map<String, dynamic>> map(String key) async {
    try {
      final v = jsonDecode(await read(key) ?? '{}');
      return v is Map<String, dynamic> ? v : {};
    } catch (_) {
      return {};
    }
  }
}

class PhoneVault extends Vault {
  static const _store = FlutterSecureStorage();
  @override
  Future<String?> read(String key) => _store.read(key: key);
  @override
  Future<void> write(String key, String? value) => value == null ? _store.delete(key: key) : _store.write(key: key, value: value);
  @override
  Future<void> clear() => _store.deleteAll();
}

class MemoryVault extends Vault {
  final data = <String, String>{};
  @override
  Future<String?> read(String key) async => data[key];
  @override
  Future<void> write(String key, String? value) async { if (value == null) { data.remove(key); } else { data[key] = value; } }
  @override
  Future<void> clear() async => data.clear();
}
