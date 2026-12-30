import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { isLogin, session } from '../lib/session';
import type { NewsKind, Role } from '../types';
import { AccountPage } from './Account';
import { Accounts } from './Accounts';
import { Activity } from './Activity';
import { Announce } from './Announce';
import { Bell } from './Bell';
import { Calls } from './Calls';
import { Bugs } from './Bugs';
import { Crashes } from './Crashes';
import { clockText, count, RANK, ROLES, timeText } from './facts';
import { Find } from './Find';
import { Invites } from './Invites';
import { savedLook, isLight, wear, type Look } from './look';
import { Media } from './Media';
import { Monitor } from './Monitor';
import { signsOf, type Sign } from './numbers';
import { Overview } from './Overview';
import { Reports } from './Reports';
import { Roles } from './Roles';
import { Mails, Security, ServerLog } from './Logs';
import { api, keyOf, openPhotos, Problem, type Data } from './server';
import { ServerPage, useAbout } from './ServerPage';
import { Settings } from './Settings';
import { forget, load as loadPage, nameOf, prefetch, useKept } from './store';
import { Button, DeskContext, Face, Icon, Logo, Menu, Tabs, type Answer, type Desk, type IconName, type Question } from './ui';

const IDLE = 10 * 60_000; // itni der haath na lage to khud band
const FRESH = 60_000; // khula ho to itni der baad khud taaza
type Section = 'overview' | 'users' | 'calls' | 'media' | 'reports' | 'security' | 'system' | 'settings';
/** Bayen taraf ke khane. Har khane ke safhe upar tabs mein hain. */
const SECTIONS: { id: Section; title: string; icon: IconName }[] = [
  { id: 'overview', title: 'Overview', icon: 'overview' }, { id: 'users', title: 'Users', icon: 'accounts' }, { id: 'calls', title: 'Calls', icon: 'calls' }, { id: 'media', title: 'Messages and media', icon: 'messages' }, { id: 'reports', title: 'Reports', icon: 'reports' },
  { id: 'security', title: 'Security', icon: 'shield' }, { id: 'system', title: 'System', icon: 'pulse' }, { id: 'settings', title: 'Settings', icon: 'sliders' },
];
/** tab: khane ke andar chhota naam, jab poora naam wahan dohraya lage. */
interface PageOf { id: string; section: Section; title: string; tab?: string; icon: IconName; needs: Role; words: string; warm?: string; Page: () => React.ReactNode }
const PAGES: PageOf[] = [
  { id: 'overview', section: 'overview', title: 'Overview', icon: 'overview', needs: 'moderator', words: 'dashboard graphs home health', Page: Overview },
  { id: 'accounts', section: 'users', title: 'Accounts', icon: 'accounts', needs: 'moderator', words: 'users members people suspend delete', warm: 'admin-accounts?sort=name&size=50', Page: Accounts },
  { id: 'invites', section: 'users', title: 'Invite links', icon: 'invite', needs: 'admin', words: 'join sign up new account who can', Page: Invites },
  { id: 'roles', section: 'users', title: 'Team', icon: 'roles', needs: 'moderator', words: 'roles owner admin moderator', Page: Roles },
  { id: 'calls', section: 'calls', title: 'Calls', icon: 'calls', needs: 'moderator', words: 'voice answered missed length relay turn group', Page: Calls },
  { id: 'media', section: 'media', title: 'Messages and media', icon: 'messages', needs: 'moderator', words: 'files space storage busy hours most used', warm: 'admin-insights', Page: Media },
  { id: 'reports', section: 'reports', title: 'Reports', tab: 'People', icon: 'reports', needs: 'moderator', words: 'complaints', Page: Reports },
  { id: 'bugs', section: 'reports', title: 'Bugs', icon: 'bug', needs: 'admin', words: 'problems broken screenshot fix', warm: 'admin-bugs', Page: Bugs },
  { id: 'crashes', section: 'reports', title: 'Crashes', icon: 'warn', needs: 'admin', words: 'app stopped working error broken', warm: 'admin-crashes', Page: Crashes },
  { id: 'security', section: 'security', title: 'Security log', icon: 'shield', needs: 'admin', words: 'logins wrong password ip address block device history', warm: 'admin-security', Page: Security },
  { id: 'activity', section: 'security', title: 'Activity log', icon: 'activity', needs: 'admin', words: 'history who did what team', warm: 'admin-activity', Page: Activity },
  { id: 'monitor', section: 'system', title: 'Live monitor', icon: 'pulse', needs: 'admin', words: 'cpu processor memory speed requests errors connections performance', Page: Monitor },
  { id: 'server', section: 'system', title: 'Server', icon: 'server', needs: 'admin', words: 'backup space version memory disk calls relay', Page: ServerPage },
  { id: 'log', section: 'system', title: 'Server log', icon: 'lines', needs: 'admin', words: 'errors warnings crash restart', warm: 'admin-server-log', Page: ServerLog },
  { id: 'emails', section: 'system', title: 'Emails', icon: 'mail', needs: 'admin', words: 'email log codes sent failed resend', warm: 'admin-mails', Page: Mails },
  { id: 'settings', section: 'settings', title: 'Limits', icon: 'sliders', needs: 'owner', words: 'settings days messages storage space accounts', warm: 'admin-settings', Page: Settings },
  { id: 'announcement', section: 'settings', title: 'Announcement', icon: 'announce', needs: 'admin', words: 'message to everyone', Page: Announce },
];
/** Portal khula ho aur kuch naya aaye to neeche yeh likha aata hai. Sab se zaroori pehle. */
const NEWS: [NewsKind, text: string, bad: boolean][] = [
  ['security', 'A new security alert came in. It is under Security.', true], ['server', 'The server has a new problem. The bell has the details.', true], ['reports', 'A new report came in.', false],
  ['bugs', 'Someone reported a problem with the app. It is under Reports, Bugs.', false], ['crashes', 'The app crashed for someone. It is under Reports, Crashes.', false],
];
interface Me { username: string; name: string; role: Role }
type Gate = { text: string; me?: Me };

