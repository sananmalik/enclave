import { beforeEach, expect, it, vi } from 'vitest';
import * as crypt from '../src/lib/crypto';

const PLACE = 'baithak.session';
const disk = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { disk.set(k, v); }, removeItem: (k: string) => { disk.delete(k); } });
/** Itni si IndexedDB jitni session.ts ko chahiye. */
const locks = new Map<string, unknown>();
let broken = false;
const later = (go: () => void) => setTimeout(go);
vi.stubGlobal('indexedDB', { open() {
  const opening: Record<string, unknown> = {};
  const store = {
    get(k: string) { const r: { result?: unknown; onsuccess?: () => void } = { result: locks.get(k) }; queueMicrotask(() => r.onsuccess?.()); return r; },
    put(v: unknown, k: string) { locks.set(k, v); }, delete(k: string) { locks.delete(k); },
  };
  opening.result = { close() {}, transaction() { const t: { oncomplete?: () => void; objectStore(): typeof store } = { objectStore: () => store }; later(() => t.oncomplete?.()); return t; } };
  later(() => (opening[broken ? 'onerror' : 'onsuccess'] as () => void)());
  return opening;
} });
vi.spyOn(console, 'warn').mockImplementation(() => {});

/** Naya safha ya doosri tab: memory khaali, disk wohi. */
const tab = async () => { vi.resetModules(); return (await import('../src/lib/session')).session; };
const ali = crypt.createAccount('lamba password 1');
const sara = crypt.createAccount('lamba password 2');
beforeEach(() => { disk.clear(); locks.clear(); broken = false; });

it('disk par chabi khuli nahi, taala bahar nahi nikalta, aur reload par login rehta hai', async () => {
  await (await tab()).set({ username: 'ali', secretKey: ali.secretKey, guest: true });
  expect(disk.get(PLACE)).not.toContain(ali.secretKey);
  const lock = locks.get(PLACE) as CryptoKey;
  expect(lock.extractable).toBe(false);
  await expect(crypto.subtle.exportKey('raw', lock)).rejects.toThrow();
  const again = await tab();
  expect([again.any(), again.get()]).toEqual([true, null]); // abhi khola nahi
  expect(await again.load()).toEqual({ username: 'ali', secretKey: ali.secretKey, guest: true });
});
it('purana khula login khud band ho jata hai, dobara login nahi', async () => {
  disk.set(PLACE, JSON.stringify({ username: 'ali', secretKey: ali.secretKey }));
  expect(await (await tab()).load()).toEqual({ username: 'ali', secretKey: ali.secretKey });
  expect(disk.get(PLACE)).not.toContain(ali.secretKey);
  expect((await (await tab()).load())?.secretKey).toBe(ali.secretKey);
});
it('do tabs aik sath purana login band karein: dono ka dabba khulta hai', async () => {
  disk.set(PLACE, JSON.stringify({ username: 'ali', secretKey: ali.secretKey }));
  const [a, b] = [await tab(), await tab()];
  await Promise.all([a.load(), b.load()]);
  expect([a.get()?.secretKey, b.get()?.secretKey]).toEqual([ali.secretKey, ali.secretKey]);
  expect((await (await tab()).load())?.secretKey).toBe(ali.secretKey);
});
it('doosri tab ka log out, wapas login aur koi aur account pehchana jata hai', async () => {
  const a = await tab();
  await a.set({ username: 'ali', secretKey: ali.secretKey });
  const b = await tab();
  await b.load();
  b.markKept();
  expect(a.get()).toMatchObject({ username: 'ali', kept: true });
  b.clear();
  expect(a.get()).toBeNull();
  expect(a.last()?.secretKey).toBe(ali.secretKey);
  await b.set({ username: 'ali', secretKey: ali.secretKey });
  expect(locks.size).toBe(1); // pichhle log out ne naya taala nahi mitaya
  expect(a.get()?.secretKey).toBe(ali.secretKey);
  await b.set({ username: 'sara', secretKey: sara.secretKey });
  expect(a.get()).toBeNull();
});
it('doosri tab mein naya login ho chuka: purani tab sirf khud nikalti hai, naya login rehta hai', async () => {
  const a = await tab();
  await a.set({ username: 'ali', secretKey: ali.secretKey });
  const b = await tab();
  await b.load();
  b.clear();
  expect(a.owner()).toBeNull();
  await b.set({ username: 'sara', secretKey: sara.secretKey });
  expect(a.owner()).toBe('sara');
  a.leave();
  expect(a.last()).toBeNull();
  expect(b.get()?.secretKey).toBe(sara.secretKey);
  expect((await (await tab()).load())?.secretKey).toBe(sara.secretKey);
});
it('log out par taala bhi mit jata hai: purana dabba phir nahi khulta', async () => {
  const a = await tab();
  await a.set({ username: 'ali', secretKey: ali.secretKey });
  const box = disk.get(PLACE)!;
  a.clear();
  await vi.waitFor(() => expect(locks.size).toBe(0));
  disk.set(PLACE, box);
  expect(await (await tab()).load()).toBeNull();
});
it('dabba kisi aur naam par nahi khulta, aur kharab likhai app nahi girati', async () => {
  await (await tab()).set({ username: 'ali', secretKey: ali.secretKey });
  const e = JSON.parse(disk.get(PLACE)!) as object;
  for (const bad of [{ ...e, username: 'sara' }, { ...e, id: sara.upload.publicKey }, { ...e, box: '!!' }, { ...e, box: undefined }]) { disk.set(PLACE, JSON.stringify(bad)); expect(await (await tab()).load()).toBeNull(); }
  disk.set(PLACE, '{kharab');
  const t = await tab();
  expect([t.any(), await t.load()]).toEqual([false, null]);
});
it('taala rakhne ki jagah na ho: login chalta hai magar chabi likhi nahi jati; purana login jaisa tha', async () => {
  broken = true;
  const a = await tab();
  await a.set({ username: 'ali', secretKey: ali.secretKey });
  expect(a.get()?.secretKey).toBe(ali.secretKey);
  expect(disk.get(PLACE)).not.toContain(ali.secretKey);
  expect(await (await tab()).load()).toBeNull();
  disk.set(PLACE, JSON.stringify({ username: 'ali', secretKey: ali.secretKey }));
  expect((await (await tab()).load())?.secretKey).toBe(ali.secretKey);
});
it('HTTPS ke baghair browser ki encryption nahi hoti: phir bhi band', async () => {
  const real = globalThis.crypto;
  vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
  try {
    await (await tab()).set({ username: 'ali', secretKey: ali.secretKey });
    expect(typeof locks.get(PLACE)).toBe('string');
    expect(disk.get(PLACE)).not.toContain(ali.secretKey);
    expect((await (await tab()).load())?.secretKey).toBe(ali.secretKey);
  } finally { vi.stubGlobal('crypto', real); }
});
