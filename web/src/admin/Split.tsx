// Bayen fehrist, dayen us ki tafseel: reports, bugs aur crashes teenon isi shakal mein.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { shortAgo, timeText } from './facts';
import { Face, State, type DotTone } from './ui';

export interface Entry { /** Tasveer kis ki. Na ho to sirf likhai (crash). */ face?: string; title: string; ts: number; text: string; mono?: boolean; tone: DotTone; say: string }
interface Props<T> { id: string; label: string; rows: T[]; old?: boolean; entry(row: T): Entry; head?: ReactNode; foot?: ReactNode; children(row: T): ReactNode }

export function Split<T extends { id: number }>({ id, label, rows, old, entry, head, foot, children }: Props<T>) {
  const [chosen, setChosen] = useState<number | null>(() => Number(new URLSearchParams(location.hash.split('?')[1]).get('id')) || null); // ghanti se aaye: #bugs?id=5
  const at = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  // Khula hua band ho jaye (dismiss, fixed) to usi jagah wala agla khulta hai.
  const now = rows.find((r) => r.id === chosen) ?? rows[Math.min(at.current, rows.length - 1)];
  const nowId = now?.id ?? null;
  useEffect(() => {
    if (nowId === null) return;
    at.current = rows.findIndex((r) => r.id === nowId);
    setChosen(nowId); // nayi report upar aa jaye to parhi ja rahi cheez na badle
  }, [nowId, rows]);
  const key = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const next = step && now && rows[rows.indexOf(now) + step];
    if (!step) return;
    e.preventDefault();
    if (!next) return;
    setChosen(next.id);
    const button = list.current!.querySelector<HTMLElement>(`[data-id="${next.id}"]`)!;
    button.focus();
    button.scrollIntoView({ block: 'nearest' });
  };
  return (
    <section id={id} className={`card split-view${old ? ' old' : ''}`}>
      <div className="split-side">
        {head && <div className="split-head">{head}</div>}
        <ul ref={list} aria-label={label} onKeyDown={key}>{rows.map((r) => {
          const x = entry(r);
          return <li key={r.id}><button type="button" data-id={r.id} aria-current={r === now || undefined} tabIndex={r === now ? 0 : -1} onClick={() => setChosen(r.id)}>
            <span className="split-top">{x.face && <Face username={x.face} />}<strong dir="auto">{x.title}</strong><time dateTime={new Date(x.ts).toISOString()} title={timeText(x.ts)}>{shortAgo(x.ts)}</time></span>
            <span className={`split-text${x.mono ? ' mono' : ''}`} dir="auto">{x.text}</span><State tone={x.tone}>{x.say}</State></button></li>;
        })}</ul>
        {foot && <div className="split-foot">{foot}</div>}
      </div>
      {now && <article key={now.id} className="split-main">{children(now)}</article>}
    </section>
  );
}
/** Tafseel ke upar: kaun. */
export const Who = ({ username, name, note, children }: { username: string; name: string; note: ReactNode; children?: ReactNode }) => <header className="split-who"><Face username={username} /><div><h2 dir="auto">{name}</h2><p className="soft">{note}</p></div>{children}</header>;
/** Chand cheezein aik qatar mein: naam upar, qeemat neeche. */
export const Facts = ({ list }: { list: (readonly [name: string, value: ReactNode])[] }) => <dl className="split-facts">{list.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
