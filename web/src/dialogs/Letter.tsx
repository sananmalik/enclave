// Band lifafa: waqt tak ginti, phir mohar tootti hai, dhakkan uthta hai aur khat bahar aata hai.
import { useLayoutEffect, useRef, useState } from 'react';
import { canOpen, leftOf, type Note } from '../lib/board';
import { dueText } from '../lib/format';
import { burst, move } from '../lib/motion';
import { mark } from '../state/board';
import { useMe } from '../state/store';
import { Button, Face } from '../ui/basics';
import { useNow } from '../ui/Paper';
import { buzz } from '../lib/haptic';

const UNITS = ['days', 'hours', 'min', 'sec'];
function Countdown({ opens, now }: { opens: number; now: number }) {
  const left = leftOf(opens, now);
  const from = left.findIndex((n) => n > 0);
  if (from < 0) return <p className="bd-say">Opens any moment now</p>;
  return <div className="bd-clock" role="img" aria-label={`Opens ${dueText(opens)}`}>{left.map((n, i) => (i < Math.min(from, 2) ? null : <span key={UNITS[i]}><b key={n}>{String(n).padStart(i ? 2 : 1, '0')}</b><small>{UNITS[i]}</small></span>))}</div>;
}

export function Letter({ note }: { note: Note }) {
  const me = useMe().username;
  const { opens, text } = note.body;
  const now = useNow(opens!, 1000);
  const ready = canOpen(note, me, now);
  const [open, setOpen] = useState(() => ready && !!note.marks[me]?.opened);
  const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const was = useRef<number | null>(null); // khulte waqt lifafa screen par kahan tha
  const part = (name: string) => stage.current!.querySelector<HTMLElement>(`.bd-${name}`);

  const tap = async () => {
    if (busy) return;
    if (!ready) { // abhi nahi: lifafa sir hilata hai
      buzz('tick');
      for (const p of ['back', 'pocket', 'flap', 'wax']) move(part(p), [0, -7, 6, -4, 2, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 380 });
      return;
    }
    setBusy(true);
    buzz('ok');
    const [left, right] = part('wax')!.children as unknown as [HTMLElement, HTMLElement];
    move(part('over'), [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 260, fill: 'forwards' });
    move(part('wax'), [{ scale: 1 }, { scale: 0.86, offset: 0.55 }, { scale: 1.1 }], { duration: 190 });
    move(left, [{ transform: 'none', opacity: 1 }, { transform: 'translate(-9px, 2px) rotate(-14deg)', opacity: 1, offset: 0.3 }, { transform: 'translate(-54px, 92px) rotate(-120deg)', opacity: 0 }], { duration: 640, delay: 180, easing: 'ease-in', fill: 'forwards' });
    move(right, [{ transform: 'none', opacity: 1 }, { transform: 'translate(9px, 2px) rotate(12deg)', opacity: 1, offset: 0.3 }, { transform: 'translate(58px, 84px) rotate(105deg)', opacity: 0 }], { duration: 640, delay: 180, easing: 'ease-in', fill: 'forwards' });
    const flap = move(part('flap'), [{ transform: 'scaleY(1)' }, { transform: 'scaleY(-1)' }], { duration: 460, delay: 420, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' });
    if (flap) setTimeout(() => stage.current?.classList.add('is-turned'), 640); // aadhe raste mein dhakkan ka andar wala rukh samne aata hai
    await flap?.finished.catch(() => {});
    was.current = part('back')?.getBoundingClientRect().top ?? null;
    setOpen(true);
    if (!note.marks[me]?.opened) mark(note, (m) => ({ ...m, opened: true }));
  };
  useLayoutEffect(() => { // khat lamba hai to lifafa neeche khisakta hai; phir khat us ke andar se uthta hai
    if (!open || was.current === null) return;
    stage.current!.closest('dialog')!.scrollTop = 0;
    const by = was.current - part('back')!.getBoundingClientRect().top;
    was.current = null;
    part('flap')!.getAnimations().forEach((a) => a.cancel());
    for (const p of ['back', 'pocket', 'flap']) move(part(p), [{ translate: `0 ${by}px` }, { translate: '0 0' }], { duration: 300 });
    const sheet = part('letter')!;
    move(sheet, [{ transform: `translateY(${sheet.offsetHeight}px)` }, { transform: 'none' }], { duration: 900, delay: 200, fill: 'backwards', easing: 'cubic-bezier(.3, .9, .3, 1)' });
    move(sheet.firstElementChild as HTMLElement, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 620, fill: 'backwards' });
    const joy = setTimeout(() => { const at = stage.current?.parentElement; if (at) burst(at, '💌✨💛'); }, 500);
    return () => clearTimeout(joy);
  }, [open]); // eslint-disable-line

  const readers = Object.entries(note.marks).filter(([, m]) => m.opened).map(([u]) => u);
  return (
    <>
      <div ref={stage} className={`bd-post${open ? ' is-open' : ready ? ' is-ready' : ''}`}>
        {!open && <div className="bd-over">{ready ? <p className="bd-say">It is time. Tap the seal.</p> : <><Countdown opens={opens!} now={now} /><small>{dueText(opens!)}</small></>}</div>}
        <i className="bd-back" aria-hidden="true" />
        <i className="bd-flap" aria-hidden="true" />
        {open && <div className="bd-well"><div className="bd-letter"><p dir="auto">{note.letter}</p></div></div>}
        <div className="bd-pocket">{text && <strong className="cut" dir="auto">{text}</strong>}</div>
        {!open && <Button id="letter-open" className="bd-wax" aria-label={ready ? 'Open the letter' : `Sealed until ${dueText(opens!)}`} onClick={() => void tap()}><i /><i /></Button>}
      </div>
      {readers.length > 0 && <p className="bd-readers"><span>Opened by</span>{readers.map((u) => <Face key={u} username={u} className="mini" />)}</p>}
    </>
  );
}
