import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import * as crypt from '../lib/crypto';
import { codeFrom, isUsername } from '../lib/format';
import { buzz } from '../lib/haptic';
import { lookAt } from '../lib/life';
import { session } from '../lib/local';
import { toast } from '../lib/motion';
import { api, codeOf, errorText, failure } from '../lib/net';
import { contacts } from '../state/select';
import { get, set, useApp } from '../state/store';
import { start } from '../state/sync';
import { Avatar, Button, Icon, Wordmark } from '../ui/basics';
import { useForm } from '../ui/form';
import { GetApp, inApp } from '../ui/Install';
import { Crowd, Keeper, type Feel } from './Crowd';

/** Ghalti kis khane ki hai: usi ke neeche likhi jati hai aur wahin le jaya jata hai. */
type Field = 'name' | 'username' | 'password' | 'invite';
class Wrong extends Error { constructor(readonly field: Field, message: string) { super(message); } }
const FIELD_OF: Record<string, Field> = { bad_name: 'name', bad_username: 'username', username_taken: 'username', bad_login: 'password', bad_invite: 'invite' };
const MIN = 10;

/** Aik khana: naam, input, aur neeche ya ghalti ya mashwara. */
function Row({ name, label, wrong, hint, side, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'name'> & { name: Field; label: string; wrong?: string; hint?: ReactNode; side?: ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="secret">
        <input id={id} name={name} aria-invalid={!!wrong} aria-describedby={`${id}h`} required autoCapitalize="none" spellCheck={false} {...rest} />{side}
      </span>
      <p id={`${id}h`} className={wrong ? 'error' : 'hint'} role={wrong ? 'alert' : undefined}>{wrong || hint}</p>
    </div>
  );
}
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
function Password({ wrong, fresh }: { wrong?: string; fresh?: boolean }) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const [size, setSize] = useState(0);
  const left = MIN - size;
  const watch = (e: KeyboardEvent) => setCaps(e.getModifierState('CapsLock'));
  return (
    <Row name="password" label="Password" wrong={wrong} type={shown ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} enterKeyHint={fresh ? 'done' : 'go'}
      onChange={(e) => setSize(e.target.value.length)} onKeyUp={watch} onKeyDown={watch} onBlur={() => setCaps(false)}
      hint={caps ? 'Caps Lock is on' : fresh && <>
        <span className="long" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, size / MIN)})` }} /></span>
        {left <= 0 ? 'Long enough' : size ? `${left} more ${left === 1 ? 'character' : 'characters'}` : `At least ${MIN} characters`}
      </>}
      side={<Button className="icon peek" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onMouseDown={(e) => e.preventDefault()} onClick={() => setShown(!shown)}><Icon name="eye" /></Button>} />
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
function AuthForm({ id, title, label, busyLabel, children, action, onFeel }: {
  id: 'login' | 'signup'; title: string; label: string; busyLabel: string; children(wrongs: Wrongs): ReactNode;
  action(values: Record<string, string>): Promise<void>; onFeel(feel: Feel): void;
}) {
  const shown = useApp((s) => s.auth === id);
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
      <button className="primary" disabled={busy}>{busy ? busyLabel : label}</button>
    </form>
  );
}
function Forgot() {
  const [open, setOpen] = useState(false);
  return (
    <div className="forgot">
      <Button id="forgot" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>Forgot your password?</Button>
      {open && <p className="hint">Nobody can reset it, because it is also the key to your messages. The person who runs this server can remove your account so you can start again, but your old messages will be gone. First check any device where you are still logged in.</p>}
    </div>
  );
}

async function login({ username = '', password = '' }) {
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
  session.set({ username, secretKey });
  await start();
}
async function signup({ invite = '', name = '', username = '', password = '' }) {
  username = username.trim().toLowerCase();
  if (!name.trim()) throw new Wrong('name', 'Enter your name.');
  if (!isUsername(username)) throw failure('bad_username');
  if (password.length < MIN) throw new Wrong('password', `Use a password of at least ${MIN} characters.`);
  if (!invite.trim() && !get().joinOpen) throw new Wrong('invite', 'An invite is needed to join this server.');
  await crypt.ready;
  const { secretKey, upload: keys } = crypt.createAccount(password);
  const code = codeFrom(invite);
  await api('signup', { invite: code, name, username, ...keys });
  session.set({ username, secretKey });
  history.replaceState(null, '', '/');
  set({ inviteCode: '' });
  await start();
  const s = get();
  if (code && s.me && !contacts(s).length && s.me.role !== 'owner') toast('Your account is ready, but this invite link is no longer valid. Add your contact by username instead.');
}

const VIEWS = [['login', 'Log in'], ['signup', 'Create account']] as const;
export function Auth() {
  const auth = useApp((s) => s.auth);
  const waiting = useApp((s) => s.waiting);
  const [feel, setFeel] = useState<Feel>(null);
  const [plain] = useState(inApp); // installed app: ghar aur bheer ke baghair, saada safha
  const [username, setUsername] = useState(''); // dono forms ka aik hi: dobara na likhna pare
  return (
    <main id="auth" className={`auth${plain ? ' plain' : ''}`} onInput={(e) => { // jahan likha ja raha hai sab wahin dekhte hain
      const r = (e.target as Element).getBoundingClientRect();
      lookAt(r.x + Math.min(r.width, 14 + (e.target as HTMLInputElement).value.length * 9), r.y + r.height / 2);
    }}>
      {!plain && <Crowd feel={feel} />}
      <div id="door" className="door"><div className="auth-card">
        <Keeper username={username} feel={feel} />
        <h1 className="brand"><Wordmark /></h1>
        {auth === 'wait' ? <p id="wait" className="hint" role="status">{waiting}</p> : !plain && (
          <div className="views" role="group" aria-label="Log in or create an account">
            {VIEWS.map(([id, label]) => <Button key={id} data-show={id} aria-pressed={auth === id} onClick={() => set({ auth: id })}>{label}</Button>)}
          </div>
        )}
        <AuthForm id="login" title="Log in" label="Log in" busyLabel="Logging in…" action={login} onFeel={setFeel}>{(wrongs) => <>
          <Username wrong={wrongs.username} value={username} onValue={setUsername} />
          <Password wrong={wrongs.password} />
        </>}</AuthForm>
        {auth === 'login' && <Forgot />}
        <AuthForm id="signup" title="Create your account" label="Create account" busyLabel="Creating account…" action={signup} onFeel={setFeel}>{(wrongs) => <>
          <Row name="name" label="Your name" wrong={wrongs.name} autoComplete="name" autoCapitalize="words" maxLength={40} enterKeyHint="next" dir="auto" />
          <Username fresh wrong={wrongs.username} value={username} onValue={setUsername} />
          <Password fresh wrong={wrongs.password} />
          <Invite wrong={wrongs.invite} />
        </>}</AuthForm>
        <p className="hint promise">{auth === 'signup'
          ? 'Keep your password somewhere safe. If you forget it, nobody can recover it or your messages.'
          : 'Messages are locked on your device before they are sent. The server only passes them on, it cannot open them.'}</p>
        <GetApp />
        {plain && auth !== 'wait' && <p className="swap">{auth === 'signup' ? 'Already have an account?' : 'New to Enclave?'} <Button className="link" data-show={auth === 'signup' ? 'login' : 'signup'} onClick={() => set({ auth: auth === 'signup' ? 'login' : 'signup' })}>{auth === 'signup' ? 'Log in' : 'Create account'}</Button></p>}
      </div></div>
    </main>
  );
}
