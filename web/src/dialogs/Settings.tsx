// Settings: baayein taraf fehrist aur talash, daayein taraf khula hua safha. Phone par dono bari bari poori screen par.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { clock, hue, sizeText } from '../lib/format';
import { MOODS, moodNow, type MoodId } from '../lib/mood';
import { toast, usePhone } from '../lib/motion';
import { PLACES, type Page, type Place } from '../lib/places';
import { api, codeOf, errorText } from '../lib/net';
import { session } from '../lib/session';
import { loadUsage, useUsage } from '../state/library';
import { unsent } from '../state/outbox';
import { closeSettings, goSettings, loadDevices } from '../state/settings';
import { ask, get, set, useApp, useMe, type SettingsPage } from '../state/store';
import { dropCall } from '../state/call';
import { setMood, signOut } from '../state/sync';
import { Dock } from '../screens/Nav';
import { Avatar, Button, Icon, IconButton, type IconName } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { inApp, Install } from '../ui/Install';
import { Group, Inside, Opt } from '../ui/Set';
import { AboutPage } from './About';
import { ReportPage } from './Report';
import { needsHelp, Notifications, useHealth } from './Notifications';
import { Appearance, COLOUR_NAMES } from './SetLook';
import { Privacy } from './SetPrivacy';
import { Profile } from './SetProfile';
import { Security, useSafety } from './SetSecurity';
import { Storage } from './SetStorage';

const PAGES: Record<Page, [string, () => ReactNode]> = {
  profile: ['Edit profile', Profile], security: ['Security', Security], privacy: ['Privacy', Privacy], notify: ['Notifications', Notifications],
  look: ['Appearance', Appearance], storage: ['Storage and data', Storage], report: ['Report a problem', ReportPage], about: ['About', AboutPage],
};

/** Computer par menu ki patti khuli rehti hai aur yeh us ke sath khulta hai (modal nahi). Phone par poora safha. Escape aur back: pehle fehrist, phir bahar. */
export function Settings() {
  const page = useApp((s) => s.settings);
  const phone = usePhone();
  return (
    <Dialog id="settings" className="page left" label="Settings" modal={phone} open={!!page} onClose={closeSettings} onBack={() => (phone && get().settings !== 'home' ? goSettings('home') : closeSettings())}>
      {page && <Pages page={page} phone={phone} />}
    </Dialog>
  );
}

let aim: string | null = null; // talash se aaye: is qatar tak jao aur lamha bhar roshan karo
function Pages({ page, phone }: { page: SettingsPage; phone: boolean }) {
  const shown: Page | null = page === 'home' ? (phone ? null : 'profile') : page;
  const was = useRef(shown);
  const top = useRef<HTMLButtonElement>(null);
  useEffect(() => { void loadDevices(); void loadUsage(); }, []);
  // Phone: safha badle to upar se shuru, aur keyboard wahin: andar jate waqt back par, wapas aate waqt usi qatar par.
  useLayoutEffect(() => {
    if (was.current === shown) return;
    const from = was.current && !shown ? document.getElementById(`settings-${was.current}`) : null;
    was.current = shown;
    if (!phone) return;
    document.getElementById('settings')!.scrollTop = 0;
    (from ?? top.current)?.focus({ preventScroll: !from });
  }, [shown, phone]);
  const [found, setFound] = useState(0);
  useEffect(() => {
    const el = aim && document.getElementById(aim);
    aim = null;
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.classList.remove('aimed');
    void el.offsetWidth; // animation dobara shuru ho
    el.classList.add('aimed');
  }, [shown, found]);
  const [title, Body] = shown ? PAGES[shown] : ['', () => null];
  return (
    <>
      {(!phone || !shown) && <List shown={shown} found={() => setFound((n) => n + 1)} />}
      {shown && (
        <section key={shown} className={`settings-page set-room${phone ? ' inner' : ''}`} aria-labelledby="settings-title">
          <header className="page-head">{phone && <Button ref={top} className="icon" aria-label="Back to settings" data-close onClick={() => goSettings('home')}><Icon name="back" /></Button>}<h2 id="settings-title">{title}</h2></header>
          <div className="set-body"><div className={`set-in at-${shown}`}><Body /></div></div>
        </section>
      )}
      {phone && !shown && <Dock />}
    </>
  );
}

