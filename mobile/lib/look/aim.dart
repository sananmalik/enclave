// Settings ki talash se seedha us qatar tak: safha khulte hi wahan pohancho aur lamha bhar roshan karo.
import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'theme.dart';

class Spot extends StatefulWidget {
  const Spot(this.id, {super.key, required this.child, this.round = 19});
  final String id;
  final Widget child;
  final double round;
  static String? aim;
  @override
  State<Spot> createState() => _SpotState();
}

class _SpotState extends State<Spot> {
  var _lit = false;
  Timer? _off;
  @override
  void initState() {
    super.initState();
    if (Spot.aim != widget.id) return;
    Spot.aim = null;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      Scrollable.ensureVisible(context, alignment: .4, duration: Duration(milliseconds: calm(context) ? 0 : 420), curve: Curves.easeOutCubic);
      setState(() => _lit = true);
      _off = Timer(const Duration(milliseconds: 1500), () { if (mounted) setState(() => _lit = false); });
    });
  }
  @override
  void dispose() { _off?.cancel(); super.dispose(); }
  @override
  Widget build(BuildContext context) => AnimatedContainer(duration: const Duration(milliseconds: 420), decoration: BoxDecoration(color: Palette.of(context).lamp.withValues(alpha: _lit ? .34 : 0), borderRadius: BorderRadius.circular(widget.round)), child: widget.child);
}
