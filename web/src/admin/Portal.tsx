import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Role } from '../types';
import { Accounts, Drawer } from './Accounts';
import { Activity } from './Activity';
import { Announce } from './Announce';
import { clockText, count, RANK, ROLES } from './facts';
import { Overview } from './Overview';
import { Reports } from './Reports';
import { Roles } from './Roles';
import { api, keyOf, openPhotos, Problem, type Data } from './server';
import { ServerPage } from './ServerPage';
import { Button, DeskContext, Face, Icon, Logo, type Desk, type IconName, type Question } from './ui';

const IDLE = 10 * 60_000; // itni der haath na lage to khud band
const PAGES: { id: string; title: string; icon: IconName; needs: Role; Page: () => React.ReactNode }[] = [
  { id: 'overview', title: 'Overview', icon: 'overview', needs: 'moderator', Page: Overview },
  { id: 'accounts', title: 'Accounts', icon: 'accounts', needs: 'moderator', Page: Accounts },
  { id: 'reports', title: 'Reports', icon: 'reports', needs: 'moderator', Page: Reports },
  { id: 'roles', title: 'Roles', icon: 'roles', needs: 'moderator', Page: Roles },
  { id: 'announcement', title: 'Announcement', icon: 'announce', needs: 'admin', Page: Announce },
  { id: 'activity', title: 'Activity log', icon: 'activity', needs: 'admin', Page: Activity },
  { id: 'server', title: 'Server', icon: 'server', needs: 'admin', Page: ServerPage },
];
interface Me { username: string; name: string; role: Role }
type Gate = { text: string; me?: Me };

export function Portal() {
  const [gate, setGate] = useState<Gate>({ text: 'Loading…' });
  const [open, setOpen] = useState<Data | null>(null); // null: band hai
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
  const shut = useCallback((text: string) => {
    api('admin-close', {}).catch(() => {}); // server khud bhi 15 minute mein band kar deta hai
    setOpen(null);
    setGate((g) => ({ ...g, text }));
  }, []);
  return (
    <>
      <div className="small gate"><div className="gate-card"><Logo /><h1>Enclave Admin</h1><p>Open this page on a computer, in a wide window.</p><p><a href="/">Back to Enclave</a></p></div></div>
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
      onOpen(await api<Data>('admin'));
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
        <p><a href="/">Back to Enclave</a></p>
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
  const [asking, setAsking] = useState<(Question & { done(answer: string | null): void }) | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const alive = useRef(true);
  const working = useRef(false);
  const main = useRef<HTMLElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    const got = await api<Data>('admin');
    if (!alive.current) return;
    setData(got);
    setLoadedAt(Date.now());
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
  const ask = useCallback((q: Question) => new Promise<string | null>((done) => setAsking({ ...q, done })), []);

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
    const move = () => { setHash(pageNow()); setNotice(null); setAccount(null); main.current?.scrollTo(0, 0); };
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
    const t = setInterval(idle, 5000);
    return () => { off.abort(); clearInterval(t); };
  }, [shut, load, trouble]);

  const pages = PAGES.filter((p) => RANK[data.role] >= RANK[p.needs]);
  const page = pages.find((p) => p.id === hash) ?? pages[0]!; // address mein kuch bhi likha ho, safha isi list se
  useEffect(() => { document.title = `${page.title} - Enclave Admin`; }, [page]);
  const desk = useMemo<Desk>(() => ({ data, me, photos, run, ask, open: setAccount }), [data, me, photos, run, ask]);
  const mine = data.accounts.find((a) => a.username === me);
  return (
    <DeskContext value={desk}>
      <div id="portal" className="portal" aria-busy={busy}>
        <aside>
          <a className="brand" href="#overview"><Logo /><span>Enclave</span><small>Admin</small></a>
          <nav aria-label="Admin pages">
            {pages.map((p) => <a key={p.id} href={`#${p.id}`} aria-current={p === page ? 'page' : undefined}><Icon name={p.icon} />{p.title}{p.id === 'reports' && data.reports.length > 0 && <b id="count" aria-label={count(data.reports.length, 'report')}>{data.reports.length}</b>}</a>)}
          </nav>
          <div className="mine"><Face username={me} name={mine?.name ?? me} /><span className="who"><strong dir="auto">{mine?.name ?? me}</strong><small>{ROLES[data.role]}</small></span>
            <Button id="lock" kind="icon" icon="lock" aria-label="Lock" title="Lock" onClick={() => shut('Locked. Enter your password to continue.')} /></div>
        </aside>
        <main ref={main} id="main">
          <header className="top"><h1>{page.title}</h1><span className="soft">Updated {clockText(loadedAt)}</span>
            <Button id="refresh" icon="refresh" disabled={busy} onClick={() => void run(async () => 'Up to date.')}>Refresh</Button><a className="button" href="/"><Icon name="out" />Open Enclave</a></header>
          <div id="view" key={page.id}><page.Page /></div>
        </main>
        <div className="notices" role="status">{notice && <p id="notice" className={notice.bad ? 'bad' : ''}><Icon name={notice.bad ? 'warn' : 'check'} /><span>{notice.text}</span><Button kind="icon" icon="close" aria-label="Close" onClick={() => setNotice(null)} /></p>}</div>
        {account && <Drawer key={account} username={account} close={() => setAccount(null)} />}
        {asking && <Ask {...asking} close={(answer) => { asking.done(answer); setAsking(null); }} />}
      </div>
    </DeskContext>
  );
}

/** word: yeh likhe baghair haan nahi ho sakti. password: jawab mein wohi jata hai. */
function Ask({ title, text, yes, danger, word, password, close }: Question & { close(answer: string | null): void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState('');
  useEffect(() => { box.current!.showModal(); (box.current!.querySelector<HTMLElement>('input') ?? box.current!.querySelector<HTMLElement>('#ask-no'))!.focus(); }, []);
  const ok = word ? typed.trim() === word : password ? !!typed : true;
  return (
    <dialog ref={box} id="ask" className="ask" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); close(null); }}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) close(password ? typed : 'yes'); }}>
        <h2 id="ask-title">{title}</h2>
        <p>{text}</p>
        {(word || password) && <label>{word ? <>Type <b>{word}</b> to confirm</> : 'Your password'}
          <input id="ask-word" type={password ? 'password' : 'text'} autoComplete={password ? 'current-password' : 'off'} autoCapitalize="none" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>}
        <div className="buttons"><Button id="ask-no" onClick={() => close(null)}>Cancel</Button><button id="ask-yes" className={`button main${danger ? ' danger' : ''}`} disabled={!ok}>{yes}</button></div>
      </form>
    </dialog>
  );
}
