// Deewar par laga kaghaz: parchi, list, photo, band lifafa ya ulti ginti. Deewar par bhi yehi, aur banate waqt namoona bhi yehi.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { autoOn } from '../lib/auto';
import { canOpen, dayOf, daysTo, linesOf, opensText, type Form, type Line, type Note } from '../lib/board';
import { isBigEmoji } from '../lib/format';
import { fileBlob, hasFile, photoUrl } from '../lib/media';
import { useApp, useMe } from '../state/store';
import type { FileInfo } from '../types';
import { Button, Face, Icon, type IconName } from './basics';

const FORMS: [Form, string, IconName][] = [['note', 'Note', 'note'], ['photo', 'Photo', 'photo'], ['list', 'List', 'list'], ['days', 'Countdown', 'days'], ['letter', 'Letter', 'letter']];
/** Kya lagana hai: deewar ke upar bhi, aur banane wale dabbe mein bhi. */
export const Kinds = ({ on, pick, label }: { on?: Form; pick(form: Form): void; label: string }) => (
  <div className="bd-kinds" role="group" aria-label={label}>{FORMS.map(([id, name, icon]) => (
    <Button key={id} {...(on ? { 'data-form': id, 'aria-pressed': on === id } : { 'data-add': id })} aria-label={name} onClick={() => pick(id)}><Icon name={icon} /><span>{id === 'days' ? <><span className="bd-full">Countdown</span><span className="bd-brief">Days</span></> : name}</span></Button>))}</div>
);

/** Abhi ka waqt, us lamhe tak chalta hua. Aakhri ghante mein har second, us se pehle har minute. */
export function useNow(until: number, step?: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const left = until - now;
    if (left <= 0) return;
    const every = step ?? (left > 3_660_000 ? 60_000 : 1000);
    const t = setTimeout(() => setNow(Date.now()), (left % every || every) + 4);
    return () => clearTimeout(t);
  }, [now, until, step]);
  return now;
}

/** Asli photo, jab kaghaz ya card nazar ke paas aaye (data bachana ho to nahi). now: foran. room: jis dabbe mein scroll hota hai. */
export function useWhole(file: FileInfo | undefined, room: string, now = false) {
  const id = file?.id ?? '';
  const auto = useApp((s) => autoOn(s, 'photos'));
  const [url, setUrl] = useState<string>();
  const [near, setNear] = useState(now || hasFile(id));
  const [bad, setBad] = useState(false);
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (near || !id) return;
    const watch = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) setNear(true); }, { root: el.current!.closest(room), rootMargin: '60% 0px' });
    watch.observe(el.current!);
    return () => watch.disconnect();
  }, [near, id, room]);
  useEffect(() => {
    if (!near || !id || !(now || auto || hasFile(id))) return;
    let gone = false;
    setBad(false);
    fileBlob(file!).then(async (f) => {
      const img = Object.assign(new Image(), { src: f.url });
      await img.decode().catch(() => {}); // pehle taiyar, phir samne: beech mein khaali na jhapke
      if (!gone) setUrl(f.url);
    }).catch(() => { if (!gone) setBad(true); });
    return () => { gone = true; };
  }, [near, auto, id, now]); // eslint-disable-line
  return { el, url, bad };
}

const developed = new Set<string>();
/** Photo: pehle note ke andar wali chhoti tasveer, phir asli. Nayi lagi ho to polaroid ki tarah dheere dheere ubharti hai. */
export function Shot({ note, whole }: { note: Note; whole?: boolean }) {
  const { file, preview, text } = note.body;
  const id = file!.id!;
  const [fresh] = useState(() => !whole && !developed.has(id) && Date.now() - note.ts < 15_000);
  const { el, url, bad } = useWhole(file, '.board', !!whole);
  useEffect(() => { developed.add(id); }, [id]);
  const ratio = file!.w! / file!.h!;
  return (
    <>
      <span ref={el} className={`bd-shot${fresh ? ' is-fresh' : ''}`} style={whole ? { aspectRatio: ratio, width: `min(100%, ${Math.round(54 * ratio)}dvh)` } : { aspectRatio: Math.max(0.8, Math.min(1.3, ratio)) }}>
        {(url || preview) && <img alt={text || 'Photo'} draggable={false} src={url ?? photoUrl(preview!)} />}</span>
      {whole && bad && <small className="bd-bad" role="status">The full photo could not be loaded.</small>}
    </>
  );
}

