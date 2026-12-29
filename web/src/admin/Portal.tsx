import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { isLogin, session } from '../lib/session';
import type { Role } from '../types';
import { AccountPage } from './Account';
import { Accounts } from './Accounts';
import { Activity } from './Activity';
import { Announce } from './Announce';
import { Bugs } from './Bugs';
import { clockText, count, RANK, ROLES, timeText } from './facts';
import { Find } from './Find';
import { Invites } from './Invites';
import { Monitor } from './Monitor';
import { Overview } from './Overview';
import { Reports } from './Reports';
import { Roles } from './Roles';
import { Mails, Security, ServerLog } from './Logs';
import { api, keyOf, openPhotos, Problem, type Data } from './server';
import { ServerPage } from './ServerPage';
import { Settings } from './Settings';
import { forget, load as loadPage, nameOf, prefetch, useKept } from './store';
import { Button, DeskContext, Face, Icon, Logo, type Answer, type Desk, type IconName, type Question } from './ui';

const IDLE = 10 * 60_000; // itni der haath na lage to khud band
const FRESH = 60_000; // khula ho to itni der baad khud taaza
const PAGES: { id: string; title: string; icon: IconName; needs: Role; group?: string; words: string; warm?: string; Page: () => React.ReactNode }[] = [
  { id: 'overview', title: 'Overview', icon: 'overview', needs: 'moderator', words: 'dashboard graphs home health', Page: Overview },
  { id: 'accounts', title: 'Accounts', icon: 'accounts', needs: 'moderator', group: 'People', words: 'users members suspend delete', warm: 'admin-accounts?sort=name&size=50', Page: Accounts },
  { id: 'reports', title: 'Reports', icon: 'reports', needs: 'moderator', words: 'complaints', Page: Reports },
  { id: 'bugs', title: 'Bugs', icon: 'bug', needs: 'admin', words: 'problems broken screenshot fix crash', warm: 'admin-bugs', Page: Bugs },
  { id: 'invites', title: 'Invite links', icon: 'invite', needs: 'admin', words: 'join sign up new account who can', Page: Invites },
  { id: 'roles', title: 'Team', icon: 'roles', needs: 'moderator', words: 'roles owner admin moderator', Page: Roles },
  { id: 'security', title: 'Security log', icon: 'shield', needs: 'admin', group: 'Security', words: 'logins wrong password ip address block device history', warm: 'admin-security', Page: Security },
  { id: 'activity', title: 'Activity log', icon: 'activity', needs: 'admin', words: 'history who did what team', warm: 'admin-activity', Page: Activity },
  { id: 'monitor', title: 'Live monitor', icon: 'pulse', needs: 'admin', group: 'Server', words: 'cpu processor memory speed requests errors connections performance', Page: Monitor },
  { id: 'announcement', title: 'Announcement', icon: 'announce', needs: 'admin', words: 'message to everyone', Page: Announce },
  { id: 'server', title: 'Server', icon: 'server', needs: 'admin', words: 'backup space version memory disk', Page: ServerPage },
  { id: 'log', title: 'Server log', icon: 'lines', needs: 'admin', words: 'errors warnings crash restart', warm: 'admin-server-log', Page: ServerLog },
  { id: 'emails', title: 'Emails', icon: 'mail', needs: 'admin', words: 'email log codes sent failed resend', warm: 'admin-mails', Page: Mails },
  { id: 'settings', title: 'Settings', icon: 'sliders', needs: 'owner', words: 'limits days messages storage space accounts', warm: 'admin-settings', Page: Settings },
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
  const alive = useRef(true);
  const working = useRef(false);
  const main = useRef<HTMLElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const version = useRef(first.version);
  const seen = useRef(first.reports.map((r) => r.id));
  const bugs = useRef(first.bugs?.fresh ?? 0);
  const crashes = useRef(first.bugs?.crashes ?? 0);
  const rung = useRef(first.server?.alerts.map((a) => a.key) ?? []);
  const load = useCallback(async () => {
    const got = await loadPage<Data>('admin');
    if (!alive.current) return;
    if (got.version !== version.current) return location.reload(); // server naya ho gaya: safha bhi naya
    const old = new Set(seen.current);
    seen.current = got.reports.map((r) => r.id);
    const more = seen.current.filter((id) => !old.has(id)).length;
    const broke = (got.bugs?.fresh ?? 0) - bugs.current;
    bugs.current = got.bugs?.fresh ?? 0;
    const crashed = (got.bugs?.crashes ?? 0) > crashes.current;
    crashes.current = got.bugs?.crashes ?? 0;
    const bells = got.server?.alerts.map((a) => a.key) ?? [];
    const ring = bells.some((k) => !rung.current.includes(k));
    rung.current = bells;
    if (ring) setNotice({ text: 'A new security alert came in. It is at the top of the Overview.', bad: true });
    else if (more) setNotice({ text: more === 1 ? 'A new report came in.' : `${more} new reports came in.`, bad: false });
    else if (broke > 0) setNotice({ text: 'Someone reported a problem with the app. It is under Bugs.', bad: false });
    else if (crashed) setNotice({ text: 'The app crashed for someone. It is under Bugs, Crashes.', bad: false });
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
  const [place, about] = hash.split(/[/?]/);
  const one = place === 'account' && !!about; // #account/<username>
  const page = pages.find((p) => p.id === (one ? 'accounts' : place)) ?? pages[0]!; // address mein kuch bhi likha ho, safha isi list se
  const alerts = data.server?.alerts.length ?? 0;
  const waiting = data.waiting + alerts;
  useEffect(() => { document.title = `${waiting ? `(${waiting}) ` : ''}${one ? nameOf(about) : page.title} - Enclave Admin`; }, [page, waiting, one, about]);
  const desk = useMemo<Desk>(() => ({ data, me, photos, run, ask, trouble, tick, live,
    open: (username) => { location.hash = `account/${username}`; }, say: (text) => setNotice({ text, bad: false }), by: () => `Made by ${nameOf(me)}, ${timeText(Date.now())}` }), [data, me, photos, run, ask, trouble, tick, live]);
  return (
    <DeskContext value={desk}>
      <div id="portal" className={`portal${slim ? ' slim' : ''}`} aria-busy={busy}>
        <aside>
          <a className="brand" href="#overview" aria-label="Enclave Admin, overview"><Logo /><span>Enclave</span><small>Admin</small></a>
          <nav aria-label="Admin pages">
            {pages.map((p) => <Fragment key={p.id}>{p.group && <small>{p.group}</small>}<a href={`#${p.id}`} aria-current={p === page ? 'page' : undefined} title={slim ? p.title : undefined} onPointerEnter={() => { if (p.warm) prefetch(p.warm); }}><Icon name={p.icon} /><span>{p.title}</span>{p.id === 'reports' && data.waiting > 0 && <b id="count" aria-label={count(data.waiting, 'report')}>{data.waiting}</b>}{p.id === 'bugs' && !!data.bugs && data.bugs.fresh + data.bugs.crashes > 0 && <b id="bug-count" aria-label={count(data.bugs.fresh + data.bugs.crashes, 'new problem')}>{data.bugs.fresh + data.bugs.crashes}</b>}{p.id === 'security' && alerts > 0 && <b id="alert-count" aria-label={count(alerts, 'alert')}>{alerts}</b>}</a></Fragment>)}
          </nav>
          <Theme />
          <div className="mine"><a href={`#account/${me}`} aria-label="Your account"><Face username={me} /></a><span className="who"><strong dir="auto">{nameOf(me)}</strong><small>{ROLES[data.role]}</small></span>
            <Button id="lock" kind="icon" icon="lock" aria-label="Lock" title="Lock" onClick={() => shut('Locked. Enter your password to continue.')} /></div>
        </aside>
        <main ref={main} id="main">
          <header className="top"><Button id="slim" kind="icon" icon="side" aria-pressed={slim} aria-label={slim ? 'Show the names in the menu' : 'Make the menu narrow'} title={slim ? 'Wide menu' : 'Narrow menu'} onClick={() => setSlim(!slim)} /><h1>{one ? 'Account' : page.title}</h1>
            <button type="button" id="find-all" className="find-all" onClick={() => setFinding(true)}><Icon name="search" /><span>Search</span><kbd>Ctrl K</kbd></button>
            <Button id="refresh" kind="icon" icon="refresh" disabled={busy} aria-label="Refresh" title={`Updated ${clockText(loadedAt)}. It updates by itself.`} onClick={() => void run(async () => 'Up to date.')} /><a className="button" href="/#app"><Icon name="out" />Open Enclave</a></header>
          <div id="view" key={one || hash.startsWith(page.id) ? hash : page.id}>{one ? <AccountPage /> : <page.Page />}</div>
        </main>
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

type Look = 'system' | 'light' | 'dark';
/** Portal ka apna rang. Chuna na ho to chat app wala, warna computer ka. */
function Theme() {
  const [look, setLook] = useKept<Look>('theme', (localStorage.getItem('baithak.theme') as Look | null) ?? 'system');
  const choose = (to: Look) => {
    setLook(to);
    const go = () => { if (to === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = to; };
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(go); else go();
  };
  return <div className="theme" role="group" aria-label="Colours">{([['light', 'sun', 'Light'], ['dark', 'moon', 'Dark'], ['system', 'screen', 'Same as this computer']] as const).map(([id, icon, label]) => <button key={id} type="button" data-theme-is={id} aria-pressed={look === id} aria-label={label} title={label} onClick={() => choose(id)}><Icon name={icon} /></button>)}</div>;
}
