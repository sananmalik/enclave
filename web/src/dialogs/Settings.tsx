import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as crypt from '../lib/crypto';
import { clock, hue, sizeText } from '../lib/format';
import { appLock, buzzing, lessData, photoQuality } from '../lib/local';
import { MOODS, moodNow, type MoodId } from '../lib/mood';
import { calm, toast } from '../lib/motion';
import { api, codeOf, errorText, failure } from '../lib/net';
import { session } from '../lib/session';
import { emptyShelf, MOST, shelfSize } from '../lib/shelf';
import { isWinter } from '../lib/snow';
import { choosePhoto, takePhoto, setBuzz, setCompact, setSnow, setStars } from '../state/actions';
import { dropPages, keptSize } from '../state/keep';
import { loadUsage, useUsage } from '../state/library';
import { health } from '../state/notify';
import { unsent } from '../state/outbox';
import { peer, photoOf, titleOf } from '../state/select';
import { ask, get, set, useApp, useMe, type SettingsPage } from '../state/store';
import { resync, saveProfile, setMood, signOut } from '../state/sync';
import { PAINTS, setSkin, SIZES, type Skin, type Theme } from '../state/theme';
import { Avatar, Button, Icon, Line, Toned } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { CodeStep } from '../ui/Code';
import { Row } from '../ui/fields';
import { useForm } from '../ui/form';
import { QualityPicker } from '../ui/Quality';
import { Recover } from '../ui/Recover';
import { AboutPage } from './About';
import { Install } from '../ui/Install';
import { needsHelp } from './Notifications';
import { canBuzz } from '../lib/haptic';
import { AutoDownload } from './AutoDownload';
import { birthdayText } from './Birthday';
import { AppLock } from './Lock';

const close = () => set({ settings: null });
const go = (settings: SettingsPage) => set({ settings });
let unsaved = false; // Profile badli hai aur Save nahi dabaya
/** Safha chhorne se pehle: likha hua khamoshi se zaya na ho. */
const leave = async (then: () => void) => {
  if (unsaved && document.querySelector<HTMLDialogElement>('#settings')?.open && !await ask('Your changes are not saved yet. Leave without saving?', 'Leave')) return;
  unsaved = false;
  then();
};
const home = () => go('home');
const TITLES: Record<SettingsPage, string> = { home: 'Settings', profile: 'Profile', look: 'Appearance', privacy: 'Privacy', storage: 'Storage and data', about: 'About' };

