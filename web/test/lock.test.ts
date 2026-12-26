import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import * as crypt from '../src/lib/crypto';
import { fingerName, goodAnswer, toBytes, toText } from '../src/lib/finger';
import { LOCK_AFTERS, lockAfter, lockFails, waitAfter } from '../src/lib/local';
test('ghalat PIN: pehli do dafa intezar nahi, teesri par 5 s, phir double', () => {
  expect([0, 1, 2].map(waitAfter)).toEqual([0, 0, 0]);
  expect([3, 4, 5, 6].map(waitAfter)).toEqual([5_000, 10_000, 20_000, 40_000]);
});
test('intezar 5 minute se zyada nahi barhta', () => {
  expect(waitAfter(9)).toBe(300_000);
  expect(waitAfter(50)).toBe(300_000);
});
test('taale ki muddat: foran, 1, 5 aur 15 minute', () => {
  expect([...LOCK_AFTERS]).toEqual([0, 60_000, 300_000, 900_000]);
});
test('browser ke baghair purani muddat (1 minute) aur khali ginti', () => {
  expect(lockAfter.get()).toBe(60_000);
  expect(lockFails.get()).toEqual({ n: 0, until: 0 });
});

test('ungli: jawab apne sawal, apni site aur pehchan ke baghair nahi chalta', () => {
  const client = (change = {}) => new TextEncoder().encode(JSON.stringify({ type: 'webauthn.get', challenge: 'abc', origin: 'https://a.b', ...change }));
  const auth = (flags: number) => { const b = new Uint8Array(37); b[32] = flags; return b; };
  const good = (c: Uint8Array, a: Uint8Array) => goodAnswer(c, a, 'abc', 'https://a.b');
  expect(good(client(), auth(5))).toBe(true);
  expect(good(client(), auth(1))).toBe(false); // sirf chhua, pehchana nahi
  expect(good(client({ challenge: 'xyz' }), auth(5))).toBe(false);
  expect(good(client({ origin: 'https://evil' }), auth(5))).toBe(false);
  expect(good(client({ type: 'webauthn.create' }), auth(5))).toBe(false);
  expect(good(new Uint8Array([1, 2]), auth(5))).toBe(false);
  expect(good(client(), new Uint8Array(0))).toBe(false);
});
test('chabi ka pata text ban kar wapas wohi', () => {
  const b = Uint8Array.from({ length: 64 }, (_, i) => (i * 37) % 256);
  expect(toText(b)).not.toMatch(/[+/=]/);
  expect([...toBytes(toText(b))]).toEqual([...b]);
});
test('har device par us ka apna naam', () => {
  expect(fingerName('Mozilla/5.0 (Linux; Android 15)').name).toBe('fingerprint');
  expect(fingerName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')).toEqual({ name: 'Face ID or Touch ID', face: true });
  expect(fingerName('Mozilla/5.0 (Windows NT 10.0)').name).toBe('Windows Hello');
  expect(fingerName('Mozilla/5.0 (Macintosh)', 0).name).toBe('Touch ID');
  expect(fingerName('Mozilla/5.0 (Macintosh)', 5).name).toBe('Face ID or Touch ID'); // iPad
});
test('PIN ka hash worker mein bhi harf-ba-harf wohi', async () => {
  await crypt.ready;
  const salt = crypt.newSalt();
  for (const mb of [crypt.PIN_MB, crypt.OLD_PIN_MB]) {
  const answer = await new Promise((done) => {
    const self: Record<string, unknown> = { sodium: (globalThis as unknown as { sodium: unknown }).sodium, postMessage: done };
    new Function('self', 'importScripts', readFileSync(new URL('../public/pin-worker.js', import.meta.url), 'utf8'))(self, () => {});
    (self.onmessage as (e: unknown) => void)({ data: { lib: '', pin: '2758', salt, mb } });
  });
  expect(answer).toBe(crypt.pinHash('2758', salt, mb).hash);
  }
});
