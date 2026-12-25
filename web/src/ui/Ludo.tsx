// Ludo ki mez: board, dice aur khiladi.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { movable, YARD, type Ludo, type LudoBoard, type LudoEvent } from '../lib/games';
import { burst, calm, move } from '../lib/motion';
import { cornerOf, joinGame, lastMoveAt, leaveGame, moveToken, removePlayer, roll, startGame, startWithout, useGame } from '../state/games';
import { set, useApp, useMe } from '../state/store';
import type { Item } from '../types';
import { Button, IconButton } from './basics';
import { brokenText, LudoGround, LudoTokens, Piece, timeOf, useNames } from './Game';
import { buzz } from '../lib/haptic';

export const closeLudo = () => set({ game: null });

/** Waqiat aik aik kar ke dikhana: dice ghoomti hai, goti khana khana chalti hai, phir agla. Khulte hi purane nahi chalte. */
function useStage(events: readonly LudoEvent[], still: boolean) {
  const [shown, setShown] = useState(events.length);
  const [idle, setIdle] = useState(true);
  const until = useRef(0);
  useEffect(() => {
    if (shown > events.length || (shown < events.length && (still || calm()))) { setShown(events.length); setIdle(true); return; }
    const wait = Math.max(0, until.current - performance.now());
    const timer = setTimeout(() => {
      if (shown === events.length) return setIdle(true);
      const from = Math.max(shown, events.length - 8); // dair se aaye to sirf aakhri chand
      until.current = performance.now() + timeOf(events[from]!);
      setIdle(false);
      setShown(from + 1);
    }, wait);
    return () => clearTimeout(timer);
  }, [shown, events.length, events, still]);
  return { shown: Math.min(shown, events.length), idle: idle && shown >= events.length };
}

