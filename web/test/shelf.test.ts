import { readFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';
import * as crypt from '../src/lib/crypto';
import { closeShelf, crowded, dropChat, dropMessages, dropMissing, emptyShelf, isKept, keepFile, onlyChats, openShelf, pathOf, readPath, shelfSize, take, written, type Kept } from '../src/lib/shelf';

// Browser ki jagah yaad mein aik saada Cache
const disk = new Map<string, Map<string, Uint8Array>>();
const urlOf = (r: string | Request) => new URL(typeof r === 'string' ? r : r.url, 'http://x').href;
let full = false;
const cacheOf = (name: string) => {
  if (!disk.has(name)) disk.set(name, new Map());
  const m = disk.get(name)!;
  return {
    keys: async () => [...m.keys()].map((url) => ({ url })),
    match: async (r: string) => (m.has(urlOf(r)) ? new Response(m.get(urlOf(r)) as BufferSource) : undefined),
    put: async (r: string, res: Response) => { if (full) throw new DOMException('', 'QuotaExceededError'); m.set(urlOf(r), new Uint8Array(await res.arrayBuffer())); },
    delete: async (r: string | Request) => m.delete(urlOf(r)),
  };
};
vi.stubGlobal('caches', { open: async (n: string) => cacheOf(n), delete: async (n: string) => disk.delete(n) });
vi.stubGlobal('window', { requestIdleCallback: 1 });
vi.stubGlobal('requestIdleCallback', (f: () => void) => setTimeout(f));
const settle = async () => { await written(); await new Promise((r) => { setTimeout(r, 5); }); };
const own = (id: number, chat = 'a:b', ends = 0) => ({ chat, id, ends });
const bytes = (n: number, fill = 7) => new Uint8Array(n).fill(fill);

let turn = 0; // mite hue message yaad rehte hain: har test ke apne number
beforeEach(async () => { full = false; closeShelf(true); await settle(); await openShelf(); turn += 100; });

test('pata: likha hua wapas wohi, aur kharab pata null', () => {
  const k: Kept = { chat: 'g:abc_-', id: 12, ends: 0, size: 99, at: 5 };
  expect(readPath(`http://x${pathOf('File_id-1', k)}`)).toEqual(['File_id-1', k]);
  expect(readPath('http://x/local/file/abc')).toBeNull();
  expect(readPath('http://x/local/chat/abc?c=a&m=1&e=0&s=1&t=1')).toBeNull();
});
test('jagah kam ho to sab se purani pehle, utni hi jitni zaroorat', () => {
  const all = new Map([3, 1, 2].map((at) => [`f${at}`, { chat: 'c', id: at, ends: 0, size: 40, at }]));
  expect(crowded(all, 10, 200)).toEqual([]);
  expect(crowded(all, 50, 140)).toEqual(['f1']);
  expect(crowded(all, 50, 100)).toEqual(['f1', 'f2']);
  expect(crowded(all, 1, 1e9, 3)).toEqual(['f1']);
});
test('rakhi hui file app dobara khulne par bhi milti hai', async () => {
  keepFile('one', bytes(50), own(turn));
  await settle();
  expect(isKept('one')).toBe(true);
  expect(shelfSize()).toEqual({ files: 1, bytes: 50 });
  expect([...(await take('one'))!]).toEqual([...bytes(50)]);
});
test('mitaya hua message, saaf ki hui chat, chhora hua group: file bhi jati hai', async () => {
  keepFile('m1', bytes(5), own(turn + 1)); keepFile('m2', bytes(5), own(turn + 2)); keepFile('g', bytes(5), own(turn + 3, 'g:x')); keepFile('d', bytes(5), own(turn + 4, 'a:c'));
  await settle();
  dropMessages('a:b', [turn + 1]);
  expect([isKept('m1'), isKept('m2')]).toEqual([false, true]);
  dropChat('a:c');
  expect(isKept('d')).toBe(false);
  onlyChats(new Set(['a:b']));
  expect([isKept('g'), isKept('m2')]).toEqual([false, true]);
  await settle();
  expect(disk.get('enclave-files')!.size).toBe(1);
});
test('server ke safhe mein message nahi raha: file jati hai, magar safhe se purane aur naye message bache rehte hain', async () => {
  for (const n of [10, 20, 30, 40]) keepFile(`p${n}`, bytes(5), own(turn + n));
  await settle();
  dropMissing('a:b', turn + 15, turn + 35, new Set([turn + 30]));
  expect([10, 20, 30, 40].map((n) => isKept(`p${n}`))).toEqual([true, false, true, true]);
});
test('likhne ke intezar mein hi message mit gaya: file rakhi hi nahi jati', async () => {
  keepFile('late', bytes(5), own(turn));
  dropMessages('a:b', [turn]);
  await settle();
  expect(isKept('late')).toBe(false);
  expect(disk.get('enclave-files')!.size).toBe(0);
});
test('waqt poora: na dikhti hai na rehti hai', async () => {
  keepFile('old', bytes(5), own(turn, 'a:b', Date.now() + 60));
  await settle();
  expect(isKept('old')).toBe(true);
  await new Promise((r) => { setTimeout(r, 60); });
  expect(await take('old')).toBeNull();
  expect(isKept('old')).toBe(false);
});
test('log out aur "clear": kuch nahi bachta, raste wali file bhi nahi', async () => {
  keepFile('x', bytes(5), own(turn)); await settle(); emptyShelf(); await settle();
  expect(shelfSize().files).toBe(0);
  keepFile('y', bytes(5), own(turn + 1)); closeShelf(true); await settle();
  expect(disk.get('enclave-files')?.size ?? 0).toBe(0);
  keepFile('z', bytes(5), own(turn + 2)); await settle();
  expect(isKept('z')).toBe(false);
});
test('device bhara hua: ghalti bahar nahi aati, aur jagah khaali hoti hai', async () => {
  for (const n of [1, 2, 3, 4]) keepFile(`q${n}`, bytes(5), own(turn + n));
  await settle(); full = true; keepFile('q5', bytes(5), own(turn + 5)); await settle();
  expect(isKept('q5')).toBe(false);
  expect(shelfSize().files).toBe(3);
});
test('bari file worker mein bhi harf-ba-harf wohi khulti hai, aur ghalat chabi par data wapas milta hai', async () => {
  await crypt.ready;
  const plain = bytes(5000, 3);
  const { data, key } = crypt.encryptFile(plain);
  const run = (k: string) => new Promise<{ out: Uint8Array | null; data: Uint8Array }>((done) => {
    const self: Record<string, unknown> = { sodium: (globalThis as unknown as { sodium: unknown }).sodium, postMessage: done };
    new Function('self', 'importScripts', readFileSync(new URL('../public/file-worker.js', import.meta.url), 'utf8'))(self, () => {});
    (self.onmessage as (e: unknown) => void)({ data: { n: 1, lib: '', data, key: k } });
  });
  expect([...(await run(key)).out!]).toEqual([...plain]);
  const wrong = await run(crypt.encryptFile(plain).key);
  expect(wrong.out).toBeNull();
  expect(wrong.data.length).toBe(data.length);
});
