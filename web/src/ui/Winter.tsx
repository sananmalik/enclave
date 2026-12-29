// Sardiyon mein home ka manzar: girti barf, neeche barf ke teele, aur aik snowman jo dabane par khush hota hai.
import { useEffect, useRef, useState } from 'react';
import { calm, move, SPRING } from '../lib/motion';
import { isWinter, snow, type Snow } from '../lib/snow';
import { useBeside } from '../state/callplace';
import { get, useApp } from '../state/store';
import { BODY } from './shape';
import { buzz } from '../lib/haptic';

const LEAVE = 1100;
/** Mausam ho aur koi chat khuli na ho: parhte waqt kuch nahi hilta. Button se band karne par manzar aahista rukhsat hota hai, foran ghayab nahi. */
export function useWinter() {
  const beside = useBeside();
  const here = useApp((s) => !s.current && isWinter(s.today)) && !beside;
  const on = useApp((s) => s.snow);
  const [stays, setStays] = useState(on);
  useEffect(() => {
    if (on) { setStays(true); return; }
    const t = setTimeout(() => setStays(false), LEAVE);
    return () => clearTimeout(t);
  }, [on]);
  return { shown: here && (on || stays), on };
}

const Hat = () => <><path className="wool" d="M63 40Q66 4 95 2Q124 4 127 40z" /><path className="fold" d="M56 34Q95 22 134 34q5 12-1 19Q95 41 57 53q-6-7-1-19z" /><circle className="fold" cx="95" cy="2" r="11" /></>;
const LOOKS = [
  <Hat key="0" />,
  <g key="1"><path className="wire" d="M22 78Q30 2 95 1Q160 2 168 78" /><rect className="wool" x="5" y="66" width="30" height="42" rx="15" /><rect className="wool" x="155" y="66" width="30" height="42" rx="15" /></g>,
  <g key="2"><Hat /><path className="shades" d="M42 70h106v6l-5 3q-3 22-21 22h-6q-15 0-18-18h-6q-3 18-18 18h-6q-18 0-21-22l-5-3z" /></g>,
];