/** Pehle fehrist, phir har hissa apne safhe par. Escape aur phone ka back button safhe se fehrist par, aur wahan se bahar. */
export function Settings() {
  const page = useApp((s) => s.settings);
  return (
    <Dialog id="settings" className="page left" labelledby="settings-title" open={!!page} onClose={() => void leave(close)} onBack={() => void leave(get().settings === 'home' ? close : home)}>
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
  const first = page === 'home';
  return (
    <>
      <header className="page-head"><Button ref={top} className="icon" aria-label={first ? 'Close' : 'Back to settings'} data-close onClick={() => void leave(first ? close : home)}><Icon name="back" /></Button><h2 id="settings-title">{TITLES[page]}</h2></header>
      <div key={page} className={`settings-page${first ? '' : ' inner'}`}>
        {first ? <Home /> : page === 'profile' ? <Profile /> : page === 'look' ? <Appearance /> : page === 'privacy' ? <Privacy /> : page === 'storage' ? <Storage /> : <AboutPage />}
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
        {me.role && <AdminLine reports={server.reports} />}
        <Line id="settings-about" icon="info" tone={220} note={__VERSION__} onClick={() => go('about')}>About</Line>
        <Line id="logout" icon="exit" tone={25} danger onClick={() => void logout()}>Log out</Line>
      </div>
      <Install />
    </>
  );
}

/** Admin ka portal alag safha hai (src/admin), nayi tab mein aur sirf computer par. */
function AdminLine({ reports }: { reports: number }) {
  const note = reports ? <b className="alert">{reports} new {reports === 1 ? 'report' : 'reports'}</b> : null;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return <Line id="admin" icon="shield" tone={350} note={note ?? 'On a computer'} onClick={() => toast('Open Enclave on a computer to use the admin page.')}>Admin</Line>;
  return <a id="admin" className="line" href="/admin" target="_blank" rel="noopener"><Toned icon="shield" tone={350} /><span>Admin</span>{note && <small>{note}</small>}<Icon name="back" className="out" /></a>;
}

function Profile() {
  const me = useMe();
  const [picked, setPicked] = useState<string | null>(); // undefined: photo nahi chheri
  const [changed, setChanged] = useState(false);
  const photo = picked === undefined ? me.photo : picked;
  useEffect(() => setPicked(undefined), [me.photo, JSON.stringify(me.look)]); // character abhi mehfooz hua: purani chuni hui photo us ke upar na lage
  useEffect(() => { if (changed) document.activeElement?.closest('#profile-form input')?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }, [changed]); // Save ki patti us khaane ko na dhake jo abhi badla
  useEffect(() => { unsaved = changed; return () => { unsaved = false; }; }, [changed]);
  const use = (p: string | null) => { setPicked(p); setChanged(true); };
  const { busy, error, onSubmit } = useForm(async ({ name = '', about = '' }) => {
    if (!name.trim()) throw failure('bad_name');
    await saveProfile({ name: name.trim(), photo, about: about.trim() });
    unsaved = false;
    if (get().settings === 'profile') go('home');
    toast('Your profile is saved.');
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
        <EmailRow />
        <BirthdayRow />
        <div className="profile-save">{error}<button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
      {me.role !== 'owner' && <div className="lines"><Line id="delete-open" icon="bin" danger onClick={() => set({ settings: null, deleting: true })}>Delete my account</Line></div>}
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

/** Settings khuli rehti hain: naam mein likhi hui tabdeeli zaya na ho. Email band ho to kuch nahi. */
function EmailRow() {
  const { email } = useMe();
  if (email === undefined) return null;
  return (
    <fieldset className="birthday"><legend>Email</legend>
      <Button id="profile-email" className="pick-row" onClick={() => set({ email: true })}><span className="cut" dir={email ? 'ltr' : undefined}>{email || 'Add your email'}</span><Icon name="edit" /></Button>
      <p className="hint">Only for codes, if you forget your password. Your contacts do not see it.</p>
    </fieldset>
  );
}
function BirthdayRow() {
  const { birthday } = useMe();
  return (
    <fieldset className="birthday"><legend>Birthday</legend>
      <Button id="birthday-open" className="pick-row" onClick={() => set({ birthday: true })}><span>{birthday ? birthdayText(birthday) : 'Add your birthday'}</span><Icon name="edit" /></Button>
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
    <AppLock />
    <div className="lines">
      <h3>Security</h3>
      <Line id="password-open" icon="lock" onClick={() => set({ settings: null, password: true })}>Change password</Line>
      {me.email !== undefined && <Line id="email-open" icon="letter" note={me.email ? <span className="cut" dir="ltr">{me.email}</span> : <b className="alert">Not added</b>} onClick={() => set({ settings: null, email: true })}>Email</Line>}
      <Line id="devices-open" icon="grid" onClick={() => set({ settings: null, info: { view: 'devices' } })}>Logged-in devices</Line>
      <Line id="blocked" icon="block" note={blocked || 'None'} disabled={!blocked} onClick={() => set({ settings: null, info: { view: 'blocked' } })}>Blocked people</Line>
    </div>
    </>
  );
}

/** Meri kul jagah, aur kaun si chat kitni leti hai: dabane par us ki files, wahin se mitane ke liye. */
function Chats() {
  const { chats, used, most } = useUsage();
  const all = useApp((s) => s.chats);
  const known = useApp((s) => s.people);
  const me = useMe();
  const [every, setEvery] = useState(false);
  useEffect(() => { void loadUsage(); }, []);
  if (!chats) return null;
  const rows = chats.flatMap((u) => { const chat = all.get(u.chat); return chat ? [{ chat, bytes: u.bytes }] : []; });
  const s = { me, people: known };
  return (
    <div id="chat-storage" className="lines">
      <h3>Files in your chats</h3>
      <div className="library-use flat"><div className="library-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, used / (most || 1))})` }} /></div>
        <p className="library-key"><span id="quota">You have used {used ? sizeText(used) : '0 MB'} of {sizeText(most).replace('.0', '')}</span></p></div>
      {(every ? rows : rows.slice(0, 4)).map(({ chat, bytes }) => (
        <Button key={chat.id} className="person" data-use={chat.id} onClick={() => set({ info: { view: 'library', chat: chat.id, root: true } })}>
          <Avatar photo={photoOf(s, chat)} seed={chat.id} face={peer(s, chat)?.username} group={chat.kind === 'group'} className="small" /><strong className="grow cut" dir="auto">{titleOf(s, chat)}</strong><small>{sizeText(bytes)}</small>
        </Button>
      ))}
      {rows.length > 4 && !every && <Line icon="down" onClick={() => setEvery(true)}>Show all {rows.length} chats</Line>}
      <p className="hint privacy-note">{rows.length ? 'Open a chat to see and delete its photos, files and links.' : 'Photos and files from your chats are listed here.'}</p>
    </div>
  );
}

function Storage() {
  const on = useApp((s) => s.lessData);
  const server = useApp((s) => s.server);
  const [size, setSize] = useState<{ chats: number; bytes: number } | null>(null);
  const [quality, setQuality] = useState(photoQuality.get);
  const [files, setFiles] = useState(shelfSize);
  const clearFiles = async () => {
    if (!await ask('Clear the photos, videos and files saved on this device? They stay in your chats and load again when you open them.', 'Clear')) return;
    emptyShelf();
    setFiles(shelfSize());
    toast('Saved photos and files cleared from this device.');
  };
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
        <p className="line"><Icon name="photo" /><span id="kept-files">Photos, videos and files</span><small>{files.files ? sizeText(files.bytes) : 'None'}</small></p>
        <Line id="clear-files" icon="bin" disabled={!files.files} onClick={() => void clearFiles()}>Clear saved photos and files</Line>
        <p className="hint privacy-note">What you have already opened, kept encrypted so that it opens at once and uses no data again. Up to {MOST / 1048576} MB, then the oldest are removed. View-once photos are never kept.</p>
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
      <Chats />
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
  const [forgot, setForgot] = useState(false);
  const mail = useMe().email;
  const open = session.get();
  if (forgot && open) return <div className="recover-in"><Recover open={open} onBack={() => setForgot(false)} onDone={() => { set({ password: false }); toast('Password changed. Other devices were logged out.'); }} /></div>;
  return <CurrentPassword onForgot={mail ? () => setForgot(true) : undefined} />;
}
function CurrentPassword({ onForgot }: { onForgot?: () => void }) {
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
      {onForgot && <Button id="password-forgot" className="link" onClick={onForgot}>I forgot it</Button>}
      <label>New password <input name="next" type="password" autoComplete="new-password" /></label>
      <label>New password again <input name="again" type="password" autoComplete="new-password" /></label>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button><Button className="quiet" data-close onClick={() => set({ password: false })}>Cancel</Button></div>
    </form>
  );
}

/** Email lagana ya badalna. Password dobara, phir naye pate par aaya hua code. */
export function EmailAddress() {
  const open = useApp((s) => s.email);
  return (
    <Dialog id="email-dialog" className="bottom" labelledby="email-title" open={open} onClose={() => set({ email: false })}>{open && <EmailForm />}</Dialog>
  );
}
function EmailForm() {
  const now = useMe().email;
  const [sent, setSent] = useState<{ email: string; authKey: string; ticket: string } | null>(null);
  const [email, setEmail] = useState('');
  const send = async (to: string, authKey: string) => { const { ticket } = await api<{ ticket: string }>('email-code', { email: to, authKey }); setSent({ email: to, authKey, ticket }); };
  const { busy, error, onSubmit } = useForm(async ({ password = '' }) => {
    const to = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(to)) throw failure('bad_email');
    const { salt } = await api<{ salt: string }>('salt', { username: get().me!.username });
    await send(to, crypt.loginKeys(password, salt).authKey);
  });
  if (sent) return (
    <CodeStep title="Check your email" onBack={() => setSent(null)} onAgain={() => send(sent.email, sent.authKey)}
      onCode={async (code) => {
        await api('email-set', { ticket: sent.ticket, code });
        await resync();
        set({ email: false });
        toast(now ? 'Email changed.' : 'Email added. You can now set a new password if you forget yours.');
      }}>
      We sent a 6-digit code to <b dir="ltr">{sent.email}</b>
    </CodeStep>
  );
  return (
    <form id="email-form" noValidate onSubmit={onSubmit}>
      <h2 id="email-title">{now ? 'Change email' : 'Add your email'}</h2>
      <p className="hint">{now ? <>Now it is <b dir="ltr">{now}</b>. We tell that address about the change.</> : 'If you forget your password, we send a code to it. Your contacts do not see it. Admins see only a hint, like n•••d@gmail.com, and only the owner of this server can open the whole address.'}</p>
      <Row name="email" label={now ? 'New email' : 'Email'} type="email" inputMode="email" autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
      <Row name="password" label="Your password" type="password" autoComplete="current-password" />
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button><Button className="quiet" data-close onClick={() => set({ email: false })}>Cancel</Button></div>
    </form>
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
    signOut(true);
  });
  return (
    <form id="delete-form" noValidate onSubmit={onSubmit}>
      <h2 id="delete-title">Delete my account</h2>
      <p className="hint">Your account, your messages and your files are removed from the server for good. A group you own passes to one of its admins, or to its oldest member. This cannot be undone.</p>
      <label>Password <input name="password" type="password" autoComplete="current-password" /></label>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? 'Deleting…' : 'Delete account'}</button><Button className="quiet" data-close onClick={() => set({ deleting: false })}>Cancel</Button></div>
    </form>
  );
}