export function Portal() {
  const [gate, setGate] = useState<Gate>({ text: 'Loading…' });
  const [open, setOpen] = useState<Data | null>(null); // null: band hai
  const who = useRef<string | null>(null);
  useEffect(() => { who.current = gate.me?.username ?? null; }, [gate]);
  const start = useCallback(async () => {
    setOpen(null);
    try {
      const { me } = await api<{ me: Omit<Me, 'role'> & { role: Role | null } }>('me?brief=1');
      setGate(me.role ? { text: '', me: me as Me } : { text: 'This page is only for the people who run this server.' });
    } catch (e) {
      setGate({ text: e instanceof Problem && e.code !== 'signed_out' ? e.message : 'Log in to Enclave first, then open this page again.' });
    }
  }, []);
  useEffect(() => void start(), [start]);
  // Doosri tab mein log out hua, ya kisi aur account se login: yeh safha us account ka nahi raha.
  useEffect(() => {
    const onLogin = (e: StorageEvent) => { if (isLogin(e) && session.owner() !== who.current) { forget(); void start(); } };
    addEventListener('storage', onLogin);
    return () => removeEventListener('storage', onLogin);
  }, [start]);
  const shut = useCallback((text: string) => {
    forget(); // yaad rakha hua sab data bhi
    api('admin-close', {}).catch(() => {}); // server khud bhi 15 minute mein band kar deta hai
    setOpen(null);
    setGate((g) => ({ ...g, text }));
  }, []);
  return (
    <>
      <div className="small gate"><div className="gate-card"><Logo /><h1>Enclave Admin</h1><p>Open this page on a computer, in a wide window.</p><p><a href="/#app">Back to Enclave</a></p></div></div>
      {open && gate.me ? <Office first={open} me={gate.me.username} shut={shut} restart={start} /> : <GateCard {...gate} onOpen={setOpen} restart={start} />}
    </>
  );
}

