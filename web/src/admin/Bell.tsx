// Upar ki ghanti: jo naya aaya aur main ne abhi nahi dekha. "Seen" sirf mere liye hai, kaam phir bhi "Needs you" mein rehta hai jab tak ho na jaye.
import { useState } from 'react';
import type { NewsKind } from '../types';
import { shortAgo, timeText } from './facts';
import { bellOf } from './numbers';
import { api } from './server';
import { nameOf } from './store';
import { Button, Icon, Menu, useDesk } from './ui';

const KINDS: Record<NewsKind, string> = { reports: 'Reports about people', bugs: 'Bug reports', crashes: 'App crashes', security: 'Security alerts', server: 'Server problems' };

export function Bell() {
  const { data, me, run } = useDesk();
  const fresh = data.bell.filter((i) => !i.seen);
  const seen = (keys: string[]) => void run(async () => { await api('news-seen', { keys }); });
  return (
    <Menu id="bell" icon="bell" bare label={fresh.length ? `Notifications, ${fresh.length} new` : 'Notifications'} badge={fresh.length > 0 && <i className="new" />}>
      <header><h2>Notifications</h2>{fresh.length > 0 && <Button id="bell-seen" kind="link" onClick={() => seen(fresh.map((i) => i.key))}>Mark all as seen</Button>}</header>
      {data.bell.length ? <ul id="bell-list">{data.bell.map((item) => {
        const x = bellOf(item, me, nameOf);
        return <li key={item.key} className={item.seen ? 'seen' : undefined}><a href={x.href} onClick={() => { if (!item.seen) seen([item.key]); }}>
          <i className={`dot ${item.seen ? '' : x.tone}`} /><span className="who"><strong dir="auto">{x.title}</strong><small dir="auto">{x.note}</small></span>
          <time dateTime={new Date(item.at).toISOString()} title={timeText(item.at)}>{shortAgo(item.at)}</time><Icon name="right" />{!item.seen && <span className="sr">New</span>}</a></li>;
      })}</ul> : <div className="calm"><Icon name="check" /><strong>Nothing new</strong><p className="soft">{data.role === 'moderator' ? 'New reports appear here.' : 'New reports, bugs, crashes, security alerts and server problems appear here.'}</p></div>}
      <Phone />
    </Menu>
  );
}

/** Chat app mein kaunsi khabar aaye. Yahan ki fehrist is se nahi badalti. */
function Phone() {
  const { data, run } = useDesk();
  const [open, setOpen] = useState(false);
  const off = new Set(data.bellOff);
  const on = data.bellKinds.length - data.bellKinds.filter((k) => off.has(k)).length;
  return (
    <footer>
      <button type="button" id="bell-phone" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="phone" /><span>On your phone</span><small>{on === data.bellKinds.length ? 'Everything' : on ? `${on} of ${data.bellKinds.length}` : 'Nothing'}</small><Icon name="right" /></button>
      {open && <><div className="menu-checks">{data.bellKinds.map((kind) => <label key={kind}><input type="checkbox" name={kind} checked={!off.has(kind)} onChange={(e) => { const { checked } = e.target; void run(async () => { await api('news-choice', { kind, on: checked }); }); }} />{KINDS[kind]}</label>)}</div>
        <p className="soft">These come as a notification from the Enclave app, on every device where you turned notifications on. It never shows a name.</p></>}
    </footer>
  );
}