/** Lifafa deewar par: band, khulne ko taiyar, ya khula hua. */
function Envelope({ note }: { note: Note }) {
  const me = useMe().username;
  const { opens, text } = note.body;
  const now = useNow(opens!);
  const ready = canOpen(note, me, now);
  if (ready && note.marks[me]?.opened) return <><div className="bd-out"><p dir="auto">{note.letter}</p></div>{text && <h4 className="bd-to" dir="auto">{text}</h4>}</>;
  return (
    <div className={`bd-env${ready ? ' is-ready' : ''}`}>
      <i className="bd-flap" aria-hidden="true" /><span className="bd-wax" aria-hidden="true"><i /><i /></span>
      {text && <h4 className="bd-to" dir="auto">{text}</h4>}
      <small className="bd-due">{ready ? 'Ready to open' : opensText(opens!, now)}</small>
    </div>
  );
}

export const Pin = () => <span className="bd-pin" aria-hidden="true" />;

/** Kitne din: bara number aur us ke sath lafz. */
export function countText(day: string, now: number) {
  const n = daysTo(day, now);
  if (n === 0) return { big: 'Today', small: '' };
  if (n === 1) return { big: '1', small: 'day to go' };
  if (n > 1) return { big: n.toLocaleString('en-GB'), small: 'days to go' };
  return { big: (-n).toLocaleString('en-GB'), small: n === -1 ? 'day ago' : 'days ago' };
}
export const longDay = (day: string) => dayOf(day)?.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) ?? '';

export function Count({ day, text }: { day: string; text: string }) {
  const today = useApp((s) => s.today);
  const { big, small } = countText(day, today);
  return (
    <div className={`bd-count${big === 'Today' ? ' is-today' : ''}`}>
      <span className="bd-strip">{dayOf(day)?.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      <strong className={big.length > 4 ? 'bd-wide' : undefined}>{big}</strong>
      {small && <small>{small}</small>}
      {text && <p dir="auto">{text}</p>}
    </div>
  );
}

const SHOWN = 6;
export function Lines({ lines, all, onTick }: { lines: readonly Line[]; all?: boolean; onTick(line: Line): void }) {
  // Kaghaz par jagah kam: baqi kaam pehle dikhte hain.
  const show = all || lines.length <= SHOWN ? lines : [...lines].sort((a, b) => Number(!!a.done) - Number(!!b.done)).slice(0, SHOWN);
  return (
    <>
      <ul className="bd-lines">{show.map((l) => (
        <li key={l.id}><Button role="checkbox" aria-checked={!!l.done} className="bd-line" onClick={() => onTick(l)}>
          <i aria-hidden="true"><Icon name="one" /></i><span dir="auto"><em>{l.text}</em></span>{l.done && <Face username={l.done} className="mini" />}</Button></li>))}</ul>
      {show.length < lines.length && <small className="bd-rest">{lines.length - show.length} {lines.every((l) => l.done || show.includes(l)) ? 'done' : 'more'}</small>}
    </>
  );
}

export function Inside({ note, all, onTick }: { note: Note; all?: boolean; onTick(line: Line): void }): ReactNode {
  const { form, text, day } = note.body;
  if (form === 'photo') return <><Shot note={note} whole={all} />{text && <p className="bd-caption" dir="auto">{text}</p>}</>;
  if (form === 'letter') return <Envelope note={note} />;
  if (form === 'days') return <Count day={day!} text={text} />;
  if (form === 'note') return <p className={`bd-words${isBigEmoji(text) ? ' big' : text.length < 40 ? ' short' : ''}`} dir="auto">{text}</p>;
  const lines = linesOf(note);
  const done = lines.filter((l) => l.done).length;
  return (
    <>
      {text && <h4 dir="auto">{text}</h4>}
      {lines.length > 0 && <div className="bd-bar" role="img" aria-label={`${done} of ${lines.length} done`}><i style={{ transform: `scaleX(${done / lines.length})` }} /></div>}
      <Lines lines={lines} all={all} onTick={onTick} />
    </>
  );
}
