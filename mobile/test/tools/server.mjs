// Asal server, aarzi data par. ENCLAVE_ROOT: woh folder jis mein server.js aur node_modules hain (na ho to yehi repo). Pehla lafz: maujood data ka folder (us ki nakal par chalta hai).
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url';
const { createApp } = await import(process.env.ENCLAVE_ROOT ? pathToFileURL(join(process.env.ENCLAVE_ROOT, 'server.js')).href : new URL('../../../server.js', import.meta.url).href);
const dir = mkdtempSync(join(tmpdir(), 'enclave-app-')); const from = process.argv[2];
if (from) cpSync(from, dir, { recursive: true });
const db = ['baithak.db', 'try.db'].map((f) => join(dir, f)).find(existsSync) ?? join(dir, 'baithak.db');
const shut = new Set();
const app = createApp({ dbPath: db, filesPath: join(dir, from ? 'files' : 'new-files'), ttlDays: 0, log: () => {}, updates: { on: false },
  // APK: woh folder jis mein naye version ki file aur app.json pehle se hain. GitHub se kuch nahi mangwata.
  ...(process.env.APK ? { apk: { dir: process.env.APK, on: false } } : {}),
  // PUSH: Google jhoota hai. Har ishara stdout par; stdin par "DEAD pata" aaye to woh pata band.
  ...(process.env.PUSH ? { pushFetch: async (to) => { console.log(`WAKE ${to}`); return new Response(null, { status: shut.has(to) ? 410 : 201 }); }, ackMs: 2500 } : {}),
  // MAIL: email ki service jhooti hai, code stdout par aata hai.
  ...(process.env.MAIL ? { mail: { key: 're_test', from: 'Enclave <no-reply@enclave.test>', wait: [5, 5], ask: async (_, o) => { const m = JSON.parse(o.body); console.log(`MAIL ${m.to[0]} ${/^(\d{3}) (\d{3}) is/.exec(m.subject)?.slice(1).join('') ?? ''}`); return new Response('{"id":"x"}', { status: 200 }); } } } : {}) });
app.server.listen(0, '127.0.0.1', () => console.log(`PORT ${app.server.address().port} ${app.firstInvite ?? ''}`));
const end = async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); process.exit(0); };
process.stdin.on('end', end).on('data', (b) => { for (const l of String(b).split('\n')) if (l.startsWith('DEAD ')) shut.add(l.slice(5).trim()); }); process.on('SIGTERM', end); setTimeout(end, 180_000).unref();
