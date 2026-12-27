// Portal ki kitabein: security log, server log, emails, khatre ki ghanti aur pata rokna.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { faultText, readNet } from '../logs.js';
import { createApp } from '../server.js';

const b = (n) => randomBytes(n).toString('base64url');
const dir = mkdtempSync(join(tmpdir(), 'enclave-logs-'));
const realNow = Date.now;
let ahead = 0;
const later = (ms) => { ahead += ms; };
Date.now = () => realNow() + ahead;
const HOUR = 3_600_000, DAY = 24 * HOUR;
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
const until = async (fn) => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail('waqt par nahi hua'); };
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
  return { app, box, Client, boss, staff, all: (sql, ...a) => app.db.prepare(sql).all(...a).map((r) => ({ ...r })), answers: (fn) => { answer = fn; } };
}
const s = await serve();

test('security log: login, naya device, ghalat password, aur aisa naam jo hai hi nahi', async () => {
  const sara = await new s.Client().signup('sara');
  const pc = new s.Client();
  pc.username = 'sara';
  pc.headers['cf-ipcountry'] = 'PK';
  assert.equal((await pc.login(b(32))).error, 'bad_login');
  assert.equal((await pc.login(sara.authKey)).status, 200);
  assert.equal((await pc.login(sara.authKey)).status, 200);
  assert.equal((await pc.login(b(32), 'merapassword1')).error, 'bad_login'); // password naam ki jagah likh diya
  const { rows, total } = await s.boss.call('admin-security');
  assert.deepEqual(rows.slice(0, 5).map((r) => [r.what, r.username, r.known]), [['wrong', null, null], ['login', 'sara', 1], ['login', 'sara', 0], ['wrong', 'sara', null], ['signup', 'sara', null]]);
  assert.deepEqual([rows[1].ip, rows[1].place, rows[1].device, total], [pc.ip, 'PK', CHROME, rows.length]);
  assert.ok(!JSON.stringify(s.all('SELECT * FROM security_log')).includes('merapassword1'));
});

test('dhoond, qism, aik pata, aik account aur safhe', async () => {
  const get = async (query) => s.boss.call(`admin-security?${query}`);
  assert.deepEqual((await get('kind=wrong')).rows.map((r) => r.what), ['wrong', 'wrong']);
  assert.ok((await get('who=sara')).rows.every((r) => r.username === 'sara'));
  assert.equal((await get('q=SARA')).total, (await get('who=sara')).total);
  assert.equal((await get('q=%25')).total, 0); // % sirf aik harf hai
  const { rows: [{ ip }] } = await get('kind=wrong');
  assert.ok((await get(`ip=${ip}`)).rows.every((r) => r.ip === ip));
  const { total } = await get('');
  const two = [...(await get('size=2&page=0')).rows, ...(await get('size=2&page=1')).rows];
  assert.deepEqual(two.map((r) => r.id), (await get('size=4')).rows.map((r) => r.id));
  assert.deepEqual([(await get(`size=2&page=${total}`)).rows, (await get('size=2')).total], [[], total]);
});

test('IP address sirf owner aur admins ko; apna haal har shakhs ko, magar ghalat password wale ka pata nahi', async () => {
  const nazim = await s.staff('nazim', 'moderator');
  for (const path of ['admin-security', 'admin-server-log', 'admin-mails']) assert.equal((await nazim.call(path)).error, 'not_allowed');
  for (const [path, body] of [['block-ip', { ip: '203.0.113.1', hours: 1 }], ['unblock-ip', { ip: '203.0.113.1' }], ['alert-seen', { key: 'x' }]]) assert.equal((await nazim.call(path, body)).error, 'not_allowed');
  const seen = await nazim.call('admin');
  assert.ok(seen.server === null && !JSON.stringify(seen).includes('198.51.100.') && !JSON.stringify(seen).includes('•••'));
  assert.equal(seen.accounts.find((a) => a.username === 'sara').mail, true);

  const sara = new s.Client();
  sara.username = 'sara';
  assert.equal((await sara.call('my-log')).status, 401);
  const zed = await new s.Client().signup('zed');
  assert.equal((await new s.Client().login(b(32), 'zed')).error, 'bad_login');
  const { rows, days } = await zed.call('my-log');
  assert.deepEqual([rows.map((r) => [r.what, r.ip]), days], [[['wrong', null], ['signup', zed.ip]], 30]);
  // Account ke sath us ka haal bhi mit jata hai
  assert.equal((await zed.call('delete-account', { authKey: zed.authKey })).status, 200);
  assert.deepEqual([s.all("SELECT * FROM security_log WHERE username = 'zed'"), s.all("SELECT * FROM mail_log WHERE username = 'zed'")], [[], []]);
});

