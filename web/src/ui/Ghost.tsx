// Jab tak asli cheez aaye, us ki jagah us jaisi shakal: soye hue saaye, bulbule, qataarein.
// Pehle lamhe kuch nahi dikhta (style.css, .ghosts): tez internet par yeh jhalak kar shor na machaye.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { useApp } from '../state/store';
import { greeting } from '../lib/format';
import { usePhone } from '../lib/motion';
import { homeCards, homeRings } from '../lib/local';
import { Icon, Logo, Wordmark, type IconName } from './basics';
import { BODY } from './shape';

const Ghosts = ({ id, className, children }: { id: string; className: string; children: ReactNode }) => (
  <div id={id} className={`ghosts ${className}`} role="status"><span className="sr">Loading…</span>{children}</div>
);
/** Lehar: har agla saaya thora baad mein dhalta hai. */
const turn = (i: number, more?: CSSProperties) => ({ '--turn': `${i * 0.12}s`, ...more }) as CSSProperties;
const Face = () => <svg viewBox="0 0 190.2 180.9" aria-hidden="true"><path d={BODY} /><path className="nap" d="M54 88q12 11 24 0M112 88q12 11 24 0M88 120h14" /></svg>;
const Bar = ({ wide }: { wide: string }) => <i className="bar-ghost" style={{ width: wide }} />;

// [mera hai, chaurai %, kitni satrein]: asli guftagu jaisi, aur har dafa wohi
const TALK = [[0, 46, 1], [0, 62, 2], [1, 38, 1], [0, 34, 1], [1, 56, 2], [1, 28, 1], [0, 52, 1], [1, 44, 1]] as const;
export const ChatGhost = ({ group }: { group: boolean }) => (
  <Ghosts id="skeleton" className={`talk-ghost${group ? ' group' : ''}`}>
    {TALK.map(([mine, wide, lines], i) => {
      const first = TALK[i - 1]?.[0] !== mine;
      return <div key={i} className={`${mine ? 'mine' : 'theirs'}${first ? ' first' : ''}`} style={turn(TALK.length - i, { width: `${wide}%` })}>{group && !mine && first && <Face />}
        <span className="bubble">{Array.from({ length: lines }, (_, n) => <Bar key={n} wide={n ? '55%' : '100%'} />)}</span></div>;
    })}
  </Ghosts>
);

/** Nayi stories ki qatar ki jagah, jab tak woh server se aa rahi hain. Pichhli dafa koi na thi to kuch nahi. */
export function RingsGhost() {
  const [room] = useState(homeRings.last);
  if (!room) return null;
  return <div className="rings ghosts" aria-hidden="true">{Array.from({ length: room + 1 }, (_, i) => <span key={i} className="told" style={turn(i)}><span className="pane"><span className="avatar"><Face /></span></span><small><Bar wide="70%" /></small></span>)}</div>;
}

const NAMES = ['62%', '48%', '70%', '54%', '66%', '45%'];
/** Phone ke ghar ka aasman (Nav.tsx, Yard): saaye mein bhi yehi, taake khulte waqt kuch na hile. */
export const YardSky = () => <><i className="orb" /><i className="puff" /><i className="puff" /><i className="hill" /></>;
/** App khul rahi hai aur is device par list abhi nahi: poori home ka saaya. */
export function HomeGhost() {
  const compact = useApp((s) => s.compact);
  const phone = usePhone();
  const nav = (icon: IconName, name: string, on = false) => <button type="button" className="nav" id={`tab-${name.toLowerCase()}`} disabled aria-pressed={on}><Icon name={icon} /><span>{name}</span></button>;
  const [cards] = useState(() => (compact ? 0 : Math.min(3, homeCards.last())));
  const hello = greeting(new Date().getHours());
  const me = <span className="my-door ghosts"><span className="avatar small"><Face /></span></span>;
  return (
    <div className="app"><aside className="side">
      {!phone && <div className="rail" aria-hidden="true"><span className="home-mark"><Logo /><b>Enclave</b></span>{nav('chats', 'Chats', true)}{nav('ring', 'Stories')}{nav('call', 'Calls')}{nav('board', 'Wall')}<span className="rail-gap" />{me}</div>}
      <div className="floor"><div className={`chats calm${compact ? ' compact' : ''}${cards ? '' : ' calm'}`}>
        <header className="salam">{phone
          ? <div className="yard"><YardSky /><div className="salam-words"><h1><span className="head-mark"><Logo /><Wordmark /></span></h1><p className="yard-hello">{hello}</p><p className="tally">Opening your chats</p></div>{me}<div className="yard-folk" /><i className="yard-hill" /></div>
          : <div className="salam-words"><h1>{hello}</h1><p className="tally">Opening your chats</p></div>}<RingsGhost /></header>
        {cards > 0 && <div className="ghosts cards" aria-hidden="true">{Array.from({ length: cards }, (_, i) => <div key={i} className={`row-chat card k${[4, 1, 2][i]}`} style={turn(i)}><span className="avatar"><Face /></span><span className="row-main"><Bar wide="44%" /><Bar wide="76%" /></span></div>)}</div>}
        <div className="sift" aria-hidden="true" />
        <Ghosts id="home-ghost" className="rows">
          {NAMES.map((wide, i) => <div key={i} className="row-chat" style={turn(i)}><span className="avatar"><Face /></span><span className="row-main"><Bar wide={wide} /><Bar wide="84%" /></span></div>)}
        </Ghosts>
      </div></div>
      {phone && <div className="dock" aria-hidden="true">{nav('chats', 'Chats', true)}{nav('ring', 'Stories')}<span className="plus-spot"><span className="send" /></span>{nav('call', 'Calls')}{nav('board', 'Wall')}</div>}
    </aside></div>
  );
}
/** Settings aur info ki qataarein. */
export const LinesGhost = ({ count = 3 }: { count?: number }) => (
  <Ghosts id="lines-ghost" className="lines-ghost">{Array.from({ length: count }, (_, i) => <div key={i} style={turn(i)}><Bar wide={NAMES[i % 6]!} /><Bar wide="36%" /></div>)}</Ghosts>
);
