import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as crypt from '../lib/crypto';
import { clock, hue, sizeText } from '../lib/format';
import { appLock, buzzing, lessData, LOCK_AFTERS, lockAfter, lockFails, photoQuality, waitAfter } from '../lib/local';
import { daysIn, MOODS, moodNow, readBirthday, type MoodId } from '../lib/mood';
import { toast } from '../lib/motion';
import { api, codeOf, errorText, failure } from '../lib/net';
import { isWinter } from '../lib/snow';
import { checkPin, choosePhoto, lockNow, takePhoto, removePin, setBuzz, setCompact, setPin, setSnow, setStars } from '../state/actions';
import { dropPages, keptSize } from '../state/keep';
import { health } from '../state/notify';
import { unsent } from '../state/outbox';
import { ask, get, set, useApp, useMe, type SettingsPage } from '../state/store';
import { resync, saveProfile, setMood, signOut } from '../state/sync';
import { PAINTS, setSkin, SIZES, type Skin, type Theme } from '../state/theme';
import { Avatar, Button, Icon, Line } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { useForm } from '../ui/form';
import { QualityPicker } from '../ui/Quality';
import { AboutPage } from './About';
import { Install } from '../ui/Install';
import { needsHelp } from './Notifications';
import { canBuzz } from '../lib/haptic';
import { AutoDownload } from './AutoDownload';

const close = () => set({ settings: null });
const go = (settings: SettingsPage) => set({ settings });
const TITLES: Record<SettingsPage, string> = { home: 'Settings', profile: 'Profile', look: 'Appearance', privacy: 'Privacy', storage: 'Storage and data', about: 'About' };

/** Pehle fehrist, phir har hissa apne safhe par. Escape aur phone ka back button safhe se fehrist par, aur wahan se bahar. */
export function Settings() {
  const page = useApp((s) => s.settings);
  return (
    <Dialog id="settings" className="page left" labelledby="settings-title" open={!!page} onClose={close} onBack={() => (get().settings === 'home' ? close() : go('home'))}>
      {page && <Pages page={page} />}
    </Dialog>
  );
}
function Pages({ page }: { page: SettingsPage }) {
  const was = useRef(page);
  const top = useRef<HTMLButtonElement>(null);
  // Safha badle to upar se shuru, aur keyboard wahin: andar jate waqt back par, wapas aate waqt usi qataar par.
  useLayoutEffect(() => {
    if (was.current === page) return;
    const from = page === 'home' ? document.getElementById(`settings-${was.current}`) : null;
    was.current = page;
    top.current!.closest('dialog')!.scrollTop = 0;
    (from ?? top.current!).focus({ preventScroll: !from });
  }, [page]);
  const home = page === 'home';
  return (
    <>
      <header className="page-head"><Button ref={top} className="icon" aria-label={home ? 'Close' : 'Back to settings'} data-close onClick={() => (home ? close() : go('home'))}><Icon name="back" /></Button><h2 id="settings-title">{TITLES[page]}</h2></header>
      <div key={page} className={`settings-page${home ? '' : ' inner'}`}>
        {home ? <Home /> : page === 'profile' ? <Profile /> : page === 'look' ? <Appearance /> : page === 'privacy' ? <Privacy /> : page === 'storage' ? <Storage /> : <AboutPage />}
      </div>
    </>
  );
}

