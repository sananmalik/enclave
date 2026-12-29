// Lottie ka player tab utarta hai jab koi animation nazar aane lage. Files: lottie/make.mjs se.
import { useEffect, useRef } from 'react';
import type { AnimationItem } from 'lottie-web';
import { still, useSeen } from './bits';

const FILES = import.meta.glob<object>('./lottie/*.json', { import: 'default' });
export type LottieName = 'lock' | 'timer' | 'letter' | 'dice' | 'plane' | 'voice' | 'burst';
let ready: Promise<Awaited<ReturnType<typeof load>>> | null = null;
const load = () => import('lottie-web/build/player/esm/lottie_light.min.js').then((m) => m.default);
/** Scroll ke dauran sab animations ruki rehti hain: us waqt har frame scroll ka haq hai, aur kisi ko pata nahi chalta. */
const player = () => ready ??= load().then((lottie) => {
  let rest = 0;
  addEventListener('scroll', () => {
    if (rest) clearTimeout(rest); else lottie.freeze();
    rest = window.setTimeout(() => { rest = 0; lottie.unfreeze(); }, 160);
  }, { passive: true });
  return lottie;
});
/** play: har dafa ginti barhne par aik baar. Na ho to jab tak nazar aaye, chalta rehta hai. */
export function Lottie({ name, className = '', play }: { name: LottieName; className?: string; play?: number }) {
  const box = useRef<HTMLSpanElement>(null), item = useRef<AnimationItem | null>(null), seen = useSeen(box, '120px'), once = play !== undefined, seenNow = useRef(seen);
  seenNow.current = seen;
  useEffect(() => {
    if (!seen || item.current) return;
    let off = false;
    void Promise.all([player(), FILES[`./lottie/${name}.json`]!()]).then(([lottie, data]) => {
      if (off || item.current || !box.current) return;
      const it = item.current = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop: !once, autoplay: false, animationData: structuredClone(data) });
      if (once) return;
      if (still()) it.goToAndStop(100, true); else if (seenNow.current) it.play();
    });
    return () => { off = true; };
  }, [seen, name, once]);
  useEffect(() => { if (!once && !still()) { if (seen) item.current?.play(); else item.current?.pause(); } }, [seen, once]);
  useEffect(() => { if (play && !still()) item.current?.goToAndPlay(0, true); }, [play]);
  useEffect(() => () => { item.current?.destroy(); item.current = null; }, []);
  return <span ref={box} className={`lottie ${className}`} aria-hidden="true" />;
}
