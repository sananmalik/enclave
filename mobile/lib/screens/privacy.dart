// Settings > Privacy: doosre kya dekhte hain. Upar wala namoona har switch ke sath badalta hai. (web: dialogs/SetPrivacy.tsx)
import 'package:material_ui/material_ui.dart';

import '../look/aim.dart';
import '../look/face.dart';
import '../look/parts.dart';
import '../look/rows.dart';
import '../look/theme.dart';
import '../look/tick.dart';
import '../main.dart';
import 'account.dart';

class Privacy extends StatefulWidget {
  const Privacy({super.key});
  @override
  State<Privacy> createState() => _PrivacyState();
}

class _PrivacyState extends State<Privacy> with Work {
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context);
    return SetPage(title: 'Privacy', children: [ListenableBuilder(listenable: Listenable.merge([s, s.calls]), builder: (context, _) {
      final p = Palette.of(context), h = s.privacy, n = s.blocked.length;
      final seen = [if (!h.hidePresence) 'when you are online', if (!h.noReceipts) 'that you read a message', if (!h.hideTyping) 'when you type'];
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Top(tint: 3, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('What your friends see', style: type(context, 19, weight: FontWeight.w700, height: 1.25)), const SizedBox(height: 2),
          Text('This changes as you switch things on and off.', style: type(context, 16, height: 1.35, colour: p.ink.withValues(alpha: .84))), const SizedBox(height: 12),
          Semantics(label: 'Your friends see ${seen.isEmpty ? 'none of these' : seen.join(', ')}', excludeSemantics: true, child: Container(
            padding: const EdgeInsets.fromLTRB(11, 10, 16, 9), decoration: BoxDecoration(color: p.box, borderRadius: BorderRadius.circular(22)),
            child: Row(children: [
              Face.person(s, s.username, size: 46), const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w600, height: 1.25)),
                Text(h.hidePresence ? 'nothing here' : 'online', style: type(context, 14.5, height: 1.3, weight: h.hidePresence ? FontWeight.w500 : FontWeight.w600, colour: h.hidePresence ? p.soft : goodInk(p))),
              ])),
              if (!h.hideTyping) Pop(child: Dots(colour: p.soft)),
              const SizedBox(width: 12), Pop(key: ValueKey(h.noReceipts), child: Tick(h.noReceipts ? 2 : 3, ink: p.soft)),
            ]),
          )),
        ])),
        Group(title: 'What others can see', hint: 'It works both ways: if you hide online and last seen or read receipts, you cannot see them for other people either.', children: [
          Spot('online', child: Turn('eye', 220, 'Online and last seen', on: !h.hidePresence, onTap: () => work(() => s.setPrivacy(hidePresence: !h.hidePresence)))),
          Spot('receipts', child: Turn('two', 155, 'Read receipts', on: !h.noReceipts, onTap: () => work(() => s.setPrivacy(noReceipts: !h.noReceipts)))),
          Spot('typing', child: Turn('edit', 300, 'When you are typing', on: !h.hideTyping, onTap: () => work(() => s.setPrivacy(hideTyping: !h.hideTyping)))),
        ]),
        if (s.hasRelay) Group(title: 'Calls', hint: 'A direct call shows your internet address to the person you talk to, which says roughly where you are. Turn this on and your side always goes through the relay instead. For calls on this phone.', children: [
          Spot('address', child: Turn('shield', 262, 'Hide my internet address in calls', on: s.calls.hideAddress, onTap: () => work(() => s.calls.setHide(!s.calls.hideAddress)))),
        ]),
        Group(title: 'People', children: [Spot('blocked', child: Opacity(opacity: n == 0 ? .45 : 1, child: Opt('block', 25, 'Blocked people', arrow: true, note: n == 0 ? 'Nobody' : '$n ${n == 1 ? 'person' : 'people'}', onTap: n == 0 ? null : () => openPage(context, const Blocked()))))]),
      ]);
    })]);
  }
}

class Blocked extends StatefulWidget {
  const Blocked({super.key});
  @override
  State<Blocked> createState() => _BlockedState();
}

class _BlockedState extends State<Blocked> with Work {
  @override
  Widget build(BuildContext context) {
    final s = Home.of(context);
    return SetPage(title: 'Blocked people', children: [ListenableBuilder(listenable: s, builder: (context, _) {
      final p = Palette.of(context), all = s.blocked;
      return Group(first: true, title: all.isEmpty ? 'You have not blocked anyone.' : null, hint: all.isEmpty ? null : 'After you unblock someone, you need to add each other again to chat.', children: [
        for (final b in all) Padding(padding: const EdgeInsets.fromLTRB(11, 8, 9, 8), child: Row(children: [
          Face(seed: b.username, size: 42, asleep: true), const SizedBox(width: 13),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(b.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 17, weight: FontWeight.w600, height: 1.25)), Text('@${b.username}', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(context, 14.5, colour: p.soft)),
          ])),
          Pill('Unblock', high: 36, onTap: busy ? null : () => work(() async { await s.relate('unlink', b.username); if (context.mounted) say(context, '${b.name} is unblocked'); })),
        ])),
      ]);
    })]);
  }
}
