import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import * as crypt from '../lib/crypto';
import { codeFrom, isUsername } from '../lib/format';
import { buzz } from '../lib/haptic';
import { lookAt } from '../lib/life';
import { mine } from '../lib/mine';
import { move, toast } from '../lib/motion';
import { api, codeOf, errorText, failure } from '../lib/net';
import { session, type Session } from '../lib/session';
import { contacts } from '../state/select';
import { get, set, useApp } from '../state/store';
import { start } from '../state/sync';
import { Avatar, Button, Doing, Icon, Logo, Wordmark } from '../ui/basics';
import { CodeStep } from '../ui/Code';
import { MIN, Password, Row, type Field } from '../ui/fields';
import { useForm } from '../ui/form';
import { GetApp, inApp } from '../ui/Install';
import { Recover } from '../ui/Recover';
import { Crowd, type Feel, type Spot } from './Crowd';

class Wrong extends Error { constructor(readonly field: Field, message: string) { super(message); } }
const FIELD_OF: Record<string, Field> = { bad_name: 'name', bad_username: 'username', username_taken: 'username', bad_login: 'password', bad_invite: 'invite', bad_email: 'email', mail_failed: 'email' };

function Username({ wrong, fresh, value, onValue }: { wrong?: string; fresh?: boolean; value: string; onValue(v: string): void }) {
  const ok = isUsername(value);
  return (
    <Row name="username" label="Username" wrong={wrong} autoComplete="username" maxLength={20} enterKeyHint="next" value={value}
      // Phone khud bara harf ya akhir mein khali jagah laga deta hai: username mein dono nahi hote.
      onChange={(e) => onValue(e.target.value.toLowerCase().replace(/\s/g, ''))}
      hint={fresh && (ok ? <>Friends add you as <b>{value}</b></> : /[^a-z0-9_]/.test(value) ? 'Use only a-z, 0-9 and _' : '3 to 20 characters: a-z, 0-9 and _')}
      side={fresh && value && <Avatar key={ok ? value : 'nap'} seed={value} asleep={!ok} className="tiny mine-to-be" />} />
  );
}
/** Link se aaye to code dikhane ki zaroorat nahi; khula server ho to khana sirf maangne par. */
function Invite({ wrong }: { wrong?: string }) {
  const code = useApp((s) => s.inviteCode);
  const joinOpen = useApp((s) => s.joinOpen);
  const [open, setOpen] = useState(false);
  if (code && !open && !wrong) {
    return (
      <p id="invited" className="invited"><Icon name="one" /><span>Your invite is added</span><input type="hidden" name="invite" value={code} />
        <Button className="link" onClick={() => setOpen(true)}>Change</Button></p>
    );
  }
  if (!code && joinOpen && !open && !wrong) return <Button id="invite-open" className="link" onClick={() => setOpen(true)}>I have an invite link</Button>;
  return <Row key={code} name="invite" label={joinOpen ? 'Invite link (optional)' : 'Invite link or code'} wrong={wrong} defaultValue={code} required={!joinOpen} autoComplete="off" enterKeyHint="done" autoFocus={open} hint={!joinOpen && 'Ask the person who runs this server for one'} />;
}

