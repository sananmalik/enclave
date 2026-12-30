import { readFileSync } from 'node:fs';
import { describe, expect, it, test } from 'vitest';
import { count, lengthText, shortAgo, agoText, alertText, canTouch, changeOf, csvOf, didText, earlierText, endText, greeting, hoursText, initials, letterText, busiest, gridOf, hourText, partText, ranksOf, sizeText, slotsBefore, slotsFor, spanText, sumIn, termsOf, ticksFor, valuesFor, whyText } from '../src/admin/facts';
import { ipText, placeText, whatOf } from '../src/lib/watch';
import { cellText, csvText, isWide, levelOf, tableOf, type Paper } from '../src/admin/paper';
import { askText, graphsOf, healthOf, joined, msText, partOf, ramText, type Live, type Point } from '../src/admin/live';
import { curveOf } from '../src/admin/Chart';
import { callsOf, bellOf, measure, needsOf, phonesOf, signsOf } from '../src/admin/numbers';
import type { CallDay, Account, Alert, BellItem, Data, Day, Insights } from '../src/admin/server';
import { freshNews, newsText } from '../src/lib/news';
import type { NewsKind } from '../src/types';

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

// ---------- live monitor ----------
const MINUTE = 60_000;
const sample = (ts: number, more: Partial<Record<number, number | null>> = {}): Point => Object.assign([ts, 0.02, 0.2, 90e6, 2 * 2 ** 30, 4, 0, 12, 40, 6] as Point, more);
const liveOf = (points: Point[], more: Partial<Live> = {}): Live => ({ every: 5000, cores: 4, total: 8 * 2 ** 30, points, slow: [], started: 1, online: 3, ...more });
const run = (n: number, end: number, more: Partial<Record<number, number | null>> = {}) => Array.from({ length: n }, (_, i) => sample(end - (n - 1 - i) * 5000, more));
describe('live monitor', () => {
  const end = Date.UTC(2026, 11, 27, 9, 30, 20);
  it('naye namoone jurte hain, dohraye nahi jate, aur server dobara chale to purane hat jate hain', () => {
    const old = liveOf(run(700, end));
    const more = joined(old, liveOf(run(30, end + 100_000)));
    expect([more.points.length, more.points.at(-1)![0], new Set(more.points.map((p) => p[0])).size]).toEqual([720, end + 100_000, 720]);
    expect(joined(old, liveOf(run(2, end + 10_000), { started: 2 })).points.length).toBe(2);
    expect(joined(old, liveOf([])).points).toEqual(old.points);
  });
  it('sab theek: koi shikayat nahi, aur number aakhri minute ke', () => {
    const { tiles, troubles } = healthOf(liveOf(run(720, end)));
    expect(troubles).toEqual([]);
    expect(tiles.map((t) => [t.value, t.note, t.bad])).toEqual([['20%', 'Enclave uses 2%', false], ['25%', '2 GB of 8 GB', false], ['48', '2,880 in the last hour', false], ['12 ms', 'Slowest 5%: 40 ms', false], ['0', 'In the last hour', false], ['6', '3 people online', false]]);
  });
  it('khatra: surkh number, aur wajah saaf lafzon mein', () => {
    const bad = (more: Partial<Record<number, number | null>>) => healthOf(liveOf(run(24, end, more)));
    expect(bad({ 2: 0.97 }).troubles[0]!.text).toMatch(/not Enclave but another program/);
    expect(bad({ 1: 0.8, 2: 0.97 }).troubles[0]!.text).toMatch(/Most of it is Enclave/);
    expect(bad({ 1: 0.24 }).troubles[0]!.text).toMatch(/without a pause/); // 4 mein se aik core poora
    expect(bad({ 4: 7.9 * 2 ** 30 }).tiles[1]!.bad).toBe(true);
    expect(bad({ 7: 2500 }).troubles[0]!.text).toMatch(/usually 2.5 s/);
    const failed = healthOf(liveOf([...run(20, end - 5000), sample(end, { 6: 2 })]));
    expect([failed.troubles[0]!.text, failed.tiles[4]!.value]).toEqual(['2 requests failed in the last minute because of an error in the server.', '2']);
    expect(healthOf(liveOf(run(12, end, { 5: 0, 7: null, 8: null }))).tiles[3]).toMatchObject({ value: '–', note: 'No requests in the last minute', bad: false });
  });
  it('graph ke khane: 10 minute mein har namoona, aik ghante mein har minute, khaali waqt sifar nahi', () => {
    const live = liveOf([sample(end - 9 * MINUTE), ...run(24, end)]);
    const ten = graphsOf(live, 'ten');
    expect([ten.cpu.slots.length, ten.requests.series[0]!.values.filter((v) => v !== null).length, ten.requests.series[0]!.values.at(-1), ten.requests.series[0]!.values[0]]).toEqual([120, 25, 4, null]);
    const hour = graphsOf(live, 'hour');
    expect(hour.requests.series[0]!.values.slice(-3)).toEqual([28, 48, 20]); // 9:28 aadha, 9:29 poora, 9:30 abhi chal raha
    expect([hour.requests.open, ten.requests.open, hour.requests.series.length, new Set(hour.cpu.slots.map((s) => s.from)).size]).toEqual([true, false, 1, 60]);
    expect(graphsOf(liveOf([sample(end, { 6: 1 })]), 'ten').requests.series.map((s) => s.name)).toEqual(['Requests', 'Failed']);
    expect(tableOf(ten.cpu).rows.at(-1)!.slice(1).map((v) => cellText(v!, 'percent'))).toEqual(['2%', '20%']);
  });
  it('waqt, hissa aur memory ka likhna', () => {
    expect([0.42, 9.96, 48.4, 999.6, 1500, 2000].map(msText)).toEqual(['0.4 ms', '10 ms', '48 ms', '1000 ms', '1.5 s', '2 s']);
    expect([null, 0, 0.004, 0.5, 1].map(partOf)).toEqual(['–', '0%', 'under 1%', '50%', '100%']);
    expect([ramText(8 * 2 ** 30), ramText(3.26 * 2 ** 30), askText('messages'), askText('constructor')]).toEqual(['8 GB', '3.3 GB', 'Open a chat', 'constructor']);
  });
});
test('settings ki tabdeeli log mein saaf lafzon mein', () => {
  const line = (more: object | null) => ({ id: 1, ts: 0, who: 'a', what: 'settings', target: null, more: more && JSON.stringify(more) });
  expect(termsOf(line({ key: 'messageDays', from: 30, to: 7 }))).toBe('Messages stay: from 30 days to 7 days');
  expect(termsOf(line({ key: 'messageDays', from: 1, to: 0 }))).toBe('Messages stay: from 1 day to no end');
  expect(termsOf(line({ key: 'storageMb', from: 5000, to: 500 }))).toBe('Space for everyone: from 5 GB to 500 MB');
  expect(termsOf(line(null))).toBe(null);
  expect(didText(line(null))).toBe('changed a limit of the server');
});

