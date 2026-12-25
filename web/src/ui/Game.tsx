// Games ki tasveer: chat ke andar card, aur Ludo ka board. Goti ki jagah har khiladi ka apna kirdaar.
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HOME, LANE, spotOf, YARD, TRACK, isSafe, type Game, type LudoBoard, type LudoEvent, type Ttt } from '../lib/games';
import { move, SPRING } from '../lib/motion';
import { cornerOf, placeMark, useGame } from '../state/games';
import { personName } from '../state/select';
import { useApp, useMe } from '../state/store';
import type { Item } from '../types';
import { Avatar, Button } from './basics';
import { buzz } from '../lib/haptic';

/** Khiladi ka kirdaar, us ki game wali jagah ke rang mein. */
export function Piece({ who, corner, sad, glad, className = '' }: { who: string; corner: number; sad?: boolean; glad?: boolean; className?: string }) {
  const look = useApp((s) => (who === s.me?.username ? s.me.look : s.people.get(who)?.look) ?? null);
  return <Avatar seed={who} look={look} sad={sad} className={`piece seat${corner}${glad ? ' glad' : ''} ${className}`} />;
}
export const useNames = (game: Game) => {
  const me = useMe();
  const people = useApp((s) => s.people);
  return game.players.map((u) => (u === me.username ? 'You' : personName({ me, people }, u)));
};
export const brokenText = (name: string) => `${name === 'You' ? 'Your app' : `${name}'s app`} sent a move that does not fit this game, so it has stopped.`;