test('khatre ki ghanti: aik pate se bohat ghalat password, "Seen", phir se, aur rokne par chup', async () => {
  const thief = new s.Client();
  const alerts = async (kind) => (await s.boss.call('admin')).server.alerts.filter((a) => a.kind === kind);
  const guess = async (n) => { for (let i = 0; i < n; i++) { s.app.attempts.clear(); assert.equal((await thief.login(b(32), i % 2 ? 'sara' : 'nazim')).error, 'bad_login'); } };
  await guess(14);
  assert.deepEqual(await alerts('ip'), []);
  await guess(1);
  const [a] = await alerts('ip');
  assert.deepEqual([a.ip, a.n, a.accounts, a.key], [thief.ip, 15, 2, `ip ${thief.ip}`]);
  assert.equal((await s.boss.call('alert-seen', { key: a.key })).status, 200);
  assert.deepEqual(await alerts('ip'), []);
  await new Promise((r) => { setTimeout(r, 3); });
  await guess(15);
  assert.equal((await alerts('ip'))[0].n, 15); // sirf naye gine
  assert.equal((await s.boss.call('block-ip', { ip: thief.ip, hours: 1, why: 'guessing' })).status, 200);
  assert.deepEqual(await alerts('ip'), []);
  // Aik account par kayi jagahon se
  for (let i = 0; i < 15; i++) assert.equal((await new s.Client().login(b(32), 'boss')).error, 'bad_login');
  assert.deepEqual((await alerts('account')).map((x) => [x.username, x.n, x.places]).find((x) => x[0] === 'boss'), ['boss', 15, 15]);
  // Team ka koi shakhs naye device se
  const far = new s.Client();
  assert.equal((await far.login(s.boss.authKey, 'boss')).status, 200);
  assert.deepEqual((await alerts('team')).map((x) => [x.username, x.what, x.ip]), [['boss', 'login', far.ip]]);
  later(DAY + 1000);
  await s.boss.open();
  assert.deepEqual((await s.boss.call('admin')).server.alerts, []);
});

test('roka hua pata: login, naya account aur codes band; jo andar hain woh chalte rahen; waqt par khud khulta hai', async () => {
  const c = await new s.Client().signup('padosi');
  assert.equal((await s.boss.call('block-ip', { ip: `  ${c.ip} `, hours: 24, why: '  too   many ' })).status, 200);
  const no = await c.login();
  assert.deepEqual([no.status, no.error, no.wait > 23 * HOUR && no.wait <= DAY], [403, 'blocked_ip', true]);
  for (const [path, body] of [['salt', { username: 'padosi' }], ['signup-code', {}], ['signup', {}], ['forgot', { who: 'padosi' }], ['forgot-code', {}], ['reset', {}]]) assert.equal((await c.call(path, body)).error, 'blocked_ip', path);
  assert.equal((await c.call('me')).status, 200);
  assert.equal(s.all("SELECT * FROM security_log WHERE what = 'refused' AND ip = ?", c.ip).length, 1); // har koshish par aik line nahi
  assert.equal((await c.call('logout', { x: 1 })).status, 200);
  const { server } = await s.boss.call('admin');
  assert.deepEqual(server.blocks.filter((x) => x.ip === c.ip).map((x) => [x.who, x.why]), [['boss', 'too many']]);
  assert.deepEqual([server.log[0].what, JSON.parse(server.log[0].more)], ['block-ip', { ip: c.ip, hours: 24, why: 'too many' }]);
  assert.equal((await s.boss.call('unblock-ip', { ip: c.ip })).status, 200);
  assert.equal((await c.login()).status, 200);
  await s.boss.call('block-ip', { ip: c.ip, hours: 1 });
  assert.equal((await c.login()).error, 'blocked_ip');
  later(HOUR + 1000);
  assert.equal((await c.login()).status, 200);
});

