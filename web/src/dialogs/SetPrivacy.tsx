// Settings > Privacy: doosre kya dekhte hain. Upar wala namoona har switch ke sath badalta hai.
import { useState } from 'react';
import { hideAddress } from '../lib/local';
import { toast } from '../lib/motion';
import { api, errorText } from '../lib/net';
import { set, useApp, useMe } from '../state/store';
import { resync } from '../state/sync';
import { Avatar, Tick } from '../ui/basics';
import { Group, Opt, Toggle } from '../ui/Set';

/** Dono taraf barabar: jo chhupata hai woh doosron ka bhi nahi dekhta. */
export function Privacy() {
  const me = useMe();
  const [busy, setBusy] = useState(false);
  const relay = useApp((s) => !!s.server.relay);
  const [hide, setHide] = useState(hideAddress.get);
  const save = async (change: { hidePresence?: boolean; noReceipts?: boolean; hideTyping?: boolean }) => {
    setBusy(true);
    try {
      await api('privacy', { hidePresence: me.hidePresence, noReceipts: me.noReceipts, hideTyping: me.hideTyping, ...change });
      await resync();
    } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  };
  const blocked = useApp((s) => s.server.blocked.length);
  return (
    <>
      <section className="set-hero k3 seen">
        <div><strong>What your friends see</strong><p>This changes as you switch things on and off.</p></div>
        <div className="peep" role="img" aria-label={`Your friends see ${[!me.hidePresence && 'when you are online', !me.noReceipts && 'that you read a message', !me.hideTyping && 'when you type'].filter(Boolean).join(', ') || 'none of these'}`}>
          <Avatar photo={me.photo} seed={me.username} />
          <span className="opt-words"><strong className="cut" dir="auto">{me.name}</strong><small className={me.hidePresence ? '' : 'good'}>{me.hidePresence ? 'nothing here' : 'online'}</small></span>
          {!me.hideTyping && <span className="peep-dots"><i /><i /><i /></span>}
          <Tick key={String(me.noReceipts)} status={me.noReceipts ? 'two' : 'read'} fresh />
        </div>
      </section>
      <Group id="privacy" title="What others can see" note="It works both ways: if you hide online and last seen or read receipts, you cannot see them for other people either.">
        <Toggle id="show-online" icon="eye" tone={220} on={!me.hidePresence} disabled={busy} onClick={() => void save({ hidePresence: !me.hidePresence })}>Online and last seen</Toggle>
        <Toggle id="show-receipts" icon="two" tone={155} on={!me.noReceipts} disabled={busy} onClick={() => void save({ noReceipts: !me.noReceipts })}>Read receipts</Toggle>
        <Toggle id="show-typing" icon="edit" tone={300} on={!me.hideTyping} disabled={busy} onClick={() => void save({ hideTyping: !me.hideTyping })}>When you are typing</Toggle>
      </Group>
      {relay && <Group title="Calls" note="A direct call shows your internet address to the person you talk to, which says roughly where you are. Turn this on and your side always goes through the relay instead. For calls on this device.">
        <Toggle id="hide-address" icon="shield" tone={262} on={hide} onClick={() => { hideAddress.set(!hide); setHide(!hide); }}>Hide my internet address in calls</Toggle>
      </Group>}
      <Group title="People">
        <Opt id="blocked" icon="block" tone={25} note={blocked ? `${blocked} ${blocked === 1 ? 'person' : 'people'}` : 'Nobody'} disabled={!blocked} onClick={() => set({ info: { view: 'blocked' } })}>Blocked people</Opt>
      </Group>
    </>
  );
}
