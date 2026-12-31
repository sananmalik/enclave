// Settings > Notifications: kya chal raha hai, aur jo na chale us ka ilaaj wahin. Neeche asli test. (web: dialogs/Notifications.tsx)
import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/buzz.dart';
import '../look/face.dart';
import '../look/ico.dart';
import '../look/logo.dart';
import '../look/page.dart' show Press;
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../main.dart';
import 'account.dart';

class Bell extends StatefulWidget {
  const Bell({super.key});
  @override
  State<Bell> createState() => _BellState();
}

const _news = {
  'reports': ('flag', 25, 'Reports about people'), 'bugs': ('info', 220, 'Bug reports'), 'crashes': ('bolt', 80, 'App crashes'), 'security': ('shield', 155, 'Security alerts'), 'server': ('laptop', 262, 'Server problems'),
};

class _BellState extends State<Bell> with Work {
  late final _s = Home.of(context), _n = _s.notices;
  @override
  void initState() { super.initState(); WidgetsBinding.instance.addPostFrameCallback((_) async { await _n.look(); await _n.keepUp(); }); }

  Future<void> _test() => work(() async {
    final sent = await _n.test();
    if (mounted) say(context, sent ? 'Test sent. It should appear within a few seconds.' : 'This phone is not connected for notifications yet. Wait a moment and try again.');
  });

  @override
  Widget build(BuildContext context) => SetPage(title: 'Notifications', children: [ListenableBuilder(listenable: Listenable.merge([_s, _n]), builder: (context, _) {
    final p = Palette.of(context), h = _n.health, allowed = h?.allowed ?? false, on = _n.on, team = _s.role == null ? null : _s.teamNews;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Top(tint: 3, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('Who wrote, never what', style: type(context, 19, weight: FontWeight.w700, height: 1.25)), const SizedBox(height: 2),
        Text('A notification shows a name, not the message. Google only carries an empty signal to your phone.', style: type(context, 16, height: 1.35, colour: p.ink.withValues(alpha: .84))), const SizedBox(height: 12),
        ExcludeSemantics(child: AnimatedOpacity(opacity: allowed ? 1 : .5, duration: const Duration(milliseconds: 250), child: Container(
          padding: const EdgeInsets.fromLTRB(12, 10, 16, 10), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(22)),
          child: Row(children: [
            const Logo(size: 40, lively: false), const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(_s.contacts.firstOrNull?.name ?? 'A friend', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 16.5, weight: FontWeight.w600, height: 1.25)),
              Text('New message', style: type(context, 14.5, height: 1.3, colour: p.soft)),
            ])),
            if (_s.contacts.firstOrNull case final f?) Face.person(_s, f.username, size: 34),
          ]),
        ))),
      ])),
      Group(title: 'On this phone', children: [
        Spot('allowed', child: Opt('bell', allowed ? 155 : 25, 'Notifications', arrow: true, note: h == null ? ' ' : allowed ? 'Allowed. Tap to change the sound' : 'Turned off. Tap to turn them on', how: h == null ? Say.plain : allowed ? Say.good : Say.todo, onTap: () => allowed ? _n.settings('allowed') : _n.ask())),
        if (allowed) Opt('one', on == true ? 155 : 80, 'When Enclave is closed', note: !h!.google ? 'This phone has no Google Play services, so Enclave can only tell you while it is open' : on == true ? 'You will still be notified' : 'Connecting to your server', how: on == true ? Say.good : Say.plain, big: !h.google),
        if (allowed) Spot('calls', child: Opt('call', h!.calls ? 155 : 80, 'Calls on a locked phone', arrow: !h.calls, note: h.calls ? 'The call opens by itself' : 'Only a small notification. Tap to let calls open by themselves', how: h.calls ? Say.good : Say.todo, big: !h.calls, onTap: h.calls ? null : () => _n.settings('calls'))),
        if (h != null && !h.free) Opt('bolt', 25, 'Battery', arrow: true, note: 'Your phone stops Enclave in the background. Tap, then allow background use', how: Say.todo, big: true, onTap: () => _n.settings('app')),
      ]),
      const SizedBox(height: 14),
      Spot('test', child: Pill(busy ? 'Sending' : 'Send a test notification', main: true, wide: true, high: 50, onTap: busy || !allowed ? null : _test)),
      Padding(padding: const EdgeInsets.fromLTRB(8, 9, 8, 0), child: Text('The test comes from your server, the same way a real message does. Mute a single chat by holding it in the list.', style: type(context, 15, height: 1.4, colour: p.soft))),
      if (team != null) Group(title: 'Tell me about', hint: 'Only the team sees this. The notification says what kind of news it is, never a name.', children: [
        for (final k in team.kinds) if (_news[k] case (final icon, final tone, final name)) Turn(icon, tone, name, on: !team.off.contains(k), able: !busy, onTap: () => work(() => _s.chooseNews(k, team.off.contains(k)))),
      ]),
    ]);
  })]);
}

/// Home par, sirf jab notifications band hon. "Not now" do hafte khamosh rakhta hai.
class AskNotices extends StatelessWidget {
  const AskNotices({super.key});
  @override
  Widget build(BuildContext context) {
    final p = Palette.of(context), n = Home.of(context).notices;
    return ListenableBuilder(listenable: n, builder: (context, _) => AnimatedSize(
      duration: Duration(milliseconds: calm(context) ? 0 : 260), curve: Curves.easeOutCubic, alignment: Alignment.topCenter,
      child: !n.shouldAsk ? const SizedBox(width: double.infinity) : Padding(padding: const EdgeInsets.fromLTRB(8, 12, 8, 0), child: Container(
        padding: const EdgeInsets.fromLTRB(14, 9, 6, 9), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(26)),
        child: Row(children: [
          const Toned('bell', 80, size: 40), const SizedBox(width: 12),
          Expanded(child: Text('Know when a friend writes or calls', style: type(context, 16.5, weight: FontWeight.w600, height: 1.25))), const SizedBox(width: 8),
          Pill('Turn on', main: true, high: 40, onTap: () async { Buzz.selectionClick(); if (await n.ask() && context.mounted) say(context, 'Notifications are on'); }),
          Tooltip(message: 'Not now', excludeFromSemantics: true, child: Press(label: 'Not now', by: .86, onTap: () { Buzz.selectionClick(); n.notNow(); }, child: SizedBox(width: 42, height: 44, child: Center(child: Ico('close', size: 18, colour: p.soft))))),
        ]),
      )),
    ));
  }
}
