// Dabane par halki si harkat. Aik hi jagah se, taake Settings ka aik switch sab band kar sake.
import 'package:flutter/services.dart';

abstract final class Buzz {
  static var on = true;
  static Future<void> selectionClick() async { if (on) await HapticFeedback.selectionClick(); }
  static Future<void> lightImpact() async { if (on) await HapticFeedback.lightImpact(); }
  static Future<void> mediumImpact() async { if (on) await HapticFeedback.mediumImpact(); }
  static Future<void> heavyImpact() async { if (on) await HapticFeedback.heavyImpact(); }
}
