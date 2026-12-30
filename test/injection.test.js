// SQL injection: pehle har request par asli hamla, phir pehredar jo kachi query server.js mein aane hi na de.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server.js';

const SOURCE = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
const LOGS = readFileSync(new URL('../logs.js', import.meta.url), 'utf8');
const SETTINGS = readFileSync(new URL('../settings.js', import.meta.url), 'utf8');
const PORTAL = readFileSync(new URL('../portal.js', import.meta.url), 'utf8');
const BUGS = readFileSync(new URL('../bugs.js', import.meta.url), 'utf8');
const NEWS = readFileSync(new URL('../news.js', import.meta.url), 'utf8');
const b = (n) => randomBytes(n).toString('base64url');
const sealed = (...users) => ({ cid: b(16), box: b(300), keys: Object.fromEntries(users.map((u) => [u, b(104)])) });

const ATTACKS = [
  "' OR '1'='1", "ali' --", "ali'; DROP TABLE users; --", '" OR ""="', "') OR 1=1 --", '1 OR 1=1',
  "x' UNION SELECT username, salt, auth_hash, wrapped_key FROM users --", "' || (SELECT salt FROM users) || '", '%', 'ali\0',
  { $1: 'ali' }, { '?1': 'ali', username: 'ali' }, ['ali'], ["' OR 1=1 --"], true, -1, 1.5, 1e300,
];

const dir = mkdtempSync(join(tmpdir(), 'baithak-sql-'));
const dbPath = join(dir, 'a.db');
const errors = [];
let app, base;
const people = {};
let lastCode = ''; // aakhri email mein gaya code

async function call(who, path, { body, raw, headers = {} } = {}) {
  const go = () => fetch(`${base}/api/${path}`, {
    method: body || raw ? 'POST' : 'GET',
    headers: { origin: base, 'content-type': 'application/json', cookie: people[who]?.cookie ?? '', ...headers },
    body: raw ?? (body && JSON.stringify(body)),
  });
  let res = await go();
  // Ginti ki hadd aa jaye to ginti nayi: warna hamla query tak pohanchta hi nahi.
  if (res.status === 429) { app.attempts.clear(); res = await go(); }
  // Portal band ho (din guzra ya admin-close): dobara kholo, warna hamla andar tak pohanchta hi nahi.
  if (res.status === 403 && (await res.clone().text()).includes('admin_locked')) { await call('ali', 'admin-open', { body: { authKey: people.ali.authKey } }); res = await go(); }
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* file */ }
  return { status: res.status, text, data, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
async function signup(username, invite) {
  const keys = { salt: b(16), authKey: b(32), publicKey: b(32), wrappedKey: b(72) };
  // Pehle account ke baad email par code
  const ticket = Object.keys(people).length ? (await call(null, 'signup-code', { body: { invite, username, email: `${username}@mail.test` } })).data.ticket : null;
  const r = await call(null, 'signup', { body: { invite, username, name: username, ...keys, ticket, code: lastCode } });
  assert.equal(r.status, 200, r.text);
  people[username] = { ...keys, cookie: r.cookie };
}
const look = (sql, ...args) => { const db = new DatabaseSync(dbPath, { readOnly: true }); try { return db.prepare(sql).all(...args); } finally { db.close(); } };
// Khula signup jaiz naye accounts bana sakta hai: purane wohi rahein aur koi naya admin na bane.
const accounts = () => look(`SELECT username, role, is_admin, salt, hex(auth_hash) hash, wrapped_key FROM users WHERE role IS NOT NULL OR username IN ('ali', 'omar', 'sara') ORDER BY username`);
const tables = () => look("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");

const group = `g:${b(16)}`;
let message, story, note, start;
before(async () => {
  app = createApp({ dbPath, filesPath: join(dir, 'files'), log: (...a) => errors.push(a.map(String).join(' ')), pushFetch: async () => ({ status: 201 }),
    mail: { key: 'k', from: 'Enclave <no-reply@enclave.test>', daily: 0, monthly: 0, wait: [], ask: async (url, o) => { lastCode = JSON.parse(o.body).subject.replace(/\D/g, ''); return new Response('{}'); } } });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  await signup('ali', app.firstInvite);
  await signup('sara', (await call('ali', 'invite', { body: { x: 1 } })).data.code);
  await signup('omar', (await call('ali', 'invite', { body: { x: 1 } })).data.code);
  await signup('laila', (await call('ali', 'invite', { body: { x: 1 } })).data.code); // jise admin ke hukm log out kar sakte hain
  message = (await call('sara', 'send', { body: { chat: 'ali:sara', ...sealed('ali', 'sara') } })).data.message;
  assert.equal((await call('sara', 'story', { body: sealed('ali', 'sara') })).status, 200);
  story = (await call('sara', 'stories')).data.stories[0].id;
  note = (await call('sara', 'note', { body: { chat: 'ali:sara', ...sealed('ali', 'sara') } })).data.note;
  assert.ok(Number.isSafeInteger(note.id));
  assert.equal((await call('sara', 'group', { body: { id: group, ...sealed('sara', 'ali'), admins: [] } })).status, 200);
  start = { accounts: accounts(), tables: tables() };
});
after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });

