import { beforeAll, describe, expect, it } from 'vitest';
import * as crypt from '../src/lib/crypto';
import { HOME, isSafe, LANE, movable, NO_PLAY, ownChain, playLudo, playTtt, readGame, readPlay, spotOf, squareOf, stamp, TRACK, YARD, type Game, type Play, type Plays } from '../src/lib/games';

beforeAll(() => crypt.ready);
const names = ['ali', 'sara', 'omar', 'hina'];
type Table = { game: Game; plays: Record<string, Play>; chains: Record<string, string[]> };
const ttt = (): Table => ({ game: { type: 'ttt', id: 'g1', players: ['ali', 'sara'], tokens: 4, anchor: '' }, plays: {}, chains: {} });
function put(t: Table, who: string, m: number, past: string) {
  const was = t.plays[who] ?? NO_PLAY;
  const rolls = was.m.filter((x) => x === -1).length;
  t.plays[who] = { ...was, rev: was.rev + 1, m: [...was.m, m], h: [...was.h, stamp(past)], ...(m === -1 && { x: t.chains[who]![rolls + 1]! }) };
}
const mark = (t: Table, ...cells: number[]) => { for (const c of cells) { const s = playTtt(t.game, t.plays); put(t, t.game.players[s.turn]!, c, s.past); } return playTtt(t.game, t.plays); };
function ludo(count = 4, tokens = 4, seed = 'x', joined = true): Table {
  const players = names.slice(0, count);
  const chains = Object.fromEntries(players.map((p) => [p, ownChain(crypt.digest(`${seed}${p}`))]));
  const game: Game = { type: 'ludo', id: seed, players, tokens, anchor: chains.ali![0]! };
  return { game, chains, plays: joined ? Object.fromEntries(players.slice(1).map((p) => [p, { ...NO_PLAY, rev: 1, anchor: chains[p]![0]! }])) : {} };
}
/** Aik qadam: baari wala roll karta hai ya goti chunta hai. */
function step(t: Table, choose = (can: number[]) => can[0]!) {
  const s = playLudo(t.game, t.plays);
  const who = t.game.players[s.turn]!;
  put(t, who, s.phase === 'roll' ? -1 : choose(movable(s.pos[s.turn]!, s.die)), s.past);
  return playLudo(t.game, t.plays);
}

describe('tic-tac-toe', () => {
  it('jeet, score, aur agla round haarne wala shuru karta hai', () => {
    const t = ttt();
    const s = mark(t, 0, 3, 1, 4, 2);
    expect(s.last).toMatchObject({ winner: 0, line: [0, 1, 2], over: true });
    expect([s.score, s.turn, s.round.cells.every((c) => c === null)]).toEqual([[1, 0], 1, true]);
    expect(mark(t, 4).round.cells[4]).toBe(1);
  });
  it('khiladi ka naam "constructor" ho to game rukti hai, girti nahi', () => {
    for (const who of ['constructor', '__proto__']) {
      const game: Game = { type: 'ttt', id: 'g2', players: ['ali', who], tokens: 4, anchor: '' };
      const plays: Plays = { ali: { ...NO_PLAY, rev: 1, m: [0], h: [stamp(playTtt(game, {}).past)] } };
      expect(playTtt(game, plays)).toMatchObject({ turn: 1, moves: 1, broken: null });
      expect(playLudo({ ...game, type: 'ludo', anchor: 'x' }, {})).toMatchObject({ stage: 'join', missing: [1] });
    }
  });
  it('barabar', () => {
    const s = mark(ttt(), 0, 1, 2, 4, 3, 5, 7, 6, 8);
    expect([s.draws, s.last!.winner, s.turn]).toEqual([1, null, 1]);
  });
  it('bhara hua khana, ghalat mohar, ya baad mein badli hui chaal pakri jati hai', () => {
    const t = ttt();
    mark(t, 0, 4);
    const s = playTtt(t.game, t.plays);
    const bad = structuredClone(t); put(bad, 'ali', 4, s.past);
    expect(playTtt(bad.game, bad.plays).broken).toBe(0);
    const old = structuredClone(t); old.plays.ali!.m[0] = 8;
    expect(playTtt(old.game, old.plays).broken).toBe(1); // sara ki mohar ab nahi milti
    const early = structuredClone(t); put(early, 'sara', 8, s.past);
    expect(playTtt(early.game, early.plays)).toMatchObject({ broken: null, moves: 2 }); // baari se pehle: abhi nahi ginta
  });
});

