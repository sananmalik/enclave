// Games ke qawaid. Server ko kuch nahi pata: har khiladi apni chaalon ki poori fehrist sab ke liye lock kar ke rakhta hai,
// aur har device un sab se game khud dobara khelta hai. Is liye jo yahan ghalat ho woh kisi screen par sahi nahi dikhta.
//
// Purani chaal badalna: har chaal ke sath ab tak ki poori game ki mohar (h) jati hai. Koi baad mein apni chaal badle to
// doosron ki mohar us se nahi milti, aur game ruk jati hai.
//
// Dice: har khiladi shuru mein aik zanjeer ka sira (anchor) deta hai. Har roll par woh us se pichhli kari kholta hai: digest(kari)
// pichhli khuli hui ke barabar honi chahiye, is liye apni marzi ki kari nahi de sakta. Dice us kari aur baqi sab ki aakhri khuli
// hui kariyon se mil kar banta hai, is liye pehle se maloom bhi nahi hota. Pehla roll shuru karne wale ka hai, jis ka sira sab se
// pehle aata hai: is liye koi bhi doosron ke raaz dekh kar apna sira nahi chun sakta.
import { digest } from './crypto';

export type GameType = 'ttt' | 'ludo';
export const GAME_NAMES: Record<GameType, string> = { ttt: 'Tic-tac-toe', ludo: 'Ludo' };
export interface Game { type: GameType; id: string; players: string[]; tokens: number; anchor: string }
/** Aik khiladi ka poora hissa. rev har tabdeeli par barhta hai: naya wohi jis ka rev bara ho. */
export interface Play { rev: number; anchor: string; x: string; m: number[]; h: string[]; quit: boolean; drops: { who: string; at: number }[]; t: number }
export type Plays = Readonly<Record<string, Play>>;

/** Khiladi ka naam bhejne wale ne likha hai: "constructor" ho to bhi sirf woh hissa mile jo sach much hai. */
export const playOf = (plays: Plays, who: string): Play | undefined => (Object.hasOwn(plays, who) ? plays[who] : undefined);
export const NO_PLAY: Play = { rev: 0, anchor: '', x: '', m: [], h: [], quit: false, drops: [], t: 0 };
const MAX_MOVES = 3000;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const short = (v: unknown) => (typeof v === 'string' && v.length <= 64 ? v : '');
const whole = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? v as number : 0);

export function readGame(v: unknown, from: string): Game | null {
  if (!isObject(v) || (v.type !== 'ttt' && v.type !== 'ludo') || !short(v.id) || !Array.isArray(v.players)) return null;
  const players = v.players.filter((p): p is string => typeof p === 'string');
  const most = v.type === 'ttt' ? 2 : 4;
  // Pehla khiladi hamesha bhejne wala: dice ka bharosa isi par hai.
  if (players.length !== v.players.length || players.length < 2 || players.length > most || new Set(players).size !== players.length || players[0] !== from) return null;
  if (v.type === 'ludo' && !short(v.anchor)) return null;
  return { type: v.type, id: short(v.id), players, tokens: v.tokens === 2 ? 2 : 4, anchor: short(v.anchor) };
}
export function readPlay(v: unknown): Play | null {
  if (!isObject(v) || !Array.isArray(v.m) || !Array.isArray(v.h) || v.m.length !== v.h.length || v.m.length > MAX_MOVES) return null;
  if (!v.m.every((n) => Number.isSafeInteger(n) && n >= -1 && n <= 8) || !v.h.every((h) => typeof h === 'string' && h.length <= 16)) return null;
  const drops = (Array.isArray(v.drops) ? v.drops : []).slice(0, 4).filter(isObject).map((d) => ({ who: short(d.who), at: d.at === -1 ? -1 : whole(d.at) }));
  return { rev: whole(v.rev), anchor: short(v.anchor), x: short(v.x), m: v.m as number[], h: v.h as string[], quit: v.quit === true, drops, t: whole(v.t) };
}

/** Ab tak ki game ki mohar. Chaal ke sath us ka shuru ka hissa kaafi hai. */
const start = (g: Game) => digest(`${g.type}|${g.id}|${g.tokens}|${g.players.join(',')}|${g.anchor}`);
export const stamp = (past: string) => past.slice(0, 10);

