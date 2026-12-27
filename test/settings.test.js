// Live monitor aur Settings: ginti sahi, der tak bura haal ho to log mein, aur hadein portal se badlein to waqai badlein.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMonitor, EVERY } from '../monitor.js';
import { createApp } from '../server.js';

const b = (n) => randomBytes(n).toString('base64url');
const dir = mkdtempSync(join(tmpdir(), 'enclave-settings-'));
const realNow = Date.now;
let ahead = 0;
const later = (ms) => { ahead += ms; };
Date.now = () => realNow() + ahead;
const HOUR = 3_600_000, DAY = 24 * HOUR;
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
const running = new Set();
after(async () => { for (const app of running) await app.close(); Date.now = realNow; rmSync(dir, { recursive: true, force: true }); });

let count = 0;
async function serve(more = {}) {
  const box = [];
  let answer = () => new Response('{}');
  const app = createApp({ dbPath: ':memory:', filesPath: join(dir, String(count++)), log: () => {}, trustProxy: true, pushFetch: async () => ({ status: 201 }),
    mail: { key: 'k', from: 'Enclave <no-reply@enclave.test>', wait: [], ask: async (u, o) => { const res = answer(); const m = JSON.parse(o.body); if (res.ok) box.push({ to: m.to[0], code: m.subject.replace(/\D/g, '') }); return res; } }, ...more });
  const { close } = app;
  app.close = () => { running.delete(app); return close(); };
  running.add(app);
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let ips = 1;
  class Client {
    cookies = new Map();
    headers = {};
    ip = `198.51.100.${ips++}`;
    async call(path, body) {
      const res = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
        headers: { origin: base, 'x-forwarded-for': this.ip, 'user-agent': CHROME, 'content-type': 'application/json', cookie: [...this.cookies].map((c) => c.join('=')).join('; '), ...this.headers } });
      for (const c of res.headers.getSetCookie()) { const [name, value] = c.split(';')[0].split('='); this.cookies.set(name, value); }
      return { status: res.status, ...(await res.json()) };
    }
    async signup(username, invite) {
      this.username = username;
      this.authKey = b(32);
      const ticket = invite ? undefined : (await this.call('signup-code', { username, email: `${username}@mail.test` })).ticket;
      const r = await this.call('signup', { invite, username, name: username, salt: b(16), authKey: this.authKey, publicKey: b(32), wrappedKey: b(72), ticket, code: box.at(-1)?.code });
      assert.equal(r.status, 200, r.error);
      return this;
    }
    login(authKey = this.authKey, username = this.username) { return this.call('login', { username, authKey }); }
    async open() { assert.equal((await this.call('admin-open', { authKey: this.authKey })).status, 200); return this; }
  }
  const boss = await (await new Client().signup('boss', app.firstInvite)).open();
  const staff = async (username, role) => { const c = await new Client().signup(username); assert.equal((await boss.call('role', { username, role })).status, 200); return c.open(); };
  return { app, base, box, Client, boss, staff, all: (sql, ...a) => app.db.prepare(sql).all(...a).map((r) => ({ ...r })), answers: (fn) => { answer = fn; } };
}
const s = await serve({ ttlDays: 30, maxStorageMb: 1000, maxUserMb: 200, maxUsers: 50 });
const MB = 1_048_576;
/** Apna computer: har namoone par kitna kaam hua, yeh hum batate hain. */
function fake() {
  const pc = { cores: 4, idle: 0, all: 0, own: 0, rss: 100 * MB, total: 8000 * MB, free: 6000 * MB };
  const said = [];
  const m = createMonitor({ sockets: () => 3, warn: (t) => said.push(t), read: () => ({ ...pc }) });
  m.stop();
  return { m, said, pc, step: (busy, own = 0) => { later(EVERY); pc.all += 1000; pc.idle += 1000 * (1 - busy); pc.own += own * EVERY * pc.cores; m.tick(); } };
}