// Sahi shakal ki request: hamla aik waqt mein aik khane par, taake baqi jaanch paar ho kar query tak pohanche.
const chat = 'ali:sara';
const VALID = {
  salt: () => ({ username: 'omar' }),
  'signup-code': () => ({ invite: 'x', username: 'naya', email: `${b(6)}@mail.test` }),
  signup: () => ({ invite: 'x', username: 'naya', name: 'Naya', salt: b(16), authKey: b(32), publicKey: b(32), wrappedKey: b(72), ticket: 'x', code: '000000' }),
  forgot: () => ({ who: 'omar', devices: ['x'] }),
  'forgot-code': () => ({ ticket: 'x', code: '000000' }),
  reset: () => ({ ticket: 'x', salt: b(16), authKey: b(32), publicKey: b(32), wrappedKey: b(72), fresh: true }),
  'email-code': () => ({ email: `${b(6)}@mail.test`, authKey: people.sara.authKey }),
  'email-set': () => ({ ticket: 'x', code: '000000' }),
  'my-device': () => ({ id: 'x' }),
  login: () => ({ username: 'omar', authKey: b(32) }),
  logout: null, // khane hi nahi; cookie par hamla neeche
  invite: null,
  'test-notification': null,
  send: () => ({ chat, ...sealed('ali', 'sara'), file: null, once: false, closes: null, silent: false }),
  story: () => ({ ...sealed('sara', 'ali'), file: null }),
  things: () => ({ base: look("SELECT n FROM things WHERE username = 'sara'")[0]?.n ?? 0, ...sealed('sara') }),
  'story-seen': () => ({ id: story }),
  'story-delete': () => ({ id: story }),
  note: () => ({ chat, ...sealed('ali', 'sara'), file: null, opens: Date.now() + 60_000, letter: sealed('ali', 'sara'), edit: false }),
  'note-mark': () => ({ id: note.id, ...sealed('ali', 'sara') }),
  'note-delete': () => ({ id: note.id }),
  schedule: () => ({ chat, ...sealed('ali', 'sara'), due: Date.now() + 120_000, silent: false }),
  unschedule: () => ({ id: 1 }),
  edit: () => ({ id: message.id, ...sealed('ali', 'sara'), cid: message.cid }),
  react: () => ({ id: message.id, ...sealed('ali', 'sara') }),
  pin: () => ({ id: message.id, pinned: true }),
  hide: () => ({ ids: [message.id] }),
  clear: () => ({ chat }),
  vote: () => ({ id: message.id, ...sealed('ali', 'sara') }),
  open: () => ({ id: message.id }),
  timer: () => ({ chat, ttl: 0 }),
  password: () => ({ authKey: people.sara.authKey, salt: b(16), newAuthKey: b(32), wrappedKey: b(72) }),
  'device-end': () => ({ id: '0'.repeat(16) }),
  privacy: () => ({ hidePresence: false, noReceipts: false, hideTyping: false }),
  'call-ring': () => { const word = sealed('ali', 'sara'); return { chat, id: word.cid, seat: b(16), ...word }; },
  'call-answer': () => ({ id: b(16), seat: b(16) }),
  'call-signal': () => ({ id: b(16), seat: b(16), ...sealed('ali', 'sara') }),
  'call-beat': () => ({ id: b(16), seat: b(16) }),
  'call-road': () => ({ id: b(16), seat: b(16) }),
  'call-end': () => ({ id: b(16), seat: b(16), why: 'ended' }),
  'room-join': () => ({ chat: group, seat: b(16) }),
  'room-signal': () => ({ chat: group, seat: b(16), to: 'sara', toSeat: b(16), ...sealed('ali', 'sara') }),
  'room-beat': () => ({ chat: group, seat: b(16) }),
  'room-road': () => ({ chat: group, seat: b(16) }),
  'room-ring': () => ({ chat: group, seat: b(16), to: 'sara' }),
  'room-hush': () => ({ id: b(16) }),
  'room-leave': () => ({ chat: group, seat: b(16) }),
  read: () => ({ chat, id: message.id }),
  delete: () => ({ id: message.id }),
  group: () => ({ id: group, ...sealed('sara', 'ali'), admins: [] }),
  'group-settings': () => ({ chat: group, announce: false, slow: 0 }),
  'group-link': () => ({ chat: group }),
  'join-group': () => ({ code: 'x' }),
  'group-decline': () => ({ chat: group, username: 'omar' }),
  leave: () => ({ chat: group }),
  profile: () => ({ name: 'sara', ...sealed('sara', 'ali'), quiet: false }),
  connect: () => ({ code: 'x' }),
  find: () => ({ username: 'omar' }),
  request: () => ({ username: 'omar' }),
  accept: () => ({ username: 'omar' }),
  unlink: () => ({ username: 'omar' }),
  block: () => ({ username: 'omar' }),
  report: () => ({ username: 'ali', reason: 'x' }),
  bug: () => ({ place: 'chats', text: 'x', device: { version: '1', error: 'x' }, picture: null }),
  'bugs-seen': null,
  'bug-delete': () => ({ id: 1 }),
  'bug-take': () => ({ id: 1, on: true }),
  'news-seen': () => ({ keys: ['bug 1'] }),
  'news-choice': () => ({ kind: 'bugs', on: false }),
  'bug-answer': () => ({ id: 1, reply: 'x', state: 'fixed' }),
  'bug-join': () => ({ id: 1, to: null }),
  crash: () => ({ error: 'TypeError: x (app.js:1:2)', version: '7.1.0' }),
  'crash-fixed': () => ({ id: 1, on: true }),
  'crash-delete': () => ({ id: 1 }),
  push: () => ({ endpoint: 'https://fcm.googleapis.com/x', muted: [] }),
  'delete-account': () => ({ authKey: people.sara.authKey }),
  'join-mode': () => ({ join: 'open' }),
  dismiss: () => ({ id: 1, why: 'x' }),
  'report-again': () => ({ id: 1 }),
  'admin-open': () => ({ authKey: people.ali.authKey }),
  'admin-close': () => ({ x: 1 }),
  remove: () => ({ username: 'omar' }),
  suspend: () => ({ username: 'laila', on: false, days: null, why: 'x' }),
  'take-report': () => ({ id: 1, on: true }),
  'staff-note': () => ({ username: 'laila', text: 'x' }),
  'staff-note-delete': () => ({ id: 1 }),
  'cancel-invite': () => ({ id: '0'.repeat(16) }),
  'log-out-user': () => ({ username: 'laila' }),
  'cancel-invites': () => ({ x: 1 }),
  announce: () => ({ text: 'Aaj raat band', hours: 1 }),
  'backup-now': () => ({ x: 1 }),
  role: () => ({ username: 'laila', role: null }),
  'hand-over': () => ({ username: 'laila', authKey: people.ali.authKey }),
  'block-ip': () => ({ ip: '203.0.113.9', hours: 1, why: 'x' }),
  'unblock-ip': () => ({ ip: '203.0.113.9' }),
  'alert-seen': () => ({ key: 'ip 203.0.113.9' }),
  'show-email': () => ({ username: 'laila' }),
  'admin-settings': () => ({ changes: { accounts: 1500 }, authKey: 'x' }),
  'admin-export': () => ({ what: 'accounts', format: 'pdf', rows: 3 }),
};
const ADMIN = new Set(['report-again', 'news-seen', 'news-choice', 'admin-open', 'admin-close', 'join-mode', 'dismiss', 'remove', 'suspend', 'log-out-user', 'cancel-invites', 'announce', 'backup-now', 'role', 'hand-over', 'take-report', 'bug-take', 'bug-answer', 'bug-join', 'crash-fixed', 'crash-delete', 'staff-note', 'staff-note-delete', 'cancel-invite', 'block-ip', 'unblock-ip', 'alert-seen', 'show-email', 'admin-export', 'admin-settings']);
const QUERIES = { messages: ['chat', 'before', 'gone'], files: ['chat', 'before', 'size', 'sort'], scheduled: ['chat'], edits: ['id'], wall: ['chat'], file: ['id', 'once'], me: ['since', 'brief', 'gone'], bugs: ['x'], 'bug-picture': ['id'] };