// ---------- tic-tac-toe ----------
const COLOURS = [0, 3]; // lal aur neela
export function TttCard({ item }: { item: Item }) {
  const me = useMe();
  const game = item.content!.game!;
  const s = useGame<Ttt>(item);
  const names = useNames(game);
  const mine = game.players.indexOf(me.username);
  const [again, setAgain] = useState(-1); // khatam round is waqt tak dikhta hai jab tak agla shuru na ho
  const ready = useRef(false);
  useEffect(() => { ready.current = true; }, []);
  const ended = s.last && s.round.cells.every((c) => c === null) && again !== s.moves ? s.last : null;
  const shown = ended ?? s.round;
  const myTurn = !!item.id && s.broken === null && s.turn === mine && !ended;
  const status = !item.id ? 'Sending…' : s.broken !== null ? brokenText(names[s.broken]!)
    : ended ? (ended.winner === null ? 'It is a draw' : ended.winner === mine ? 'You won!' : `${names[ended.winner]} won`)
    : myTurn ? 'Your turn' : `${names[s.turn]}'s turn`.replace("You's", 'Your');
  return (
    <div className="game ttt">
      <div className="ttt-score">
        {game.players.map((u, i) => (
          <div key={u} className={`ttt-side${!ended && s.turn === i && s.broken === null ? ' acting' : ''}`}>
            <Piece who={u} corner={COLOURS[i]!} glad={ended?.winner === i} sad={!!ended && ended.winner === 1 - i} />
            <span className="cut" dir="auto">{names[i]}</span><b key={s.score[i]} aria-label={`${s.score[i]} won`}>{s.score[i]}</b>
          </div>
        ))}
      </div>
      <div className={`ttt-board${ended ? ' ended' : ''}`} role="group" aria-label="Tic-tac-toe board">
        {shown.cells.map((c, i) => (
          <button key={i} type="button" disabled={!myTurn || c !== null} className={shown.line?.includes(i) ? 'won' : ''}
            aria-label={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}, ${c === null ? 'empty' : names[c]}`}
            onClick={() => { buzz('tick'); placeMark(item, i); }}>
            {c !== null && <Mark key={`${s.score.join()}${s.draws}`} still={!ready.current}><Piece who={game.players[c]!} corner={COLOURS[c]!} glad={!!ended && ended.winner === c} sad={!!ended && ended.winner === 1 - c} /></Mark>}
          </button>
        ))}
        {shown.line && <Strike line={shown.line} still={!ready.current} />}
      </div>
      <p className="game-state" aria-live="polite"><strong>{status}</strong>{ended && s.turn !== mine && <span>{names[s.turn]} can start the next round</span>}</p>
      {ended && s.turn === mine && s.broken === null && <Button className="primary" onClick={() => setAgain(s.moves)}>Play again</Button>}
    </div>
  );
}
/** Sirf abhi rakha hua nishan uchhalta hai; purani game kholne par nahi. */
function Mark({ still, children }: { still: boolean; children: React.ReactNode }) {
  const [quiet] = useState(still);
  return <span className={`mark${quiet ? '' : ' landed'}`}>{children}</span>;
}
function Strike({ line, still }: { line: readonly number[]; still: boolean }) {
  const [quiet] = useState(still);
  const [x1, y1, x2, y2] = [(line[0]! % 3) + 0.5, Math.floor(line[0]! / 3) + 0.5, (line[2]! % 3) + 0.5, Math.floor(line[2]! / 3) + 0.5];
  const [dx, dy] = [Math.sign(x2 - x1) * 0.3, Math.sign(y2 - y1) * 0.3];
  return <svg className={`strike${quiet ? '' : ' draw'}`} viewBox="0 0 3 3" aria-hidden="true"><path pathLength="1" d={`M${x1 - dx} ${y1 - dy}L${x2 + dx} ${y2 + dy}`} /></svg>;
}

// ---------- ludo ka board ----------
const STAR = 'M0-.34L.1-.12.34-.1.16.06.22.3 0 .17-.22.3-.16.06-.34-.1-.1-.12z';
const Ground = memo(function Ground() {
  const cell = (x: number, y: number, name: string) => <rect key={`${x},${y}`} className={name} x={x + 0.05} y={y + 0.05} width=".9" height=".9" rx=".2" />;
  return (
    <svg className="ludo-ground" viewBox="0 0 15 15" aria-hidden="true">
      {[0, 1, 2, 3].map((c) => (
        <g key={c} className={`seat${c}`} transform={`rotate(${c * 90} 7.5 7.5)`}>
          <rect className="own" x=".1" y=".1" width="5.8" height="5.8" rx="1.300" /><rect className="floor" x=".95" y=".95" width="4.100" height="4.100" rx=".9" />
          <path className="own" d="M6.050 6.150v2.700L7.450 7.500z" strokeLinejoin="round" />
        </g>
      ))}
      {TRACK.map(([x, y], i) => cell(x, y, i % 13 ? 'cell' : `own seat${i / 13}`))}
      {[0, 1, 2, 3].flatMap((c) => [51, 52, 53, 54, 55].map((step) => { const [x, y] = spotOf(c, 0, step); return cell(x, y, `own seat${c}`); }))}
      {TRACK.map(([x, y], i) => isSafe(i) && <path key={i} className={i % 13 ? 'star' : 'star on'} transform={`translate(${x + 0.5} ${y + 0.5})`} d={STAR} />)}
    </svg>
  );
});

export const STEP = 135;
const GLIDE = 460;
const at = (corner: number, token: number, step: number) => { const [x, y] = spotOf(corner, token, step); return `translate(${x * 100}%, ${y * 100}%)`; };
/** Goti ka raasta: aik aik khana. */
const walk = (from: number, to: number) => (from === YARD ? [YARD, 0] : Array.from({ length: to - from + 1 }, (_, i) => from + i));
export const timeOf = (e: LudoEvent) => (e.type === 'roll' ? (e.note === 'six' || !e.note ? 820 : 1500) : e.type === 'out' ? 700 : (walk(e.from, e.to).length - 1) * STEP + (e.hit.length ? GLIDE : 0) + 140);

export function LudoTokens({ game, board, act, seq = 0, can, names, onPick, still }: { game: Game; board: LudoBoard; act?: LudoEvent; seq?: number; can?: readonly number[]; names: string[]; onPick?(token: number): void; still?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const was = useRef({ pos: board.pos, seq });
  useLayoutEffect(() => {
    const before = was.current;
    was.current = { pos: board.pos, seq };
    if (still || before.seq === seq || act?.type !== 'move') return; // aik waqia aik hi dafa chalta hai
    const find = (seat: number, token: number) => box.current?.querySelector<HTMLElement>(`[data-token="${seat}-${token}"]`);
    const steps = walk(act.from, act.to);
    const corner = cornerOf(game, act.seat);
    const el = find(act.seat, act.token);
    const long = (steps.length - 1) * STEP;
    if (el) {
      el.style.zIndex = '9';
      const run = move(el, steps.map((s) => ({ transform: at(corner, act.token, s) })), { duration: long, easing: 'linear' });
      if (run) run.onfinish = run.oncancel = () => { el.style.zIndex = ''; }; else el.style.zIndex = '';
      move(el.querySelector<HTMLElement>('.hop'), [{ transform: 'none' }, { transform: 'translateY(-38%) scale(1.12)' }, { transform: 'none' }], { duration: STEP, iterations: steps.length - 1, easing: 'ease-in-out' });
    }
    for (const h of act.hit) {
      const c = cornerOf(game, h.seat);
      move(find(h.seat, h.token), [{ transform: at(c, h.token, before.pos[h.seat]![h.token]!) }, { transform: at(c, h.token, YARD) }], { duration: GLIDE, delay: long, fill: 'backwards', easing: SPRING });
    }
  }, [board, act, seq, still, game]);
  const same = new Map<string, string[]>();
  board.pos.forEach((list, seat) => list.forEach((step, t) => {
    if (step === YARD || step === HOME) return;
    const key = spotOf(cornerOf(game, seat), t, step).join();
    same.set(key, [...same.get(key) ?? [], `${seat}-${t}`]);
  }));
  return (
    <div className="ludo-tokens" ref={box}>
      {board.pos.map((list, seat) => !board.out[seat] && list.map((step, t) => {
        const corner = cornerOf(game, seat);
        const id = `${seat}-${t}`;
        const crowd = step === YARD || step === HOME ? [id] : same.get(spotOf(corner, t, step).join())!;
        const n = crowd.length;
        const i = crowd.indexOf(id);
        const size = step === YARD ? 1.5 : step === HOME ? 0.56 : n === 1 ? 1.12 : n < 5 ? 0.74 : 0.56;
        const [dx, dy] = n === 1 ? [0, 0] : n === 2 ? [i ? 24 : -24, 0] : [(i % 2 ? 24 : -24), (Math.floor(i / 2) - (Math.ceil(n / 2) - 1) / 2) * (n < 5 ? 46 : 28)];
        const picks = !!can?.includes(t) && seat === board.turn;
        const where = step === YARD ? 'at the start' : step === HOME ? 'home' : step >= LANE ? `in the last lane, ${HOME - step} from home` : `on square ${step + 1}`;
        const inner = <span className="hop"><span className="fit" style={{ transform: `translate(${dx}%, ${dy}%) scale(${size})` }}><Piece who={game.players[seat]!} corner={corner} /></span></span>;
        const style = { transform: at(corner, t, step) };
        return picks ? <button key={id} type="button" data-token={id} className="token can" style={style} aria-label={`Move token ${t + 1}, ${where}`} onClick={() => onPick?.(t)}>{inner}</button>
          : <span key={id} data-token={id} className="token" style={style} role="img" aria-label={`${names[seat]}, token ${t + 1}, ${where}`}>{inner}</span>;
      }))}
    </div>
  );
}
export const LudoGround = Ground;
