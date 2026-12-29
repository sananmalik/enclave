// Ghar ka menu: computer par baayein patti, phone par neeche. Jagah do, buttons wohi.
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { greeting } from '../lib/format';
import type { Tab } from '../lib/gesture';
import { buzz } from '../lib/haptic';
import { isWinter } from '../lib/snow';
import { homeRings } from '../lib/local';
import { calm, onPhone, usePhone } from '../lib/motion';
import { lockNow, setSnow } from '../state/actions';
import { covering, useBeside } from '../state/callplace';
import { goBack, openChat } from '../state/open';
import { closeSettings, leaveSettings, openSettings } from '../state/settings';
import { contacts, directId, tellers } from '../state/select';
import { get, set, useApp, useMe } from '../state/store';
import { watch } from '../state/stories';
import { paintSky } from '../state/theme';
import { freshWall } from '../lib/board';
import { Avatar, Button, Face, Icon, IconButton, Logo, Wordmark, type IconName } from '../ui/basics';
import { RingsGhost, YardSky } from '../ui/Ghost';
import { SnowCap, useWinter } from '../ui/Winter';
import { CallFolk, useAwakeLine, useKnocks } from './Calls';
import { Frame } from './Stories';

const TITLES: Record<Tab, string> = { chats: 'Chats', stories: 'Stories', calls: 'Calls', wall: 'Wall' };

/** Jahan pehle se hain wohi dabaya: computer par khuli chat band (poora ghar), warna safha upar. */
function go(tab: Tab) {
  const s = get();
  if (s.settings) { void leaveSettings(() => set({ settings: null, tab, finding: false })); return; }
  if (s.tab !== tab) { set({ tab, finding: false }); return; }
  if (s.current && !onPhone() && !covering()) { goBack(); return; }
  document.querySelector('.floor > :is(.chats, .stories, .calls, .board)')?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
}
/** Talash kholo. flushSync: iPhone keyboard sirf usi lamhe kholta hai jab ungli lagi ho. */
export function find() {
  void leaveSettings(() => {
    flushSync(() => set({ tab: 'chats', finding: true, settings: null }));
    document.getElementById('search')?.focus();
  });
}

function useTabs() {
  const tab = useApp((s) => (s.settings ? null : s.tab));
  const unread = useApp((s) => [...s.chats.values()].filter((c) => c.unread > 0 && !s.archived[c.id]).length);
  const fresh = useApp((s) => freshTellers(s).length);
  const stuck = useApp((s) => Object.keys(s.wallNews).filter((id) => freshWall(s, id) && s.chats.has(id)).length);
  const rang = useApp((s) => s.callsSeen);
  const knocks = useKnocks().filter((t) => t.missed > rang).length;
  const item = (id: Tab, icon: IconName, count: number, what: string) => (
    <Button id={`tab-${id}`} className="nav" aria-pressed={tab === id} onClick={() => go(id)}><Icon name={icon} /><span>{TITLES[id]}</span>
      {tab !== id && count > 0 && <b className="badge" aria-label={`${count} ${what}`}>{count > 99 ? 99 : count}</b>}</Button>
  );
  return { chats: item('chats', 'chats', unread, 'unread'), stories: item('stories', 'ring', fresh, 'with new stories'), calls: item('calls', 'call', knocks, 'missed'), wall: item('wall', 'board', stuck, 'with something new') };
}

/** Peela paanch-kona: naya contact, group, invite. Koi darkhwast ho to us ki ginti. */
function Plus() {
  const waiting = useApp((s) => s.server.requests.length);
  const open = useApp((s) => s.sheet?.menu === 'new');
  const winter = useWinter();
  const press = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    set({ sheet: { menu: 'new', at: { x: r.right + 10, y: r.bottom + 8 } } });
  };
  return (
    <div className="plus-spot">
      <Button id="new" className={`primary send${open ? ' turned' : ''}`} aria-haspopup="dialog" title="Add contact, new group and more"
        aria-label={waiting ? `New, ${waiting} contact ${waiting === 1 ? 'request' : 'requests'} waiting` : 'New'} onClick={press}><Icon name="close" /></Button>
      {winter.shown && <SnowCap on={winter.on} />}
      {waiting > 0 && <b id="requests-count" className="badge" aria-hidden="true">{waiting}</b>}
    </div>
  );
}
/** Apna kirdaar: Settings ka darwaza. */
export function MyDoor() {
  const me = useMe();
  const open = useApp((s) => !!s.settings);
  const answers = useApp((s) => s.server.bugs?.news ?? 0); // team ne meri report ka jawab diya
  return (
    <Button id="me" className="my-door" title="Settings" aria-label={answers ? 'Settings, the team answered your report' : 'Settings'} aria-pressed={open} onClick={() => (open ? closeSettings() : openSettings())}>
      <Avatar photo={me.photo} seed={me.username} className="small" /><span className="gear"><Icon name="settings" /></span>{answers > 0 && <b id="door-news" className="badge" aria-hidden="true">{answers}</b>}</Button>
  );
}
/** Sardiyon mein barf ka button. */
export function SnowSwitch({ words }: { words?: boolean }) {
  const beside = useBeside();
  const winter = useApp((s) => !s.current && isWinter(s.today)) && !beside;
  const snow = useApp((s) => s.snow);
  if (!winter) return null;
  return <Button id="snow-toggle" className={words ? 'nav' : 'icon'} aria-label="Snow" aria-pressed={snow} title={snow ? 'Stop the snow' : 'Let it snow'} onClick={() => setSnow(!snow)}><Icon name="snow" />{words && <span>Snow</span>}</Button>;
}
const useLock = () => {
  const on = useApp((s) => s.lockOn);
  return { on, label: on ? 'Lock now' : 'Set up app lock', press: () => (on ? lockNow() : set({ pin: 'on' })) };
};

