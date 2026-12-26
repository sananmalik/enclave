import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as crypt from '../src/lib/crypto';
import { digitsOf } from '../src/lib/format';
import { mine } from '../src/lib/mine';
import { openFrom, type Eyes } from '../src/state/read';
import type { Me, Person } from '../src/types';

const PLACE = 'baithak.mine';
const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
beforeEach(() => store.clear());

const ali = crypt.createAccount('lamba password 1');
const sara = crypt.createAccount('lamba password 2');
const share = 'A'.repeat(43);

describe('mera device', () => {
  it('chabi sirf sahi share, sahi naam aur maujooda key ke saath khulti hai', () => {
    mine.keep({ username: 'ali', secretKey: ali.secretKey }, 'd1', share);
    expect(mine.open('d1', share, 'ali', ali.upload.publicKey)).toBe(ali.secretKey);
    expect(mine.open('d1', `B${share.slice(1)}`, 'ali', ali.upload.publicKey)).toBeNull();
    expect(mine.open('d1', share, 'sara', ali.upload.publicKey)).toBeNull();
    expect(mine.open('d1', share, 'ali', sara.upload.publicKey)).toBeNull(); // key kahin aur badal chuki
    expect(mine.open('d2', share, 'ali', ali.upload.publicKey)).toBeNull();
  });
  it('device par na chabi khuli milti hai na kisi ka naam', () => {
    mine.keep({ username: 'ali', secretKey: ali.secretKey }, 'd1', share);
    const kept = store.get(PLACE)!;
    expect(kept).not.toContain(ali.secretKey);
    expect(kept).not.toContain('ali"');
    expect(kept).not.toContain(share);
    expect(kept).not.toContain(ali.upload.publicKey);
  });
  it('aik account ka aik hi dabba, aur hatane par kuch nahi bachta', () => {
    mine.keep({ username: 'ali', secretKey: ali.secretKey }, 'd1', share);
    mine.keep({ username: 'ali', secretKey: ali.secretKey }, 'd2', share);
    mine.keep({ username: 'sara', secretKey: sara.secretKey }, 'd3', share);
    expect(mine.ids()).toEqual(['d2', 'd3']);
    expect(mine.idFor(ali.secretKey)).toBe('d2');
    mine.drop(ali.secretKey);
    expect(mine.ids()).toEqual(['d3']);
    mine.drop(sara.secretKey);
    expect(store.has(PLACE)).toBe(false);
  });
  it('kharab cheez par app nahi girti', () => {
    for (const bad of ['kharab', '{}', 'null', '[1, null, {"id":1}]']) { store.set(PLACE, bad); expect(mine.ids()).toEqual([]); }
    store.set(PLACE, JSON.stringify([{ id: 'd1', tag: 't', box: '!!' }]));
    expect(mine.open('d1', share, 'ali', ali.upload.publicKey)).toBeNull();
  });
});

it('code: khali jagah, dash aur urdu ya arabi hindse bhi chalte hain', () => {
  expect(digitsOf(' 482 913 ')).toBe('482913');
  expect(digitsOf('482-913')).toBe('482913');
  expect(digitsOf('۴۸۲۹۱۳')).toBe('482913');
  expect(digitsOf('٤٨٢٩١٣')).toBe('482913');
  expect(digitsOf('４８２９１３')).toBe('482913');
  expect(digitsOf('code')).toBe('');
});

it('dost ki purani key se sirf us waqt tak ki cheezein khulti hain', () => {
  const now = crypt.sharedKey(sara.upload.publicKey, ali.secretKey);
  const old = crypt.sharedKey(crypt.createAccount('lamba password 3').upload.publicKey, ali.secretKey);
  const eyes: Eyes = { me: { username: 'ali' } as Me, people: new Map([['sara', { username: 'sara', shared: now, past: [{ shared: old, until: 100 }] } as Person]]) };
  const only = (key: Uint8Array) => (k: Uint8Array) => (k === key ? 'khul gaya' : null);
  expect(openFrom(eyes, 'sara', 200, only(now))).toBe('khul gaya');
  expect(openFrom(eyes, 'sara', 100, only(old))).toBe('khul gaya');
  expect(openFrom(eyes, 'sara', 101, only(old))).toBeNull(); // chori hui purani key se naya message nahi banta
});
