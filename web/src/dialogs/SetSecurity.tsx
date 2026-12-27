// Settings > Security: kya mehfooz hai, kya baqi hai, aur account kahan kahan khula hai.
import { useEffect, useState } from 'react';
import { deviceName } from '../lib/format';
import { buzz } from '../lib/haptic';
import { LOCK_AFTERS, lockAfter } from '../lib/local';
import { born } from '../lib/look';
import { calm, toast } from '../lib/motion';
import { api, errorText } from '../lib/net';
import { ipText, placeText, strangers, whatOf, type Watched } from '../lib/watch';
import type { Device } from '../types';
import { lockNow, removeFinger, setFinger } from '../state/actions';
import { allMine, endDevice, loadDevices, useDevices } from '../state/settings';
import { ask, set, useApp, useMe } from '../state/store';
import { whenText } from '../screens/Message';
import { Avatar, Button, Icon, type IconName } from '../ui/basics';
import { LinesGhost } from '../ui/Ghost';
import { Choice, Fact, Group, Opt, Toggle } from '../ui/Set';
import { finger, fingerIcon, useCanFinger } from './Lock';

const Hello = finger.name[0]!.toUpperCase() + finger.name.slice(1);
const AFTERS: Record<(typeof LOCK_AFTERS)[number], string> = { 0: 'At once', 60_000: '1 min', 300_000: '5 min', 900_000: '15 min' };
export const aimAt = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });

async function flipFinger(on: boolean) {
  if (on) return removeFinger();
  if (await setFinger()) buzz('ok'); else toast('That did not work. Check that it is set up on this device, then try again.');
}

interface Guard { id: string; icon: IconName; title: string; note: string; ok: boolean; at: string; tip: string; button: string; run(): void }
/** Hifazat ke char qadam. Jo cheez is device ya server par ho hi nahi sakti, woh ginti mein nahi. null: devices ki fehrist abhi aa rahi hai. */
export function useSafety(after = lockAfter.get()): Guard[] | null {
  const { email } = useMe();
  const lockOn = useApp((s) => s.lockOn);
  const fingerOn = useApp((s) => s.fingerOn);
  const can = useCanFinger();
  const { list, error, mine } = useDevices();
  if (!list && !error) return null;
  const news = strangers(list, mine).length;
  const all: (Guard | false)[] = [
    { id: 'devices', icon: 'laptop', title: 'Devices', ok: !!list && !news, at: 'devices', note: !list ? 'Could not check' : news ? `${news} to check` : list.length === 1 ? 'Only this one' : `${list.length}, all yours`,
      tip: news === 1 ? 'Your account is open on a device you have not checked yet.' : 'Your account is open on devices you have not checked yet.', button: 'Check devices', run: () => aimAt('devices') },
    { id: 'lock', icon: 'lock', title: 'App lock', ok: lockOn, at: 'app-lock', note: !lockOn ? 'Off' : after ? `On, after ${AFTERS[after as 60_000]}` : 'On, at once',
      tip: 'Ask for a PIN, so that nobody else can open Enclave on this device.', button: 'Turn on app lock', run: () => set({ pin: 'on' }) },
    (can || fingerOn) && { id: 'finger', icon: fingerIcon, title: Hello, ok: fingerOn, at: 'app-lock', note: fingerOn ? 'On' : 'Off',
      tip: `Open Enclave faster with ${finger.name}. Your PIN keeps working too.`, button: lockOn ? 'Turn it on' : 'Turn on app lock', run: () => (lockOn ? void flipFinger(false) : set({ pin: 'on' })) },
    email !== undefined && { id: 'email', icon: 'letter', title: 'Email', ok: !!email, at: 'email-open', note: email ? 'Added' : 'Not added',
      tip: 'Add your email, and a forgotten password does not lock you out.', button: 'Add email', run: () => set({ email: true }) },
  ];
  return all.filter((g) => !!g);
}
const FIRST = ['email', 'devices', 'lock', 'finger']; // jo na ho to sab se zyada nuqsan

function Status({ guards }: { guards: Guard[] }) {
  const me = useMe();
  const done = guards.filter((g) => g.ok).length;
  const next = FIRST.map((id) => guards.find((g) => g.id === id && !g.ok)).find(Boolean);
  const near = done >= guards.length - 1;
  return (
    <>
      <section id="guard-status" className={`set-hero ${near ? 'k2' : 'k1'}`}>
        <Avatar seed={me.username} look={{ ...(me.look ?? born(me.username)), colour: near ? 2 : 1 }} mood={null} className={near ? 'glad' : ''} />
        <div><strong>{!next ? 'Everything here is on' : near ? 'Almost fully protected' : 'A few steps to go'}</strong><p>{next ? next.tip : 'Your account and this device are well protected.'}</p>
          <span className="meter" role="img" aria-label={`${done} of ${guards.length} done`}>{guards.map((g, i) => <i key={g.id} className={i < done ? 'on' : ''} />)}</span></div>
        {next && <Button id="safety-next" className="set-main" onClick={next.run}>{next.button}</Button>}
      </section>
      <div className="guards">
        {guards.map((g) => <Button key={g.id} data-guard={g.id} className={`guard${g.ok ? ' ok' : ''}`} onClick={() => (g.ok ? aimAt(g.at) : g.run())}>
          <Icon name={g.icon} /><strong>{g.title}</strong><small>{g.note}</small><i><Icon name={g.ok ? 'one' : 'plus'} /></i></Button>)}
      </div>
    </>
  );
}