test('monitor: cpu, memory, requests, ghaltiyan aur jawab ka waqt', () => {
  const { m, step } = fake();
  for (let i = 1; i <= 100; i++) m.note(i > 90 ? 'storage' : 'messages', i);
  m.note('file', null); // ginti mein hai, waqt mein nahi
  m.failed();
  step(0.6, 0.25);
  const { points: [p], slow, cores, total } = m.state(0);
  p[1] = Math.round(p[1] * 100) / 100; // asal ghari bhi chal rahi hai: aik do ms ka farq aata hai
  assert.deepEqual(p.slice(1), [0.25, 0.6, 100 * MB, 2000 * MB, 101, 1, 51, 96, 3]);
  assert.deepEqual([slow, cores, total], [[{ name: 'storage', n: 10, usual: 95.5, most: 100 }, { name: 'messages', n: 90, usual: 45.5, most: 90 }], 4, 8000 * MB]);
  step(0.1);
  assert.deepEqual(m.state(0).points[1].slice(5, 9), [0, 0, null, null]); // khamoshi: 0 ms nahi, koi jawab hi nahi
  assert.equal(m.state(p[0]).points.length, 1); // sirf naye
});
test('monitor: aik ghanta yaad, us se zyada nahi', () => {
  const { m, step } = fake();
  m.note('messages', 5);
  for (let i = 0; i < 800; i++) step(0.1);
  assert.deepEqual([m.state(0).points.length, m.state(0).slow], [720, []]);
});
test('monitor: 5 minute lagataar bura haal ho to aik hi khabar, jhatke par nahi', () => {
  const { said, pc, step } = fake();
  for (let i = 0; i < 100; i++) step(i % 20 ? 1 : 0.5);
  assert.deepEqual(said, []);
  for (let i = 0; i < 300; i++) step(0.97);
  assert.equal(said.length, 1);
  assert.match(said[0], /90% busy/);
  pc.free = 100 * MB;
  for (let i = 0; i < 100; i++) step(0.1);
  assert.match(said[1], /95% of the memory/);
  assert.equal(said.length, 2);
});
test('monitor ka safha: asal requests gini jati hain, moderator ko nahi milta, aur kisi ka naam nahi', async () => {
  await s.boss.open(); // upar wale tests ne ghari aage ki: portal band ho chuka
  const mod = await s.staff('mod_a', 'moderator');
  assert.equal((await mod.call('admin-monitor')).error, 'not_allowed');
  await s.boss.call('storage');
  s.app.monitor.tick();
  const got = await s.boss.call('admin-monitor');
  const [, cpu, host, rss, used, n, errors] = got.points.at(-1);
  assert.ok(cpu >= 0 && cpu <= 1 && (host === null || (host >= 0 && host <= 1)) && rss > 0 && used > 0 && used <= got.total && n > 5 && errors === 0);
  assert.ok(got.slow.some((r) => r.name === 'storage') && !JSON.stringify(got).includes('mod_a') && !got.slow.some((r) => r.name === 'admin-monitor'));
  s.app.db.exec('ALTER TABLE users RENAME TO chhupi');
  const broken = await fetch(`${s.base}/api/salt?`, { method: 'POST', headers: { origin: s.base, 'content-type': 'application/json' }, body: '{"username":"boss"}' });
  s.app.db.exec('ALTER TABLE chhupi RENAME TO users');
  s.app.monitor.tick();
  assert.deepEqual([broken.status, (await s.boss.call(`admin-monitor?since=${got.points.at(-1)[0]}`)).points.at(-1)[6]], [500, 1]);
});