/** Chat ke andar card (inline) aur poori screen, dono par yahi mez: jahan ho wahin khelo. */
export function LudoTable({ item, inline = false }: { item: Item; inline?: boolean }) {
  const me = useMe();
  const game = item.content!.game!;
  const s = useGame<Ludo>(item);
  const names = useNames(game);
  const mine = game.players.indexOf(me.username);
  const still = useApp((a) => inline && a.game?.cid === item.cid); // poori screen upar khuli hai: neeche wala chup chap sath chalta hai
  const { shown, idle } = useStage(s.events, still);
  const act = shown ? s.events[shown - 1] : undefined;
  const begun: LudoBoard = act?.board ?? { ...s, pos: s.pos.map((p) => p.map(() => YARD)), turn: 0, phase: 'roll', die: 0, places: [], out: s.out };
  const board = idle ? s : begun;
  const over = idle && s.stage === 'over';
  const live = idle && s.stage === 'play' && s.broken === null;
  const myTurn = live && s.turn === mine;
  const can = myTurn && s.phase === 'move' ? movable(s.pos[mine]!, s.die) : undefined;
  const rolling = myTurn && s.phase === 'roll';
  const lastRoll = s.events.slice(0, shown).findLast((e) => e.type === 'roll');
  const who = (i: number, verb: string, yours = verb) => (i === mine ? `You ${yours}` : `${names[i]} ${verb}`);
  const first = s.places[0];
  const turn = !idle && act ? act.seat : s.turn; // jis ki chaal abhi chal rahi hai

  // Dice rukne se pehle number nahi batate: na likhai mein, na screen reader ko.
  const [landed, setLanded] = useState(shown);
  useEffect(() => { const t = setTimeout(() => setLanded(shown), calm() ? 0 : 640); return () => clearTimeout(t); }, [shown]);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 20_000); return () => clearInterval(t); }, []);
  const slow = live && s.turn !== mine && mine >= 0 && !s.out[mine] && Date.now() - lastMoveAt(item) > 600_000;

  const stage = useRef<HTMLDivElement>(null);
  const cheered = useRef(over);
  useEffect(() => {
    if (!over || cheered.current) return;
    cheered.current = true;
    if (first === mine && !still) burst(stage.current!, '🎉🎊⭐');
  }, [over, first, mine, still]);

  const status = !item.id ? 'Sending…' : s.broken !== null && idle ? brokenText(names[s.broken]!)
    : s.stage === 'join' ? (s.missing.includes(mine) ? `${names[0]} invited you to play` : `Waiting for ${s.missing.map((i) => names[i]).join(', ')} to join`)
    : over ? (first === undefined ? 'This game was cancelled' : first === mine ? 'You won!' : `${names[first]} won!`)
    : !idle && act ? (act.type === 'roll' && landed !== shown ? `${who(act.seat, 'is rolling', 'are rolling')}…` : act.type === 'out' ? `${who(act.seat, 'left', 'left')} the game`
      : act.type === 'move' ? (act.hit.length ? `${who(act.seat, 'sent', 'sent')} ${names[act.hit[0]!.seat] === 'You' ? 'you' : names[act.hit[0]!.seat]} back to the start!` : act.to === 56 ? `${who(act.seat, 'brought', 'brought')} a token home!` : `${who(act.seat, 'rolled', 'rolled')} ${act.board.die || ''}`.trim())
      : act.note === 'burnt' ? 'Three sixes in a row, so the turn passes' : act.note === 'stuck' ? `${who(act.seat, 'rolled', 'rolled')} ${act.die}, no move` : `${who(act.seat, 'rolled', 'rolled')} ${act.die}`)
    : rolling ? (s.die === 6 && act?.seat === mine ? 'Roll again!' : 'Your turn, roll the dice') : can ? 'Choose a token to move' : `${names[s.turn]}'s turn`;

  const chip = (corner: number) => {
    const i = game.players.findIndex((_, seat) => cornerOf(game, seat) === corner);
    if (i < 0) return <span key={corner} />;
    const place = board.places.indexOf(i);
    return (
      <div key={corner} className={`ludo-chip seat${corner}${s.stage === 'play' && !over && turn === i ? ' acting' : ''}${board.out[i] ? ' gone' : ''}`}>
        <Piece who={game.players[i]!} corner={corner} glad={place === 0} sad={over && place !== 0 && !board.out[i]} />
        <span className="cut" dir="auto">{names[i]}</span>
        {board.out[i] ? <small>Left</small> : place >= 0 ? <b>{['1st', '2nd', '3rd', '4th'][place]}</b> : s.stage === 'join' && <small>{s.missing.includes(i) ? 'Invited' : 'Ready'}</small>}
      </div>
    );
  };
  return (
    <div className={inline ? 'game ludo ludo-card' : 'ludo'} ref={stage}>
      {!inline && <header className="dialog-head"><h2 id="ludo-title">Ludo</h2><IconButton icon="close" label="Close" data-close onClick={closeLudo} /></header>}
      <div className="ludo-row">{chip(0)}{chip(1)}</div>
      <div className="ludo-board"><LudoGround /><LudoTokens game={game} board={board} act={act} seq={shown} can={can} names={names} still={still} onPick={(t) => { buzz('tick'); moveToken(item, t); }} /></div>
      <div className="ludo-row">{chip(3)}{chip(2)}</div>
      <div className="ludo-foot">
        <p className="game-state" aria-live="polite"><strong>{status}</strong></p>
        {inline && !!item.id && <IconButton icon="expand" label="Open full screen" className="ludo-open" onClick={() => set({ game: { chat: item.chat, cid: item.cid } })} />}
        {!item.id ? null : s.stage === 'join' ? <span className="row">
          {s.missing.includes(mine) && <Button className="primary" onClick={() => joinGame(item)}>Join</Button>}
          {mine === 0 && s.missing.length < game.players.length - 1 && <Button className="primary" onClick={() => startWithout(item)}>Start without {s.missing.length === 1 ? names[s.missing[0]!] : 'them'}</Button>}</span>
          : over ? mine >= 0 && <Button className="primary" onClick={() => { startGame(item.chat, 'ludo', game.players.filter((u) => u !== me.username), game.tokens); closeLudo(); }}>New game</Button>
          : <button type="button" id={inline ? undefined : 'ludo-dice'} className={`dice-button seat${cornerOf(game, turn)}${rolling ? ' ready' : ''}`} disabled={!rolling} aria-label={rolling ? 'Roll the dice' : `Dice, ${lastRoll && landed === shown ? `last roll ${lastRoll.die}` : 'not rolled yet'}`} data-landed={landed === shown || undefined}
              onClick={() => { buzz('firm'); roll(item); }}><Dice die={lastRoll?.type === 'roll' ? lastRoll.die : 1} turn={s.events.slice(0, shown).filter((e) => e.type === 'roll').length} /></button>}
      </div>
      {!inline && <div className="ludo-more">
        <details><summary>Rules</summary><p>Roll a 6 to bring a token out. A 6, sending someone back or bringing a token home gives another roll, but three sixes in a row end the turn. Tokens on stars and coloured start squares are safe. An exact roll is needed to get home. The first with all tokens home wins.</p><p>Every roll is made from secret numbers of all players together, so no one can choose it, and every device checks it.</p></details>
        {slow && <Button className="quiet danger" onClick={() => void removePlayer(item, s.turn)}>Remove {names[s.turn]}</Button>}
        {mine >= 0 && !s.out[mine] && s.stage !== 'over' && s.broken === null && <Button className="quiet" onClick={() => void leaveGame(item)}>Leave</Button>}
      </div>}
    </div>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[29, 24], [71, 24], [29, 50], [71, 50], [29, 76], [71, 76]],
};
const FACES: [number, string][] = [[1, ''], [2, 'rotateY(90deg)'], [3, 'rotateX(90deg)'], [4, 'rotateX(-90deg)'], [5, 'rotateY(-90deg)'], [6, 'rotateY(180deg)']];
const SHOW: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
/** Asli paasa: chhe rukh, ghoom kar sahi number par rukta hai. Number pehle se tay hai, ghoomna sirf dikhane ko. */
function Dice({ die, turn }: { die: number; turn: number }) {
  const cube = useRef<HTMLSpanElement>(null);
  const was = useRef(turn);
  const [x, y] = SHOW[die]!;
  const rest = `rotateX(${x}deg) rotateY(${y}deg)`;
  useLayoutEffect(() => {
    if (was.current === turn) return;
    was.current = turn;
    move(cube.current, [{ transform: `rotateX(${x + 540}deg) rotateY(${y - 720}deg)` }, { transform: rest }], { duration: 680, easing: 'cubic-bezier(.2, .7, .25, 1)' });
    move(cube.current?.parentElement, [{ transform: 'none' }, { transform: 'translateY(-26px) scale(1.12)', offset: 0.35 }, { transform: 'none', offset: 0.8 }, { transform: 'scale(1.05, .95)', offset: 0.88 }, { transform: 'none' }], { duration: 720, easing: 'ease-out' });
  }, [turn, x, y, rest]);
  return (
    <span className="dice" aria-hidden="true"><span ref={cube} className="cube" style={{ transform: rest }}>
      {FACES.map(([n, turned]) => <svg key={n} viewBox="0 0 100 100" style={{ transform: `${turned} translateZ(calc(var(--die) / 2))` }}><rect x="1" y="1" width="98" height="98" rx="20" />{PIPS[n]!.map(([cx, cy]) => <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={n === 1 ? 13 : 9.5} className={n === 1 ? 'one' : ''} />)}</svg>)}
    </span></span>
  );
}
