// Lenis (narm scroll) aur Framer Motion ke mushtarka tukre.
import Lenis from 'lenis';
import { motion, useMotionValue, useScroll, useSpring, useTransform, type Variants } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { still } from './bits';

let lenis: Lenis | null = null;
export function useSmooth() {
  useEffect(() => {
    if (still()) return;
    const it = lenis = new Lenis({ autoRaf: true, lerp: 0.11, anchors: true });
    return () => { it.destroy(); lenis = null; };
  }, []);
}
export const slide = (y: number) => { if (lenis) lenis.scrollTo(y, { duration: 1.25 }); else scrollTo({ top: y }); };

/** Button mouse ki taraf thora sa khinchta hai. */
export function Magnetic({ children }: { children: ReactNode }) {
  const x = useMotionValue(0), y = useMotionValue(0), sx = useSpring(x, { stiffness: 220, damping: 14 }), sy = useSpring(y, { stiffness: 220, damping: 14 });
  return (
    <motion.span className="inline-block" style={{ x: sx, y: sy }}
      onPointerMove={(e) => { if (e.pointerType !== 'mouse' || still()) return; const r = e.currentTarget.getBoundingClientRect(); x.set((e.clientX - r.left - r.width / 2) * 0.28); y.set((e.clientY - r.top - r.height / 2) * 0.38); }}
      onPointerLeave={() => { x.set(0); y.set(0); }}>{children}</motion.span>
  );
}
export const RISE: Variants = { off: { opacity: 0, y: 44 }, on: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 100, damping: 20 } } };
/** Nazar aate hi andar ki cheezein baari baari uthti hain. */
export const Rise = ({ children, className, id }: { children: ReactNode; className?: string; id?: string }) => (
  <motion.div id={id} className={className} initial={still() ? false : 'off'} whileInView="on" viewport={{ once: true, margin: '0px 0px -12% 0px' }} variants={{ on: { transition: { staggerChildren: 0.08 } } }}>{children}</motion.div>
);
/** Sheeshe ke peeche tairte bare paanch-kone: in ke baghair sheesha nazar nahi aata. */
const SHAPES: [k: number, left: string, top: string, size: number, speed: number][] = [[7, '-6%', '4%', 420, -160], [6, '74%', '16%', 460, 120], [1, '6%', '38%', 380, -220], [5, '66%', '52%', 520, 180], [2, '-8%', '72%', 480, -140], [0, '80%', '86%', 360, 160]];
export function Drift({ set = SHAPES }: { set?: typeof SHAPES }) {
  const box = useRef<HTMLDivElement>(null), { scrollYProgress } = useScroll({ target: box, offset: ['start end', 'end start'] });
  return <div ref={box} className="drift" aria-hidden="true">{set.map((s, i) => <Shape key={i} s={s} p={scrollYProgress} />)}</div>;
}
function Shape({ s: [k, left, top, size, speed], p }: { s: typeof SHAPES[number]; p: ReturnType<typeof useScroll>['scrollYProgress'] }) {
  const y = useTransform(p, [0, 1], still() ? [0, 0] : [speed, -speed]), rotate = useTransform(p, [0, 1], still() ? [0, 0] : [speed / 6, -speed / 6]);
  return <motion.i className={`k${k}`} style={{ left, top, width: size, height: size * 0.951, y, rotate }} />;
}