export function Security() {
  const me = useMe();
  const [after, setAfter] = useState(lockAfter.get);
  const guards = useSafety(after);
  return (
    <>
      {guards ? <Status guards={guards} /> : <div className="set-hero k2 waiting"><LinesGhost count={1} /></div>}
      <AppLock after={after} setAfter={setAfter} />
      <Group title="Your account">
        <Opt id="password-open" icon="key" tone={40} onClick={() => set({ password: true })}>Change password</Opt>
        {me.email !== undefined && <Opt id="email-open" icon="letter" tone={300} mark={me.email ? undefined : 'todo'} note={me.email ? <span dir="ltr">{me.email}</span> : 'Not added'} onClick={() => set({ email: true })}>Email</Opt>}
      </Group>
      <Devices />
    </>
  );
}

function AppLock({ after, setAfter }: { after: number; setAfter(ms: number): void }) {
  const lockOn = useApp((s) => s.lockOn);
  const on = useApp((s) => s.fingerOn);
  const can = useCanFinger();
  const [busy, setBusy] = useState(false);
  const flip = async () => { setBusy(true); await flipFinger(on); setBusy(false); };
  return (
    <Group id="app-lock" title="App lock" note={lockOn ? 'You can also lock with the lock button on your home screen.' : `Keeps your chats private if someone else picks up this device.${can ? ` After the PIN, you can add ${finger.name}.` : ''}`}>
      <Toggle id="lock-switch" icon="lock" tone={155} on={lockOn} onClick={() => set({ pin: lockOn ? 'off' : 'on' })}>Ask for a PIN when Enclave opens</Toggle>
      {lockOn && <>
        {(can || on) && <Toggle id="finger" icon={fingerIcon} tone={185} on={on} disabled={busy} onClick={() => void flip()}>Unlock with {finger.name}</Toggle>}
        <Choice name="lock-after" legend="Lock after being away for" list={LOCK_AFTERS.map((ms) => [ms, AFTERS[ms]] as const)} value={after} onPick={(ms) => { lockAfter.set(ms); setAfter(ms); }} />
        <Opt id="pin-change" icon="edit" tone={255} onClick={() => set({ pin: 'change' })}>Change PIN</Opt>
        <Opt id="lock-now" icon="shield" tone={220} onClick={lockNow}>Lock now</Opt>
      </>}
    </Group>
  );
}

const PAST = 3;
/** Kahan kahan login hai. Kisi aik se, ya apne ke ilawa sab se log out. */
function Devices() {
  const { list, error, mine } = useDevices();
  const [past, setPast] = useState<{ rows: Watched[]; days: number } | null>(null);
  const [every, setEvery] = useState(false);
  const log = () => { api<{ rows: Watched[]; days: number }>('my-log').then(setPast, () => {}); }; // purana server ho to yeh hissa nahi dikhta
  useEffect(log, []);
  const end = async (d: Device) => { try { if (await endDevice(d)) { toast('Logged out'); log(); } } catch (e) { toast(errorText(e)); } };
  const endOthers = async () => {
    if (!await ask('Log out every device except this one?', 'Log out all')) return;
    try { const { loggedOut } = await api<{ loggedOut: number }>('device-end', { others: true }); toast(`${loggedOut} ${loggedOut === 1 ? 'device' : 'devices'} logged out`); void loadDevices(); log(); } catch (e) { toast(errorText(e)); }
  };
  const news = strangers(list, mine);
  return (
    <>
      <Group id="devices" title="Where you are logged in" note="If you see a device you do not know, log it out and change your password.">
        {error && <div className="opt still" role="status"><span className="opt-words"><small>{error}</small></span><Button className="set-soft" onClick={() => void loadDevices()}>Try again</Button></div>}
        {!list && !error && <LinesGhost count={2} />}
        {list?.map((d) => (
          <Fact key={d.id} icon={/Android|iPhone|iPad|Mobile/.test(d.device ?? '') ? 'phone' : 'laptop'} tone={news.includes(d) ? 80 : 220} mark={d.current ? 'good' : news.includes(d) ? 'todo' : undefined}
            note={d.current ? 'This device' : `${news.includes(d) ? 'Is this you? ' : ''}${d.created ? `Logged in ${whenText(d.created)}` : 'Logged in earlier'}`}
            end={!d.current && <Button className="set-soft" onClick={() => void end(d)}>Log out</Button>}>{deviceName(d.device)}</Fact>
        ))}
        {news.length > 0 && <Opt id="devices-mine" icon="one" tone={155} end={null} onClick={() => { allMine(); buzz('ok'); }}>{news.length === 1 ? 'Yes, that device is mine' : 'Yes, all of these are mine'}</Opt>}
        {(list?.length ?? 0) > 1 && <Opt id="devices-others" icon="exit" tone={25} danger onClick={() => void endOthers()}>Log out all other devices</Opt>}
      </Group>
      {past && past.rows.length > 0 && (
        <Group id="my-log" title="What happened on your account" note={`Kept for ${past.days} days. The owner and admins of this server can see it too.`}>
          {(every ? past.rows : past.rows.slice(0, PAST)).map((r) => {
            const [text, tone] = whatOf(r);
            return <div key={r.id} className={`opt still past ${tone}`}><i aria-hidden="true" /><span className="opt-words"><strong>{text}</strong><small>{[whenText(r.ts), deviceName(r.device), placeText(r.place), r.ip && ipText(r.ip)].filter(Boolean).join(' · ')}</small></span></div>;
          })}
          {past.rows.length > PAST && !every && <Opt id="log-all" icon="down" tone={255} end={null} onClick={() => setEvery(true)}>Show all {past.rows.length}</Opt>}
        </Group>
      )}
    </>
  );
}
