import { describe, expect, it } from 'vitest';
import { someNames, spanText, talkOf, talksOf } from '../src/lib/talks';
import type { Chat } from '../src/types';

const NOW = new Date(2026, 11, 29, 18, 0).getTime();
const HOUR = 3_600_000;
type Row = [hoursAgo: number, from: string, how: string | null, seconds?: number];
let n = 0;
const chat = (rows: Row[], last?: Row, id = 'omar:sara') => {
  const item = ([ago, from, how, seconds = 0]: Row) => ({ cid: `c${n++}`, from, ts: NOW - ago * HOUR, content: how ? { kind: 'call', text: '', call: { how, seconds } } : { kind: 'text', text: 'hello' } });
  const items = rows.map(item);
  return { id, kind: 'direct', items: new Map(items.map((i) => [i.cid, i])), last: last ? item(last) : items.at(-1) } as unknown as Chat;
};
describe('calls ka hisaab', () => {
  it('hafte ki baatein ginta hai, aur har din apni jagah', () => {
    expect(talkOf(chat([[1, 'sara', 'ended', 600], [2, 'omar', 'ended', 60], [50, 'omar', 'ended', 60], [30, 'omar', 'missed'], [24 * 9, 'omar', 'ended', 999]]), 'omar', NOW))
      .toMatchObject({ who: 'sara', count: 3, seconds: 720, days: [0, 0, 0, 0, 1, 0, 2], missed: 0, last: { ts: NOW - HOUR, mine: false, how: 'ended' } });
  });
  it('sirf likhe hue messages: koi call nahi', () => expect(talkOf(chat([[1, 'sara', null]]), 'omar', NOW)).toBeNull());
  it('chat khuli na ho to list ka aakhri nishan bhi ginte hain', () => {
    expect(talkOf(chat([], [1, 'sara', 'missed']), 'omar', NOW)).toMatchObject({ missed: NOW - HOUR, count: 0 });
  });
  it('missed: jawab do, wapas call karo, ya woh dobara baat kar le to khatkhatana band', () => {
    const missed = (...after: Row[]) => talkOf(chat([[5, 'sara', 'missed'], ...after]), 'omar', NOW)!.missed;
    expect(missed()).toBe(NOW - 5 * HOUR);
    expect(missed([3, 'sara', null])).toBe(NOW - 5 * HOUR); // us ka apna message jawab nahi
    expect(missed([3, 'omar', null])).toBe(0);
    expect(missed([3, 'omar', 'missed'])).toBe(0);
    expect(missed([3, 'sara', 'ended', 20])).toBe(0);
    expect(talkOf(chat([[60, 'sara', 'missed']]), 'omar', NOW)!.missed).toBe(0); // do din purani
    expect(talkOf(chat([[1, 'omar', 'missed']]), 'omar', NOW)!.missed).toBe(0); // meri call, us ne nahi uthayi
  });
  it('chat badle to naya hisaab, warna wohi', () => {
    const c = chat([[1, 'sara', 'ended', 60]]);
    expect(talkOf(c, 'omar', NOW)).toBe(talkOf(c, 'omar', NOW + 5));
    expect(talkOf(c, 'omar', NOW + 24 * HOUR)!.days).toEqual([0, 0, 0, 0, 0, 1, 0]);
  });
  it('taaza call wala dost sab se upar, group aur apni chat nahi', () => {
    const a = chat([[9, 'sara', 'ended', 5]]), b = chat([[2, 'bilal', 'missed']], undefined, 'bilal:omar'), own = chat([[1, 'omar', 'ended', 5]], undefined, 'omar:omar');
    const group = { ...chat([[1, 'sara', 'ended', 5]]), id: 'g1', kind: 'group' } as Chat;
    expect(talksOf(new Map([a, b, own, group].map((c) => [c.id, c])), 'omar', NOW).map((t) => t.who)).toEqual(['bilal', 'sara']);
  });
  it('likhai', () => {
    expect([0.2, 45, 60, 3540, 3600, 3900].map(spanText)).toEqual(['1 s', '45 s', '1 min', '59 min', '1 h', '1 h 5 min']);
    expect([[], ['Hina'], ['Hina', 'Omar'], ['Hina', 'Omar', 'Sara', 'Ali']].map(someNames)).toEqual(['', 'Hina', 'Hina and Omar', 'Hina, Omar and 2 more']);
  });
});
