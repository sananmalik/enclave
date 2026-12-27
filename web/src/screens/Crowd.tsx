// Login page ka manzar: aasman waqt ke hisab se, aur rehne wale jo likhne wale ko dekhte hain, password par aankhein band kar lete hain, aur aapas mein baatein karte hain.
import { memo, useEffect, useState, type CSSProperties, type PointerEvent } from 'react';
import { isUsername } from '../lib/format';
import { laugh } from '../lib/life';
import { born, type Look } from '../lib/look';
import { calm, move } from '../lib/motion';
import { isWinter } from '../lib/snow';
import { Avatar } from '../ui/basics';

/** Form ka haal: kaam chal raha hai, ya kuch ghalat likha gaya. */
export type Feel = 'busy' | 'wrong' | null;
/** Kis khane mein likha ja raha hai. */
export type Spot = string | null;

/** seed: chehra. x: chaurai ka kitna hissa, size: panel ki chaurai ka kitna, up: zameen se apna kitna hissa upar. hat: 2 oon ki topi, sirf sardiyon mein. */
const CAST: { seed: string; x: number; size: number; up: number; colour: Look['colour']; hat?: number; wool?: true; back?: true }[] = [
  { seed: 'saathi 20', x: 17, size: 27, up: -9, colour: 5, wool: true },
  { seed: 'saathi 35', x: 83, size: 28, up: -7, colour: 1 },
  { seed: 'saathi 5', x: 31.5, size: 22, up: 82, colour: 2, back: true },
  { seed: 'saathi 55', x: 68.5, size: 23, up: 72, colour: 6, wool: true, back: true },
  { seed: 'saathi 10', x: 95, size: 18, up: 104, colour: 3, hat: 7, back: true },
  { seed: 'saathi 75', x: 5, size: 17, up: 112, colour: 4, back: true },
];
const LOOKS: Look[] = CAST.map(({ seed, colour, hat, wool }) => ({ ...born(seed), colour, hat: wool && isWinter(Date.now()) ? 2 : hat ?? 0 }));
/** Kaun kya kehta hai: [CAST ka number, baat]. */
const TALK: [number, string][] = [[0, 'Chai at five?'], [1, 'Always.'], [2, 'I saved you a seat'], [3, 'Look at this photo!'], [1, 'Ha! Send it again'], [0, 'Movie on Friday?'], [3, 'I am in'], [2, 'Goodnight, all of you']];

const hail = () => { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening'; };
const hop = (el: Element | null | undefined, high: number, delay = 0) => move(el?.querySelector<HTMLElement>('.avatar'), [{ transform: 'none' }, { transform: `translateY(-${high}%) rotate(${high / 4}deg)`, offset: 0.35 }, { transform: 'scale(1.06, .92)', offset: 0.75 }, { transform: 'none' }], { duration: 480, delay, easing: 'ease-out' });
const Says = ({ children }: { children: string }) => <b className="chirp">{children}</b>;

/** Peeche ke log. says: [kaun, kya]. */
const Folk = memo(function Folk({ i, says }: { i: number; says?: string }) {
  const c = CAST[i]!;
  return (
    <i className={`folk${c.back ? ' back' : ''}${c.x < 25 ? ' start' : c.x > 75 ? ' end' : ''}`} data-who-is={c.seed} style={{ '--x': c.x, '--s': c.size, '--up': c.up, '--wait': `${120 + i * 70}ms` } as CSSProperties}>
      <Avatar seed={c.seed} look={LOOKS[i]} />{says && <Says key={says}>{says}</Says>}
    </i>
  );
});

/** Darmiyan mein aap: username likhte jao, wohi kirdaar banta jata hai. quiet: installed app, wahan aapas ki baatein nahi. */
export const Crowd = memo(function Crowd({ feel, username, at, peek, quiet }: { feel: Feel; username: string; at: Spot; peek: boolean; quiet: boolean }) {
  const [turn, setTurn] = useState(-1); // jift: baat, taaq: khamoshi
  useEffect(() => {
    if (quiet) return;
    const t = setInterval(() => { if (!calm()) setTurn((n) => (n + 1) % (TALK.length * 2)); }, 2300);
    return () => clearInterval(t);
  }, [quiet]);
  const mine = feel === 'wrong' ? 'Hmm, not quite' : feel === 'busy' ? 'Opening the door…' : at === 'password' ? (peek ? null : 'Not looking!') : isUsername(username) ? `Hi, ${username}!` : null;
  const talk = !mine && !peek && turn >= 0 && turn % 2 === 0 ? TALK[turn / 2] : undefined;
  const says = peek && !feel && at === 'password' ? [3, 'Just a little peek'] as const : talk;

  const who = (e: PointerEvent) => (e.target as Element).closest<HTMLElement>('.folk');
  /** Dabao to woh hansta hai, aur aas paas walon mein lehar daur jati hai. */
  const poke = (e: PointerEvent<HTMLElement>) => {
    const el = who(e);
    if (!el) return;
    laugh(el.querySelector<HTMLElement>('.avatar')!.dataset.who!);
    const mid = (x: Element) => { const r = x.getBoundingClientRect(); return r.x + r.width / 2; };
    const x = mid(el);
    const near = [...e.currentTarget.querySelectorAll('.folk')].map((c) => [c, Math.abs(mid(c) - x)] as const); // pehle naapo, phir hilao
    for (const [c, far] of near) hop(c, c === el ? 20 : Math.max(6, 16 - far / 40), far * 0.5);
  };
  return (
    <div id="hero" className={`hero${feel ? ` ${feel}` : ''}`} aria-hidden="true" onPointerDown={poke} onMouseDown={(e) => e.preventDefault() /* likhne ka khana na chhoote */}
      onPointerOver={(e) => { const el = who(e); if (el && e.pointerType === 'mouse' && !el.contains(e.relatedTarget as Node | null)) hop(el, 9); }}>
      <i className="orb" /><i className="puff" /><i className="puff" /><i className="hill" />
      {!quiet && <p className="hail"><strong>{hail()}.</strong><span>Your people are inside.</span></p>}
      <div className="cast">
        {CAST.map((_, i) => <Folk key={i} i={i} says={says?.[0] === i ? says[1] : undefined} />)}
        <i id="keeper" className="folk keeper" style={{ '--x': 50, '--s': 35, '--up': -8, '--wait': '0ms' } as CSSProperties}>
          <Avatar seed={username || 'enclave'} sad={feel === 'wrong'} />{mine && <Says key={mine}>{mine}</Says>}
        </i>
      </div>
    </div>
  );
});
