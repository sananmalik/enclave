// Settings ke safhe in tukron se bante hain: aik safed dabba, us mein qataarein.
import type { ComponentProps, ReactNode } from 'react';
import { Button, Icon, Toned, type IconName } from './basics';

export const Group = ({ id, title, note, children }: { id?: string; title?: string; note?: ReactNode; children: ReactNode }) => (
  <section id={id} className="set-group">{title && <h3>{title}</h3>}<div>{children}</div>{note && <p className="hint">{note}</p>}</section>
);

type Mark = 'good' | 'todo';
interface Words { icon: IconName; tone: number; children: ReactNode; note?: ReactNode; mark?: Mark }
export const Inside = ({ icon, tone, children, note, mark }: Words) => <><Toned icon={icon} tone={tone} /><span className="opt-words"><strong>{children}</strong>{note ? <small className={mark}>{note}</small> : null}</span></>;

type Rest = Omit<ComponentProps<'button'>, 'children'>;
/** Dabane wali qatar. end: aakhir mein teer ki jagah kuch aur. */
export const Opt = ({ icon, tone, children, note, mark, danger, end, ...rest }: Rest & Words & { danger?: boolean; end?: ReactNode }) => (
  <Button className={`opt${danger ? ' danger' : ''}`} {...rest}><Inside icon={icon} tone={tone} note={note} mark={mark}>{children}</Inside>{end ?? (!danger && <Icon name="back" className="out" />)}</Button>
);
export const Toggle = ({ icon, tone, children, note, on, ...rest }: Rest & Words & { on: boolean }) => (
  <Button className="opt" role="switch" aria-checked={on} {...rest}><Inside icon={icon} tone={tone} note={note}>{children}</Inside><i className="switch" /></Button>
);
/** Sirf batati hai, dabti nahi. */
export const Fact = ({ icon, tone, children, note, mark, end, id }: Words & { end?: ReactNode; id?: string }) => <div id={id} className="opt still"><Inside icon={icon} tone={tone} note={note} mark={mark}>{children}</Inside>{end}</div>;

/** Chand mein se aik. */
export function Choice<T extends string | number>({ id, name, legend, list, value, onPick }: { id?: string; name: string; legend: string; list: readonly (readonly [T, string])[]; value: T; onPick(v: T): void }) {
  return (
    <fieldset id={id} className="segs"><legend>{legend}</legend>
      <div>{list.map(([v, label]) => <label key={v}><input type="radio" name={name} value={v} checked={value === v} onChange={() => onPick(v)} /><span>{label}</span></label>)}</div>
    </fieldset>
  );
}