// ---------- tic-tac-toe ----------
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]] as const;
export interface Round { cells: (number | null)[]; winner: number | null; line: readonly number[] | null; over: boolean }
const fresh = (): Round => ({ cells: Array<number | null>(9).fill(null), winner: null, line: null, over: false });
export interface Ttt { round: Round; last: Round | null; turn: number; score: [number, number]; draws: number; past: string; broken: number | null; moves: number }
/** Aik card par jitne round chahein. Agla round haarne wala shuru karta hai; barabar ho to jis ne pichhla shuru nahi kiya tha. */
export function playTtt(game: Game, plays: Plays): Ttt {
  const s: Ttt = { round: fresh(), last: null, turn: 0, score: [0, 0], draws: 0, past: start(game), broken: null, moves: 0 };
  const used = [0, 0];
  let began = 0;
  for (;;) {
    const p = s.turn;
    const log = playOf(plays, game.players[p]!);
    const i = used[p]!;
    if (!log || i >= log.m.length) return s;
    const cell = log.m[i]!;
    if (log.h[i] !== stamp(s.past) || cell < 0 || cell > 8 || s.round.cells[cell] !== null) return { ...s, broken: p };
    used[p] = i + 1;
    s.moves++;
    s.past = digest(`${s.past}|${p}|${cell}`);
    s.round.cells[cell] = p;
    const line = LINES.find((l) => l.every((c) => s.round.cells[c] === p)) ?? null;
    if (!line && s.round.cells.includes(null)) { s.turn = 1 - p; continue; }
    s.last = { ...s.round, line, winner: line ? p : null, over: true };
    if (line) s.score[p]!++; else s.draws++;
    began = line ? 1 - p : 1 - began;
    s.turn = began;
    s.round = fresh();
  }
}

// ---------- ludo ----------
// Goti ka safar: -1 ghar mein, 0-50 raasta, 51-55 apni gali, 56 manzil.
export const YARD = -1;
export const LANE = 51;
export const HOME = 56;
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
/** Do khiladi aamne saamne bethte hain. */
export const cornersOf = (count: number) => (count === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, count));
export const squareOf = (corner: number, step: number) => (step >= 0 && step < LANE ? (corner * 13 + step) % 52 : null);
export const isSafe = (square: number) => SAFE.has(square);

export type LudoEvent = { board: LudoBoard } & (
  | { type: 'roll'; seat: number; die: number; note: 'six' | 'burnt' | 'stuck' | null }
  | { type: 'move'; seat: number; token: number; from: number; to: number; hit: { seat: number; token: number }[] }
  | { type: 'out'; seat: number });
export interface LudoBoard { pos: number[][]; turn: number; phase: 'roll' | 'move'; die: number; places: number[]; out: boolean[] }
export interface Ludo extends LudoBoard { stage: 'join' | 'play' | 'over'; missing: number[]; events: LudoEvent[]; past: string; broken: number | null; rolls: number[]; used: number[] }

const chains = new Map<string, string[]>(); // khuli hui kari se peeche tak: har roll par poori zanjeer dobara nahi chalti
/** [sira, pehli khuli kari, ...]. null: yeh kari is sire tak nahi pohanchti. */
function chainOf(anchor: string, x: string, count: number): string[] | null {
  if (!count) return [anchor];
  const known = chains.get(x);
  if (known) return known.length === count + 1 && known[0] === anchor ? known : null;
  const list = [x];
  for (let i = 0; i < count; i++) {
    const back = digest(list[0]!);
    const before = chains.get(back);
    if (before) { list.unshift(...before); break; }
    list.unshift(back);
  }
  if (list.length !== count + 1 || list[0] !== anchor) return null;
  if (chains.size > 5000) chains.clear();
  chains.set(x, list);
  return list;
}
export const ROLLS = 900; // aik khiladi ke zyada se zyada roll
const secrets = new Map<string, string[]>();
/** Apni poori zanjeer: [0] sira, [n] n-wan roll. */
export function ownChain(secret: string): string[] {
  let list = secrets.get(secret);
  if (!list) {
    list = [secret];
    for (let i = 0; i < ROLLS; i++) list.push(digest(list[i]!));
    secrets.set(secret, list.reverse());
  }
  return list;
}
export const dieOf = (own: string, others: readonly string[]) => {
  const text = digest(`${own}|${others.join('|')}`);
  let n = 0;
  for (const c of text) n = (n * 64 + 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(c)) % 1_000_000_007;
  return (n % 6) + 1;
};
/** Is dice par kaun si gotiyan chal sakti hain. */
export const movable = (pos: readonly number[], die: number) => pos.flatMap((p, t) => ((p === YARD ? die === 6 : p + die <= HOME) ? [t] : []));