const MODES: [Theme, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
const COLOUR_NAMES: Record<Skin['paint'], string> = { enclave: 'Enclave', ocean: 'Ocean', forest: 'Forest', grape: 'Grape', rose: 'Rose', clay: 'Clay' };
const SIZE_NAMES: Record<Skin['text'], string> = { small: 'Small', normal: 'Normal', large: 'Large', huge: 'Largest' };

function Home() {
  const me = useMe();
  const server = useApp((s) => s.server);
  const starred = useApp((s) => Object.keys(s.stars).length);
  const skin = useApp((s) => s.skin);
  const [now] = useState(health);
  const [locked] = useState(() => !!appLock.get());
  const logout = async () => {
    if (unsent() && !await ask('Some messages have not been sent yet. Log out anyway?', 'Log out')) return;
    try {
      await api('logout', {});
    } catch (e) {
      if (codeOf(e) === 'offline') return toast(errorText(e));
    }
    signOut();
  };
  return (
    <>
      <section className={`me-hero k${me.look?.colour ?? hue(me.username)}`}>
        <Button id="settings-profile" className="me-card" onClick={() => go('profile')}>
          <Avatar photo={me.photo} seed={me.username} />
          <span className="row-main"><strong className="cut" dir="auto">{me.name}</strong><small className="cut" dir="auto">{me.about || `@${me.username}`}</small><span className="me-edit"><Icon name="edit" />Edit profile</span></span>
        </Button>
        <MoodPick />
      </section>
      <div className="lines group">
        <Line id="settings-look" icon="sun" tone={300} note={COLOUR_NAMES[skin.paint]} onClick={() => go('look')}>Appearance</Line>
        <Line id="notify-open" icon="bell" tone={55} note={needsHelp(now) ? <b className="alert">Needs attention</b> : now.allowed ? 'On' : 'Off'} onClick={() => set({ settings: null, info: { view: 'notifications' } })}>Notifications</Line>
        <Line id="settings-privacy" icon="lock" tone={155} note={locked ? 'App lock on' : ''} onClick={() => go('privacy')}>Privacy</Line>
        <Line id="settings-storage" icon="folder" tone={255} onClick={() => go('storage')}>Storage and data</Line>
      </div>
      <div className="lines group">
        <Line id="starred" icon="star" tone={80} note={starred || ''} onClick={() => set({ settings: null, info: { view: 'starred' } })}>Starred messages</Line>
        {me.isAdmin && <Line id="admin" icon="shield" tone={350} note={server.reports ? <b className="alert">{server.reports} new {server.reports === 1 ? 'report' : 'reports'}</b> : ''}
          onClick={() => set({ settings: null, info: { view: 'admin' } })}>Admin</Line>}
        <Install className="line-install" />
        <Line id="settings-about" icon="info" tone={220} note={__VERSION__} onClick={() => go('about')}>About</Line>
        <Line id="logout" icon="exit" tone={25} danger onClick={() => void logout()}>Log out</Line>
      </div>
    </>
  );
}

function Profile() {
  const me = useMe();
  const [picked, setPicked] = useState<string | null>(); // undefined: photo nahi chheri
  const [changed, setChanged] = useState(false);
  const photo = picked === undefined ? me.photo : picked;
  useEffect(() => setPicked(undefined), [me.photo, JSON.stringify(me.look)]); // character abhi mehfooz hua: purani chuni hui photo us ke upar na lage
  const use = (p: string | null) => { setPicked(p); setChanged(true); };
  const { busy, error, onSubmit } = useForm(async ({ name = '', about = '', day = '', month = '' }) => {
    if (!name.trim()) throw failure('bad_name');
    if (!day !== !month) throw failure('bad_birthday');
    await saveProfile({ name: name.trim(), photo, about: about.trim(), birthday: readBirthday({ day: Number(day), month: Number(month) }) });
    go('home');
    await resync();
  });
  return (
    <>
      <form id="profile-form" className={`profile${changed ? ' changed' : ''}`} noValidate onSubmit={onSubmit} onInput={() => setChanged(true)}>
        <Button id="my-photo" className="photo-pick" aria-label="Change your photo" onClick={() => choosePhoto(use)}>
          <Avatar photo={photo} seed={me.username} className="big" /><span className="pen"><Icon name="camera" /></span></Button>
        <div className="row"><Button id="photo-take" className="quiet" onClick={() => takePhoto(use)}>Take a photo</Button><Button id="character-open" className="quiet" onClick={() => set({ character: true })}>{photo ? 'Use a character' : 'Edit character'}</Button>
          {photo && <Button id="photo-remove" className="quiet" onClick={() => use(null)}>Remove photo</Button>}</div>
        <p id="my-username" className="hint">@{me.username}</p>
        <label>Name <input name="name" maxLength={40} autoComplete="off" defaultValue={me.name} /></label>
        <AboutMe onChange={() => setChanged(true)} />
        <BirthdayPick />
        {error}
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
      {!me.isAdmin && <div className="lines"><Line id="delete-open" icon="bin" danger onClick={() => set({ settings: null, deleting: true })}>Delete my account</Line></div>}
    </>
  );
}

const HOUR = 3_600_000;
const LASTS: [string, number | null][] = [['1 hour', HOUR], ['8 hours', 8 * HOUR], ['No end', null]];
/** Aaj kaisa hai: aik dabane se apna kirdaar badal jata hai, aur doston ki list mein bhi. */
function MoodPick() {
  const me = useMe();
  const now = useApp((s) => moodNow(s.me?.mood));
  const [lasts, setLasts] = useState(() => { const until = now && me.mood!.until; return until === null && now ? 2 : until && until - Date.now() <= HOUR ? 0 : 1; });
  const until = me.mood?.until;
  const pick = (id: MoodId | null, i = lasts) => {
    const time = LASTS[i]![1];
    setMood(id && { id, until: time && Date.now() + time }).catch((e: unknown) => toast(errorText(e)));
  };
  return (
    <section className="mood" aria-label="Your mood">
      <h3 aria-live="polite">{now ? <><strong>{MOODS[now]}</strong>{until ? ` until ${clock(until)}` : ' until you change it'}</> : 'How are you today?'}</h3>
      <div className="mood-tiles" role="group" aria-label="Mood">
        {([null, ...Object.keys(MOODS)] as (MoodId | null)[]).map((id) => (
          <Button key={id ?? 'none'} data-mood={id ?? 'none'} aria-pressed={now === id} aria-label={id ? MOODS[id] : 'No mood'} title={id ? MOODS[id] : 'No mood'} onClick={() => { if (now !== id) pick(id); }}><Avatar seed={me.username} look={me.look} mood={id} /></Button>
        ))}
      </div>
      {now && <fieldset id="mood-lasts" className="segments"><legend>Show it for</legend>
        {LASTS.map(([label], i) => <label key={label}><input type="radio" name="mood-lasts" value={label} checked={lasts === i} onChange={() => { setLasts(i); pick(now, i); }} /><span>{label}</span></label>)}
      </fieldset>}
    </section>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function BirthdayPick() {
  const me = useMe();
  const [day, setDay] = useState(me.birthday?.day ?? 0);
  const [month, setMonth] = useState(me.birthday?.month ?? 0);
  const days = month ? daysIn(month) : 31;
  return (
    <fieldset className="birthday"><legend>Birthday</legend>
      <select name="day" aria-label="Day" value={day || ''} onChange={(e) => setDay(Number(e.target.value))}><option value="">Day</option>{Array.from({ length: days }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
      <select name="month" aria-label="Month" value={month || ''} onChange={(e) => { const m = Number(e.target.value); setMonth(m); if (m && day > daysIn(m)) setDay(0); }}><option value="">Month</option>{MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}</select>
      <p className="hint">Your character wears a party hat that day. Your contacts and people in your groups can see it. No year is saved.</p>
    </fieldset>
  );
}

const ABOUTS = ['Available', 'Busy', 'At work', 'Studying', 'In a meeting', 'Sleeping', 'Urgent messages only'];
/** Do lafz apne bare mein: contacts ko meri profile par dikhte hain. Taiyar jumla dabane se khana bhar jata hai. */
function AboutMe({ onChange }: { onChange(): void }) {
  const me = useMe();
  const [text, setText] = useState(me.about);
  return (
    <>
      <label>About <input name="about" maxLength={120} dir="auto" placeholder="A few words about you" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="about-picks" role="group" aria-label="Ready-made texts">
        {ABOUTS.map((t) => <Button key={t} aria-pressed={text === t} onClick={() => { setText(text === t ? '' : t); onChange(); }}>{t}</Button>)}
      </div>
    </>
  );
}

function Appearance() {
  const { theme, paint, black, text } = useApp((s) => s.skin);
  const compact = useApp((s) => s.compact);
  const snow = useApp((s) => s.snow);
  const stars = useApp((s) => s.starry);
  const [felt, setFelt] = useState(buzzing.get);
  const winter = useApp((s) => isWinter(s.today));
  const me = useMe();
  return (
    <>
      <div className={`sample k${me.look?.colour ?? hue(me.username)}`} aria-hidden="true">
        <Avatar photo={me.photo} seed={me.username} /><p>This is how your messages look.</p><p className="mine">Perfect, I like it!</p>
      </div>
      <fieldset id="text-size" className="segments four"><legend>Text size</legend>
        {SIZES.map((value) => <label key={value}><input type="radio" name="text-size" value={value} checked={text === value} onChange={() => setSkin({ text: value })} /><span>{SIZE_NAMES[value]}</span></label>)}
      </fieldset>
      <fieldset id="paints" className="segments"><legend>Colours</legend>
        {PAINTS.map((value) => <label key={value}><input type="radio" name="paint" value={value} checked={paint === value} onChange={() => setSkin({ paint: value })} /><span data-paint={value}><i /><i />{COLOUR_NAMES[value]}</span></label>)}
      </fieldset>
      <fieldset id="appearance" className="segments"><legend>Light or dark</legend>
        {MODES.map(([value, label]) => <label key={value}><input type="radio" name="theme" value={value} checked={theme === value} onChange={() => setSkin({ theme: value })} /><span>{label}</span></label>)}
      </fieldset>
      <Button id="black" className="line" role="switch" aria-checked={black} disabled={theme === 'light'} onClick={() => setSkin({ black: !black })}>
        <Icon name="sun" /><span>Pure black when dark</span><i className="switch" /></Button>
      <p className="hint privacy-note">Easier on the eyes at night, and saves battery on AMOLED screens.</p>
      <fieldset id="list-size" className="segments two"><legend>Chat list</legend>
        {([[false, 'Large'], [true, 'Compact']] as const).map(([value, label]) => (
          <label key={label}><input type="radio" name="list-size" value={label} checked={compact === value} onChange={() => setCompact(value)} /><span>{label}</span></label>
        ))}
      </fieldset>
      <Button id="stars" className="line" role="switch" aria-checked={stars} disabled={theme === 'light'} onClick={() => setStars(!stars)}><Icon name="star" /><span>Stars on the home screen when dark</span><i className="switch" /></Button>
      {winter && <Button id="snow" className="line" role="switch" aria-checked={snow} onClick={() => setSnow(!snow)}><Icon name="snow" /><span>Winter snow on the home screen</span><i className="switch" /></Button>}
      {canBuzz() && <Button id="buzz" className="line" role="switch" aria-checked={felt} onClick={() => { setBuzz(!felt); setFelt(!felt); }}><Icon name="bell" /><span>Vibrate on touch</span><i className="switch" /></Button>}
      <p className="hint privacy-note">Appearance is saved on this device only.</p>
    </>
  );
}

/** Dono taraf barabar: jo chhupata hai woh doosron ka bhi nahi dekhta. */
function Privacy() {
  const me = useMe();
  const [busy, setBusy] = useState(false);
  const save = async (change: { hidePresence?: boolean; noReceipts?: boolean; hideTyping?: boolean }) => {
    setBusy(true);
    try {
      await api('privacy', { hidePresence: me.hidePresence, noReceipts: me.noReceipts, hideTyping: me.hideTyping, ...change });
      await resync();
    } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  };
  const blocked = useApp((s) => s.server.blocked.length);
  const lockOn = useApp((s) => s.lockOn);
  return (
    <>
    <div id="privacy" className="lines">
      <h3>What others can see</h3>
      <Button id="hide-presence" className="line" role="switch" aria-checked={me.hidePresence} disabled={busy} onClick={() => void save({ hidePresence: !me.hidePresence })}>
        <Icon name="eye" /><span>Hide online and last seen</span><i className="switch" /></Button>
      <Button id="no-receipts" className="line" role="switch" aria-checked={me.noReceipts} disabled={busy} onClick={() => void save({ noReceipts: !me.noReceipts })}>
        <Icon name="two" /><span>Turn off read receipts</span><i className="switch" /></Button>
      <Button id="hide-typing" className="line" role="switch" aria-checked={me.hideTyping} disabled={busy} onClick={() => void save({ hideTyping: !me.hideTyping })}>
        <Icon name="edit" /><span>Hide "typing…"</span><i className="switch" /></Button>
      <p className="hint privacy-note">If you hide online and last seen or read receipts, you cannot see them for other people either.</p>
    </div>
    <div id="app-lock" className="lines">
      <h3>App lock</h3>
      <Line id="pin-open" icon="shield" note={lockOn ? 'On' : 'Off'} onClick={() => set({ settings: null, pin: true })}>{lockOn ? 'Turn off app lock' : 'Turn on app lock'}</Line>
      {lockOn && <>
        <Line id="lock-now" icon="lock" onClick={lockNow}>Lock now</Line>
        <label className="lock-after">Lock after being away for
          <select defaultValue={lockAfter.get()} onChange={(e) => lockAfter.set(Number(e.target.value))}>
            {LOCK_AFTERS.map((ms) => <option key={ms} value={ms}>{AFTER_LABELS[ms]}</option>)}
          </select>
        </label>
        <p className="hint privacy-note">You can also lock from the lock button next to the snow at the top of your chats.</p>
      </>}
    </div>
    <div className="lines">
      <h3>Security</h3>
      <Line id="password-open" icon="lock" onClick={() => set({ settings: null, password: true })}>Change password</Line>
      <Line id="devices-open" icon="grid" onClick={() => set({ settings: null, info: { view: 'devices' } })}>Logged-in devices</Line>
      <Line id="blocked" icon="block" note={blocked || 'None'} disabled={!blocked} onClick={() => set({ settings: null, info: { view: 'blocked' } })}>Blocked people</Line>
    </div>
    </>
  );
}

function Storage() {
  const on = useApp((s) => s.lessData);
  const server = useApp((s) => s.server);
  const [size, setSize] = useState<{ chats: number; bytes: number } | null>(null);
  const [quality, setQuality] = useState(photoQuality.get);
  const measure = () => keptSize().then(setSize, () => {}); // private window mein yeh jagah hoti hi nahi
  useEffect(() => { void measure(); }, []);
  const clear = async () => {
    if (!await ask('Clear the chats saved on this device? Nothing is deleted from your account. Until you open a chat again with internet, it cannot be read offline.', 'Clear')) return;
    try {
      await dropPages();
      toast('Saved chats cleared from this device.');
    } catch { toast('The saved chats could not be cleared. Try again.'); }
    await measure();
  };
  return (
    <>
      <div className="lines">
        <h3>On this device</h3>
        <p className="line"><Icon name="save" /><span id="kept">Chats saved for offline reading</span><small>{size ? (size.chats ? sizeText(size.bytes) : 'None') : ''}</small></p>
        <Line id="clear-kept" icon="bin" disabled={!size?.chats} onClick={() => void clear()}>Clear saved chats</Line>
        <p className="hint privacy-note">The latest messages of your recent chats, kept encrypted so that Enclave opens quickly and works offline.</p>
      </div>
      <div id="photo-quality" className="lines">
        <h3>Sending</h3>
        <QualityPicker value={quality} onPick={(q) => { photoQuality.set(q); setQuality(q); }} />
      </div>
      <div id="data-use" className="lines">
        <Button id="less-data" className="line" role="switch" aria-checked={on} onClick={() => { lessData.set(!on); set({ lessData: !on }); }}>
          <Icon name="photo" /><span>Use less data</span><i className="switch" /></Button>
        <p className="hint privacy-note">Nothing in chats loads until you tap it, and chats are not loaded ahead of time. For this device only.</p>
      </div>
      <AutoDownload />
      <div className="lines">
        <h3>On the server</h3>
        <p className="line"><Icon name="clock" /><span id="ttl">{server.ttlDays ? `Messages are deleted automatically after ${server.ttlDays} days.` : 'Messages are kept until you delete them.'}</span></p>
        <p className="line"><Icon name="file" /><span>Largest file you can send</span><small>{sizeText(server.maxFile)}</small></p>
      </div>
    </>
  );
}

export function ChangePassword() {
  const open = useApp((s) => s.password);
  return (
    <Dialog id="password-dialog" className="bottom" labelledby="password-title" open={open} onClose={() => set({ password: false })}>{open && <PasswordForm />}</Dialog>
  );
}
function PasswordForm() {
  const { busy, error, onSubmit } = useForm(async ({ current = '', next = '', again = '' }) => {
    if (next.length < 10) throw failure('local', 'Use a new password of at least 10 characters.');
    if (next !== again) throw failure('local', 'The new passwords do not match.');
    if (next === current) throw failure('local', 'Choose a password different from the current one.');
    const me = get().me!;
    const { salt } = await api<{ salt: string }>('salt', { username: me.username });
    const fresh = crypt.rewrap(next, me.secretKey);
    try {
      const { loggedOut } = await api<{ loggedOut: number }>('password', { authKey: crypt.loginKeys(current, salt).authKey, salt: fresh.salt, newAuthKey: fresh.authKey, wrappedKey: fresh.wrappedKey });
      set({ password: false });
      toast(loggedOut ? `Password changed. ${loggedOut === 1 ? 'Your other device was' : `${loggedOut} other devices were`} logged out.` : 'Password changed.');
    } catch (e) {
      if (codeOf(e) === 'bad_password') throw failure('local', 'The current password is not correct.');
      throw e;
    }
  });
  return (
    <form id="password-form" noValidate onSubmit={onSubmit}>
      <h2 id="password-title">Change password</h2>
      <p className="hint">Your messages stay readable. Other devices are logged out and need the new password.</p>
      <label>Current password <input name="current" type="password" autoComplete="current-password" /></label>
      <label>New password <input name="next" type="password" autoComplete="new-password" /></label>
      <label>New password again <input name="again" type="password" autoComplete="new-password" /></label>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button><Button className="quiet" data-close onClick={() => set({ password: false })}>Cancel</Button></div>
    </form>
  );
}

/** App lock: PIN lagana ya hatana. */
export function PinDialog() {
  const open = useApp((s) => s.pin);
  return <Dialog id="pin-dialog" className="bottom" labelledby="pin-title" open={open} onClose={() => set({ pin: false })}>{open && <PinForm />}</Dialog>;
}
const AFTER_LABELS: Record<(typeof LOCK_AFTERS)[number], string> = { 0: 'Right away', 60_000: '1 minute', 300_000: '5 minutes', 900_000: '15 minutes' };
function PinForm() {
  const has = appLock.get() !== null;
  const { busy, error, onSubmit } = useForm(async ({ current = '', pin = '', again = '' }) => {
    if (has) {
      if (!checkPin(current)) throw failure('local', 'That PIN is not correct.');
      removePin();
      return set({ pin: false });
    }
    if (!/^\d{4,8}$/.test(pin)) throw failure('local', 'Use 4 to 8 digits.');
    if (pin !== again) throw failure('local', 'The PINs do not match.');
    setPin(pin);
    set({ pin: false });
  });
  return (
    <form id="pin-form" noValidate onSubmit={onSubmit}>
      <h2 id="pin-title">App lock</h2>
      {has ? <>
        <p className="hint">Enter your PIN to turn app lock off.</p>
        <label>PIN <input name="current" type="password" inputMode="numeric" autoComplete="off" maxLength={8} /></label>
      </> : <>
        <p className="hint">Enclave asks for this PIN when it opens, and after you have been away for a while. Once it is on, choose how long in Settings, Privacy. It is kept on this device only. If you forget it, log out and log in again.</p>
        <label>New PIN (4 to 8 digits) <input name="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={8} /></label>
        <label>PIN again <input name="again" type="password" inputMode="numeric" autoComplete="off" maxLength={8} /></label>
      </>}
      {error}
      <div className="row"><button className="primary" disabled={busy}>{has ? 'Turn off' : 'Turn on'}</button><Button className="quiet" data-close onClick={() => set({ pin: false })}>Cancel</Button></div>
    </form>
  );
}

/** Taale ka parda. Modal dialog, taake khule hue dabbon ke bhi upar aaye aur peeche keyboard se bhi kuch na chale. */
export function LockScreen() {
  const locked = useApp((s) => s.locked && s.phase === 'app');
  const [error, setError] = useState('');
  const [until, setUntil] = useState(() => lockFails.get().until); // ghalat PIN ke baad kab tak ruka hai
  const [now, setNow] = useState(() => Date.now());
  const ref = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  const waiting = left > 0;
  useEffect(() => {
    let away = 0;
    const watch = () => {
      if (document.hidden) away = Date.now();
      else if (away && Date.now() - away >= lockAfter.get() && appLock.get()) set({ locked: true });
    };
    document.addEventListener('visibilitychange', watch);
    return () => document.removeEventListener('visibilitychange', watch);
  }, []);
  useLayoutEffect(() => {
    if (locked) ref.current!.showModal(); else ref.current!.close();
  }, [locked]);
  useEffect(() => {
    if (!waiting) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [waiting]);
  useEffect(() => { if (locked && !waiting) box.current?.focus(); }, [locked, waiting]); // intezar khatam: dobara likhne ki jagah
  const unlock = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (waiting) return;
    const field = e.currentTarget.elements.namedItem('pin') as HTMLInputElement;
    if (checkPin(field.value)) { lockFails.clear(); setUntil(0); setError(''); set({ locked: false }); return; }
    const n = lockFails.get().n + 1;
    const wait = waitAfter(n);
    const end = wait ? Date.now() + wait : 0;
    lockFails.set({ n, until: end });
    setUntil(end);
    setNow(Date.now());
    setError('That PIN is not correct.');
    field.value = '';
  };
  const forgot = async () => {
    if (await ask('Logging out signs you out, clears the chats saved on this device and turns off app lock. You can log in again with your password. Continue?', 'Log out')) signOut();
  };
  return ( // do dafa Escape par browser poochhe baghair band kar deta hai: foran wapas
    <dialog id="lock" ref={ref} className="lock" aria-labelledby="lock-title" onCancel={(e) => e.preventDefault()} onClose={() => { if (get().locked && !ref.current?.open) ref.current?.showModal(); }}>
      {locked && (
        <form className="lock-box" onSubmit={unlock}>
          <h2 id="lock-title">Enclave is locked</h2>
          <label>PIN <input name="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={8} autoFocus ref={box} disabled={waiting} /></label>
          <p className="error" role="alert">{error}</p>
          {waiting && <p className="hint">Too many wrong tries. Wait {left < 60 ? `${left} s` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}.</p>}
          <button className="primary" disabled={waiting}>Unlock</button>
          <Button className="quiet" onClick={() => void forgot()}>Forgot PIN? Log out</Button>
        </form>
      )}
    </dialog>
  );
}

export function DeleteAccount() {
  const open = useApp((s) => s.deleting);
  return (
    <Dialog id="delete-dialog" className="bottom" labelledby="delete-title" open={open} onClose={() => set({ deleting: false })}>{open && <DeleteForm />}</Dialog>
  );
}
function DeleteForm() {
  const { busy, error, onSubmit } = useForm(async ({ password = '' }) => {
    const { salt } = await api<{ salt: string }>('salt', { username: get().me!.username });
    await api('delete-account', { authKey: crypt.loginKeys(password, salt).authKey });
    signOut();
  });
  return (
    <form id="delete-form" noValidate onSubmit={onSubmit}>
      <h2 id="delete-title">Delete my account</h2>
      <p className="hint">Your account, your messages and your files are removed from the server for good. This cannot be undone.</p>
      <label>Password <input name="password" type="password" autoComplete="current-password" /></label>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? 'Deleting…' : 'Delete account'}</button><Button className="quiet" data-close onClick={() => set({ deleting: false })}>Cancel</Button></div>
    </form>
  );
}
