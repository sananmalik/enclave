import { useId, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { Button, Icon } from './basics';

/** Ghalti kis khane ki hai: usi ke neeche likhi jati hai aur wahin le jaya jata hai. */
export type Field = 'name' | 'username' | 'email' | 'password' | 'invite' | 'who';
export const MIN = 10;

/** Aik khana: naam, input, aur neeche ya ghalti ya mashwara. */
export function Row({ name, label, wrong, hint, side, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'name'> & { name: Field; label: string; wrong?: string; hint?: ReactNode; side?: ReactNode }) {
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
export function Password({ wrong, fresh, label = 'Password', focus }: { wrong?: string; fresh?: boolean; label?: string; focus?: boolean }) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const [size, setSize] = useState(0);
  const left = MIN - size;
  const watch = (e: KeyboardEvent) => setCaps(e.getModifierState('CapsLock'));
  return (
    <Row name="password" label={label} wrong={wrong} type={shown ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} enterKeyHint={fresh ? 'done' : 'go'} autoFocus={focus}
      onChange={(e) => setSize(e.target.value.length)} onKeyUp={watch} onKeyDown={watch} onBlur={() => setCaps(false)}
      hint={caps ? 'Caps Lock is on' : fresh && <>
        <span className="long" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, size / MIN)})` }} /></span>
        {left <= 0 ? 'Long enough' : size ? `${left} more ${left === 1 ? 'character' : 'characters'}` : `At least ${MIN} characters`}
      </>}
      side={<Button className="icon peek" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onMouseDown={(e) => e.preventDefault()} onClick={() => setShown(!shown)}><Icon name="eye" /></Button>} />
  );
}
