// Settings > About: yahan kaunsa version chal raha hai, server naya hai ya nahi, aur zaroori links. (web: dialogs/About.tsx)
import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/ico.dart';
import '../look/logo.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import '../native/phone.dart';
import '../net/failure.dart';
import '../state/fresh.dart';
import 'account.dart';
import 'fresh.dart';
import 'report.dart';

class About extends StatefulWidget {
  const About({super.key});
  @override
  State<About> createState() => _AboutState();
}

class _AboutState extends State<About> {
  Map<String, dynamic>? _about;
  var _error = '';
  @override
  void initState() { super.initState(); WidgetsBinding.instance.addPostFrameCallback((_) { _load(); if (mounted) Home.of(context).update.check(now: true); }); }
  Future<void> _load() async {
    if (!mounted) return;
    setState(() => _error = '');
    try { final a = await Home.of(context).server.get('about'); if (mounted) setState(() => _about = a); }
    catch (e) { if (mounted) setState(() => _error = e is Failure && e.code == 'not_found' ? 'This server does not show its version yet.' : errorText(e)); }
  }
  void _go(String link) => Phone.open(link).catchError((_) { if (mounted) say(context, 'This link could not be opened.'); });

  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), a = _about, repo = '${a?['repo'] ?? ''}', newest = (a?['releases'] as List?)?.firstOrNull;
    final fresh = a?['update'] == true && newest is Map, out = Ico('out', size: 19, colour: p.soft);
    return SetPage(title: 'About', children: [
      const SizedBox(height: 26),
      const Center(child: Logo(size: 104)), const SizedBox(height: 14),
      Center(child: Text('Enclave', style: type(context, 30, weight: FontWeight.w800, height: 1.15))),
      Center(child: Spot('version', round: 14, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 3), child: Text('Version $appVersion for Android', style: type(context, 17, colour: p.soft))))),
      const NewVersion(always: true),
      const SizedBox(height: 16),
      Padding(padding: const EdgeInsets.symmetric(horizontal: 34), child: Text('Private chat for your group. Only the people in a chat can read it.', textAlign: TextAlign.center, style: type(context, 17, height: 1.4))),
      AnimatedSize(duration: Duration(milliseconds: calm(context) ? 0 : 240), curve: Curves.easeOutCubic, alignment: Alignment.topCenter, child: a == null && _error.isEmpty ? const SizedBox(width: double.infinity) : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const SizedBox(height: 8),
        if (_error.isNotEmpty) Column(children: [Text(_error, textAlign: TextAlign.center, style: type(context, 15.5, colour: p.soft)), Press(label: 'Try again', onTap: _load, child: Padding(padding: const EdgeInsets.all(8), child: Text('Try again', style: type(context, 16, weight: FontWeight.w700))))]),
        if (a != null) Group(title: 'Your server', children: [
          Opt(fresh ? 'bolt' : 'one', fresh ? 80 : 155, fresh ? 'Version ${newest['version']} is available' : 'Version ${a['version']}', how: a['update'] == false ? Say.good : Say.plain,
              note: fresh ? 'The person who runs this server can install it. It has ${a['version']} now.' : a['update'] == false ? 'Up to date' : a['checking'] == true ? 'Could not check for a newer version' : 'Update checks are off on this server'),
        ]),
        if (repo.startsWith('https://')) Group(title: 'Links', children: [
          Opt('shield', 155, 'How it protects you', end: out, onTap: () => _go('$repo/blob/main/docs/security.md')),
          Opt('book', 300, 'Source code', end: out, onTap: () => _go(repo)),
        ]),
      ])),
      Group(title: 'More', children: [
        Opt('flag', 25, 'Report a problem', onTap: () => openPage(context, const Report())),
        Spot('licences', child: Opt('file', 255, 'Licences', note: 'The fonts and open source parts inside this app', onTap: () => showLicensePage(context: context, applicationName: 'Enclave', applicationVersion: appVersion, applicationIcon: const Padding(padding: EdgeInsets.all(12), child: Logo(size: 72))))),
      ]),
    ]);
  }
}