const ICONS: Record<Page, [IconName, number]> = { profile: ['edit', 350], security: ['shield', 155], privacy: ['eye', 220], notify: ['bell', 40], look: ['brush', 300], storage: ['folder', 255], report: ['flag', 25], about: ['info', 220] };

function List({ shown, found }: { shown: Page | null; found(): void }) {
  const [text, setText] = useState('');
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length ? PLACES.filter((p) => words.every((w) => `${p.name} ${p.more} ${PAGES[p.page][0]}`.toLowerCase().includes(w))) : null;
  const pick = (p: Place) => { aim = p.id; goSettings(p.page); found(); };
  return (
    // tabIndex: khulte hi focus yahin rukta hai, talash par nahi, warna phone ka keyboard khud khul jata
    <div className="settings-page set-list" tabIndex={-1}>
      <h1>Settings</h1>
      <div className="search"><Icon name="search" />
        <input id="settings-find" type="search" placeholder="Find a setting" aria-label="Find a setting" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape' && text) { e.preventDefault(); e.stopPropagation(); setText(''); } else if (e.key === 'Enter' && hits?.[0]) pick(hits[0]); }} />
        {text && <IconButton icon="close" label="Clear" onClick={() => { setText(''); document.getElementById('settings-find')!.focus(); }} />}</div>
      {hits ? <Group title={hits.length ? undefined : 'No setting with that name.'}>{hits.map((p) => <Opt key={p.name} data-place={p.id} icon={ICONS[p.page][0]} tone={ICONS[p.page][1]} note={PAGES[p.page][0]} onClick={() => pick(p)}>{p.name}</Opt>)}</Group> : <Menu shown={shown} />}
      {!hits && <Install />}
    </div>
  );
}

function Menu({ shown }: { shown: Page | null }) {
  const me = useMe();
  const server = useApp((s) => s.server);
  const starred = useApp((s) => Object.keys(s.stars).length);
  const { theme, paint } = useApp((s) => s.skin);
  const used = useUsage((s) => (s.chats ? s.used : null));
  const [now] = useHealth();
  const guards = useSafety();
  const left = guards?.filter((g) => !g.ok).length ?? 0;
  const here = (page: Page) => ({ id: `settings-${page}`, 'aria-current': shown === page ? 'page' as const : undefined, onClick: () => goSettings(page) });
  const logout = async () => {
    const left = unsent() ? 'Some messages have not been sent yet, and they will be lost.' : session.get()?.guest ? 'Nothing stays on this device.' : 'You will need your password to come back.';
    if (!await ask(inApp() ? left : `${left} Every Enclave tab in this browser logs out too.`, 'Log out', true, 'Log out of Enclave?')) return;
    dropCall();
    try {
      await api('logout', {});
    } catch (e) {
      if (codeOf(e) === 'offline') return toast(errorText(e));
    }
    signOut();
  };
  const hidden = [me.hidePresence && 'online', me.noReceipts && 'read receipts', me.hideTyping && 'typing'].filter(Boolean);
  return (
    <>
      <Button className={`set-me k${me.look?.colour ?? hue(me.username)}`} {...here('profile')}>
        <Avatar photo={me.photo} seed={me.username} />
        <span className="opt-words"><strong className="cut" dir="auto">{me.name}</strong><small className="cut" dir="auto">{me.about || `@${me.username}`}</small></span>
        <em><Icon name="edit" /><b>Edit</b></em>
      </Button>
      <MoodPick />
      <Group title="Safety">
        <Opt icon="shield" tone={155} mark={left ? 'todo' : 'good'} note={guards ? (left ? `${guards.length - left} of ${guards.length} done` : 'All done') : ' '} {...here('security')}>Security</Opt>
        <Opt icon="eye" tone={220} note={hidden.length ? `You hide: ${hidden.join(', ')}` : 'Online, read receipts, blocked'} {...here('privacy')}>Privacy</Opt>
      </Group>
      <Group title="App">
        <Opt icon="bell" tone={40} mark={needsHelp(now) ? 'todo' : undefined} note={needsHelp(now) ? 'Needs attention' : now.allowed ? 'On' : 'Off'} {...here('notify')}>Notifications</Opt>
        <Opt icon="brush" tone={300} note={`${COLOUR_NAMES[paint]} colours, ${theme === 'system' ? 'same as device' : theme}`} {...here('look')}>Appearance</Opt>
        <Opt icon="folder" tone={255} note={used === null ? ' ' : used ? `${sizeText(used)} used` : 'Nothing used yet'} {...here('storage')}>Storage and data</Opt>
      </Group>
      <Group title="More">
        <Opt id="starred" icon="star" tone={60} note={starred || 'None yet'} onClick={() => set({ info: { view: 'starred' } })}>Starred messages</Opt>
        {me.role && <AdminLine reports={server.reports} bugs={server.bugs?.waiting ?? 0} />}
        <Opt icon="flag" tone={25} mark={server.bugs?.news ? 'good' : undefined} note={server.bugs?.news ? 'The team answered you' : 'Something not working? Tell the team'} {...here('report')}>Report a problem</Opt>
        <Opt icon="info" tone={220} note={`Version ${__VERSION__}`} {...here('about')}>About</Opt>
        <Opt id="logout" icon="exit" tone={25} danger onClick={() => void logout()}>Log out</Opt>
      </Group>
    </>
  );
}

