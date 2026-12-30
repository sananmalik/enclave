import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EVERY, HIDDEN, MOST, standIn } from '../src/lib/standin';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** live: live connection hai. net: 'ok' jawab, 'no' foran nakami, 'hang' koi jawab nahi, number: itni der baad jawab. */
function set() {
  const s = { live: true, net: 'ok' as 'ok' | 'no' | 'hang' | number, online: true, hidden: false, out: false, lost: false, shown: [] as boolean[], asked: 0 };
  const hand = standIn({
    needed: () => !s.live && !s.out,
    fetchAll: () => { s.asked++; return s.net === 'ok' ? Promise.resolve() : s.net === 'no' ? Promise.reject(new Error('offline')) : typeof s.net === 'number' ? new Promise((done) => { setTimeout(done, s.net as number); }) : new Promise(() => {}); },
    failed: () => !s.out, hidden: () => s.hidden, online: () => s.online,
    tell: (lost) => { if (lost !== s.lost) { s.lost = lost; s.shown.push(lost); } },
  });
  const cut = () => { s.live = false; hand.soon(); };
  const back = () => { s.live = true; hand.rest(); };
  return { s, hand, cut, back };
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('live connection na ho', () => {
  it('baqi internet chal raha ho to "Connection lost" kabhi nahi, aur khabar baar baar aati rehti hai', async () => {
    const { s, cut } = set();
    cut();
    await pass(2500 + EVERY * 10);
    expect(s.asked).toBe(11);
    expect(s.shown).toEqual([]);
  });
  it('do second mein wapas aa jaye to kuch nahi hota', async () => {
    const { s, cut, back } = set();
    cut();
    await pass(2000);
    back();
    await pass(60_000);
    expect(s.asked).toBe(0);
    expect(s.shown).toEqual([]);
  });
  it('internet waqai na ho to patti aati hai, aur server milte hi jati hai', async () => {
    const { s, cut } = set();
    s.net = 'no';
    cut();
    await pass(2600);
    expect(s.lost).toBe(true);
    s.net = 'ok';
    await pass(MOST);
    expect(s.shown).toEqual([true, false]);
  });
  it('server na mile to waqfa barhta hai, 15 second se zyada nahi', async () => {
    const { s, cut } = set();
    s.net = 'no';
    cut();
    await pass(2500 + 2000 + 4000 + 8000);
    expect(s.asked).toBe(4);
    await pass(MOST * 4);
    expect(s.asked).toBe(8);
  });
  it('koi jawab hi na aaye: minute bhar chup nahi rehta', async () => {
    const { s, cut } = set();
    s.net = 'hang';
    cut();
    await pass(2500 + 2900);
    expect(s.lost).toBe(false);
    await pass(200);
    expect(s.lost).toBe(true);
  });
  it('dheema magar chalta internet: patti jhapakti nahi', async () => {
    const { s, hand, cut } = set();
    s.net = 5000;
    hand.reached();
    cut();
    for (let i = 0; i < 20; i++) { await pass(8000); hand.reached(); }
    expect(s.shown).toEqual([]);
  });
  it('koi message aam raaste se chala jaye to patti usi lamhe jati hai', async () => {
    const { s, hand, cut } = set();
    s.net = 'no';
    cut();
    await pass(3000);
    hand.reached();
    expect(s.lost).toBe(false);
  });
  it('net wapas aaye to lamba waqfa nahi; tab peeche ho to kam dafa; login khatam ho to bas', async () => {
    const { s, hand, cut } = set();
    s.net = 'no';
    cut();
    await pass(60_000);
    s.net = 'ok';
    hand.hurry();
    await pass(600);
    expect(s.lost).toBe(false);
    s.hidden = true;
    await pass(EVERY);
    const { asked } = s;
    await pass(HIDDEN);
    expect(s.asked).toBe(asked + 1);
    s.out = true;
    await pass(HIDDEN * 5);
    expect(s.asked).toBe(asked + 1);
  });
  it('live connection wapas aa jaye to khud jana band', async () => {
    const { s, cut, back } = set();
    cut();
    await pass(6000);
    back();
    const { asked } = s;
    await pass(60_000);
    expect(s.asked).toBe(asked);
  });
});
