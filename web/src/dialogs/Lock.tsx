// App ka taala: lock screen, PIN lagane, badalne aur hatane ka dabba, aur Settings mein us ka hissa.
// Taala lagte hi aap ka kirdaar apni khirki mein so jata hai. Khule to jaagta hai aur batti jal uthti hai.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { askFinger, canFinger, fingerName, prompting, stopFinger } from '../lib/finger';
import { OLD_PIN_MB } from '../lib/crypto';
import { hue } from '../lib/format';
import { buzz } from '../lib/haptic';
import { appLock, LOCK_AFTERS, lockAfter, lockFails, waitAfter } from '../lib/local';
import { move, SPRING, toast } from '../lib/motion';
import { coolPin, warmPin } from '../lib/pin';
import { checkPin, lockNow, removeFinger, removePin, setFinger, setPin } from '../state/actions';
import { ask, get, set, useApp, useMe } from '../state/store';
import { signOut } from '../state/sync';
import { Avatar, Button, Icon, Line } from '../ui/basics';
import { Dialog } from '../ui/Dialog';

const SHORT = 4;
const LONG = 8;
const finger = fingerName(navigator.userAgent, navigator.maxTouchPoints);
const fingerIcon = finger.face ? 'smile' : 'finger';
function useCanFinger() {
  const [can, setCan] = useState(false);
  useEffect(() => { void canFinger().then(setCan); }, []);
  return can;
}

/** Ghalat PIN ki ginti: lock screen aur "turn off" dono ki aik hi, taake khule phone par andaze lagana bhi muft na ho. */
function useWait() {
  const [until, setUntil] = useState(() => lockFails.get().until);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [waiting]);
  return {
    waiting,
    text: `Too many wrong tries. Wait ${left < 60 ? `${left} s` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}.`,
    wrong() {
      const n = lockFails.get().n + 1;
      const wait = waitAfter(n);
      const end = wait ? Date.now() + wait : 0;
      lockFails.set({ n, until: end });
      setNow(Date.now());
      setUntil(end);
    },
    right() { lockFails.clear(); setUntil(0); },
    reread() { setUntil(lockFails.get().until); setNow(Date.now()); }, // ghalat koshish kahin aur hui ho ("turn off") to woh intezar yahan bhi
  };
}

/** Hindson ka takhta. length: itne poore hote hi khud bhej do; na ho to button (send) se. onPin false de to ghalat: khaane hil kar khaali. */
function PinPad({ length, send, off = false, onType, onPin, onFinger }: { length?: number; send?: string; off?: boolean; onType(): void; onPin(pin: string): Promise<boolean>; onFinger?: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const typed = useRef(''); // tez likhne par state peeche reh jati hai, yeh nahi
  const [count, setCount] = useState(0);
  const [state, setState] = useState<'typing' | 'busy' | 'bad'>('typing');
  const held = useRef(false); // ungli lagte hi likh diya: baad ka click dobara na likhe
  const alive = useRef(true);
  const most = length ?? LONG;
  const free = !off && state === 'typing';
  const write = (pin: string) => { typed.current = pin; setCount(pin.length); };
  const check = async () => {
    setState('busy');
    if (await onPin(typed.current) || !alive.current) return;
    setState('bad');
    buzz('no');
    setTimeout(() => { if (alive.current) { write(''); setState('typing'); } }, 480);
  };
  const digit = (d: string) => {
    if (!free || typed.current.length >= most) return;
    if (!typed.current) onType(); // naya PIN shuru: purani ghalti ka paigham hatao
    write(typed.current + d);
    if (typed.current.length === length) void check();
  };
  const erase = () => { if (free) write(typed.current.slice(0, -1)); };
  const enter = () => { if (free && send && typed.current.length >= (length ?? SHORT)) void check(); };
  const keys = useRef({ digit, erase, enter });
  keys.current = { digit, erase, enter };
  useEffect(() => {
    alive.current = true;
    root.current!.focus({ preventScroll: true });
    const mine = root.current!.closest('dialog');
    const off = new AbortController();
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || [...document.querySelectorAll('dialog:modal')].at(-1) !== mine) return;
      if (/^[0-9]$/.test(e.key)) {
        keys.current.digit(e.key);
        move(root.current?.querySelector<HTMLElement>(`[data-key="${e.key}"]`), PRESS, PRESSED);
      } else if (e.key === 'Backspace') keys.current.erase();
      else if (e.key === 'Enter' && !(e.target as Element).closest('button')) keys.current.enter();
      else return;
      e.preventDefault();
    }, { signal: off.signal });
    return () => { off.abort(); alive.current = false; };
  }, []);
  /** Ungli lagte hi, uthne ka intezar nahi: do angoothon se tez likhne par bhi koi hindsa na chhoote. */
  const key = (label: string, what: React.ReactNode, act: () => void, more?: { id?: string; className?: string; disabled?: boolean }) => (
    <Button aria-label={label} {...more} data-key={/^\d$/.test(label) ? label : undefined} disabled={!free || more?.disabled}
      onPointerDown={(e) => { if (e.button) return; held.current = true; buzz('tap'); move(e.currentTarget, PRESS, PRESSED); act(); }}
      onClick={(e) => { if (held.current && e.detail) { held.current = false; return; } act(); }}>{what}</Button>
  );
  return (
    <div className={`pin ${state}`} ref={root} tabIndex={-1} role="group" aria-label="PIN">
      <span className="pin-dots" aria-hidden="true">
        {Array.from({ length: Math.max(length ?? SHORT, count) }, (_, i) => <i key={i} className={i < count ? 'on' : ''} />)}
      </span>
      <span className="sr" role="status">{count ? `${count} ${count === 1 ? 'digit' : 'digits'} entered` : ''}</span>
      <div className={`pin-keys${off ? ' off' : ''}`}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <span key={d}>{key(d, d, () => digit(d))}</span>)}
        {/* Ungli wala button click par: phone ka dabba kholne ke liye browser poora dabana maangta hai */}
        <span>{onFinger && <Button id="lock-finger" className="plain" aria-label={`Unlock with ${finger.name}`} title={`Unlock with ${finger.name}`} onClick={onFinger}><Icon name={fingerIcon} /></Button>}</span>
        <span>{key('0', '0', () => digit('0'))}</span>
        <span>{key('Delete', <Icon name="erase" />, erase, { className: 'plain', disabled: !count })}</span>
      </div>
      {send && <Button className="primary" id="pin-send" disabled={!free || count < (length ?? SHORT)} onClick={enter}>{send}</Button>}
    </div>
  );
}
const PRESS: Keyframe[] = [{ transform: 'scale(.88)' }, { transform: 'none' }];
const PRESSED = { duration: 260, easing: SPRING };

