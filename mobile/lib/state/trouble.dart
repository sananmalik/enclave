// Aakhri ghalti jo app mein hui, sirf yaad mein. Khud kahin nahi jati: "Report a problem" mein likhne wala use dekh kar bhejta hai. (web: lib/trouble.ts)
import 'package:flutter/foundation.dart';

import '../net/failure.dart';

({String line, DateTime at})? _last;
const _keep = Duration(minutes: 30);
final _mine = RegExp(r'package:enclave/([\w./]+\.dart):(\d+):(\d+)');

/// Ghalti ki likhai mein kabhi kabhi woh cheez bhi hoti hai jis par ghalti hui (naam, message ka tukra). Woh sab nikaal do: jagah hi kaafi hai.
String plainError(Object e, [StackTrace? stack]) {
  final name = switch (e) { FormatException() => 'FormatException', FlutterError() => 'FlutterError', AssertionError() => 'AssertionError', _ => '${e.runtimeType}' };
  final raw = e is FormatException ? '' : '$e'.split('\n').first.replaceFirst(RegExp('^${RegExp.escape(name)}:? ?'), '').replaceFirst(RegExp(r'^Exception:? ?'), '');
  final words = raw
      .replaceAll(RegExp(r'''(["'`“‘]).*(["'`”’])'''), '…').replaceAll(RegExp(r'\b(https?|blob|data|file):\S+'), '…').replaceAll(RegExp(r'/data/\S+'), '…').replaceAll(RegExp(r'\S+@\S+'), '…')
      .replaceAll(RegExp(r'[^\x20-\x7e…]+'), '…').replaceAll(RegExp(r'\b(?=\S*\d)[\w-]{16,}'), '…').replaceAll(RegExp(r'…(\s*…)+'), '…').trim();
  final at = _mine.firstMatch('${stack ?? ''}');
  return '$name${words.isEmpty ? '' : ': ${words.length > 160 ? words.substring(0, 160) : words}'}${at == null ? '' : ' (${at[1]}:${at[2]}:${at[3]})'}';
}
void noteError(Object e, [StackTrace? stack]) { if (e is Failure) return; _last = (line: plainError(e, stack), at: DateTime.now()); } // internet nahi, ghalat password: yeh kharabi nahi
String lastError() { final l = _last; return l != null && DateTime.now().difference(l.at) < _keep ? l.line : ''; }

void watchErrors() {
  final show = FlutterError.onError, other = PlatformDispatcher.instance.onError;
  FlutterError.onError = (d) { if (!d.silent) noteError(d.exception, d.stack); show?.call(d); };
  PlatformDispatcher.instance.onError = (e, s) { noteError(e, s); return other?.call(e, s) ?? false; };
}