export function playLudo(game: Game, plays: Plays): Ludo {
  const n = game.players.length;
  const corners = cornersOf(n);
  const drops = game.players.flatMap((who) => (playOf(plays, who)?.drops ?? []).map((d) => ({ ...d, by: who })));
  // Shuru se pehle hataya gaya (sirf shuru karne wala kar sakta hai): us ka kuch bhi nahi ginte, chahe baad mein aa jaye.
  const never = game.players.map((who, i) => i > 0 && drops.some((d) => d.who === who && d.at === -1 && d.by === game.players[0]));
  const logs = game.players.map((who, i) => (never[i] ? null : playOf(plays, who) ?? null));
  const anchors = game.players.map((_, i) => (i ? logs[i]?.anchor ?? '' : game.anchor));
  const s: Ludo = {
    pos: Array.from({ length: n }, () => Array<number>(game.tokens).fill(YARD)), turn: 0, phase: 'roll', die: 0, places: [],
    out: anchors.map((a, i) => never[i] || (!a && !!logs[i]?.quit)), stage: 'join', missing: [], events: [], past: start(game), broken: null, rolls: Array<number>(n).fill(0), used: Array<number>(n).fill(0),
  };
  s.missing = anchors.flatMap((a, i) => (a || s.out[i] ? [] : [i]));
  if (logs[0]?.quit && !logs[0].m.length) s.out[0] = true;
  const board = (): LudoBoard => ({ pos: s.pos.map((p) => [...p]), turn: s.turn, phase: s.phase, die: s.die, places: [...s.places], out: [...s.out] });
  const inGame = (i: number) => !s.out[i] && !s.places.includes(i);
  const left = () => game.players.flatMap((_, i) => (inGame(i) ? [i] : []));
  const over = () => { s.stage = 'over'; s.places.push(...left()); return s; };
  if (left().length < 2) return over();
  if (s.missing.length) return s;
  s.stage = 'play';
  s.past = digest(`${s.past}|${anchors.map((a, i) => (s.out[i] ? '' : a)).join(',')}`);
  const open = anchors.map((a, i) => (s.out[i] ? null : chainOf(a, logs[i]?.x ?? '', logs[i]?.m.filter((m) => m === -1).length ?? 0)));

  let sixes = 0;
  const next = () => {
    sixes = 0;
    s.phase = 'roll';
    do s.turn = (s.turn + 1) % n; while (!inGame(s.turn));
  };
  const leave = (p: number) => {
    s.out[p] = true;
    s.pos[p]!.fill(YARD);
    if (left().length > 1 && s.turn === p) next();
    s.events.push({ type: 'out', seat: p, board: board() });
  };
  const move = (p: number, token: number) => {
    const from = s.pos[p]![token]!;
    const to = from === YARD ? 0 : from + s.die;
    s.pos[p]![token] = to;
    const square = squareOf(corners[p]!, to);
    const hit: { seat: number; token: number }[] = [];
    if (square !== null && !isSafe(square)) {
      s.pos.forEach((list, seat) => { if (seat !== p) list.forEach((at, t) => { if (squareOf(corners[seat]!, at) === square) { list[t] = YARD; hit.push({ seat, token: t }); } }); });
    }
    const done = s.pos[p]!.every((at) => at === HOME);
    if (done) s.places.push(p);
    if (!done && (s.die === 6 || hit.length || to === HOME)) s.phase = 'roll';
    else if (left().length > 1) next();
    s.events.push({ type: 'move', seat: p, token, from, to, hit, board: board() });
  };

  for (;;) {
    if (left().length < 2) return over();
    const p = s.turn;
    const log = logs[p];
    const i = s.used[p]!;
    if (drops.some((d) => d.who === game.players[p] && d.at === i && d.by !== d.who)) { leave(p); continue; }
    if (!log || i >= log.m.length) {
      if (log?.quit) { leave(p); continue; }
      break;
    }
    const m = log.m[i]!;
    const bad = () => { s.broken = p; return s; };
    if (log.h[i] !== stamp(s.past)) return bad();
    if (s.phase === 'roll') {
      const own = open[p]?.[s.rolls[p]! + 1];
      if (m !== -1 || !own) return bad();
      s.rolls[p]!++;
      s.die = dieOf(own, open.flatMap((c, q) => (q !== p && c ? [c[s.rolls[q]!]!] : [])));
      s.past = digest(`${s.past}|${p}|r|${own}`);
      s.used[p] = i + 1;
      sixes = s.die === 6 ? sixes + 1 : 0;
      const can = movable(s.pos[p]!, s.die);
      const same = new Set(can.map((t) => s.pos[p]![t])).size === 1;
      if (sixes === 3) { next(); s.events.push({ type: 'roll', seat: p, die: 6, note: 'burnt', board: board() }); continue; }
      if (!can.length) {
        const { die } = s;
        if (die !== 6) next(); // chhakka ho aur chaal na ho to bhi dobara baari
        s.events.push({ type: 'roll', seat: p, die, note: 'stuck', board: board() });
        continue;
      }
      s.phase = 'move';
      s.events.push({ type: 'roll', seat: p, die: s.die, note: s.die === 6 ? 'six' : null, board: board() });
      if (same) move(p, can[0]!); // chunne ko kuch nahi: goti khud chalti hai
      continue;
    }
    if (m < 0 || m >= game.tokens || !movable(s.pos[p]!, s.die).includes(m)) return bad();
    s.used[p] = i + 1;
    s.past = digest(`${s.past}|${p}|${m}`);
    move(p, m);
  }
  // Jo ja chuka hai us ki baari ka intezar kyun: aik hi bacha ho to game abhi khatam.
  const gone = left().filter((q) => q !== s.turn && logs[q]?.quit && s.used[q]! >= logs[q]!.m.length);
  if (left().length - gone.length < 2) { for (const q of gone) leave(q); return over(); }
  return s;
}