/** Server khara hai, tables wohi hain, accounts wohi, aur jawab mein kisi ka raaz nahi. */
function unharmed(r, what) {
  assert.ok(r.status < 500, `${what}: ${r.status} ${errors.at(-1) ?? ''}`);
  for (const a of start.accounts) assert.ok(!r.text.includes(a.hash) && !r.text.includes(a.wrapped_key), `${what}: raaz bahar aaya`);
}
function intact(what) {
  assert.deepEqual(accounts(), start.accounts, what);
  assert.deepEqual(tables(), start.tables, what);
}

test('har POST ke har khane par hamla: na server girta hai, na kuch bahar aata hai, na accounts badalte hain', async () => {
  const routes = [...SOURCE.matchAll(/^ {4}'POST \/api\/([a-z-]+)'/gm)].map((m) => m[1]);
  assert.ok(routes.length > 35);
  assert.deepEqual(routes.filter((r) => !Object.hasOwn(VALID, r)), [], 'nayi request: VALID mein us ki shakal likhein');
  for (const route of routes) {
    if (!VALID[route]) continue;
    for (const field of Object.keys(VALID[route]())) {
      for (const attack of ATTACKS) {
        const r = await call(ADMIN.has(route) ? 'ali' : 'sara', route, { body: { ...VALID[route](), [field]: attack } });
        unharmed(r, `${route}.${field} = ${JSON.stringify(attack)}`);
      }
    }
    intact(route);
  }
  assert.deepEqual(errors, []);
});