/** Admin ka portal alag safha hai (src/admin), nayi tab mein aur sirf computer par. */
function AdminLine({ reports, bugs }: { reports: number; bugs: number }) {
  const computer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const some = [reports && `${reports} new ${reports === 1 ? 'report' : 'reports'}`, bugs && `${bugs} new ${bugs === 1 ? 'problem' : 'problems'}`].filter(Boolean).join(', ');
  const note = some || (computer ? 'Opens in a new tab' : 'On a computer');
  const mark = some ? 'todo' : undefined;
  if (!computer) return <Opt id="admin" icon="shield" tone={350} note={note} mark={mark} onClick={() => toast('Open Enclave on a computer to use the admin page.')}>Admin</Opt>;
  return <a id="admin" className="opt" href="/admin" target="_blank" rel="noopener"><Inside icon="shield" tone={350} note={note} mark={mark}>Admin</Inside><Icon name="out" /></a>;
}

const HOUR = 3_600_000;
const LASTS: (readonly [string, number | null])[] = [['1 hour', HOUR], ['8 hours', 8 * HOUR], ['No end', null]];
/** Aaj kaisa hai: aik dabane se apna kirdaar badal jata hai, aur doston ki list mein bhi. Chuna hua dobara dabao to hat jata hai. */
function MoodPick() {
  const me = useMe();
  const now = useApp((s) => moodNow(s.me?.mood));
  const until = me.mood?.until;
  const [lasts, setLasts] = useState(() => (now && until === null ? 2 : now && until && until - Date.now() <= HOUR ? 0 : 1));
  const [choose, setChoose] = useState(false);
  const pick = (id: MoodId | null, i = lasts) => {
    const time = LASTS[i]![1];
    setMood(id && { id, until: time && Date.now() + time }).catch((e: unknown) => toast(errorText(e)));
  };
  return (
    <section className="moods" aria-label="Your mood">
      <div role="group" aria-label="Mood">
        {(Object.keys(MOODS) as MoodId[]).map((id) => (
          <Button key={id} data-mood={id} aria-pressed={now === id} aria-label={MOODS[id]} title={now === id ? `${MOODS[id]}. Press again to clear` : MOODS[id]} onClick={() => { if (now === id) setChoose(false); pick(now === id ? null : id); }}><Avatar seed={me.username} look={me.look} mood={id} /></Button>
        ))}
        {now ? <Button id="mood-until" className="mood-until" aria-expanded={choose} onClick={() => setChoose(!choose)}>{until ? `until ${clock(until)}` : 'no end'}<Icon name="down" /></Button> : <small className="mood-until">How are you?</small>}
      </div>
      {now && choose && <fieldset id="mood-lasts" className="segs"><legend className="sr">Show it for</legend>
        <div>{LASTS.map(([label], i) => <label key={label}><input type="radio" name="mood-lasts" value={label} checked={lasts === i} onChange={() => { setLasts(i); pick(now, i); setChoose(false); }} /><span>{label}</span></label>)}</div></fieldset>}
    </section>
  );
}