// ---------- board ka naqsha: 15 x 15 khane ----------
export type Spot = readonly [x: number, y: number];
const run = (from: Spot, step: Spot, count: number): Spot[] => Array.from({ length: count }, (_, i) => [from[0] + step[0] * i, from[1] + step[1] * i] as const);
export const TRACK: readonly Spot[] = [
  ...run([1, 6], [1, 0], 5), ...run([6, 5], [0, -1], 6), [7, 0], ...run([8, 0], [0, 1], 6), ...run([9, 6], [1, 0], 6), [14, 7],
  ...run([14, 8], [-1, 0], 6), ...run([8, 9], [0, 1], 6), [7, 14], ...run([6, 14], [0, -1], 6), ...run([5, 8], [-1, 0], 6), [0, 7], [0, 6],
];
const turned = ([x, y]: Spot, times: number): Spot => (times ? turned([14 - y, x], times - 1) : [x, y]);
const YARDS: readonly Spot[] = [[1.35, 1.35], [3.65, 3.65], [3.65, 1.35], [1.35, 3.65]];
const HOMES: readonly Spot[] = [[6.4, 7], [5.88, 6.5], [5.88, 7.5], [5.88, 7]];
/** Goti ka khana (upar baayan kona). */
export function spotOf(corner: number, token: number, step: number): Spot {
  if (step === YARD) return turned(YARDS[token]!, corner);
  if (step === HOME) return turned(HOMES[token]!, corner);
  return step >= LANE ? turned([step - LANE + 1, 7], corner) : TRACK[(corner * 13 + step) % 52]!;
}