type Wrongs = Partial<Record<Field, string>>;
const mouse = () => matchMedia('(pointer: fine)').matches;
/** Dono forms saath rehte hain taake ek se doosre par jane se likha hua na mite. */
function AuthForm({ id, away, title, label, busyLabel, children, action, onFeel }: {
  id: 'login' | 'signup'; away: boolean; title: string; label: string; busyLabel: string; children(wrongs: Wrongs): ReactNode;
  action(values: Record<string, string>): Promise<void>; onFeel(feel: Feel): void;
}) {
  const shown = useApp((s) => s.auth === id) && !away;
  const form = useRef<HTMLFormElement>(null);
  const [wrongs, setWrongs] = useState<Wrongs>({});
  const { busy, error, onSubmit } = useForm(async (values) => {
    setWrongs({});
    try { await action(values); } catch (e) {
      const field = e instanceof Wrong ? e.field : FIELD_OF[codeOf(e) ?? ''];
      if (!field) throw e;
      buzz('no');
      setWrongs({ [field]: e instanceof Wrong ? e.message : errorText(e) });
      requestAnimationFrame(() => { const box = form.current?.querySelector<HTMLInputElement>(`input[name=${field}]:not([type=hidden])`); box?.focus(); box?.select(); });
    }
  });
  const wrong = Object.keys(wrongs).length > 0;
  useEffect(() => { if (shown) onFeel(busy ? 'busy' : wrong ? 'wrong' : null); }, [shown, busy, wrong, onFeel]);
  // Phone par khud focus karne se keyboard safha dhaanp leta hai: wahan user khud khana chunta hai.
  useEffect(() => {
    if (shown && mouse()) [...form.current!.querySelectorAll('input')].find((i) => !i.value)?.focus();
  }, [shown]);
  return (
    <form id={id} ref={form} aria-label={title} noValidate hidden={!shown} onSubmit={onSubmit}
      onInput={(e) => { const { name } = e.target as HTMLInputElement; if (wrongs[name as Field]) setWrongs({}); }}
      onKeyDown={(e) => {
        // Enter: agla khana khali ho to wahan jao, warna bhejo.
        if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement) || !e.target.value) return;
        const all = [...form.current!.querySelectorAll<HTMLInputElement>('input:not([type=hidden])')];
        const next = all.slice(all.indexOf(e.target) + 1).find((i) => i.required && !i.value);
        if (next) { e.preventDefault(); next.focus(); }
      }}>
      {children(wrongs)}
      {error}
      <button className="primary" disabled={busy}>{busy ? <Doing>{busyLabel}</Doing> : label}</button>
    </form>
  );
}
function Forgot({ onOpen }: { onOpen(): void }) {
  const [open, setOpen] = useState(false);
  if (useApp((s) => s.mailOn)) return <div className="forgot"><Button id="forgot" className="link" onClick={onOpen}>Forgot your password?</Button></div>;
  return (
    <div className="forgot">
      <Button id="forgot" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>Forgot your password?</Button>
      {open && <p className="hint">Nobody can reset it, because it is also the key to your messages. The person who runs this server can remove your account so you can start again, but your old messages will be gone. First check any device where you are still logged in.</p>}
    </div>
  );
}

async function login({ username = '', password = '', guest = '' }) {
  username = username.trim().toLowerCase();
  if (!username) throw new Wrong('username', 'Enter your username.');
  if (!password) throw new Wrong('password', 'Enter your password.');
  if (!isUsername(username)) throw failure('bad_login'); // aisa username kisi ka ho hi nahi sakta
  const { salt } = await api<{ salt: string }>('salt', { username });
  await crypt.ready;
  const { authKey, wrapKey } = crypt.loginKeys(password, salt);
  const { publicKey, wrappedKey } = await api<{ publicKey: string; wrappedKey: string }>('login', { username, authKey });
  const secretKey = crypt.unwrapSecretKey(wrappedKey, wrapKey);
  if (crypt.publicKeyOf(secretKey) !== publicKey) throw failure('local', 'This account’s key is not valid. Contact the admin.');
  if (guest) mine.drop(secretKey);
  await session.set({ username, secretKey, ...(guest && { guest: true }) });
  await start();
}
interface Joining { invite: string; name: string; username: string; email: string; password: string }
/** Form theek hai? Khane ki ghalti usi ke neeche. */
function readForm({ invite = '', name = '', username = '', email = '', password = '' }): Joining {
  const form = { invite: codeFrom(invite), name: name.trim(), username: username.trim().toLowerCase(), email: email.trim().toLowerCase(), password };
  if (!form.name) throw new Wrong('name', 'Enter your name.');
  if (!isUsername(form.username)) throw failure('bad_username');
  if (get().mailOn && !/^\S+@\S+\.\S+$/.test(form.email)) throw failure('bad_email');
  if (password.length < MIN) throw new Wrong('password', `Use a password of at least ${MIN} characters.`);
  if (!invite.trim() && !get().joinOpen) throw new Wrong('invite', 'An invite is needed to join this server.');
  return form;
}
async function signup({ invite, name, username, password }: Joining, proof?: { ticket: string; code: string }) {
  await crypt.ready;
  const { secretKey, upload: keys } = crypt.createAccount(password);
  await api('signup', { invite, name, username, ...keys, ...proof });
  await session.set({ username, secretKey });
  history.replaceState(null, '', '/');
  set({ inviteCode: '' });
  await start();
  const s = get();
  if (invite && s.me && !contacts(s).length && s.me.role !== 'owner') toast('Your account is ready, but this invite link is no longer valid. Add your contact by username instead.');
}
/** Naye password ke baad seedha andar. */
async function enter(who: Session) {
  await session.set(who);
  await start();
  toast('Your new password is saved.');
}