/** Enclave ka nishan, patti ke sar par. Dabane se ghar. */
const HomeMark = () => <Button id="home-mark" className="home-mark" title="Enclave" aria-label="Enclave, home" onClick={() => go('chats')}><Logo /><b>Enclave</b></Button>;

export function Rail() {
  const tabs = useTabs();
  const lock = useLock();
  return (
    <nav className="rail" aria-label="Chats, stories, calls or wall">
      <HomeMark />{tabs.chats}{tabs.stories}{tabs.calls}{tabs.wall}
      <span className="rail-gap" />
      <SnowSwitch words /><Plus />{/* barf ka button chat mein chhup jata hai: + ke upar ho to baqi apni jagah rehte hain */}
      <Button id="lock-now-home" className="nav" title={lock.label} aria-label={lock.label} onClick={lock.press}><Icon name="lock" /><span>Lock</span></Button>
      <MyDoor />
    </nav>
  );
}
export function Dock() {
  const tabs = useTabs();
  return (
    <nav className="dock" aria-label="Chats, stories, calls or wall">
      {tabs.chats}{tabs.stories}<Plus />{tabs.calls}{tabs.wall}
    </nav>
  );
}

/** Kitni nayi baatein hain, aur kaun jaag raha hai. */
function Tally() {
  const awake = useApp((s) => contacts(s).filter((p) => p.online).length);
  const fresh = useApp((s) => [...s.chats.values()].filter((c) => (c.unread > 0 || s.marked[c.id]) && !s.archived[c.id]).length);
  const any = useApp((s) => [...s.chats.values()].some((c) => !c.unused));
  const parts = [any && (fresh ? `${fresh} new` : 'All caught up'), awake && `${awake} ${awake === 1 ? 'friend is' : 'friends are'} awake`].filter(Boolean);
  return <p id="tally" className="tally">{parts.join(', ') || 'Your chats will live here'}</p>;
}

const Awake = () => <p id="tally" className="tally" dir="auto">{useAwakeLine()}</p>;

const freshTellers = (s: ReturnType<typeof get>) => (s.me ? tellers(s.stories, s.me.username).filter((t) => t.fresh) : []);
/** Stories ke naam ke neeche: kitne doston ne kuch naya lagaya. */
function Told() {
  const fresh = useApp((s) => freshTellers(s).length);
  const any = useApp((s) => s.stories.some((x) => x.from !== s.me?.username));
  return <p className="tally">{fresh ? `${fresh} ${fresh === 1 ? 'friend' : 'friends'} shared something new` : any ? 'You have seen everything' : 'Photos and words that stay for 24 hours'}</p>;
}
function PlayAll() {
  const many = useApp((s) => freshTellers(s).length > 1);
  return many ? <Button id="story-all" className="set-main" onClick={() => { const [first] = freshTellers(get()); if (first) watch(first.who); }}><Icon name="play" />Play all</Button> : null;
}

