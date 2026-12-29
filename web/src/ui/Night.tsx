// Dark mode mein home par raat ka aasman: thehre hue tare, chand timtimate hue, aur kabhi kabhi aik toot'ta tara.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { calm } from '../lib/motion';
import { useBeside } from '../state/callplace';
import { useApp } from '../state/store';

const root = () => document.documentElement;
const watch = (f: () => void) => {
  const m = new MutationObserver(f);
  m.observe(root(), { attributes: true, attributeFilter: ['data-dark'] });
  return () => m.disconnect();
};
export function useNight() {
  const dark = useSyncExternalStore(watch, () => root().hasAttribute('data-dark'));
  const beside = useBeside();
  return useApp((s) => s.starry && !s.current) && dark && !beside;
}

/** Har dafa wohi aasman: tare apni jagah nahi badalte. */
function seeded(n: number) {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const TWINKLES = [[8, 34, 3], [19, 58, 2], [31, 18, 2.5], [44, 44, 3], [57, 27, 2], [66, 62, 2.5], [76, 38, 3.5], [87, 53, 2], [94, 24, 2.5]] as const;

export function Night() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shot = useRef<HTMLElement>(null);
  // Tare aik hi dafa bante hain, sirf size badalne par dobara: khaali baithe kuch kharch nahi.
  useEffect(() => {
    const el = canvas.current!;
    const draw = () => {
      const [w, h, dense] = [el.clientWidth, el.clientHeight, Math.min(2, devicePixelRatio || 1)];
      if (!w || !h) return;
      el.width = Math.round(w * dense);
      el.height = Math.round(h * dense);
      const g = el.getContext('2d')!;
      g.scale(dense, dense);
      const next = seeded(7);
      for (let i = Math.round(Math.min(150, Math.max(45, (w * h) / 10_000))); i > 0; i--) {
        const y = next() ** 1.4;
        g.globalAlpha = (0.25 + next() * 0.6) * (1 - y * 0.6);
        g.fillStyle = ['#fff', '#cfdcff', '#ffeccb'][Math.floor(next() ** 2 * 3)]!;
        g.beginPath();
        g.arc(next() * w, y * h * 0.9, 0.5 + next() ** 3 * 1.1, 0, 7);
        g.fill();
      }
    };
    const size = new ResizeObserver(draw);
    size.observe(el);
    return () => size.disconnect();
  }, []);
  useEffect(() => {
    let timer = 0;
    const fly = () => {
      timer = window.setTimeout(fly, 14_000 + Math.random() * 20_000);
      const el = shot.current!;
      const { clientWidth: w, clientHeight: h } = el.parentElement!;
      if (calm() || document.querySelector('dialog[open]')) return;
      const way = Math.random() < 0.5 ? 1 : -1;
      const [x, y, far, tilt] = [w * (way > 0 ? 0.08 + Math.random() * 0.45 : 0.47 + Math.random() * 0.45), h * (0.05 + Math.random() * 0.25), Math.min(520, w * 0.6), 20 + Math.random() * 14];
      const at = (d: number, long: number) => `translate(${x}px, ${y}px) scaleX(${way}) rotate(${tilt}deg) translateX(${d}px) scaleX(${long})`;
      el.animate([{ transform: at(0, 0.1), opacity: 0 }, { transform: at(far * 0.3, 1), opacity: 1, offset: 0.25 }, { transform: at(far, 0.35), opacity: 0 }], { duration: 1050, easing: 'cubic-bezier(.3, .1, .6, 1)' });
    };
    timer = window.setTimeout(fly, 3500 + Math.random() * 4000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="night" aria-hidden="true">
      <canvas ref={canvas} />
      {TWINKLES.map(([x, y, r], i) => <i key={x} style={{ left: `${x}%`, top: `${y}%`, width: r, height: r, animationDelay: `${-i * 1.37}s`, animationDuration: `${3.2 + (i % 4) * 0.9}s` }} />)}
      <b ref={shot} />
    </div>
  );
}
