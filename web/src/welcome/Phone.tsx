// Phone, aur us ke andar app ki asal screens. --u: app ki screen ka aik pixel (390 chauri mein se).
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react';
import { useEffect, type ReactNode } from 'react';
import { BILAL, HINA, SARA, still, useBeat, useDark, YOU, type Friend } from './bits';
import { ROWS, TALL } from './real';
import { shot, Shot, useTone } from './Shot';

export const SPRING = { type: 'spring', stiffness: 100, damping: 20 } as const;
const POP = { type: 'spring', stiffness: 420, damping: 26 } as const;
const u = (n: number) => `calc(var(--u) * ${n})`;

export function Shell({ children, className = '', label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <div className={`phone ${className}`} role="img" aria-label={label}>
      {[1, 2, 3, 4, 5, 6].map((z) => <i key={z} className="slab" style={{ transform: `translateZ(${-z * 0.16}em)` }} />)}
      <i className="key one" /><i className="key two" />
      <div className="glass-face">{children}<span className="eye" /><i className="shine" /></div>
    </div>
  );
}
/** Aik screen: upar phone ki patti (ghari), neeche asal app. */
export function Screen({ name, children, eager, clock }: { name: string; children?: ReactNode; eager?: boolean; clock?: string }) {
  return <div className="screen" style={useTone(name === 'chat' ? 'chat-empty' : name === 'group' ? 'call' : name)}><span className="clock" data-clock={clock ? undefined : ''}>{clock}</span><div className="app"><Shot name={name === 'story' ? 'p-story' : `p-${name}`} eager={eager} />{children}</div></div>;
}
const Tap = ({ x, y }: { x: number; y: number }) => <motion.i className="tap" style={{ left: u(x), top: u(y) }} initial={{ scale: 1.7, opacity: 0 }} animate={{ scale: [1.7, 0.8, 1.1], opacity: [0, 0.9, 0] }} transition={{ duration: 0.65 }} />;

// ---------- home se chat, aur messages aate hue ----------
const PEOPLE: Record<string, Friend> = { Bilal: BILAL, Hina: HINA, Sara: SARA, Ali: YOU };
const FIRST = 2; // itne messages pehle se maujood
const TALK = [2600, 600, ...ROWS.slice(FIRST).map(() => 1350), 4600] as const;
function Lines({ count }: { count: number }) {
  const dark = useDark(), last = ROWS[count - 1]!, goal = -(last.top + last.h - 14);
  const y = useMotionValue(goal), move = useTransform(y, (v) => `translateY(calc(var(--u) * ${v.toFixed(2)}))`);
  useEffect(() => { if (still()) { y.set(goal); return; } const a = animate(y, goal, { type: 'spring', stiffness: 170, damping: 24 }); return () => a.stop(); }, [goal, y]);
  const image = `url("${shot('p-lines', dark)}")`;
  return (
    <div className="room">
      <motion.div className="rows" style={{ transform: move }}>
        {ROWS.slice(0, count).map((r, i) => (
          <motion.i key={r.top} initial={i < FIRST ? false : { opacity: 0, scale: 0.55 }} animate={{ opacity: 1, scale: 1 }} transition={POP}
            style={{ top: u(r.top), height: u(r.h), originX: r.mine ? 0.95 : 0.12, originY: 0.9, backgroundImage: image, backgroundSize: `${u(390)} ${u(TALL)}`, backgroundPosition: `0 ${u(-r.top)}` }} />
        ))}
      </motion.div>
    </div>
  );
}
function Talk({ at, on, say }: { at: number; on: boolean; say: (who: Friend, ms: number) => void }) {
  const step = useBeat(on, TALK, at === 0 ? 0 : 2), inChat = step >= 2 || at > 0;
  const count = Math.min(ROWS.length, FIRST + Math.max(0, step - 1));
  useEffect(() => { if (on && inChat && step > 1 && step < TALK.length) say(PEOPLE[ROWS[count - 1]!.who]!, 800); }, [on, inChat, step, count, say]);
  return (
    <>
      <Screen name="home" eager />
      {step === 1 && <Tap x={150} y={362} />}
      <AnimatePresence initial={false}>
        {inChat && <motion.div key="chat" className="over" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 230, damping: 30 }}><Screen name="chat-empty" eager><Lines count={count} /></Screen></motion.div>}
      </AnimatePresence>
    </>
  );
}

// ---------- fehrist se andar: story aur call ----------
const OPEN = [1500, 600, 6200] as const;
function Opens({ on, list, inside, tap, from }: { on: boolean; list: string; inside: string; tap: [number, number]; from: string }) {
  const step = useBeat(on, OPEN);
  return (
    <>
      <Screen name={list} />
      {step === 1 && <Tap x={tap[0]} y={tap[1]} />}
      <AnimatePresence>
        {step === 2 && <motion.div key="in" className="over" style={{ transformOrigin: from }} initial={{ scale: 0.35, opacity: 0, borderRadius: '4em' }} animate={{ scale: 1, opacity: 1, borderRadius: '0em' }} exit={{ scale: 0.35, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}><Screen name={inside} eager /></motion.div>}
      </AnimatePresence>
    </>
  );
}

export function Phone({ at, seen, say }: { at: number; seen: boolean; say: (who: Friend, ms: number) => void }) {
  return (
    <Shell label="A phone showing Enclave">
      <div className="strip" data-strip>
        <div className="pane"><Talk at={at} on={seen && at <= 1} say={say} /></div>
        <div className="pane"><Opens on={seen && at === 2} list="stories" inside="story" tap={[95, 370]} from="22% 45%" /></div>
        <div className="pane"><Screen name="ludo" /></div>
        <div className="pane"><Screen name="wall" /></div>
        <div className="pane"><Opens on={seen && at === 5} list="calls" inside="call" tap={[348, 362]} from="88% 45%" /></div>
      </div>
    </Shell>
  );
}
