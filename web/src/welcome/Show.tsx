// Asal app, laptop aur phone par sath sath. Laptop ka dhakkan scroll se khulta hai.
import { AnimatePresence, motion, useScroll, useSpring, useTransform } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Icon, still, useSeen, type IconName } from './bits';
import { Rise, RISE } from './motion';
import { Screen, Shell } from './Phone';
import { Shot } from './Shot';

const VIEWS: { id: string; phone: string; icon: IconName; name: string; line: string }[] = [
  { id: 'home', phone: 'home', icon: 'home', name: 'Home', line: 'New messages first, and everyone as a character. Asleep means offline.' },
  { id: 'chat', phone: 'chat', icon: 'chats', name: 'Chat', line: 'Each chat has its own colour. This one has a poll that is still open.' },
  { id: 'stories', phone: 'stories', icon: 'ring', name: 'Stories', line: 'A tall card for each friend, with a lit bar for each story you have not seen.' },
  { id: 'wall', phone: 'wall', icon: 'board', name: 'Wall', line: 'Photos, countdowns, a shopping list and a letter that opens on New Year.' },
  { id: 'calls', phone: 'calls', icon: 'call', name: 'Calls', line: 'Who is awake, who you missed, and one tap to call them back.' },
  { id: 'group', phone: 'group', icon: 'group', name: 'Group call', line: 'Six friends, six strings, one lantern.' },
  { id: 'ludo', phone: 'ludo', icon: 'dice', name: 'Ludo', line: 'On a big board on the computer, and in your hand on the phone.' },
];
export function Show() {
  const root = useRef<HTMLElement>(null), desk = useRef<HTMLDivElement>(null), seen = useSeen(desk, '-25% 0px');
  const [n, setN] = useState(0), [mine, setMine] = useState(false), v = VIEWS[n]!;
  const { scrollYProgress } = useScroll({ target: desk, offset: ['start 100%', 'start 58%'] });
  const open = useSpring(scrollYProgress, { stiffness: 140, damping: 26 });
  const lid = useTransform(open, [0, 1], still() ? [0, 0] : [-64, 0]), hand = useTransform(open, [0.35, 1], still() ? [0, 0] : [260, 0]), fade = useTransform(open, [0.35, 0.8], still() ? [1, 1] : [0, 1]);
  useEffect(() => {
    if (!seen || mine || still()) return;
    const id = setInterval(() => setN((i) => (i + 1) % VIEWS.length), 4200);
    return () => clearInterval(id);
  }, [seen, mine]);
  return (
    <section className="show" id="devices" ref={root}>
      <Rise className="mx-auto max-w-3xl text-center">
        <motion.h2 variants={RISE}>This is the real thing</motion.h2>
        <motion.p variants={RISE} className="lead mx-auto">Every screen here was photographed in the running app. The same chats are on your phone and your laptop, at the same moment.</motion.p>
      </Rise>
      <div className="glass show-tabs" role="group" aria-label="Screens of the app">
        {VIEWS.map((t, i) => <button key={t.id} type="button" aria-pressed={i === n} onClick={() => { setN(i); setMine(true); }}>{i === n && <motion.i layoutId="show-lit" className="show-lit" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}<Icon name={t.icon} /><span>{t.name}</span></button>)}
      </div>
      <p className="show-line" aria-live={mine ? 'polite' : 'off'}><AnimatePresence mode="wait" initial={false}><motion.span key={v.id} className="inline-block" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>{v.line}</motion.span></AnimatePresence></p>
      <div className="desk" ref={desk}>
        <div className="laptop">
          <motion.div className="lid" style={{ rotateX: lid }}><div className="laptop-in"><AnimatePresence initial={false}><motion.div key={v.id} className="over" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: [0.22, 0.9, 0.3, 1] }}><Shot name={`d-${v.id}`} alt={`${v.name} in Enclave on a computer`} /></motion.div></AnimatePresence><i className="shine" /></div></motion.div>
          <i className="base" />
        </div>
        <motion.div className="hand" style={{ y: hand, opacity: fade }}><Shell className="flat" label={`${v.name} in Enclave on a phone`}><AnimatePresence initial={false}><motion.div key={v.id} className="over" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '-30%' }} transition={{ type: 'spring', stiffness: 210, damping: 28 }}><Screen name={v.phone} clock="16:20" /></motion.div></AnimatePresence></Shell></motion.div>
      </div>
    </section>
  );
}
