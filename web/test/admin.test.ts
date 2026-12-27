import { describe, expect, it, test } from 'vitest';
import { agoText, alertText, canTouch, changeOf, csvOf, didText, greeting, hoursText, initials, letterText, busiest, gridOf, hourText, partText, ranksOf, sizeText, slotsBefore, slotsFor, spanText, sumIn, termsOf, ticksFor, valuesFor, whyText } from '../src/admin/facts';
import { ipText, placeText, whatOf } from '../src/lib/watch';
import { cellText, csvText, levelOf, tableOf, type Paper } from '../src/admin/paper';
import type { Account, Alert, Day } from '../src/admin/server';

const DAY = 86_400_000;
const account = (username: string, more: Partial<Account> = {}): Account => ({ username, name: username, role: null, joined: null, activity: 'week', bytes: 0, suspended: false, until: null, why: null, noted: false, ...more });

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
test('rozana ki ginti khanon mein: naye accounts, logins', () => {
  const slots = slotsFor('week', '2026-12-27');
  const list = [{ day: '2026-12-01', n: 9 }, { day: '2026-12-21', n: 1 }, { day: '2026-12-27', n: 2 }];
  expect(sumIn(slots, list)).toEqual([1, 0, 0, 0, 0, 0, 2]);
  expect(sumIn(slots, list, '2026-12-23')).toEqual([null, null, 0, 0, 0, 0, 2]);
});
test('pehle wale khane: utne hi, theek un se pehle, aur koi din do dafa nahi', () => {
  for (const range of ['week', 'month', 'quarter'] as const) {
    const [now, old] = [slotsFor(range, '2026-03-01'), slotsBefore(range, '2026-03-01')];
    expect([old.length, Date.parse(now[0]!.from) - Date.parse(old.at(-1)!.to)]).toEqual([now.length, DAY]);
    expect(old.some((s) => s.label === 'Today so far')).toBe(false);
  }
  expect([slotsBefore('year', '2026-02-28')[0]!.from, slotsBefore('year', '2026-02-28').at(-1)!.from]).toEqual(['2024-03-01', '2025-02-01']);
});
test('hafte ka naqsha: peer pehle, aur sab se zyada kab', () => {
  const grid = gridOf([{ day: 0, hour: 21, n: 5 }, { day: 5, hour: 22, n: 30 }, { day: 5, hour: 9, n: 3 }]);
  expect([grid.length, grid[6]![21], grid[4]![22]]).toEqual([7, 5, 30]);
  expect(busiest(grid)).toEqual({ day: 'Friday', from: 20 });
  expect(busiest(gridOf([{ day: 1, hour: 1, n: 3 }]))).toBe(null); // itne se koi andaza nahi
  expect([0, 11, 12, 21, 24].map(hourText)).toEqual(['12 am', '11 am', '12 pm', '9 pm', '12 am']);
});
test('ranks: aik jaise jor kar, baqi Other mein', () => {
  const list = [{ name: 'Chrome', n: 3 }, { name: 'Safari', n: 4 }, { name: 'Chrome', n: 5 }, { name: 'Edge', n: 1 }, { name: 'Opera', n: 1 }];
  expect(ranksOf(list, 3)).toEqual([{ name: 'Chrome', n: 8 }, { name: 'Safari', n: 4 }, { name: 'Other', n: 2 }]);
  expect(ranksOf(list, 4).map((r) => r.name)).toEqual(['Chrome', 'Safari', 'Edge', 'Opera']);
  expect([partText(1, 3), partText(1, 1000), partText(0, 5), partText(0, 0)]).toEqual(['33%', 'less than 1%', '0%', '0%']);
});
test('kinare ke number saaf', () => {
  expect(ticksFor(3, true)).toEqual([0, 1, 2, 3]);
  expect(ticksFor(17, true)).toEqual([0, 5, 10, 15, 20]);
  expect(ticksFor(0, true)).toEqual([0, 1]);
  for (const n of [1, 2, 7, 11, 99, 640, 12_345]) { const t = ticksFor(n, true); expect(t.at(-1)! >= n && t.length <= 6 && t.every(Number.isInteger)).toBe(true); }
  expect(ticksFor(1.8 * 1000 * 1_048_576, false).map(sizeText)).toEqual(['0 MB', '500 MB', '1 GB', '1.5 GB', '2 GB']);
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

describe('kitabein: security, emails, ghanti', () => {
  it('naya device alag dikhta hai, aur anjaan lafz par safha nahi toot-ta', () => {
    expect(whatOf({ what: 'login', known: 1 })).toEqual(['Logged in', 'good']);
    expect(whatOf({ what: 'login', known: 0 })).toEqual(['Logged in on a new device', 'note']);
    expect(whatOf({ what: 'wrong', known: null })[1]).toBe('bad');
    expect(whatOf({ what: 'constructor', known: null })).toEqual(['constructor', 'note']);
  });
  it('pata aur mulk', () => {
    expect([ipText('203.0.113.9'), ipText('2001:db8:1:2'), ipText('')]).toEqual(['203.0.113.9', '2001:db8:1:2::/64', 'Not known']);
    expect([placeText('PK'), placeText('T1'), placeText(null)]).toEqual(['Pakistan', 'Tor network', null]);
  });
  it('ghanti ki likhai', () => {
    const now = 1_800_000_000_000;
    const say = (a: Alert, device = '') => alertText(a, 'ali', (u) => u.toUpperCase(), device, now);
    expect(say({ key: 'k', kind: 'ip', ip: '203.0.113.9', place: 'DE', n: 30, accounts: 3, first: now - 660_000, last: now - 60_000 })).toEqual(['30 wrong passwords from 203.0.113.9', 'Germany, on 3 accounts, in 10 minutes. Last one: 1 min ago.']);
    expect(say({ key: 'k', kind: 'ip', ip: '203.0.113.9', place: null, n: 30, accounts: 0, first: now, last: now })[1]).toBe('For usernames that do not exist, within a minute. Last one: just now.');
    expect(say({ key: 'k', kind: 'account', username: 'sara', n: 20, places: 4, first: now, last: now })).toEqual(['20 wrong passwords for SARA', 'From 4 addresses, within a minute. Last one: just now. None of them opened the account.']);
    expect(say({ key: 'k', kind: 'team', username: 'ali', what: 'login', ip: '203.0.113.9', place: null, device: null, last: now }, 'Chrome on Windows')).toEqual(['You logged in on a new device', 'Chrome on Windows, 203.0.113.9, just now. If this was not you, change your password now.']);
    expect(say({ key: 'k', kind: 'team', username: 'sara', what: 'reset', ip: '203.0.113.9', place: null, device: null, last: now }, 'x')[0]).toBe('SARA set a new password with a code by email');
  });
  it('log: roka hua pata. 30 din baad server pata mita deta hai, tab bhi line parhi jati hai', () => {
    const l = { id: 1, ts: 1, who: 'ali', what: 'block-ip', target: null, more: '{"ip":"2001:db8:1:2","hours":168,"why":"spam"}' };
    expect([didText(l), termsOf(l), termsOf({ ...l, more: null }), termsOf({ ...l, more: 'x' })]).toEqual(['blocked an internet address', '2001:db8:1:2::/64. For 7 days. spam', null, null]);
    expect(hoursText(1)).toBe('1 hour');
  });
  it('emails', () => {
    expect([letterText('reset'), letterText('toString')]).toEqual(['Code for a new password', 'toString']);
    expect([whyText('422 validation_error'), whyText('no answer'), whyText('403'), whyText('500'), whyText('418')]).toEqual(['Resend did not accept this address.', 'Resend did not answer.', 'Resend refused the key or the domain.', 'Resend had a problem of its own.', 'Resend refused the email.']);
  });
});

test('file: har graph table bhi hai, aur CSV mein number aur tareekh saaf', () => {
  const ts = new Date(2026, 11, 27, 9, 5).getTime();
  const paper: Paper = { title: 'T', lines: [], blocks: [{ kind: 'tiles', tiles: [] }, { kind: 'table', title: 'T', columns: [{ label: 'Name' }, { label: 'When', kind: 'time' }, { label: 'Files', kind: 'size' }], rows: [['=1+1', ts, 5_242_880], ['Ali, "A"', null, 0]] }] };
  const lines = csvText(paper).replace('\uFEFF', '').trim().split(/\r?\n/);
  expect(lines[0]).toBe('Name,When,Files (MB)');
  expect(lines[1]).toMatch(/^"?'=1\+1"?,.*2026-12-27 09:05.*,5$/); // naam formula nahi banta
  expect(lines[2]).toBe('"Ali, ""A""",,0');
  const graph = tableOf({ kind: 'graph', title: 'G', note: '', bars: true, unit: 'number', slots: slotsFor('week', '2026-12-27'), series: [{ name: 'A', look: 'main', values: [null, 1, 2, 3, 4, 5, 6] }] });
  expect([graph.columns.map((c) => c.label), graph.rows.length, graph.rows[0]![1], graph.rows[6]![1]]).toEqual([['When', 'A'], 7, null, 6]);
  expect([levelOf(0, 9), levelOf(1, 900), levelOf(900, 900), cellText(1234, 'number')]).toEqual([0, 1, 4, '1,234']);
});