const VIEWS = [['login', 'Log in'], ['signup', 'Create account']] as const;
export function Auth() {
  const auth = useApp((s) => s.auth);
  const waiting = useApp((s) => s.waiting);
  const [feel, setFeel] = useState<Feel>(null);
  const [plain] = useState(inApp); // installed app: baaton aur upar ke tabs ke baghair, saada safha
  const [{ at, peek }, setAt] = useState<{ at: Spot; peek: boolean }>({ at: null, peek: false });
  const [username, setUsername] = useState(''); // dono forms ka aik hi: dobara na likhna pare
  const mailOn = useApp((s) => s.mailOn);
  // Form ke baad ka qadam: naye account ka code, ya bhoola hua password. Form peeche waise hi bhara rehta hai.
  const [step, setStep] = useState<null | 'forgot' | { form: Joining; ticket: string }>(null);
  const [asked, setAsked] = useState({ email: '', ticket: '', at: 0 });
  useEffect(() => setStep(null), [auth]);
  useEffect(() => { if (step) setFeel(null); }, [step]); // form chhup gaya: us ka "kaam chal raha hai" bhi khatam
  // Lamba form phone par manzar ko chhota karta hai aur computer par upar se shuru hota hai: sab apni nayi jagah tak khisakta hai, uchhalta nahi.
  const door = useRef<HTMLDivElement>(null);
  const was = useRef<number[]>([]);
  useLayoutEffect(() => {
    const card = door.current!.firstElementChild as HTMLElement;
    const now = [door.current!.offsetTop, card.offsetTop];
    const by = now.map((n, i) => (was.current[i] ?? n) - n);
    was.current = now;
    const slide = (el: HTMLElement | null, y: number) => { if (y) move(el, [{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 440 }); };
    for (const el of [door.current, ...document.querySelectorAll<HTMLElement>('#hero > :is(.cast, .hill)')]) slide(el, by[0]!);
    slide(card, by[1]!);
  }, [auth, step]);
  const askCode = async (form: Joining) => {
    const { ticket } = await api<{ ticket: string }>('signup-code', { invite: form.invite, username: form.username, email: form.email });
    setAsked({ email: form.email, ticket, at: Date.now() });
    setStep({ form, ticket });
  };
  const join = async (values: Record<string, string>) => {
    const form = readForm(values);
    if (!mailOn) return signup(form);
    // Peeche ja kar sirf naam badla: wohi code ab bhi chalta hai, doosri email zaya na ho.
    if (asked.email === form.email && Date.now() - asked.at < 8 * 60_000) return setStep({ form, ticket: asked.ticket });
    return askCode(form);
  };
  /** Kaun sa khana khula hai, aur password nazar aa raha hai ya nahi: manzar isi se bolta hai. */
  const see = () => {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement) setAt((was) => { const now = { at: el.name, peek: el.name === 'password' && el.type === 'text' }; return was.at === now.at && was.peek === now.peek ? was : now; });
  };
  return (
    <main id="auth" className={`auth${plain ? ' plain' : ''}${auth === 'signup' || step ? ' long-form' : ''}`} onInput={(e) => { // jahan likha ja raha hai sab wahin dekhte hain
      const r = (e.target as Element).getBoundingClientRect();
      lookAt(r.x + Math.min(r.width, 14 + (e.target as HTMLInputElement).value.length * 9), r.y + r.height / 2);
    }} onFocus={see} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAt({ at: null, peek: false }); }} onClick={() => requestAnimationFrame(() => see())}>
      <Crowd feel={feel} username={username} at={at} peek={peek} quiet={plain} />
      <div id="door" ref={door} className="door"><div className="auth-card">
        <h1 className="brand"><Logo /><Wordmark /></h1>
        {step ? null : auth === 'wait' ? <p id="wait" className="hint" role="status">{waiting}</p> : !plain && (
          <div className="views" role="group" aria-label="Log in or create an account" data-on={auth}>
            {VIEWS.map(([id, label]) => <Button key={id} data-show={id} aria-pressed={auth === id} onClick={() => set({ auth: id })}>{label}</Button>)}
          </div>
        )}
        <AuthForm id="login" away={!!step} title="Log in" label="Log in" busyLabel="Logging in" action={login} onFeel={setFeel}>{(wrongs) => <>
          <Username wrong={wrongs.username} value={username} onValue={setUsername} />
          <Password wrong={wrongs.password} />
          {mailOn && <label className="guest"><input type="checkbox" name="guest" value="1" /><span>This is not my device<small>Nothing stays here after you log out</small></span></label>}
        </>}</AuthForm>
        {auth === 'login' && !step && <Forgot onOpen={() => setStep('forgot')} />}
        {step === 'forgot' && <Recover start={username} onDone={enter} onBack={() => setStep(null)} />}
        {step && step !== 'forgot' && (
          <CodeStep title="Check your email" back="Change something" onBack={() => setStep(null)} onAgain={() => askCode(step.form)}
            onCode={async (code) => { try { await signup(step.form, { ticket: step.ticket, code }); } catch (e) { if (codeOf(e) === 'code_over') setAsked({ email: '', ticket: '', at: 0 }); throw e; } }}>
            We sent a 6-digit code to <b dir="ltr">{step.form.email}</b>
          </CodeStep>
        )}
        <AuthForm id="signup" away={!!step} title="Create your account" label={mailOn ? 'Continue' : 'Create account'} busyLabel={mailOn ? 'Sending a code' : 'Creating account'} action={join} onFeel={setFeel}>{(wrongs) => <>
          <Row name="name" label="Your name" wrong={wrongs.name} autoComplete="name" autoCapitalize="words" maxLength={40} enterKeyHint="next" dir="auto" />
          <Username fresh wrong={wrongs.username} value={username} onValue={setUsername} />
          {mailOn && <Row name="email" label="Email" type="email" inputMode="email" wrong={wrongs.email} autoComplete="email" maxLength={254} enterKeyHint="next" hint="Only for codes. Others do not see it" />}
          <Password fresh wrong={wrongs.password} />
          <Invite wrong={wrongs.invite} />
        </>}</AuthForm>
        {!step && <p className="hint promise"><Icon name="lock" /><span>{auth === 'signup'
          ? mailOn ? 'Forgot your password later? Your email lets you set a new one, and your old messages open on a device you have used before.' : 'Keep your password somewhere safe. If you forget it, nobody can recover it or your messages.'
          : 'Messages are locked on your device before they are sent. The server only passes them on, it cannot open them.'}</span></p>}
        {!step && <GetApp />}
        {plain && !step && auth !== 'wait' && <p className="swap">{auth === 'signup' ? 'Already have an account?' : 'New to Enclave?'} <Button className="link" data-show={auth === 'signup' ? 'login' : 'signup'} onClick={() => set({ auth: auth === 'signup' ? 'login' : 'signup' })}>{auth === 'signup' ? 'Log in' : 'Create account'}</Button></p>}
      </div></div>
    </main>
  );
}
