import { expect, test } from 'vitest';
import { pickAccounts, type Account } from '../src/lib/accounts';

const make = (username: string, more: Partial<Account> = {}): Account => ({ username, name: username, isAdmin: false, joined: 1, activity: 'week', bytes: 0, suspended: false, ...more });
const all = [make('zara', { name: 'Zara Khan', bytes: 5 }), make('ali', { name: 'Ali', isAdmin: true }), make('bilal', { activity: 'old', bytes: 90 }), make('omar', { suspended: true, activity: 'hidden' })];
const names = (...a: Parameters<typeof pickAccounts>) => pickAccounts(...a).map((x) => x.username);

test('admin ki list: admin pehle, phir naam se; asal list nahi hilti', () => {
  expect(names(all, 'all', '')).toEqual(['ali', 'bilal', 'omar', 'zara']);
  expect(all[0]!.username).toBe('zara');
});
test('talash naam aur username dono mein, @ ke sath bhi', () => {
  expect(names(all, 'all', ' khan ')).toEqual(['zara']);
  expect(names(all, 'all', '@OMAR')).toEqual(['omar']);
  expect(names(all, 'suspended', 'ali')).toEqual([]);
});
test('khane: khaali pare, roke hue, sab se zyada files', () => {
  expect(names(all, 'quiet', '')).toEqual(['bilal']); // jis ne last seen chhupai woh yahan nahi aata
  expect(names(all, 'suspended', '')).toEqual(['omar']);
  expect(names(all, 'files', '')).toEqual(['bilal', 'zara']);
});
