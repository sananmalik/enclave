// Khirkiyon (dialogs) ke mushtarka tukre: khana, qatar jo khulti hai, chehron ki jaali, bara button. Qataarein Set.tsx wali hain.
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Avatar, Button, Face, Icon, IconButton, type IconName } from './basics';
import { Inside } from './Set';

export const Head = ({ id, title, onClose }: { id: string; title: string; onClose(): void }) => (
  <header className="dialog-head"><h2 id={id}>{title}</h2><IconButton icon="close" label="Close" data-close onClick={onClose} /></header>
);
/** Likhne ka khana. icon pehle, end (button) aakhir mein. */
export const Field = ({ icon, end, className = '', ...input }: ComponentProps<'input'> & { icon?: IconName; end?: ReactNode }) => (
  <div className={`w-field ${className}`}>{icon && <Icon name={icon} />}<input dir="auto" autoComplete="off" {...input} />{end}</div>
);
/** Kuch qataaron ka naam, daayein taraf ginti ya button. */
export const Title = ({ children, end }: { children: ReactNode; end?: ReactNode }) => <div className="w-title"><h3>{children}</h3>{end !== undefined && <span>{end}</span>}</div>;
export const Box = ({ id, children }: { id?: string; children: ReactNode }) => <section id={id} className="set-group"><div>{children}</div></section>;

/** Aik kaam, aik khana: chaar aik qataar mein. */
export const Tile = ({ icon, children, className = '', ...rest }: ComponentProps<'button'> & { icon: IconName }) => <Button className={className} {...rest}><Icon name={icon} />{children}</Button>;

/** Qatar jis ki maujooda haalat daayein likhi hai; dabane par badalne ka tareeqa neeche khulta hai. */
export function Fold({ id, icon, tone, name, value, good, children }: { id?: string; icon: IconName; tone: number; name: string; value?: ReactNode; good?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button id={id} className="opt" aria-expanded={open} onClick={() => setOpen(!open)}><Inside icon={icon} tone={tone}>{name}</Inside>{value !== undefined && <em className={good ? 'good' : undefined}>{value}</em>}<Icon name="back" className="out" /></Button>
      {open && <div className="w-in">{children}</div>}
    </div>
  );
}

/** Aik shakhs: chehra, naam, neeche aik baat. onClick na ho to sirf qatar. children: aakhir ke buttons. */
export function Someone({ username, name, note, tag, asleep, className = '', onClick, children }: { username: string; asleep?: boolean; name: string; note?: ReactNode; tag?: string | null; className?: string; onClick?(): void; children?: ReactNode }) {
  const words = <><Face username={username} asleep={asleep} className="" /><span className="opt-words"><strong className="cut" dir="auto">{name}</strong>{note && <small className="cut">{note}</small>}</span>{tag && <b className="w-tag">{tag}</b>}</>;
  return onClick ? <Button className={`opt ${className}`} onClick={onClick}>{words}{children}</Button> : <div className={`opt still ${className}`}>{words}{children}</div>;
}

export interface Friend { id: string; name: string; label: string; seed: string; photo?: string | null; face?: string; group?: boolean; asleep?: boolean }
const Look = ({ f }: { f: Friend }) => <><Avatar photo={f.photo} seed={f.seed} face={f.face} group={f.group} asleep={f.asleep} /><span className="cut" dir="auto" title={f.name}>{f.label}</span></>;
/** Chehron ki jaali. chosen ho to aik se zyada chun sakte hain, warna dabate hi ho jata hai. */
export const Faces = ({ id, name, list, chosen, onPick }: { id?: string; name: string; list: readonly Friend[]; chosen?: ReadonlySet<string>; onPick(id: string): void }) => (
  <div id={id} className="w-faces" role="group" aria-label={name}>
    {list.map((f) => (chosen ? (
      <label key={f.id}><input type="checkbox" name="member" value={f.id} aria-label={f.name} checked={chosen.has(f.id)} onChange={() => onPick(f.id)} /><Look f={f} />{chosen.has(f.id) && <i className="w-tick"><Icon name="one" /></i>}</label>
    ) : <Button key={f.id} aria-label={f.name} onClick={() => onPick(f.id)}><Look f={f} /></Button>))}
  </div>
);