export function Winter({ people, on }: { people: boolean; on: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const man = useRef<HTMLButtonElement>(null);
  const sky = useRef<Snow>(undefined);
  const [taps, setTaps] = useState(0);
  const [room, setRoom] = useState(false);
  const [fresh] = useState(() => performance.now() - get().snowAt < 500); // abhi button se chalayi: aahista aati hai. Chat se wapsi par pehle se maujood
  useEffect(() => {
    const s = snow(canvas.current!);
    sky.current = s;
    return s.stop;
  }, []);
  useEffect(() => sky.current?.flow(on), [on]);
  // Lambi list ho to snowman hat jata hai: chat ke naam ke peeche ya upar kabhi nahi aata.
  useEffect(() => {
    const list = document.getElementById('chats');
    if (!people || !list) { setRoom(false); return; }
    let frame = 0;
    const look = () => {
      frame = 0;
      const top = man.current!.offsetTop - 14;
      const end = Math.max(0, ...[...list.children].map((el) => (el as HTMLElement).offsetTop + (el as HTMLElement).offsetHeight));
      setRoom(list.scrollHeight <= list.clientHeight + 1 && list.offsetTop + end < top);
    };
    // Paimaish frame mein aik hi dafa: list bante waqt har tabdeeli par poora layout nahi banwana parta.
    const soon = () => { frame ||= requestAnimationFrame(look); };
    const size = new ResizeObserver(soon); // shuru mein bhi khud bulata hai
    size.observe(list);
    const rows = new MutationObserver(soon);
    rows.observe(list, { childList: true, attributes: true, attributeFilter: ['class'] });
    return () => { cancelAnimationFrame(frame); size.disconnect(); rows.disconnect(); };
  }, [people]);

  // Khaali jagah dabao to snowman wahan barf ka gola phenkta hai. Chat, button aur likhai waise hi kaam karte hain.
  const ready = people && room && on;
  useEffect(() => {
    const el = man.current!;
    const side = el.parentElement!;
    if (!ready) return;
    const hurl = (e: MouseEvent) => {
      if (calm() || !(e.target as Element).matches('.side, .floor, .rail, .chats, .rows, .cards, .salam, .sift')) return;
      const box = side.getBoundingClientRect();
      const to = { x: e.clientX - box.x, y: e.clientY - box.y };
      const right = to.x > el.offsetLeft + el.offsetWidth / 2;
      sky.current?.hurl({ x: el.offsetLeft + el.offsetWidth * (right ? 0.98 : 0.02), y: el.offsetTop + el.offsetHeight * 0.42 }, to);
      const way = right ? 1 : -1;
      move(el.querySelector<HTMLElement>(right ? '.arm.right' : '.arm.left'), [{ transform: 'none' }, { transform: `rotate(${-62 * way}deg)`, offset: 0.22 }, { transform: `rotate(${26 * way}deg)`, offset: 0.5 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' });
      move(el.querySelector<HTMLElement>('svg'), [{ transform: 'none' }, { transform: `rotate(${-5 * way}deg)`, offset: 0.22 }, { transform: `rotate(${6 * way}deg)`, offset: 0.5 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' });
    };
    side.addEventListener('click', hurl);
    return () => side.removeEventListener('click', hurl);
  }, [ready]);

  const tap = () => {
    const el = man.current!;
    buzz('tick');
    setTaps(taps + 1);
    sky.current?.gust(taps % 2 ? -1 : 1);
    sky.current?.puff(el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight - 14);
    move(el.querySelector<HTMLElement>('svg'), [{ transform: 'none' }, { transform: 'scale(1.1, .86)', offset: 0.14 }, { transform: 'translateY(-34px) scale(.95, 1.06) rotate(-5deg)', offset: 0.45 }, { transform: 'scale(1.08, .9)', offset: 0.8 }, { transform: 'none' }], { duration: 620, easing: 'ease-out' });
    move(el.querySelector<HTMLElement>('.wears'), [{ transform: 'translateY(-46px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 160, fill: 'backwards', easing: SPRING });
  };
  return (
    <>
      <div className={`winter${fresh ? ' fresh' : ''}${on ? '' : ' off'}`} aria-hidden="true">
        <canvas ref={canvas} />
        <svg className="drift" viewBox="0 0 1200 120" preserveAspectRatio="none">
          <path className="far" d="M0 62C130 18 300 14 470 52S790 92 930 48S1130 22 1200 40V120H0z" />
          <path className="near" d="M0 74C110 58 210 62 330 84S600 112 760 84S1060 56 1200 82V120H0z" />
        </svg>
      </div>
      <button ref={man} type="button" className={`snowman${fresh ? ' fresh' : ''}`} hidden={!people} data-away={!room || !on || undefined} disabled={!room || !on} aria-label="Snowman" title="Click an empty spot and I will throw a snowball" onClick={tap}>
        <svg viewBox="-60 -14 310 360" aria-hidden="true">
          <path className="twig arm left" d="M10 222L-48 176M-30 190l-22 2M-26 193l-2-24" /><path className="twig arm right" d="M180 222l58-46M220 190l22 2M216 193l2-24" />
          <path className="ball" transform="translate(-14 134) scale(1.146)" d={BODY} />
          <path className="shape" d="M178 226Q188 250 176 284Q164 318 128 322" />
          <circle className="coal" cx="95" cy="236" r="7" /><circle className="coal" cx="95" cy="268" r="7" />
          <path className="ball" transform="translate(8 14) scale(.915)" d={BODY} />
          <g className="coal blink"><circle cx="70" cy="86" r="9" /><circle cx="120" cy="86" r="9" /></g>
          <path className="nose" d="M88 100q12-8 16 2l28 12q3 3-2 4l-32 2q-14-6-10-20z" />
          <path className="grin" d="M70 128q24 20 48 2" />
          <path className="blush" d="M46 112a9 6 0 1 0 18 0a9 6 0 1 0-18 0M134 112a9 6 0 1 0 18 0a9 6 0 1 0-18 0" />
          <path className="scarf" d="M36 158Q95 188 154 158q12 10 6 24Q95 212 30 182q-6-14 6-24z" /><path className="scarf tail" d="M126 186l30-8 8 58-28 6z" />
          <g className="wears" key={taps % LOOKS.length}>{LOOKS[taps % LOOKS.length]}</g>
        </svg>
      </button>
    </>
  );
}
/** + button par jami hui thori si barf. */
export const SnowCap = ({ on }: { on: boolean }) => <svg className={`snow-cap${on ? '' : ' off'}`} viewBox="0 0 100 34" aria-hidden="true"><path d="M50 1Q56 1 62 6L84 21Q91 27 84 30Q79 32 75 27Q71 24 67 28Q63 33 58 27Q53 20 48 26Q44 32 39 28Q34 23 30 27Q25 33 18 30Q9 27 16 21L38 6Q44 1 50 1z" /></svg>;