function GateCard({ text, me, onOpen, restart }: Gate & { onOpen(d: Data): void; restart(): void }) {
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { document.title = 'Enclave Admin'; field.current?.focus(); }, [me]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { value } = field.current!;
    if (!value || busy) return;
    setBusy(true);
    setWrong('');
    await new Promise((r) => { setTimeout(r, 30); }); // key banane se pehle button badla hua dikhe
    try {
      await api('admin-open', { authKey: await keyOf(me!.username, value) });
      onOpen(await loadPage<Data>('admin'));
    } catch (err) {
      setBusy(false);
      if (err instanceof Problem && (err.code === 'signed_out' || err.code === 'not_admin')) return restart();
      setWrong(err instanceof Error ? err.message : '');
      field.current?.select();
    }
  };
  return (
    <main id="gate" className="gate">
      <div className="gate-card">
        <Logo /><h1>Enclave Admin</h1>
        {text && <p id="gate-text" role="status">{text}</p>}
        {me && <form id="unlock" onSubmit={(e) => void submit(e)}>
          <p>Logged in as <strong dir="auto">{me.name}</strong>, {ROLES[me.role].toLowerCase()}</p>
          <input name="username" autoComplete="username" value={me.username} readOnly hidden />
          <label htmlFor="password">Password</label>
          <input ref={field} id="password" name="password" type="password" autoComplete="current-password" required aria-describedby="wrong" />
          <p id="wrong" className="error" role="alert">{wrong}</p>
          <button className="button main">{busy ? 'Opening…' : 'Open'}</button>
        </form>}
        <p><a href="/#app">Back to Enclave</a></p>
      </div>
    </main>
  );
}