// ---------- lagana, badalna, hatana ----------
export function PinDialog() {
  const what = useApp((s) => s.pin);
  return <Dialog id="pin-dialog" className="bottom" labelledby="pin-title" open={!!what} onClose={() => set({ pin: false })}>{what && <PinSteps what={what} />}</Dialog>;
}
type Step = 'old' | 'new' | 'again' | 'finger';
function PinSteps({ what }: { what: 'on' | 'off' | 'change' }) {
  const me = useMe();
  const can = useCanFinger();
  const wait = useWait();
  const first = useRef('');
  const [step, setStep] = useState<Step>(what === 'on' ? 'new' : 'old');
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => set({ pin: false });
  const next = (to: Step) => { setBad(''); setStep(to); return true; };
  useEffect(() => { warmPin(); return coolPin; }, []);
  const done = async (pin: string) => {
    await setPin(pin);
    buzz('ok');
    if (what === 'on' && can) return next('finger');
    toast(what === 'change' ? 'Your PIN is changed.' : 'App lock is on.');
    close();
    return true;
  };
  const take = async (pin: string) => {
    if (step === 'new') { first.current = pin; return next('again'); }
    if (step === 'again') {
      if (pin === first.current) return done(pin);
      setBad('The PINs do not match. Try again.');
      return false;
    }
    if (!await checkPin(pin)) { wait.wrong(); setBad('That PIN is not correct.'); return false; }
    wait.right();
    if (what === 'change') return next('new');
    removePin();
    close();
    return true;
  };
  const withFinger = async () => {
    setBusy(true);
    const ok = await setFinger();
    setBusy(false);
    if (!ok) { setBad('That did not work. Try again, or turn it on later in Settings, Privacy.'); return; }
    buzz('ok');
    toast(`You can now unlock with ${finger.name}.`);
    close();
  };
  if (step === 'finger') {
    return (
      <div className="pin-steps pin-offer" key={step}>
        <span className="pin-badge"><Avatar seed={me.username} className="glad" /><i><Icon name={fingerIcon} /></i></span>
        <h2 id="pin-title">App lock is on</h2>
        <p className={bad ? 'pin-note error' : 'pin-note'} role={bad ? 'alert' : undefined}>{bad || `Use ${finger.name} to open Enclave faster? Your PIN keeps working too.`}</p>
        <Button id="finger-yes" className="primary" disabled={busy} onClick={() => void withFinger()}>{busy ? 'Waiting for your device…' : `Turn on ${finger.name}`}</Button>
        <Button id="finger-no" className="quiet" disabled={busy} onClick={close}>Not now</Button>
      </div>
    );
  }
  const title = { old: what === 'off' ? 'Turn off app lock' : 'Change PIN', new: what === 'change' ? 'Choose a new PIN' : 'Choose a PIN', again: 'Enter it again' }[step];
  const hint = {
    old: 'Enter your current PIN.',
    new: what === 'change' ? '4 to 8 digits.' : '4 to 8 digits, kept on this device only. If you forget it, log out and log in again.',
    again: 'So we know there is no typing mistake.',
  }[step];
  const waiting = step === 'old' && wait.waiting;
  return (
    <div className="pin-steps">
      <h2 id="pin-title" key={step}>{title}</h2>
      <p className={bad || waiting ? 'pin-note error' : 'pin-note'} role={bad ? 'alert' : undefined}>{waiting ? wait.text : bad || hint}</p>
      <PinPad key={`pad-${step}`} off={waiting} onType={() => setBad('')} onPin={take}
        length={step === 'again' ? first.current.length : step === 'old' ? appLock.get()?.len : undefined}
        send={{ old: what === 'off' && appLock.get()?.len ? undefined : 'Continue', new: 'Next', again: what === 'on' ? 'Turn on' : 'Change PIN' }[step]} /> {/* button har qadam par: dabba uchhalta nahi */}
      <div className="pin-foot">
        {step === 'again' && <Button className="quiet" onClick={() => next('new')}>Start over</Button>}
        <Button className="quiet" data-close onClick={close}>Cancel</Button>
      </div>
    </div>
  );
}

