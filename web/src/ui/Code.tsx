// Email par aaya hua 6 hindson ka code.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { digitsOf } from '../lib/format';
import { buzz } from '../lib/haptic';
import { codeOf, errorText, Failure } from '../lib/net';
import { Button, Icon } from './basics';

const LONG = 6;
const WAIT = 30; // server bhi itni der baad hi doosra bhejta hai
/** Dikhte chhe khane hain, asal mein aik hi input: paste, phone ka khud bharna aur backspace sab waise hi chalte hain. Chhata hindsa likhte hi khud jata hai. */
export function CodeStep({ title, children, onCode, onAgain, onBack, back = 'Go back', help }: {
  title: string; children: ReactNode; onCode(code: string): Promise<unknown>; onAgain(): Promise<unknown>; onBack(): void; back?: string; help?: ReactNode;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [over, setOver] = useState(false); // yeh code ab kabhi nahi chalega
  const [until, setUntil] = useState(() => Date.now() + WAIT * 1000);
  const [now, setNow] = useState(Date.now);
  const input = useRef<HTMLInputElement>(null);
  const left = Math.ceil((until - now) / 1000);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);

  const send = async (typed: string) => {
    if (busy) return;
    setBusy(true); setError(''); setNote('');
    await new Promise((r) => { setTimeout(r, 50); }); // key banane se pehle safha apni haalat dikha de
    try { await onCode(typed); } catch (e) {
      buzz('no');
      setError(errorText(e));
      if (codeOf(e) === 'code_over') setOver(true);
      if (codeOf(e) === 'bad_code' || codeOf(e) === 'code_over') setCode('');
      setBusy(false);
      requestAnimationFrame(() => input.current?.focus());
    }
  };
  const type = (text: string) => {
    const next = digitsOf(text).slice(0, LONG);
    setCode(next);
    setError('');
    if (next.length === LONG && next !== code) void send(next);
  };
  const again = async () => {
    setBusy(true); setError(''); setNote('');
    try {
      await onAgain();
      setCode(''); setOver(false); setUntil(Date.now() + WAIT * 1000); setNow(Date.now());
      setNote('A new code is on its way. Older codes no longer work here.');
    } catch (e) { setError(errorText(e)); if (e instanceof Failure && e.code === 'code_wait') { setUntil(Date.now() + e.wait); setNow(Date.now()); } }
    setBusy(false);
    input.current?.focus();
  };
  return (
    <form className="code-step" noValidate onSubmit={(e) => { e.preventDefault(); if (code.length === LONG) void send(code); }}>
      <h2>{title}</h2>
      <p className="hint">{children}</p>
      <div className={`code${error ? ' wrong' : ''}`}>
        <input ref={input} name="code" aria-label="6-digit code" inputMode="numeric" autoComplete="one-time-code" enterKeyHint="done" value={code} readOnly={busy} aria-invalid={!!error} aria-describedby="code-says" onChange={(e) => type(e.target.value)} />
        <span aria-hidden="true">{Array.from({ length: LONG }, (_, i) => <i key={i} className={i === Math.min(code.length, LONG - 1) ? 'at' : ''}>{code[i] ?? ''}</i>)}</span>
      </div>
      <p id="code-says" className={error ? 'error' : 'hint'} role={error ? 'alert' : 'status'}>{error || (busy ? 'Checking…' : note || 'It works for 10 minutes. Not there? Look in your spam folder too.')}</p>
      <div className="code-more">
        <Button className={over ? 'primary' : 'quiet'} data-again disabled={busy || left > 0} onClick={() => void again()}>{left > 0 ? `New code in ${left} s` : 'Send a new code'}</Button>
        <Button className="link" data-back onClick={onBack}><Icon name="back" />{back}</Button>
      </div>
      {help && <details className="no-code"><summary>No code yet?<Icon name="down" /></summary>{help}</details>}
    </form>
  );
}