const pageNow = () => location.hash.slice(1);
/** Khula hua portal. Band hote hi yeh poora hissa safhe se hat jata hai: naam, tasveerein aur khule dabbe sab. */
function Office({ first, me, shut, restart }: { first: Data; me: string; shut(text: string): void; restart(): void }) {
  const [data, setData] = useState(first);
  const [loadedAt, setLoadedAt] = useState(Date.now);
  const [photos, setPhotos] = useState(new Map<string, string>());
  const [hash, setHash] = useState(pageNow);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);
  const [asking, setAsking] = useState<(Question & { done(answer: Answer | null): void }) | null>(null);
  const [finding, setFinding] = useState(false);
  const [tick, setTick] = useState(0);
  const [live, setLive] = useState(false);
  const [slim, setSlim] = useKept('slim', false);
  const [look, setLook] = useState(savedLook);
  const about = useAbout();
  const alive = useRef(true);
  const working = useRef(false);
  const main = useRef<HTMLElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const version = useRef(first.version);
  const rung = useRef(new Set(first.bell.map((i) => i.key)));
  const load = useCallback(async () => {
    const got = await loadPage<Data>('admin');
    if (!alive.current) return;
    if (got.version !== version.current) return location.reload(); // server naya ho gaya: safha bhi naya
    const news = got.bell.filter((i) => !i.seen && !rung.current.has(i.key));
    rung.current = new Set(got.bell.map((i) => i.key));
    const some = NEWS.find(([kind]) => news.some((i) => i.kind === kind));
    if (some) {
      const n = news.filter((i) => i.kind === some[0]).length;
      setNotice({ text: some[0] === 'reports' && n > 1 ? `${n} new reports came in.` : some[1], bad: some[2] });
    }
    setData(got);
    setLoadedAt(Date.now());
    setTick((n) => n + 1);
  }, []);
  /** Koi bhi ghalti: band ho gaya to password, login hi nahi to bata do, warna likh do. */
  const trouble = useCallback((e: unknown) => {
    if (!alive.current) return;
    if (!(e instanceof Problem)) { console.error(e); return setNotice({ text: 'Something went wrong. Please try again.', bad: true }); }
    if (e.code === 'admin_locked') return shut('The page locked itself. Enter your password to continue.');
    if (e.code === 'signed_out' || e.code === 'not_admin') return restart();
    setNotice({ text: e.message, bad: true });
  }, [shut, restart]);
  const run = useCallback(async (work: () => Promise<string | void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    let said: string | void = undefined, wrong: unknown;
    try { said = await work(); } catch (e) { wrong = e; }
    try { await load(); } catch (e) { wrong ??= e; }
    working.current = false;
    if (!alive.current) return; // is dauran band ho gaya
    setBusy(false);
    if (wrong) trouble(wrong); else if (said) setNotice({ text: said, bad: false });
  }, [load, trouble]);
  const ask = useCallback((q: Question) => new Promise<Answer | null>((done) => setAsking({ ...q, done })), []);

  useEffect(() => {
    let gone = false;
    let mine: Map<string, string> | undefined;
    const drop = () => mine?.forEach((url) => URL.revokeObjectURL(url));
    openPhotos(me).then((got) => { mine = got; if (gone) drop(); else setPhotos(got); }, () => {}); // tasveer na aaye to naam ke harf kaafi hain
    return () => { gone = true; drop(); };
  }, [me]);
  useEffect(() => {
    if (!notice || notice.bad) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    const move = () => { setHash(pageNow()); setNotice(null); main.current?.scrollTo(0, 0); };
    addEventListener('hashchange', move);
    return () => removeEventListener('hashchange', move);
  }, []);
  // Backup ban raha ho to us ka haal
  const backingUp = !!data.server?.backingUp;
  useEffect(() => {
    if (!backingUp) return;
    const t = setInterval(() => { if (!working.current) load().catch(trouble); }, 1500);
    return () => clearInterval(t);
  }, [backingUp, load, trouble]);
  const fresh = useRef(loadedAt);
  fresh.current = loadedAt;
  useEffect(() => {
    let touched = Date.now();
    /** Ghari se dekhte hain, timer se nahi: so kar jaage hue computer par timer peeche reh jata hai. */
    const idle = () => {
      if (Date.now() - touched < IDLE) return false;
      shut('Locked after 10 minutes without use. Enter your password to continue.');
      return true;
    };
    const off = new AbortController();
    const how = { signal: off.signal, passive: true, capture: true };
    for (const event of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(event, () => { if (!idle()) touched = Date.now(); }, how);
    document.addEventListener('visibilitychange', () => { // chat wali tab se wapas aaye: taaza haal
      if (!document.hidden && !idle() && !working.current && Date.now() - fresh.current > 30_000) load().catch(trouble);
    }, how);
    // Team ke baqi log bhi kaam kar rahe hain: un ka kiya hua khud dikhe. Chhupi hui tab nahi poochti.
    let tried = Date.now();
    const again = () => {
      if (idle() || document.hidden || working.current || Date.now() - Math.max(tried, fresh.current) < FRESH) return;
      tried = Date.now();
      load().catch((e: unknown) => { if (!(e instanceof Problem && e.code === 'offline')) trouble(e); }); // internet gaya to agle minute phir
    };
    const t = setInterval(again, 5000);
    addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) setFinding(true); } }, { signal: off.signal });
    return () => { off.abort(); clearInterval(t); };
  }, [shut, load, trouble]);

  // Server ka ishara: kuch badla. Kya badla woh load() poochta hai, aur sirf wohi aata hai. Yeh raasta band ho to har minute wala chalta rehta hai.
  useEffect(() => {
    let source: EventSource | null = null;
    let again = 0, soon = 0, missed = false;
    const look = () => {
      soon = 0;
      if (document.hidden) { missed = true; return; }
      if (working.current) { soon = window.setTimeout(look, 800); return; }
      load().catch((e: unknown) => { if (!(e instanceof Problem && e.code === 'offline')) trouble(e); });
    };
    const open = () => {
      source = new EventSource('/api/admin-live');
      source.onopen = () => setLive(true);
      source.onmessage = () => { soon ||= window.setTimeout(look, 150); };
      source.onerror = () => { setLive(false); if (source?.readyState === EventSource.CLOSED) again = window.setTimeout(open, 15_000); };
    };
    const back = () => { if (!document.hidden && missed) { missed = false; look(); } };
    document.addEventListener('visibilitychange', back);
    open();
    return () => { document.removeEventListener('visibilitychange', back); clearTimeout(again); clearTimeout(soon); source?.close(); };
  }, [load, trouble]);

  const pages = PAGES.filter((p) => RANK[data.role] >= RANK[p.needs]);
  const [place, whose] = hash.split(/[/?]/);
  const one = place === 'account' && !!whose; // #account/<username>
  const page = pages.find((p) => p.id === (one ? 'accounts' : place)) ?? pages[0]!; // address mein kuch bhi likha ho, safha isi list se
  const alerts = data.server?.alerts.length ?? 0;
  /** Kis safhe par kitna kaam baqi hai. */
  const todo: Record<string, [n: number, id: string, one: string]> = { reports: [data.waiting, 'count', 'report'], bugs: [data.bugs?.fresh ?? 0, 'bug-count', 'new problem'], crashes: [data.bugs?.crashes ?? 0, 'crash-count', 'crash'], security: [alerts, 'alert-count', 'alert'] };
  const beside = pages.filter((p) => p.section === page.section);
  const waiting = data.waiting + alerts;
  useEffect(() => { document.title = `${waiting ? `(${waiting}) ` : ''}${one ? nameOf(whose) : page.title} - Enclave Admin`; }, [page, waiting, one, whose]);
  const desk = useMemo<Desk>(() => ({ data, me, photos, run, ask, trouble, tick, live,
    open: (username) => { location.hash = `account/${username}`; }, say: (text) => setNotice({ text, bad: false }), by: () => `Made by ${nameOf(me)}, ${timeText(Date.now())}` }), [data, me, photos, run, ask, trouble, tick, live]);
  const lock = () => shut('Locked. Enter your password to continue.');
  const choose = (to: Look) => {
    setLook(to);
    try { localStorage.setItem('enclave.admin.theme', JSON.stringify(to)); } catch { /* jagah nahi: is dafa ke liye kaafi */ }
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(() => wear(to)); else wear(to);
  };
  const bright = isLight(look);
  return (
    <DeskContext value={desk}>
      <div id="portal" className={`portal${slim ? ' slim' : ''}`} aria-busy={busy}>
        <svg className="hidden" aria-hidden="true"><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" /><stop offset="1" /></linearGradient></svg>
        <aside>
          <a className="brand" href="#overview" aria-label="Enclave Admin, overview"><Logo /><span>Enclave</span></a>
          <nav aria-label="Admin pages">{SECTIONS.map((s) => {
            const inside = pages.filter((p) => p.section === s.id);
            if (!inside[0]) return null;
            const n = inside.reduce((t, p) => t + (todo[p.id]?.[0] ?? 0), 0);
            return <a key={s.id} href={`#${inside[0].id}`} data-section={s.id} aria-current={s.id === page.section ? 'page' : undefined} title={slim ? s.title : undefined} onPointerEnter={() => { const { warm } = inside[0]!; if (warm) prefetch(warm); }}><Icon name={s.icon} /><span>{s.title}</span>{n > 0 && <b aria-label={`${n} waiting`}>{n}</b>}</a>;
          })}</nav>
          <div className="side-foot">
            <a href="/#app" title={slim ? 'Open Enclave' : undefined}><Icon name="out" /><span>Open Enclave</span></a>
            <button type="button" id="look" title={slim ? (bright ? 'Dark' : 'Light') : undefined} aria-label={`Change to ${bright ? 'dark' : 'light'} colours`} onClick={() => choose(bright ? 'dark' : 'light')}><Icon name={bright ? 'moon' : 'sun'} /><span>{bright ? 'Dark' : 'Light'}</span></button>
            <button type="button" id="lock" title={slim ? 'Lock' : undefined} onClick={lock}><Icon name="lock" /><span>Lock</span></button>
          </div>
        </aside>
        <div className="panel">
          <header className="top"><Button id="slim" kind="icon" icon="side" aria-pressed={slim} aria-label={slim ? 'Show the names in the menu' : 'Make the menu narrow'} title={slim ? 'Wide menu' : 'Narrow menu'} onClick={() => setSlim(!slim)} /><h1>{SECTIONS.find((s) => s.id === page.section)!.title}</h1>
            <button type="button" id="find-all" className="find-all" onClick={() => setFinding(true)}><Icon name="search" /><span>Search</span><kbd>Ctrl K</kbd></button>
            <Pulse signs={signsOf(data, about)} />
            <Button id="refresh" kind="icon" icon="refresh" disabled={busy} aria-label="Refresh" title={`Updated ${clockText(loadedAt)}. It updates by itself.`} onClick={() => void run(async () => 'Up to date.')} />
            <Bell />
            <Menu id="mine" face={me} label={`${nameOf(me)}, ${ROLES[data.role]}`}>
              <a className="person" href={`#account/${me}`}><Face username={me} /><span className="who"><strong dir="auto">{nameOf(me)}</strong><small>{ROLES[data.role]}</small></span></a>
              <Tabs<Look> id="colours" label="Colours" value={look} onChange={choose} options={[['dark', 'Dark'], ['light', 'Light'], ['system', 'Computer']]} />
              <Button icon="lock" onClick={lock}>Lock the portal</Button>
            </Menu></header>
          {beside.length > 1 && <nav className="beside" aria-label={SECTIONS.find((s) => s.id === page.section)!.title}>{beside.map((p) => {
            const [n, id, word] = todo[p.id] ?? [0, '', ''];
            return <a key={p.id} href={`#${p.id}`} aria-current={p === page ? 'page' : undefined} onPointerEnter={() => { if (p.warm) prefetch(p.warm); }}>{p.tab ?? p.title}{n > 0 && <b id={id} aria-label={count(n, word)}>{n}</b>}</a>;
          })}</nav>}
          <main ref={main} id="main"><div id="view" key={one || hash.startsWith(page.id) ? hash : page.id}>{one ? <AccountPage /> : <page.Page />}</div></main>
        </div>
        <div className="notices" role="status">{notice && <p id="notice" className={notice.bad ? 'bad' : ''}><Icon name={notice.bad ? 'warn' : 'check'} /><span>{notice.text}</span><Button kind="icon" icon="close" aria-label="Close" onClick={() => setNotice(null)} /></p>}</div>
        {finding && <Find places={pages} close={() => setFinding(false)} />}
        {asking && <Ask {...asking} close={(answer) => { asking.done(answer); setAsking(null); }} />}
      </div>
    </DeskContext>
  );
}

