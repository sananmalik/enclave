import { expect, test } from 'vitest';
import { agoText, canTouch, changeOf, csvOf, didText, greeting, initials, joinedIn, pickAccounts, sizeText, slotsFor, spanText, termsOf, ticksFor, valuesFor } from '../src/admin/facts';
import type { Account, Day } from '../src/admin/server';

const DAY = 86_400_000;
const account = (username: string, more: Partial<Account> = {}): Account => ({ username, name: username, role: null, joined: null, activity: 'week', bytes: 0, suspended: false, until: null, why: null, ...more });

test('graph ke khane: din, hafte aur mahine, bina chhoote ya dohraye', () => {
  for (const range of ['week', 'month', 'quarter', 'year'] as const) {
    const slots = slotsFor(range, '2026-03-01');
    expect(slots.at(-1)!.to >= '2026-03-01' && slots.at(-1)!.from <= '2026-03-01').toBe(true);
    for (let i = 1; i < slots.length; i++) expect(Date.parse(slots[i]!.from) - Date.parse(slots[i - 1]!.to)).toBe(DAY);
  }
  const year = slotsFor('year', '2026-02-10');
  expect([year.length, year[0]!.from, year.at(-1)!.from, year.at(-1)!.to]).toEqual([12, '2025-03-01', '2026-02-01', '2026-02-28']);
  expect(slotsFor('week', '2026-12-27').at(-1)!.label).toBe('Today so far');
});
test('ginti shuru hone se pehle kuch nahi (sifar nahi), beech ka khaali din sifar', () => {
  const days: Day[] = [{ day: '2026-12-24', active: 4, messages: 10, space: 100 }, { day: '2026-12-26', active: 2, messages: 6, space: 300 }];
  const today = '2026-12-27';
  const slots = slotsFor('week', today);
  expect(valuesFor(slots, days, 'messages', 'sum', today)).toEqual([null, null, null, 10, 0, 6, 0]);
  expect(valuesFor(slots, days, 'space', 'last', today)).toEqual([null, null, null, 100, 100, 300, 300]);
  expect(valuesFor(slotsFor('year', today), days, 'active', 'average', today).at(-1)).toBe(1.5); // chaar din, chhe log
  expect(valuesFor(slots, [], 'messages', 'sum', today)).toEqual(Array(7).fill(null));
});
test('naye accounts: jis browser ki ghari aage ho us ka aaj bhi aaj mein', () => {
  const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
  const slots = slotsFor('week', '2026-12-27');
  expect(joinedIn(slots, [account('a', { joined: at(2026, 12, 27) }), account('b', { joined: at(2026, 12, 28) }), account('c', { joined: at(2026, 12, 21) }), account('d', { joined: at(2026, 12, 1) }), account('e')], '2026-12-27')).toEqual([1, 0, 0, 0, 0, 0, 2]);
});
test('kinare ke number saaf', () => {
  expect(ticksFor(3, true)).toEqual([0, 1, 2, 3]);
  expect(ticksFor(17, true)).toEqual([0, 5, 10, 15, 20]);
  expect(ticksFor(0, true)).toEqual([0, 1]);
  for (const n of [1, 2, 7, 11, 99, 640, 12_345]) { const t = ticksFor(n, true); expect(t.at(-1)! >= n && t.length <= 6 && t.every(Number.isInteger)).toBe(true); }
  expect(ticksFor(1.8 * 1000 * 1_048_576, false).map(sizeText)).toEqual(['0 MB', '500 MB', '1 GB', '1.5 GB', '2 GB']);
});
test('accounts: talash, khana aur tarteeb', () => {
  const all = [account('zed', { name: 'Ali', bytes: 5, role: 'admin' }), account('bee', { name: 'Omar', bytes: 9, suspended: true }), account('cat', { name: 'Sara', activity: 'old' })];
  const names = (o: object) => pickAccounts(all, { word: '', show: 'all', sort: 'name', down: false, ...o }).map((a) => a.username);
  expect(names({})).toEqual(['zed', 'bee', 'cat']);
  expect(names({ word: '@BEE' })).toEqual(['bee']);
  expect(names({ word: 'sar' })).toEqual(['cat']);
  expect(names({ sort: 'bytes', down: true })).toEqual(['bee', 'zed', 'cat']);
  expect([names({ show: 'staff' }), names({ show: 'suspended' }), names({ show: 'quiet' }), names({ sort: 'role' })[0]]).toEqual([['zed'], ['bee'], ['cat'], 'zed']);
});
test('apne barabar ya upar wale par haath nahi, apne aap par bhi nahi', () => {
  expect(canTouch('moderator', 'me', account('x'))).toBe(true);
  expect(canTouch('moderator', 'me', account('x', { role: 'moderator' }))).toBe(false);
  expect(canTouch('admin', 'me', account('x', { role: 'moderator' }))).toBe(true);
  expect(canTouch('owner', 'me', account('x', { role: 'admin' }))).toBe(true);
  expect(canTouch('owner', 'me', account('me', { role: 'owner' }))).toBe(false);
});
test('naam ke harf aur waqt', () => {
  expect([initials('Sara Khan', 's'), initials('Muhammad Abdul Rehman Al Karachi', 'm'), initials('مریم', 'm'), initials('😀', 'zoya'), initials('hina', 'h')]).toEqual(['SK', 'MK', 'م', 'Z', 'H']);
  expect([agoText(0, 30_000), agoText(0, 90 * 60_000), agoText(0, 50 * 3_600_000)]).toEqual(['Just now', '1 hour ago', '2 days ago']);
});
test('pehle ke muqable mein: poore din, aaj nahi, aur pehle ka data na ho to kuch nahi', () => {
  const day = (back: number) => new Date(Date.UTC(2026, 11, 27) - back * DAY).toISOString().slice(0, 10);
  const days: Day[] = Array.from({ length: 15 }, (_, i) => ({ day: day(14 - i), active: 0, messages: i < 7 ? 10 : i < 14 ? 15 : 999, space: 0 }));
  expect(changeOf(days, 'messages', 'week', '2026-12-27')).toBe(50);
  expect(changeOf(days, 'active', 'week', '2026-12-27')).toBe(null); // sifar se muqabla nahi hota
  expect(changeOf(days.slice(1), 'messages', 'week', '2026-12-27')).toBe(null);
  expect([changeOf(days, 'messages', 'month', '2026-12-27'), changeOf([], 'messages', 'week', '2026-12-27')]).toEqual([null, null]);
});
test('CSV: koi naam Excel mein formula na bane, aur comma ya nayi line khane na tore', () => {
  expect(csvOf([['=1+1', '@x', '-5', -5, null], ['a,b', 'say "hi"', 'x\ny']])).toBe(`\uFEFF'=1+1,'@x,'-5,-5,\r\n"a,b","say ""hi""","x\ny"\r\n`);
});
test('rokne ki muddat aur wajah, waqt ka andaza, salaam', () => {
  const line = (more: string | null, what = 'suspend') => ({ id: 1, ts: 0, who: 'a', what, target: 'b', more });
  expect([termsOf(line('{"days":3,"why":"Spam"}')), termsOf(line('{"days":1,"why":null}')), termsOf(line('{"days":null,"why":"Spam"}')), termsOf(line(null)), termsOf(line('kharab')), termsOf(line('{}', 'announce'))]).toEqual(['For 3 days. Spam', 'For 1 day', 'Spam', null, null, null]);
  expect(didText(line(null, 'note'))).toBe('wrote a note about');
  expect([spanText(20_000), spanText(3 * 3_600_000), spanText(47 * 3_600_000), spanText(5 * DAY)]).toEqual(['1 minute', '3 hours', '47 hours', '5 days']);
  expect([2, 9, 14, 20].map(greeting)).toEqual(['Good night', 'Good morning', 'Good afternoon', 'Good evening']);
});