test('kya nahi rok sakte: apna pata, ghalat likhai, yeh computer, aur jahan se apne barabar wala aata hai', async () => {
  await s.boss.open();
  const admin = await s.staff('chota', 'admin');
  const no = async (who, ip, hours = 1) => (await who.call('block-ip', { ip, hours })).error;
  assert.deepEqual([await no(s.boss, s.boss.ip), await no(admin, s.boss.ip), await no(admin, admin.ip)], ['own_ip', 'team_ip', 'own_ip']);
  for (const bad of ['x', '', '1.2.3', '127.0.0.1', '::1', '0.0.0.0', '1.2.3.4/8', null, 5]) assert.equal(await no(s.boss, bad), 'bad_ip', String(bad));
  assert.equal(await no(s.boss, '203.0.113.5', 2), 'bad_request');
  assert.equal((await s.boss.call('block-ip', { ip: admin.ip, hours: 1 })).status, 200); // owner sab ko
  assert.equal(readNet('2001:db8:1:2::/64'), '2001:db8:1:2');
  assert.equal(readNet('2001:DB8:1:2:3:4:5:6'), '2001:db8:1:2');
});

test('email: portal mein chhupi hui, poori sirf owner ko aur log mein', async () => {
  assert.equal((await s.boss.call('admin')).accounts.find((a) => a.username === 'sara').mail, 's•••a@mail.test');
  assert.equal((await s.boss.call('show-email', { username: 'sara' })).email, 'sara@mail.test');
  assert.equal((await s.boss.call('admin')).server.log[0].what, 'show-email');
  assert.deepEqual([(await s.boss.call('show-email', { username: 'boss' })).error, (await s.boss.call('show-email', { username: 'koi_nahi' })).error], ['no_email', 'no_user']);
  const admin = await s.staff('bara', 'admin');
  assert.equal((await admin.call('admin')).accounts.find((a) => a.username === 'sara').mail, 's•••a@mail.test');
  assert.equal((await admin.call('show-email', { username: 'sara' })).error, 'not_allowed');
});

test('emails ki kitab: kis qism ki, gayi ya nahi, kyun nahi, aur poora pata kahin nahi', async () => {
  const t = await serve();
  const c = await new t.Client().signup('sabir');
  t.answers(() => new Response('{"name":"validation_error"}', { status: 422 }));
  assert.equal((await c.call('forgot', { who: 'sabir' })).status, 200);
  await until(() => t.all('SELECT * FROM mail_log').length === 2);
  const { rows, total } = await t.boss.call('admin-mails');
  assert.deepEqual([rows.map((r) => [r.kind, r.username, r.address, r.why]), total], [[['reset', 'sabir', 's•••r@mail.test', '422 validation_error'], ['signup', null, 's•••r@mail.test', null]], 2]);
  assert.deepEqual([(await t.boss.call('admin-mails?kind=failed')).total, (await t.boss.call('admin-mails?kind=sent')).total, (await t.boss.call('admin-mails?q=422')).total], [1, 1, 1]);
  const lines = (await t.boss.call('admin-server-log?kind=warning')).rows;
  assert.deepEqual(lines.map((l) => [l.area, l.text]), [['email', 'EMAIL NOT SENT: Resend said 422 validation_error.']]);
  await t.app.close();
});