const set = (changes, who = s.boss, more = {}) => who.call('admin-settings', { changes, ...more });
test('settings: sirf owner, aur sirf woh jo ho sakta hai', async () => {
  const adm = await s.staff('adm_a', 'admin');
  assert.deepEqual([(await adm.call('admin-settings')).error, (await set({ accounts: 5 }, adm)).error], ['not_allowed', 'not_allowed']);
  for (const bad of [null, [], 'x', { accounts: 0 }, { accounts: 1.5 }, { accounts: '9' }, { messageDays: -1 }, { messageDays: 9999 }, { raaz: 1 }, { constructor: 1 }, { storageMb: 1 }]) assert.equal((await set(bad)).error, 'bad_limit', JSON.stringify(bad));
  assert.equal((await set({ userMb: 2000 })).error, 'user_over_total');
  const got = await s.boss.call('admin-settings');
  assert.deepEqual([got.now, got.own, got.chosen], [{ messageDays: 30, storageMb: 1000, userMb: 200, accounts: 50 }, got.now, []]);
});
test('settings: nayi had foran lagti hai, log mein aati hai, aur wapas bhi ho jati hai', async () => {
  const people = s.all('SELECT COUNT(*) n FROM users')[0].n;
  assert.equal((await set({ accounts: people, userMb: 150 })).status, 200);
  const c = new s.Client();
  const { ticket } = await c.call('signup-code', { username: 'ziyada', email: 'ziyada@mail.test' });
  assert.equal((await c.call('signup', { username: 'ziyada', name: 'x', salt: b(16), authKey: b(32), publicKey: b(32), wrappedKey: b(72), ticket, code: s.box.at(-1).code })).error, 'server_full');
  const { maxUsers, mostEach, server } = await s.boss.call('admin');
  assert.deepEqual([maxUsers, mostEach, (await s.boss.call('storage')).most], [people, 150 * MB, 150 * MB]);
  assert.deepEqual(server.log.slice(0, 2).map((l) => [l.what, JSON.parse(l.more)]).reverse(), [['settings', { key: 'userMb', from: 200, to: 150 }], ['settings', { key: 'accounts', from: 50, to: people }]]);
  await set({ accounts: null, userMb: null });
  assert.deepEqual((await s.boss.call('admin-settings')).chosen, []);
  assert.equal((await s.boss.call('admin')).maxUsers, 50);
  await set({ accounts: 50 }); // wohi number: kuch badla nahi, log mein bhi nahi
  assert.equal((await s.boss.call('admin-activity?kind=server')).total, 4);
});
test('settings: messages ke din kam karna password maangta hai, pehle ginti batata hai, phir foran mitata hai', async () => {
  const now = Date.now();
  s.app.db.exec("INSERT INTO chats (id, kind, owner, info) VALUES ('g:x', 'group', 'boss', NULL)");
  const put = s.app.db.prepare("INSERT INTO msgs (chat, sender, cid, box, keys, ts) VALUES ('g:x', 'boss', ?, 'x', '{}', ?)");
  for (const days of [1, 5, 12, 20]) put.run(b(16), now - days * DAY);
  s.app.db.prepare("INSERT INTO files (id, chat, owner, size, ts) VALUES ('f1', 'g:x', 'boss', 5000, ?)").run(now - 12 * DAY);
  assert.deepEqual((await s.boss.call('admin-settings?days=7')).lose, { messages: 2, files: 1, bytes: 5000 });
  assert.equal((await s.boss.call('admin-settings?days=60')).lose, null);
  const left = () => s.all('SELECT COUNT(*) n FROM msgs')[0].n;
  assert.equal((await set({ messageDays: 7 })).error, 'bad_password');
  assert.equal((await set({ messageDays: 7 }, s.boss, { authKey: b(32) })).error, 'bad_password');
  assert.equal(left(), 4);
  assert.equal((await set({ messageDays: 60 })).status, 200); // zyada din: password nahi
  assert.equal((await set({ messageDays: 0 })).status, 200); // kabhi nahi
  assert.equal((await s.boss.call('me')).ttlDays, 0);
  assert.equal((await set({ messageDays: 7 })).error, 'bad_password'); // "kabhi nahi" se 7 bhi kam karna hai
  assert.equal((await set({ messageDays: null })).error, 'bad_password'); // server wali 30 par wapas bhi
  assert.equal((await set({ messageDays: 7 }, s.boss, { authKey: s.boss.authKey })).status, 200);
  assert.deepEqual([left(), s.all('SELECT COUNT(*) n FROM files')[0].n, (await s.boss.call('me')).ttlDays], [2, 0, 7]);
});
test('settings: server dobara chale to bhi yaad, aur kharab likhai par server wali', async () => {
  const dbPath = join(dir, 'yaad.db');
  const one = await serve({ dbPath, ttlDays: 30 });
  await one.boss.call('admin-settings', { changes: { messageDays: 90, accounts: 70 } });
  await one.app.close();
  const two = createApp({ dbPath, filesPath: join(dir, 'yaad'), log: () => {}, ttlDays: 14 });
  assert.equal(two.messageDays, 90);
  two.db.exec("UPDATE meta SET value = '{\"messageDays\":\"raaz\",\"accounts\":-4}' WHERE key = 'limits'");
  await two.close();
  const three = createApp({ dbPath, filesPath: join(dir, 'yaad'), log: () => {}, ttlDays: 14 });
  assert.equal(three.messageDays, 14);
  await three.close();
});