// ---------- lock screen ----------
/** Modal dialog, taake khule hue dabbon ke bhi upar aaye aur peeche keyboard se bhi kuch na chale. */
export function LockScreen() {
  const locked = useApp((s) => s.locked && s.phase === 'app');
  const me = useApp((s) => s.me);
  const wait = useWait();
  const ref = useRef<HTMLDialogElement>(null);
  const [turn, setTurn] = useState({ locked, times: 0, shown: locked }); // shown: khulte waqt bhi andar ka hissa rahe, jab tak parda uth na jaye
  const [bad, setBad] = useState('');
  const [sad, setSad] = useState(false);
  if (turn.locked !== locked) {
    setTurn({ locked, times: turn.times + (locked ? 1 : 0), shown: true });
    if (locked) { setBad(''); setSad(false); }
  }
  useEffect(() => {
    if (locked || !turn.shown) return;
    const t = setTimeout(() => setTurn((now) => (now.locked ? now : { ...now, shown: false })), 600);
    return () => clearTimeout(t);
  }, [locked, turn.shown]);
  useEffect(() => {
    if (!sad) return;
    const t = setTimeout(() => setSad(false), 1100);
    return () => clearTimeout(t);
  }, [sad]);
  useEffect(() => {
    let away = 0;
    const watch = () => {
      if (document.hidden) { away = Date.now(); return; }
      const gone = Date.now() - away;
      if (!away || gone < lockAfter.get() || !appLock.get()) return;
      if (prompting() && gone < 60_000) return; // phone ungli maang raha tha, user kahin nahi gaya
      set({ locked: true, lockedNow: false });
    };
    document.addEventListener('visibilitychange', watch);
    return () => document.removeEventListener('visibilitychange', watch);
  }, []);
  useLayoutEffect(() => {
    if (locked) { wait.reread(); ref.current!.showModal(); } else ref.current!.close();
  }, [locked]);
  useEffect(() => { if (!locked) return; warmPin(appLock.get()?.mb ?? OLD_PIN_MB); return coolPin; }, [locked]);

  const open = () => { wait.right(); buzz('ok'); set({ locked: false, lockedNow: false }); };
  const scan = async (byHand: boolean) => {
    const id = appLock.get()?.finger;
    if (!id || !get().locked) return;
    const answer = await askFinger(id);
    if (!get().locked) return;
    if (answer === 'yes') open();
    else if (answer === 'no' && byHand) setBad('That did not work. Try again, or use your PIN.');
  };
  const latest = useRef(scan);
  latest.current = scan;
  useEffect(() => { // app khulte hi ya wapas aate hi ungli khud maango. User ne khud band ki ho to nahi: woh to ja raha hai
    if (!locked) { stopFinger(); return; }
    const off = new AbortController();
    const { signal } = off;
    const greet = () => {
      if (document.hidden || prompting()) return;
      if (document.hasFocus()) void latest.current(false);
      else addEventListener('focus', () => { if (!prompting()) void latest.current(false); }, { once: true, signal });
    };
    if (!get().lockedNow) greet();
    document.addEventListener('visibilitychange', greet, { signal });
    return () => off.abort();
  }, [locked]);

  const forgot = async () => {
    if (await ask('Logging out signs you out, clears the chats saved on this device and turns off app lock. You can log in again with your password. Continue?', 'Log out')) signOut();
  };
  const lock = turn.shown ? appLock.get() : null;
  const hint = !lock?.finger ? 'Enter your PIN' : finger.name === 'fingerprint' ? 'Use your fingerprint or PIN' : `Use ${finger.name} or your PIN`;
  return ( // do dafa Escape par browser poochhe baghair band kar deta hai: foran wapas
    <dialog id="lock" ref={ref} className={`lock k${me ? me.look?.colour ?? hue(me.username) : 0}`} aria-labelledby="lock-title" onCancel={(e) => e.preventDefault()} onClose={() => { if (get().locked && !ref.current?.open) ref.current?.showModal(); }}>
      {turn.shown && me && (
        <div className="lock-box" key={turn.times}>
          <div className="lock-top">
            <span className={`lock-window${locked ? '' : ' lit'}${sad ? ' no' : ''}`}><i /><Avatar seed={me.username} asleep={locked && !sad} sad={sad} /></span>
            <h2 id="lock-title">Enclave is locked</h2>
            <p className={bad || wait.waiting ? 'pin-note error' : 'pin-note'} role={bad ? 'alert' : undefined}>{wait.waiting ? wait.text : bad || hint}</p>
          </div>
          <PinPad off={wait.waiting} length={lock?.len} send={lock?.len ? undefined : 'Unlock'} onType={() => setBad('')} onFinger={lock?.finger ? () => void scan(true) : undefined}
            onPin={async (pin) => {
              const right = await checkPin(pin);
              if (!get().locked) return true; // is dauran ungli se khul gaya
              if (right) { open(); return true; }
              wait.wrong();
              setSad(true);
              setBad('That PIN is not correct.');
              return false;
            }} />
          <Button id="lock-forgot" className="lock-forgot" onClick={() => void forgot()}>Forgot PIN? Log out</Button>
        </div>
      )}
    </dialog>
  );
}

