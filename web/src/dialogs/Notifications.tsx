import { useEffect, useState } from 'react';
import { native } from '../lib/local';
import { toast } from '../lib/motion';
import { api, errorText } from '../lib/net';
import { newsText } from '../lib/news';
import { chooseNews } from '../state/team';
import { health, keepPush, markTest, pushReady, useNew, type Health } from '../state/notify';
import { set, useApp } from '../state/store';
import { Button, Doing, IconButton, Toned, type IconName } from '../ui/basics';
import { Fact, Group, Toggle } from '../ui/Set';
import type { NewsKind } from '../types';

/** Phone ki settings se wapas aate hi taaza haal. often: safha khula ho to har 3 second. Home par sirf app mein wapas aane par: Android se poochne mein har dafa screen lamha bhar rukti hai. */
export function useHealth(often = false) {
  const [now, setNow] = useState(health);
  useEffect(() => {
    const look = () => {
      if (document.hidden) return;
      const next = health();
      setNow((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    const timer = often ? setInterval(look, 3000) : 0;
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [often]);
  return [now, () => setNow(health())] as const;
}

function Check({ ok, title, children, fix, label = 'Turn on' }: { ok: boolean | null; title: string; children: string; fix?: () => void; label?: string }) {
  return (
    <li className={`check${ok ? ' ok' : ok === false ? ' bad' : ''}`}>
      <Toned icon={ok ? 'one' : 'bell'} tone={ok ? 155 : ok === false ? 25 : 80} />
      <span className="row-main"><strong>{title}</strong><span>{children}</span></span>
      {!ok && fix && <Button className="set-main" onClick={fix}>{label}</Button>}
    </li>
  );
}

const allow = async () => {
  await Notification.requestPermission();
  await keepPush();
};

/** Notification na aane ki har wajah aik jagah, sath us ka button. Aakhir mein asli test. */
export function Notifications() {
  const [now, look] = useHealth(true);
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!native) void pushReady().then(setReady); }, [now.allowed]);
  const turnOn = async () => {
    await allow();
    setReady(await pushReady());
    look();
  };
  const test = async () => {
    setBusy(true);
    try {
      const ask = async () => { await markTest(); return api<{ sent: number; refused?: number }>('test-notification', {}); };
      let res = await ask();
      if (!res.sent && !native) { await keepPush(); setReady(await pushReady()); res = await ask(); } // pata purana tha: naya le kar dobara
      toast(res.sent ? 'Test sent. It should appear within a few seconds.'
        : res.refused ? `Your browser's notification service refused the test (${res.refused}). Please tell the admin.`
          : 'This device is not connected for notifications yet. Wait a moment and try again.');
    } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <div id="notifications" className="checks">
      <div className="set-group"><ul>
        {native ? <>
          <Check ok={now.allowed} title="Notifications" fix={() => native!.fix?.('allowed')}>{now.allowed ? 'Allowed on this phone' : 'Blocked on this phone'}</Check>
          <Check ok={now.battery} title="Battery" fix={() => native!.fix?.('battery')} label="Allow">{now.battery ? 'Enclave may run in the background' : 'Battery saving stops Enclave in the background, so messages arrive late or not at all'}</Check>
          {now.autostart && <Check ok={null} title="Autostart" fix={() => native!.fix?.('autostart')} label="Open">{'This phone brand closes apps on its own. Turn on Autostart for Enclave, then lock Enclave in your recent apps'}</Check>}
          <Check ok={now.connected} title="Connection">{now.connected ? 'Connected to your server' : 'Connecting to your server…'}</Check>
        </> : <>
          <Check ok={now.allowed} title="Notifications" fix={now.blocked || !now.possible ? undefined : () => void turnOn()}>
            {now.allowed ? 'Allowed in this browser' : now.blocked ? 'Blocked. Allow notifications for this site in your browser settings' : now.possible ? 'Not turned on yet' : 'On iPhone or iPad, add Enclave to your Home Screen first, then open it from there'}</Check>
          {now.allowed && <Check ok={ready} title="When Enclave is closed">{ready ? 'You will still be notified' : ready === null ? 'Checking…' : 'This browser can only notify you while Enclave is open'}</Check>}
        </>}
      </ul></div>
      <Button id="test-notification" className="set-main" disabled={busy || !now.allowed} onClick={() => void test()}>{busy ? <Doing>Sending</Doing> : 'Send a test notification'}</Button>
      <p className="hint">The test comes from your server, the same way a real message does.</p>
      <ForTeam />
    </div>
  );
}

const NEWS: Record<NewsKind, [IconName, number, string]> = {
  reports: ['flag', 25, 'Reports about people'], bugs: ['info', 220, 'Bug reports'], crashes: ['bolt', 80, 'App crashes'], security: ['shield', 155, 'Security alerts'], server: ['laptop', 262, 'Server problems'],
};
/** Sirf owner, admin aur moderator ko: kya aaya hai, aur kaunsi khabar chahiye. Kis ke baare mein hai, yeh yahan nahi likha: phone koi aur bhi dekh sakta hai. */
function ForTeam() {
  const team = useApp((s) => (s.me?.role ? s.server.team : undefined));
  const [busy, setBusy] = useState(false);
  if (!team?.kinds) return null;
  const choose = async (kind: NewsKind, on: boolean) => {
    setBusy(true);
    try { await chooseNews(kind, on); } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <>
      {team.news.length > 0 && <Group id="team-news" title="New for the team" note="Open the admin page on a computer to see and answer them.">
        {team.news.map((g) => <Fact key={g.kind} icon={NEWS[g.kind][0]} tone={NEWS[g.kind][1]}>{newsText(g)}</Fact>)}</Group>}
      <Group id="team-choices" title="Tell me about" note="Only the team sees this. The notification says what kind of news it is, never a name.">
        {team.kinds.map((kind) => <Toggle key={kind} id={`news-${kind}`} icon={NEWS[kind][0]} tone={NEWS[kind][1]} on={!team.off.includes(kind)} disabled={busy} onClick={() => void choose(kind, team.off.includes(kind))}>{NEWS[kind][2]}</Toggle>)}</Group>
    </>
  );
}

const HIDDEN = 'baithak.notify-later';
/** Home par yaad dihani, sirf jab kuch waqai band ho. "Not now" do hafte khamosh rakhta hai. */
export function NotifyStrip({ open }: { open: () => void }) {
  const [now, look] = useHealth();
  const [later, setLater] = useState(() => Number(localStorage.getItem(HIDDEN)) > Date.now());
  if (later || !needsHelp(now)) return null;
  /** Browser mein yahin se ho jata hai. Phone par wajah kai ho sakti hain, is liye poora safha. */
  const fix = async () => {
    if (native) return open();
    await allow();
    look();
    const { allowed, blocked } = health();
    if (allowed) toast('Notifications are on'); else if (blocked) toast('Blocked. You can allow them in your browser settings.');
  };
  return (
    <div id="notify-strip" className="notify-strip">
      <Toned icon="bell" tone={85} /><span>{now.allowed ? 'Messages may arrive late' : 'Notifications are off'}</span>
      <Button className="primary small-act" onClick={() => void fix()}>{native ? 'Fix' : 'Turn on'}</Button>
      <IconButton icon="close" label="Not now" title="Not now" onClick={() => { localStorage.setItem(HIDDEN, String(Date.now() + 14 * 86_400_000)); setLater(true); }} />
    </div>
  );
}
/** Naya version utar chuka hai: jab chaho aik dabao. Na dabao to app peeche jate hi khud badal jati hai. */
const HEARD = 'baithak.heard';
/** Server chalane wale ka paigham, home par. Dabaya to is device par yeh wala dobara nahi aata, naya aata hai. */
export function AnnouncementStrip() {
  const now = useApp((s) => s.server.announcement);
  const [heard, setHeard] = useState(() => localStorage.getItem(HEARD));
  const [, tick] = useState(0);
  const until = now?.until ?? null;
  useEffect(() => {
    const left = until === null ? 0 : until - Date.now();
    if (left <= 0) return;
    const t = setTimeout(() => tick((n) => n + 1), Math.min(left, 2 ** 31 - 1) + 50);
    return () => clearTimeout(t);
  }, [until]);
  if (!now || now.id === heard || (until !== null && until <= Date.now())) return null;
  return (
    <div id="announcement" className="notify-strip announcement" role="status">
      <Toned icon="horn" tone={262} /><span dir="auto">{now.text}</span>
      <IconButton icon="close" label="Hide this announcement" title="Hide" onClick={() => { localStorage.setItem(HEARD, now.id); setHeard(now.id); }} />
    </div>
  );
}
const EMAIL_LATER = 'baithak.email-later';
/** Jin ka account email se pehle ka hai: aik chhoti yaad dihani, mahine mein aik dafa. */
export function EmailStrip() {
  const missing = useApp((s) => s.me?.email === null);
  const [later, setLater] = useState(() => Number(localStorage.getItem(EMAIL_LATER)) > Date.now());
  if (!missing || later) return null;
  return (
    <div id="email-strip" className="notify-strip">
      <Toned icon="letter" tone={262} /><span>Add your email, in case you forget your password</span>
      <Button className="primary small-act" onClick={() => set({ email: true })}>Add</Button>
      <IconButton icon="close" label="Not now" title="Not now" onClick={() => { localStorage.setItem(EMAIL_LATER, String(Date.now() + 30 * 86_400_000)); setLater(true); }} />
    </div>
  );
}
export const NewStrip = () => (
  <div id="new-strip" className="notify-strip" role="status">
    <Toned icon="save" tone={262} /><span>New version ready</span>
    <Button className="primary small-act" onClick={() => void useNew()}>Update</Button>
  </div>
);
export const needsHelp = (h: Health) => (native ? !!native.health && (!h.allowed || !h.battery) : h.possible && !h.allowed && !h.blocked);