/** word: yeh likhe baghair haan nahi ho sakti. password: jawab mein wohi jata hai. */
const TIMES: [string, number | null][] = [['1 day', 1], ['3 days', 3], ['7 days', 7], ['30 days', 30], ['Until someone allows it again', null]];
const HOURS: [string, number][] = [['1 hour', 1], ['1 day', 24], ['7 days', 168], ['30 days', 720]];
function Ask({ title, text, yes, danger, word, password, suspend, block, close }: Question & { close(answer: Answer | null): void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState('');
  const [time, setTime] = useState(block === undefined ? 2 : 1);
  const [ip, setIp] = useState(block ?? '');
  const [why, setWhy] = useState('');
  useEffect(() => { box.current!.showModal(); (box.current!.querySelector<HTMLElement>('input, select') ?? box.current!.querySelector<HTMLElement>('#ask-no'))!.focus(); }, []);
  const ok = word ? typed.trim() === word : password ? !!typed : block === undefined || !!ip.trim();
  return (
    <dialog ref={box} id="ask" className="ask" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); close(null); }}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) close({ password: typed, days: TIMES[time]![1], why: why.trim(), ip: ip.trim(), hours: HOURS[time]?.[1] ?? 24 }); }}>
        <h2 id="ask-title">{title}</h2>
        <p>{text}</p>
        {(word || password) && <label>{word ? <>Type <b>{word}</b> to confirm</> : 'Your password'}
          <input id="ask-word" type={password ? 'password' : 'text'} autoComplete={password ? 'current-password' : 'off'} autoCapitalize="none" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>}
        {block !== undefined && <>{!block && <label>Internet address<input id="ask-ip" autoComplete="off" spellCheck={false} placeholder="203.0.113.9" value={ip} onChange={(e) => setIp(e.target.value)} /></label>}
          <label>For how long<select id="ask-time" value={time} onChange={(e) => setTime(Number(e.target.value))}>{HOURS.map(([label], i) => <option key={label} value={i}>{label}</option>)}</select></label>
          <label>Reason <small>(optional, only the team sees it)</small><textarea id="ask-why" rows={2} maxLength={200} dir="auto" value={why} onChange={(e) => setWhy(e.target.value)} /></label></>}
        {suspend && <><label>For how long<select id="ask-time" value={time} onChange={(e) => setTime(Number(e.target.value))}>{TIMES.map(([label], i) => <option key={label} value={i}>{label}</option>)}</select></label>
          <label>Reason <small>(optional, they see it when they try to log in)</small><textarea id="ask-why" rows={2} maxLength={200} dir="auto" value={why} onChange={(e) => setWhy(e.target.value)} /></label></>}
        <div className="buttons"><Button id="ask-no" onClick={() => close(null)}>Cancel</Button><button id="ask-yes" className={`button main${danger ? ' danger' : ''}`} disabled={!ok}>{yes}</button></div>
      </form>
    </dialog>
  );
}

/** Upar ka chhota nishan: server theek hai ya kuch dekhna hai. Reports is mein nahi, un ki ginti menu mein hai. */
function Pulse({ signs }: { signs: Sign[] }) {
  const bad = signs.filter((s) => s.state === 'bad' && s.name !== 'Reports');
  return <a id="pulse" className="pulse" href={bad[0]?.href ?? '#overview'} title={bad.length ? bad.map((s) => `${s.name}: ${s.say}`).join('\n') : 'Backup, emails, disk and errors are fine'}><i className={`dot ${bad.length ? 'bad' : 'good'}`} />{bad.length ? `${count(bad.length, 'thing')} to check` : 'All systems working'}</a>;
}