test('server log: shuru, ghalti ginti ke sath, girna, aur version badalna', async () => {
  const dbPath = join(dir, 'zinda.db');
  let t = await serve({ dbPath });
  const list = async (query = '') => (await t.boss.call(`admin-server-log?${query}`)).rows.map((r) => [r.level, r.area, r.n, r.text]);
  assert.match((await list())[0].at(-1), /^Started, version /);
  t.app.db.exec('ALTER TABLE story_views RENAME TO gum');
  t.app.db.exec("INSERT INTO stories (owner, cid, box, keys, ts, expires) VALUES ('boss', 'x', 'x', '{\"boss\":\"x\"}', 1, 9e15)");
  for (let i = 0; i < 3; i++) assert.equal((await t.boss.call('stories')).status, 500);
  const [[level, area, n, text]] = await list('kind=error');
  assert.deepEqual([level, area, n], ['error', 'api/stories', 3]);
  assert.match(text, /^Error: no such table: main\.story_views|^Error: no such table: story_views/);
  assert.equal((await t.boss.call('admin')).server.faults, 3);
  assert.equal((await list('q=STORY_VIEWS')).length, 1);
  // Theek band: agli dafa koi shikayat nahi
  await t.app.close();
  const look = (app) => app.db.prepare('SELECT level, text FROM server_log ORDER BY id DESC').all().map((r) => ({ ...r }));
  const again = () => { const app = createApp({ dbPath, filesPath: join(dir, 'z'), log: () => {} }); running.add(app); return app; };
  let app = again();
  assert.deepEqual([look(app)[1].text, look(app).filter((l) => l.text.includes('did not close')).length], ['Stopped.', 0]);
  // Gir gaya: database khula hi reh gaya
  app.db.exec("UPDATE meta SET value = '1.0.0' WHERE key = 'last_version'");
  await app.close(); running.delete(app);
  const { openDb } = await import('../db.js');
  const raw = openDb(dbPath); raw.exec("UPDATE meta SET value = 'yes' WHERE key = 'running'"); raw.close();
  app = again();
  assert.match(look(app)[0].text, /updated from version 1\.0\.0/);
  assert.deepEqual([look(app)[1].level, look(app)[1].text.startsWith('The server did not close properly')], ['error', true]);
  await app.close(); running.delete(app);
});

test('30 din baad sab khud mit jata hai, aur portal ke log mein se IP address bhi', async () => {
  const t = await serve();
  await new t.Client().signup('purana');
  await t.boss.call('block-ip', { ip: '203.0.113.77', hours: 1 });
  t.app.sweep();
  assert.ok(t.all('SELECT * FROM security_log').length && t.all('SELECT * FROM mail_log').length && t.all('SELECT * FROM blocks').length);
  later(30 * DAY + 1000);
  t.app.sweep();
  for (const table of ['security_log', 'mail_log', 'blocks', 'seen']) assert.deepEqual(t.all(`SELECT * FROM ${table}`), [], table);
  assert.ok(t.all('SELECT * FROM server_log').every((l) => l.last > Date.now() - DAY));
  assert.deepEqual(t.all("SELECT what, more FROM admin_log WHERE what = 'block-ip'"), [{ what: 'block-ip', more: null }]);
  await t.app.close();
});

test('ghalat koshishein disk nahi bharti, aur asli login un ke neeche dab kar nahi mit-te', async () => {
  const t = await serve();
  const add = t.app.db.prepare("INSERT INTO security_log (ts, what, ip) VALUES (?, 'wrong', '203.0.113.8')");
  t.app.db.exec('BEGIN');
  for (let i = 0; i < 20_050; i++) add.run(Date.now());
  t.app.db.exec('COMMIT');
  t.app.sweep();
  assert.deepEqual(t.all("SELECT SUM(what = 'wrong') wrong, SUM(what = 'signup') joined FROM security_log"), [{ wrong: 20_000, joined: 1 }]);
  await t.app.close();
});

test('ghalti do lafzon mein: kya, kahan, aur aik hi line', () => {
  const text = faultText(new TypeError('kuch\n  toota'));
  assert.match(text, /^TypeError: kuch toota \(logs\.test\.js:\d+\)$/);
  assert.equal(faultText('bas'), 'bas');
});
