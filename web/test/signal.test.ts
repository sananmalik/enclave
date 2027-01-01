import { describe, expect, it } from 'vitest';
import { askLater, FRESH, heat, isCut, isDue, isMine, isRough, needsRoad, stillRough, strive, type Tally } from '../src/lib/signal';
import { callsOf } from '../src/lib/talks';
import type { Chat } from '../src/types';

const zero: Tally = { lost: 0, got: 0, gaps: 0, heard: 0 }, fine = { out: 0, trip: 0.1 };
describe('awaz kat rahi hai ya nahi', () => {
  it('saaf raasta, aur kabhi kabhar aik packet girna: shor nahi', () => {
    expect(isRough(zero, { lost: 2, got: 98, gaps: 900, heard: 96_000 }, fine)).toBe(false);
    expect(isRough(zero, zero, fine)).toBe(false); // abhi kuch aaya hi nahi
  });
  it('sirf pichhle do second ginte hain, poori call nahi', () => {
    const was = { lost: 500, got: 1000, gaps: 0, heard: 0 };
    expect(isRough(was, { ...was, got: 1100 }, fine)).toBe(false);
    expect(isRough(was, { ...was, lost: 512, got: 1088 }, fine)).toBe(true);
  });
  it('awaz ke khali tukre, meri taraf se girna, ya bohat der', () => {
    expect(isRough(zero, { lost: 0, got: 100, gaps: 20_000, heard: 96_000 }, fine)).toBe(true);
    expect(isRough(zero, { ...zero, got: 100 }, { out: 0.2, trip: 0.1 })).toBe(true);
    expect(isRough(zero, { ...zero, got: 100 }, { out: 0, trip: 1.2 })).toBe(true);
  });
  it('nishan aik jhatke par nahi aata, aur foran jata bhi nahi', () => {
    let n = 0, shown = false;
    const seen = [true, false, true, true, false, false].map((rough) => { n = heat(n, rough); shown = stillRough(shown, n); return shown; });
    expect(seen).toEqual([false, false, false, true, true, false]);
  });
  it('server se jawab: pehle jaisa tez ho to mera internet theek hai', () => {
    expect(isMine([210, 190, 230], 200)).toBe(false);
    expect(isMine([210, 1900, 230], 200)).toBe(true);
    expect(isMine([700, 800, 650], 200)).toBe(true);
    expect(isMine([200, Infinity], 200)).toBe(true);
    expect(isMine([], 200)).toBe(false);
  });
});
describe('toota rasta dobara jorna', () => {
  it('har koshish pehli se zyada waqt paati hai, naye masle par ginti phir shuru se', () => {
    const at: number[] = [], e = { tried: -1e9, tries: 3 };
    for (let t = 0; t <= 45_000; t += 500) if (isDue(e, t)) { strive(e, t); at.push(t); }
    expect(at).toEqual([0, 4500, 12_000, 23_500, 38_000]);
    strive(e, 200_000);
    expect([e.tries, isDue(e, 204_000), isDue(e, 204_500)]).toEqual([0, false, true]);
  });
  it('awaz ke packets rukein to do second mein pata chalta hai, aik khamoshi par aik hi dafa', () => {
    const f = { got: 0, at: 0, nudged: false };
    const seen = [0, 0, 50, 100, 100, 100, 100, 100, 150, 150, 150].map((got, i) => isCut(f, got, i * 1000));
    expect(seen.map((x, i) => (x ? i : 0)).filter(Boolean)).toEqual([5, 10]); // shuru mein kuch na aana toota hua nahi
  });
  it('relay ki ijazat: aik app 44 minute par le to doosri bhi le, aur na mili ho to har dafa maange', () => {
    expect([39, 43.9, 44].map((m) => needsRoad(0, true, true, m * 60_000))).toEqual([false, true, true]);
    expect([needsRoad(0, false, true, 1), needsRoad(0, false, false, 1), needsRoad(0, false, undefined, 1)]).toEqual([true, false, false]);
    const now = 1e9, at = askLater(now);
    expect([now - at > FRESH, now + 6 * 60_000 - at > FRESH]).toEqual([false, true]);
  });
});
it('dost ki sab calls, taaza pehle. Mitayi hui aur baqi messages nahi', () => {
  const item = (cid: string, from: string, ts: number, content: object) => [cid, { cid, from, ts, content }] as const;
  const chat = { items: new Map([item('a', 'omar', 1, { kind: 'call', call: { how: 'ended', seconds: 9 } }), item('b', 'sara', 3, { kind: 'call', call: { how: 'missed', seconds: 0 } }), item('c', 'sara', 2, { kind: 'text', text: 'x' }), item('d', 'sara', 4, { kind: 'call', deleted: true, call: { how: 'ended', seconds: 9 } })]) } as unknown as Chat;
  expect(callsOf(chat, 'omar')).toEqual([{ cid: 'b', ts: 3, mine: false, how: 'missed', seconds: 0 }, { cid: 'a', ts: 1, mine: true, how: 'ended', seconds: 9 }]);
});