describe('24 ghante', () => {
  const key = (h: number) => new Date(Date.UTC(2026, 11, 30, 21) + h * 3_600_000).toISOString().slice(0, 13);
  it('chaubees khane, raat ke paar bhi, aur pehle wale theek un se pehle', () => {
    const [now, old] = [slotsFor('day', key(0)), slotsBefore('day', key(0))];
    expect([now.length, now[0]!.from, now.at(-1)!.from]).toEqual([24, key(-23), key(0)]);
    expect([old.length, old.at(-1)!.from]).toEqual([24, key(-24)]);
    expect(new Set([...old, ...now].map((x) => x.from)).size).toBe(48);
  });
  it('muqabla poore ghanton ka, aur poora pehla din na ho to kuch nahi', () => {
    const days: Day[] = Array.from({ length: 49 }, (_, i) => ({ day: key(i - 48), active: 1, messages: i < 24 ? 10 : i < 48 ? 20 : 999, space: 0 }));
    expect(changeOf(days, 'messages', 'day', key(0))).toBe(100);
    expect(changeOf(days.slice(3), 'messages', 'day', key(0))).toBe(null);
  });
});
test('naram lakeer kisi do nuqton ki hadd se bahar nahi jati', () => {
  const ys = [50, 50, 3, 90, 90, 12, 60, 0, 0, 40];
  const d = curveOf(ys.map((y, i) => [i * 10, y]));
  const parts = d.split('C').slice(1).map((c) => c.split(' ').map(Number));
  expect(parts).toHaveLength(ys.length - 1);
  parts.forEach((p, i) => {
    const [low, high] = [Math.min(ys[i]!, ys[i + 1]!), Math.max(ys[i]!, ys[i + 1]!)];
    for (const y of [p[1]!, p[3]!, p[5]!]) expect(y >= low - 0.05 && y <= high + 0.05).toBe(true);
  });
  expect([curveOf([]), curveOf([[5, 5]])]).toEqual(['', 'M5.0 5.0']);
});
describe('overview', () => {
  const data = (more: Partial<Data> = {}): Data => ({ role: 'moderator', maxUsers: 10, version: '1', reports: [], waiting: 0, counts: { all: 1, staff: 1, fresh: 0, quiet: 0, suspended: 0 }, team: [], newest: [], heaviest: [], days: [], day: null, joins: [], today: '2026-12-30',
    hours: [], hourNow: null, joinHours: [], hour: '2026-12-30T21', callDays: [], callsNow: [], files: 0, text: 0, most: 1e9, mostEach: 1e8, free: 5e10, memory: null, online: 1, here: [], server: null, bugs: null, bell: [], bellKinds: ['reports'], bellOff: [], ...more });
  it('jo kaam baqi hai: kharab pehle, phir naya, aur khaali ho to khaali', () => {
    const named = (u: string) => u.toUpperCase();
    expect(needsOf(data(), signsOf(data(), null), 'me', named)).toEqual([]);
    const busy = data({ files: 9.5e8, waiting: 2, bugs: { fresh: 3, doing: 0, crashes: 1 }, reports: [{ id: 1, username: 'ali', reporter: 'x', reason: 'Spam', ts: 5, taken: 'me', suspended: false }, { id: 2, username: 'sara', reporter: 'x', reason: 'Rude', ts: 9, taken: null, suspended: false }] as unknown as Data['reports'] });
    const list = needsOf(busy, signsOf(busy, null), 'me', named);
    expect(list[0]!.title).toBe('Space limit');
    expect(list.filter((x) => x.key.startsWith('report')).map((x) => [x.title, x.note])).toEqual([['SARA was reported', 'Rude'], ['ALI was reported', 'You are on it']]);
    expect(list.reduce((n, x) => n + x.n, 0)).toBe(1 + 2 + 3 + 1);
  });
  it('calls: sirf ginti. Hisse, ausat, relay, aur jis din call na ho woh sifar hai', () => {
    const day = (d: string, kind: CallDay['kind'], more: Partial<CallDay> = {}): CallDay => ({ day: d, kind, answered: 0, missed: 0, declined: 0, failed: 0, seconds: 0, relayed: 0, direct: 0, ...more });
    const busy = data({ callDays: [day('2026-12-15', 'two', { answered: 5, seconds: 500 }), day('2026-12-26', 'two', { answered: 2, missed: 3, seconds: 240, direct: 1, relayed: 1 }), day('2026-12-28', 'group', { answered: 1, failed: 1, seconds: 600, direct: 1 })], callsNow: [day('2026-12-30', 'two', { declined: 1 })] });
    const c = callsOf(busy, 'week');
    expect([c.all, c.answered, c.seconds, c.usual, c.relayed, c.known, c.since]).toEqual([8, 3, 840, 280, 1, 3, '2026-12-15']);
    expect(c.kinds).toEqual({ two: { all: 6, answered: 2, seconds: 240 }, group: { all: 2, answered: 1, seconds: 600 } });
    expect(c.block.series.map((s) => s.values)).toEqual([[0, 0, 5, 0, 2, 0, 1], [0, 0, 2, 0, 1, 0, 0]]);
    expect(c.lengths.series[0]!.values).toEqual([null, null, 2, null, 10, null, null]);
    expect(c.ended.rows).toEqual([{ name: 'Answered', n: 3 }, { name: 'Nobody answered', n: 3 }, { name: 'Declined', n: 1 }, { name: 'Did not connect', n: 1 }]);
    expect(c.say).toBe('8 calls in the last 7 days. 3 of them were answered.');
    // Ghante ki ginti hai hi nahi: 24 ghante par bhi hafta
    expect(callsOf(busy, 'day').block).toEqual(c.block);
    expect([measure(busy, 'day').calls.n, measure(busy, 'day').calls.small]).toEqual([8, 'in the last 7 days']);
    const empty = callsOf(data(), 'month');
    expect([empty.all, empty.usual, empty.known, empty.say, empty.block.series[0]!.values.every((v) => v === null)]).toEqual([0, null, 0, 'No calls in the last 30 days.', true]);
    expect([0, 45, 59.6, 60, 260, 599.7, 720, 3570, 3900, 7200, 1e6].map(lengthText)).toEqual(['0 s', '45 s', '1 min', '1 min', '4 min 20 s', '10 min', '12 min', '1 h', '1 h 5 min', '2 h', '278 h']);
  });
  it('naya server: ginti ke baghair bhi har period khulta hai', () => {
    for (const range of ['day', 'week', 'month', 'quarter', 'year'] as const) expect(measure(data(), range).active.n).toBe(0);
  });
  it('phone aur computer: anjaan device ginti mein nahi', () => {
    const of = (...devices: [string | null, number][]) => phonesOf({ logins: { devices: devices.map(([device, n]) => ({ device, n })) } } as unknown as Insights);
    const [W, A] = ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0 Safari/537.36', 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36'];
    expect([of([W, 30], [A, 10], [null, 60]), of(), of([null, 4])]).toEqual([0.25, null, null]);
  });
});
test('ghanti: har qisam ke lafz, aur dabane par theek usi cheez par', () => {
  const of = (more: Partial<BellItem>) => bellOf({ key: 'bug 5', kind: 'bugs', at: 1, seen: false, username: 'sara', text: 'Voice note stops early', ...more }, 'me', (u) => u.toUpperCase());
  expect(of({})).toEqual({ title: 'Voice note stops early', note: 'Bug report from SARA', tone: 'warn', href: '#bugs?id=5' });
  expect(of({ key: 'report 12', kind: 'reports', text: 'Rude' })).toMatchObject({ title: 'SARA was reported', note: 'Rude', href: '#reports?id=12' });
  expect([of({ key: 'crash 3', kind: 'crashes', back: true }).title, of({ key: 'crash 3', kind: 'crashes' }).href]).toEqual(['A fixed crash came back', '#crashes?id=3']);
  const alert = of({ key: 'ip 1.2.3.4', kind: 'security', username: undefined, alert: { key: 'ip 1.2.3.4', kind: 'ip', ip: '1.2.3.4', place: 'PK', n: 31, accounts: 2, first: 1, last: 2 } });
  expect([alert.title, alert.tone, alert.href]).toEqual(['31 wrong passwords from 1.2.3.4', 'bad', '#security']);
  expect(of({ key: 'team sara', kind: 'security', alert: { key: 'team sara', kind: 'team', username: 'sara', what: 'login', ip: '1.2.3.4', place: 'PK', device: null, last: Date.now() - 4 * 3_600_000 } }).note).not.toContain('ago');
  expect([of({ key: 'disk', kind: 'server' }).href, of({ key: 'fault backup x', kind: 'server', area: 'backup' }).title, of({ key: 'fault server x', kind: 'server', area: 'server' }).href]).toEqual(['#server', 'The backup did not finish', '#log']);
});
test('app: sirf nayi khabar, pehli dafa khamoshi, aur lafz wohi jo service worker ke', () => {
  const g = (kind: NewsKind, n: number, at: number) => ({ kind, n, at });
  expect(freshNews([g('bugs', 1, 5)], null)).toEqual([]);
  expect(freshNews([g('bugs', 1, 5), g('reports', 2, 9), g('server', 1, 0)], { bugs: 5, reports: 8 })).toEqual([g('reports', 2, 9)]);
  expect([newsText({ kind: 'reports', n: 1 }), newsText({ kind: 'security', n: 3 })]).toEqual(['New report to review', '3 security alerts']);
  const words = (file: string) => readFileSync(`${import.meta.dirname}/../${file}`, 'utf8').match(/reports: \['New report[\s\S]*?server problems'\]/)![0].replace(/\s+/g, ' ');
  expect(words('public/sw.js')).toBe(words('src/lib/news.ts'));
});
test('band hui report: anjaam aur pehle ki ginti', () => {
  expect([endText({ how: 'dismissed', days: null }), endText({ how: 'suspended', days: 7 }), endText({ how: 'suspended', days: 1 }), endText({ how: 'suspended', days: null })])
    .toEqual(['Dismissed', 'Suspended for 7 days', 'Suspended for 1 day', 'Suspended until allowed again']);
  const [d, s] = [{ how: 'dismissed' as const }, { how: 'suspended' as const }];
  expect([earlierText([]), earlierText([d]), earlierText([s, s]), earlierText([d, s, d])]).toEqual(['None', '1, dismissed', '2, suspended', '3, 1 suspended']);
});
test('tang jagah ka waqt, aur ginti ka lafz', () => {
  const now = Date.UTC(2026, 11, 30, 12);
  expect([shortAgo(now - 20_000, now), shortAgo(now - 5 * 60_000, now), shortAgo(now - 3 * 3_600_000, now), shortAgo(now - 2 * DAY, now)]).toEqual(['now', '5 min', '3 h', '2 d']);
  expect([count(1, 'crash', 'crashes'), count(2, 'crash', 'crashes'), count(2, 'file')]).toEqual(['1 crash', '2 crashes', '2 files']);
});
test('kaghaz: chauri table leta hua safha leti hai, chhoti khara', () => {
  const paper = (n: number): Paper => ({ title: 'x', lines: [], blocks: [{ kind: 'table', title: 'x', columns: Array.from({ length: n }, () => ({ label: 'Name' })), rows: [Array.from({ length: n }, () => 'Muhammad Zeeshan')] }] });
  expect([isWide(paper(4)), isWide(paper(9)), isWide({ title: 'x', lines: [], blocks: [] })]).toEqual([false, true, false]);
});