const RINGS = 4;
/** Jin ki nayi story hai, sar-e-fehrist. Koi na ho to yeh qatar hi nahi. */
function Rings() {
  const me = useMe().username;
  const stories = useApp((s) => s.stories);
  const fresh = tellers(stories, me).filter((t) => t.fresh).slice(0, RINGS);
  const told = useApp((s) => s.told);
  const waiting = useApp((s) => !s.told && !s.offline);
  const until = Math.max(0, ...fresh.flatMap((t) => t.list.map((s) => s.expires)));
  useEffect(() => { if (told) homeRings.keep(fresh.length, until); }, [told, fresh.length, until]);
  if (!fresh.length) return waiting ? <RingsGhost /> : null;
  return (
    <div className="rings" role="group" aria-label="New stories">
      {fresh.map((t) => <Teller key={t.who} who={t.who} seen={t.list.map((s) => !!s.seen)} />)}
      <Button id="story-add" className="told add" aria-label="Add your story" onClick={() => set({ storyMaker: {} })}><span className="pane"><Frame parts={1} lit={() => false} /><Icon name="close" /></span><small>Add</small></Button>
    </div>
  );
}
function Teller({ who, seen }: { who: string; seen: boolean[] }) {
  const name = useApp((s) => s.people.get(who)?.name ?? who);
  return (
    <Button className="told" data-ring={who} aria-label={`Watch ${name}'s story`} onClick={() => watch(who)}>
      <span className="pane"><Frame parts={seen.length} lit={(i) => !seen[i]} /><Face username={who} /></span><small className="cut" dir="auto">{name.trim().split(/\s+/)[0]}</small></Button>
  );
}

const FOLK = 5;
/** Phone ke ghar ka aangan: waqt ke hisaab se aasman, aur dost pahari ke peeche se jhaankte hue. Jo online hain woh jaage hue, aur pehle. Dabao to us ki chat. */
function Yard({ calls, children }: { calls?: boolean; children: ReactNode }) {
  const folk = useApp((s) => contacts(s).map((p) => ({ p, chat: s.chats.get(directId(s.me!.username, p.username)) })).filter((x) => x.chat && !s.archived[x.chat.id])
    .sort((a, b) => Number(!!b.p.online) - Number(!!a.p.online) || (b.chat!.last?.ts ?? 0) - (a.chat!.last?.ts ?? 0)).slice(0, FOLK).map(({ p }) => `${p.online ? '+' : '-'}${p.username}`).join(' '));
  const shown = useApp((s) => !s.settings && !s.current);
  const skin = useApp((s) => s.skin);
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (shown ? paintSky(el.current!) : undefined), [shown, skin]);
  const list = folk ? folk.split(' ') : [];
  return (
    <div ref={el} className={`yard${calls ? ' talk' : ''}`}><YardSky />{children}
      {calls ? <CallFolk /> : <div className="yard-folk">{list.map((x, i) => <Peek key={x.slice(1)} who={x.slice(1)} awake={x[0] === '+'} off={i - (list.length - 1) / 2} />)}</div>}<i className="yard-hill" />
    </div>
  );
}
function Peek({ who, awake, off }: { who: string; awake: boolean; off: number }) {
  const name = useApp((s) => s.people.get(who)?.name ?? who);
  return <Button className="yard-peek" style={{ '--low': `${off * off * 2}px` } as CSSProperties} aria-label={`Open chat with ${name}${awake ? ', awake now' : ''}`} onClick={() => openChat(directId(get().me!.username, who))}><Face username={who} asleep={!awake} className={awake ? 'online' : ''} /></Button>;
}

/** Safhe ka upar wala hissa. Naam dabane par sab taaza. */
export function Head({ tab, busy, refresh }: { tab: Tab; busy: boolean; refresh(): void }) {
  const me = useMe();
  const phone = usePhone();
  const beside = useBeside();
  const lock = useLock();
  const home = tab === 'chats' && !beside;
  const hello = <>{greeting(new Date().getHours())}, <span dir="auto">{me.name.trim().split(/\s+/)[0]}</span></>;
  const top = (
    <>
      <div className="salam-words">
        <h1><Button id="refresh" className={`brand-button${busy ? ' busy' : ''}`} title="Refresh" onClick={() => { buzz('tap'); refresh(); }}>
          {!home ? TITLES[tab] : phone ? <span className="head-mark"><Logo /><Wordmark /></span> : hello}<span className="sr">, refresh</span></Button></h1>
        {home && phone && <p className="yard-hello">{hello}</p>}
        {tab === 'calls' ? <Awake /> : tab === 'chats' ? <Tally /> : tab === 'stories' ? <Told /> : <p className="tally">Things worth keeping together</p>}
      </div>
      {tab === 'stories' && <PlayAll />}
      {beside && tab === 'chats' && <IconButton id="find" icon="search" label="Search" title="Search chats and messages" onClick={find} />}
      {phone && home && <SnowSwitch />}
      {phone && lock.on && <IconButton id="lock-now-home" icon="lock" label={lock.label} title={lock.label} onClick={lock.press} />}
      {phone && <MyDoor />}
    </>
  );
  return <header className="salam">{phone && (home || tab === 'calls') ? <Yard calls={!home}>{top}</Yard> : top}{home && <Rings />}</header>;
}