// ---------- Settings, Privacy ----------
const AFTER_LABELS: Record<(typeof LOCK_AFTERS)[number], string> = { 0: 'At once', 60_000: '1 min', 300_000: '5 min', 900_000: '15 min' };
export function AppLock() {
  const lockOn = useApp((s) => s.lockOn);
  const can = useCanFinger();
  const [after, setAfter] = useState(lockAfter.get);
  const [on, setOn] = useState(() => !!appLock.get()?.finger);
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    if (on) { removeFinger(); setOn(false); return; }
    setBusy(true);
    const ok = await setFinger();
    setBusy(false);
    setOn(ok);
    if (ok) buzz('ok'); else toast('That did not work. Check that it is set up on this device, then try again.');
  };
  if (!lockOn) {
    return (
      <div id="app-lock" className="lines">
        <h3>App lock</h3>
        <Line id="pin-open" icon="lock" note="Off" onClick={() => set({ settings: null, pin: 'on' })}>Turn on app lock</Line>
        <p className="hint privacy-note">Asks for a PIN{can ? ` or ${finger.name}` : ''} when Enclave opens.</p>
      </div>
    );
  }
  return (
    <div id="app-lock" className="lines">
      <h3>App lock</h3>
      <Line id="lock-now" icon="lock" onClick={lockNow}>Lock now</Line>
      {(can || on) && <Button id="finger" className="line" role="switch" aria-checked={on} disabled={busy} onClick={() => void flip()}><Icon name={fingerIcon} /><span>Unlock with {finger.name}</span><i className="switch" /></Button>}
      <fieldset className="segments four">
        <legend>Lock after being away for</legend>
        {LOCK_AFTERS.map((ms) => <label key={ms}><input type="radio" name="lock-after" value={ms} checked={after === ms} onChange={() => { lockAfter.set(ms); setAfter(ms); }} /><span>{AFTER_LABELS[ms]}</span></label>)}
      </fieldset>
      <Line id="pin-change" icon="edit" onClick={() => set({ settings: null, pin: 'change' })}>Change PIN</Line>
      <Line id="pin-open" icon="shield" onClick={() => set({ settings: null, pin: 'off' })}>Turn off app lock</Line>
      <p className="hint privacy-note">You can also lock from the lock button at the top of your chats.</p>
    </div>
  );
}