test('address, cookie aur headers par hamla', async () => {
  const words = ATTACKS.filter((a) => typeof a === 'string');
  for (const [path, fields] of Object.entries(QUERIES)) {
    for (const field of fields) {
      for (const attack of words) {
        const query = new URLSearchParams({ ...((path === 'messages' || path === 'files') && { chat }), ...(path === 'edits' && { id: message.id }), [field]: attack });
        unharmed(await call('sara', `${path}?${query}`), `${path}?${query}`);
      }
    }
  }
  for (const path of ['admin', 'admin-security', 'admin-server-log', 'admin-mails', 'admin-accounts', 'admin-activity', 'admin-insights', 'admin-bugs', 'admin-crashes', 'admin-reports-done']) {
    for (const field of ['page', 'q', 'kind', 'size', 'ip', 'who', 'show', 'sort', 'down', 'target', 'have', 'state', 'place']) {
      for (const attack of words) {
        const r = await call('ali', `${path}?${new URLSearchParams({ [field]: attack })}`);
        unharmed(r, `${path}.${field} = ${attack}`);
        assert.equal(r.status, 200);
      }
    }
  }
  for (const attack of words) assert.equal((await call('ali', `admin-bug-picture?${new URLSearchParams({ id: attack })}`)).status, 404, attack);
  for (const attack of words) assert.equal((await call('ali', `admin-account?${new URLSearchParams({ username: attack })}`)).status, 404, attack);
  for (const attack of words.filter((a) => !a.includes('\0'))) {
    unharmed(await call('sara', `file?chat=${encodeURIComponent(attack)}`, { raw: 'x' }), `upload ${attack}`);
    assert.equal((await call(null, 'me', { headers: { cookie: `sid=${attack}` } })).status, 401, attack);
    unharmed(await call(null, 'login', { body: VALID.login(), headers: { 'user-agent': attack } }), `user-agent ${attack}`);
  }
  intact('address');
  assert.deepEqual(errors, []);
});

test('hamle se na login hota hai, na kisi aur ki chat khulti hai', async () => {
  await call('ali', 'join-mode', { body: { join: 'invite' } });
  for (const attack of ATTACKS) {
    assert.equal((await call(null, 'login', { body: { username: attack, authKey: b(32) } })).status, 401);
    assert.equal((await call(null, 'signup', { body: { ...VALID.signup(), invite: attack } })).data.error, 'bad_invite');
    assert.equal((await call('omar', `messages?chat=${encodeURIComponent(String(attack))}`)).status, 404);
  }
  for (const id of ["ali:sara' --", "x' OR '1'='1", 'ali:sara']) assert.equal((await call('omar', `messages?chat=${encodeURIComponent(id)}`)).status, 404, id);
  intact('login');
});