describe('ludo', () => {
  it('naqsha: raasta juda hua, 52 khane, har rang apni gali se manzil tak', () => {
    expect(new Set(TRACK.map(String)).size).toBe(52);
    for (let corner = 0; corner < 4; corner++) {
      for (let at = 1; at < HOME; at++) {
        const [a, b] = [spotOf(corner, 0, at - 1), spotOf(corner, 0, at)];
        expect(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))).toBe(1);
      }
      expect(isSafe(squareOf(corner, 0)!)).toBe(true);
      expect(squareOf(corner, LANE)).toBeNull();
    }
  });
  it('poori games khatam hoti hain, sab ka muqam alag, aur har qadam qawaid ke mutabiq', () => {
    for (const [count, tokens] of [[2, 4], [3, 2], [4, 4], [4, 2]] as const) {
      const t = ludo(count, tokens, `full${count}${tokens}`);
      let s = playLudo(t.game, t.plays);
      let n = 0;
      while (s.stage === 'play' && n++ < 4000) s = step(t, (can) => can[n % can.length]!);
      expect([s.stage, s.broken]).toEqual(['over', null]);
      expect([...s.places].sort()).toEqual([...Array(count).keys()]);
      for (const e of s.events) if (e.type === 'move') { expect(e.to).toBeLessThanOrEqual(HOME); if (e.from === YARD) expect(e.to).toBe(0); }
      expect(s.events.some((e) => e.type === 'move' && e.hit.length)).toBe(true);
    }
  }, 60_000);
  it('dice barabar bate hue hain', () => {
    const got = [0, 0, 0, 0, 0, 0];
    for (let g = 0; g < 12; g++) {
      const t = ludo(2, 2, `dice${g}`);
      let s = playLudo(t.game, t.plays);
      for (let i = 0; i < 400 && s.stage === 'play'; i++) s = step(t);
      for (const e of s.events) if (e.type === 'roll') got[e.die - 1]!++;
    }
    const all = got.reduce((a, b) => a + b);
    expect(all).toBeGreaterThan(800);
    for (const n of got) expect(Math.abs(n / all - 1 / 6)).toBeLessThan(0.05);
  }, 60_000);
  it('dice apni marzi ka nahi: ghalat kari, badla hua sira ya mita kar dobara roll, sab bekaar', () => {
    const t = ludo(2);
    const first = step(t).events[0]!;
    const forged = structuredClone(t); forged.plays.ali!.x = crypt.digest('mera chhakka');
    expect(playLudo(forged.game, forged.plays).broken).toBe(0);
    const ahead = structuredClone(t); ahead.plays.ali!.x = t.chains.ali![2]!;
    expect(playLudo(ahead.game, ahead.plays).broken).toBe(0);
    const again = ludo(2); // wohi game, wohi raaz: dobara roll karne se bhi wohi number
    expect(step(again).events[0]).toEqual(first);
    while (playLudo(t.game, t.plays).turn === 0) step(t);
    step(t);
    const moved = structuredClone(t); moved.plays.sara!.anchor = ownChain('naya')[0]!;
    expect(playLudo(moved.game, moved.plays).broken).not.toBeNull();
  });
  it('teen chhakkon par baari jati hai; phans jaye to baari agle ki', () => {
    let burnt = 0; let stuck = 0;
    for (let g = 0; g < 30; g++) {
      const t = ludo(2, 4, `six${g}`);
      let s = playLudo(t.game, t.plays);
      for (let i = 0; i < 120 && s.stage === 'play'; i++) s = step(t);
      for (const e of s.events) if (e.type === 'roll') { if (e.note === 'burnt') { burnt++; expect(e.board.turn).not.toBe(e.seat); } if (e.note === 'stuck' && e.die !== 6) { stuck++; expect(e.board.turn).not.toBe(e.seat); } }
    }
    expect(burnt).toBeGreaterThan(0); expect(stuck).toBeGreaterThan(0);
  }, 60_000);
  it('sab ke aane tak intezar; shuru karne wala kisi ko chhor kar shuru kar sakta hai, aur woh baad mein aaye to nahi ginta', () => {
    const t = ludo(3, 4, 'join', false);
    expect(playLudo(t.game, t.plays)).toMatchObject({ stage: 'join', missing: [1, 2] });
    t.plays.sara = { ...NO_PLAY, rev: 1, anchor: t.chains.sara![0]! };
    t.plays.sara.drops = [{ who: 'omar', at: -1 }];
    expect(playLudo(t.game, t.plays).stage).toBe('join'); // sara nahi hata sakti
    t.plays.sara.drops = [];
    t.plays.ali = { ...NO_PLAY, rev: 1, drops: [{ who: 'omar', at: -1 }] };
    expect(playLudo(t.game, t.plays)).toMatchObject({ stage: 'play', out: [false, false, true] });
    const s = step(t);
    t.plays.omar = { ...NO_PLAY, rev: 1, anchor: t.chains.omar![0]! };
    expect(playLudo(t.game, t.plays)).toEqual(s);
  });
  it('chhor jana: do mein se aik jaye to doosra jeeta, chahe baari kisi ki ho; teen mein game chalti rehti hai', () => {
    const two = ludo(2); two.plays.sara = { ...two.plays.sara!, quit: true };
    expect(playLudo(two.game, two.plays)).toMatchObject({ stage: 'over', places: [0] });
    const three = ludo(3); three.plays.sara = { ...three.plays.sara!, quit: true };
    let s = playLudo(three.game, three.plays);
    for (let i = 0; i < 60; i++) s = step(three);
    expect(s).toMatchObject({ stage: 'play', broken: null });
    expect(s.out[1]).toBe(true);
    expect(s.used[2]).toBeGreaterThan(0);
  });
  it('jo jawab na de use baqi hata sakte hain', () => {
    const t = ludo(3);
    while (playLudo(t.game, t.plays).turn === 0) step(t);
    const at = playLudo(t.game, t.plays).used[1]!;
    t.plays.omar = { ...t.plays.omar!, drops: [{ who: 'sara', at }] };
    const s = playLudo(t.game, t.plays);
    expect([s.out[1], s.turn, s.broken]).toEqual([true, 2, null]);
  });
});

describe('doosre ki bheji hui game', () => {
  it('ghalat shakal nahi maante', () => {
    const good = { type: 'ludo', id: 'a', players: ['ali', 'sara'], tokens: 2, anchor: 'b' };
    expect(readGame(good, 'ali')).toEqual(good);
    for (const bad of [null, { ...good, type: 'chess' }, { ...good, players: ['ali'] }, { ...good, players: ['ali', 'ali'] }, { ...good, players: [...names, 'x'] }, { ...good, players: ['ali', 5] }, { ...good, anchor: '' }]) expect(readGame(bad, 'ali')).toBeNull();
    expect(readGame(good, 'sara')).toBeNull();
    for (const bad of [null, {}, { m: [1], h: [] }, { m: [99], h: ['a'] }, { m: ['1'], h: ['a'] }]) expect(readPlay(bad)).toBeNull();
    const plays: Plays = { ali: readPlay({ rev: 1, m: [], h: [] })! };
    expect(plays.ali).toEqual({ ...NO_PLAY, rev: 1 });
  });
});