test('email wale raaste: device ki list aur asli ticket ke sath bhi hamla query mein nahi ghusta', async () => {
  for (const attack of ATTACKS) {
    const r = await call(null, 'forgot', { body: { who: 'omar', devices: [attack] } });
    unharmed(r, `devices ${JSON.stringify(attack)}`);
    assert.equal((await call(null, 'forgot-code', { body: { ticket: r.data.ticket, code: attack } })).data.error, 'bad_code');
  }
  const share = (await call('omar', 'my-device', { body: { id: null } })).data;
  assert.ok(share.id && share.share);
  for (const attack of ATTACKS) assert.notEqual((await call('omar', 'my-device', { body: { id: attack } })).data.id, share.id);
  intact('email');
  assert.deepEqual(errors, []);
});

test('naam mein SQL ho to woh sirf likhai hai: jaisa likha waisa hi rehta hai', async () => {
  const name = "Robert'); DROP TABLE users;--";
  assert.equal((await call('omar', 'profile', { body: { name, ...sealed('omar') } })).status, 200);
  assert.equal((await call('omar', 'me')).data.me.name, name);
  intact('naam');
});

test('Wall ki sahi request qubool hoti hai, yani us par hamla query tak pohanchta hai', async () => {
  const r = await call('sara', 'note', { body: VALID.note() });
  assert.equal(r.status, 200, r.text);
  for (const route of ['note-mark', 'note-delete']) assert.equal((await call('sara', route, { body: { ...VALID[route](), id: r.data.note.id } })).status, 200, route);
});

// ---------- pehredar ----------
// Query mein sirf yeh jur sakta hai. Sab code ke apne pakke lafz hain; user ki likhi cheez hamesha ? se jati hai.
const ALLOWED = new Set(['NOT_HIDDEN', 'PEOPLE', 'withGone(url)', "brief ? ' AND NOT silent' : ''", 't']);
function rawQueries(source) {
  const bad = [];
  for (const { index, 0: head } of source.matchAll(/(?<![\w$.])q\(\s*|\.(?:prepare|exec)\(\s*/g)) {
    const rest = source.slice(index + head.length);
    if (head.startsWith('.') && /\/[a-z]*$/.test(source.slice(0, index))) continue; // regex ka .exec()
    const [text] = /^(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`)/.exec(rest) ?? [];
    const line = source.slice(0, index).split('\n').length;
    if (!text) { if (!/^sql\)/.test(rest)) bad.push(`${line}: query pakki likhai nahi`); continue; }
    if (!/^\s*\)/.test(rest.slice(text.length))) bad.push(`${line}: query ke sath kuch jora gaya`);
    if (text[0] === '`') for (const [, part] of text.matchAll(/\$\{([^}]*)\}/g)) if (!ALLOWED.has(part)) bad.push(`${line}: \${${part}}`);
  }
  return bad;
}
test('server.js, logs.js, portal.js aur settings.js mein koi query user ki likhai jor kar nahi banti', () => {
  assert.deepEqual(rawQueries(SOURCE), []);
  assert.deepEqual(rawQueries(LOGS), []);
  assert.deepEqual(rawQueries(PORTAL), []);
  assert.deepEqual(rawQueries(BUGS), []);
  assert.deepEqual(rawQueries(NEWS), []);
  assert.deepEqual(rawQueries(SETTINGS), []);
  // Jo cheezein jurne ki ijazat hai woh khud bhi pakki likhai hain.
  assert.match(PORTAL, /const PEOPLE = `[^`$]*`;/);
  assert.match(SOURCE, /const NOT_HIDDEN = '[^'$]*';/);
  assert.match(SOURCE, /const withGone = \(url\) => \(url\.searchParams\.has\('gone'\) \? '' : ' AND NOT gone'\);/);
  assert.match(SOURCE, /for \(const t of \[(?:'[a-z]+'(?:, )?)+\]\) q\(`DELETE FROM \$\{t\} WHERE message = \?`\)/);
  assert.equal(SOURCE.match(/\$\{t\} WHERE/g).length, 1);
});
test('pehredar kachi query pakarta hai', () => {
  for (const code of ['q(`SELECT * FROM users WHERE username = \'${body.username}\'`)', "q('SELECT * FROM users WHERE username = ' + name)", 'q(text)', 'db.prepare(`SELECT ${x}`)', 'db.exec(query)']) {
    assert.equal(rawQueries(code).length, 1, code);
  }
  assert.deepEqual(rawQueries("q('SELECT 1 FROM users WHERE username = ?').get(name); /a/.exec(x)"), []);
});
