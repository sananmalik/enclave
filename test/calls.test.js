// Calls: ghanti se le kar band hone tak, aur Cloudflare ke relay ki hadd.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createApp } from '../server.js';
import { createCalls } from '../calls.js';
import { createRelay, GB, STUN, VOICE } from '../relay.js';

const b = (n) => randomBytes(n).toString('base64url');
const sealed = (...users) => ({ cid: b(16), box: b(300), keys: Object.fromEntries(users.map((u) => [u, b(104)])) });
const until = async (fn) => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail('waqt par nahi hua'); };

// ---------- pretend Cloudflare ----------
const cloud = { asked: [], gone: [], n: 0, bytes: 0, down: false, fail: [], tries: 0 };
const ICE = (name) => ({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp', 'javascript:alert(1)'], username: name, credential: 'raaz' }] });
const ask = async (url, o) => {
  if (cloud.down) throw new Error('band');
  if (cloud.fail.length) { cloud.tries++; return new Response('{}', { status: cloud.fail.shift() }); }
  if (url.includes('/graphql')) { cloud.asked.push(JSON.parse(o.body)); return Response.json({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: cloud.bytes ? [{ sum: { egressBytes: cloud.bytes } }] : [] }] } } }); }
  const back = /credentials\/([^/]+)\/revoke$/.exec(url);
  if (back) { cloud.gone.push(decodeURIComponent(back[1])); return new Response(null, { status: 204 }); }
  assert.equal(o.headers.Authorization, 'Bearer chaabi');
  assert.ok(JSON.parse(o.body).ttl <= 3600, 'ijazat thori der ki');
  return Response.json(ICE(`naam${++cloud.n}`), { status: 201 });
};

const dir = mkdtempSync(join(tmpdir(), 'enclave-calls-'));
const pushes = [];
let app, base;
class Client {
  async call(path, body) {
    const res = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', headers: { cookie: this.cookie ?? '', origin: base, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    return { status: res.status, ...(await res.json()) };
  }
  async signup(username, invite) {
    this.name = username;
    this.authKey = b(32);
    const r = await this.call('signup', { invite, username, name: username, salt: b(16), authKey: this.authKey, publicKey: b(32), wrappedKey: b(72) });
    assert.equal(r.status, 200);
  }
  listen() {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { cookie: this.cookie, origin: base } });
    const events = [];
    return new Promise((resolve, reject) => { ws.on('message', (d) => { const e = JSON.parse(d); if (e.type === 'hello') resolve({ ws, events }); else if (e.type === 'call') events.push(e); }); ws.on('error', reject); });
  }
  ring(to, id = b(16), seat = b(16)) { const word = { ...sealed(to), cid: id }; return this.call('call-ring', { chat: [this.name, to].sort().join(':'), id, seat, ...word }).then((r) => ({ id, ...r, seat })); }
}
const ali = new Client(), sara = new Client(), omar = new Client();
before(async () => {
  app = createApp({ dbPath: ':memory:', filesPath: join(dir, 'files'), log: () => {}, ackMs: 100, turn: { key: 'id', token: 'chaabi', ask }, pushFetch: async (url) => { pushes.push(url); return { status: 201 }; } });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  await ali.signup('ali', app.firstInvite);
  for (const [c, n] of [[sara, 'sara'], [omar, 'omar']]) await c.signup(n, (await ali.call('invite', { x: 1 })).code);
});
after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });

test('ghanti, jawab, raste ki baat, aur band: har cheez sirf un do tak', async () => {
  const [a, s, s2, o] = await Promise.all([ali.listen(), sara.listen(), sara.listen(), omar.listen()]);
  const c = await ali.ring('sara');
  assert.deepEqual([c.status, c.there], [200, true]);
  await until(() => s.events.length && s2.events.length);
  const [ring] = s.events;
  assert.deepEqual([ring.what, ring.from, ring.chat, ring.cid], ['ring', 'ali', 'ali:sara', c.id]);
  assert.ok(ring.key && ring.box && ring.left > 40_000);
  // Jawab se pehle raste ki baat nahi, aur koi teesra kuch nahi kar sakta
  assert.equal((await ali.call('call-signal', { id: c.id, seat: c.seat, ...sealed('sara') })).error, 'call_over');
  for (const path of ['call-answer', 'call-beat', 'call-road']) assert.equal((await omar.call(path, { id: c.id, seat: b(16) })).status, 404, path);
  await omar.call('call-end', { id: c.id, seat: c.seat, why: 'ended' });
  assert.equal((await ali.call('call-answer', { id: c.id, seat: c.seat })).error, 'call_over'); // apni hi call ka jawab nahi
  const seat = b(16);
  const { road } = await sara.call('call-answer', { id: c.id, seat });
  assert.equal(road.relay, true);
  assert.equal(road.servers.length, 2);
  assert.ok(road.servers.every((x) => x.urls.every((u) => /^(stun|turns?):/.test(u))), 'ajeeb pata app tak nahi jata');
  assert.ok(!road.servers.some((x) => x.urls.some((u) => u.includes(':53?'))), 'browser yeh port band rakhte hain');
  await until(() => a.events.some((e) => e.what === 'answer') && s2.events.some((e) => e.what === 'taken'));
  assert.equal(s2.events.find((e) => e.what === 'taken').seat, seat);
  // Doosri tab ab jawab nahi de sakti, na us ka signal chalta hai
  assert.equal((await sara.call('call-answer', { id: c.id, seat: b(16) })).error, 'call_over');
  assert.equal((await sara.call('call-signal', { id: c.id, seat: b(16), ...sealed('ali') })).error, 'call_over');
  await sara.call('call-end', { id: c.id, seat: b(16), why: 'ended' }); // aur na band kar sakti hai
  const word = sealed('ali', 'omar');
  assert.equal((await sara.call('call-signal', { id: c.id, seat, ...word })).status, 200);
  assert.equal((await sara.call('call-signal', { id: c.id, seat, ...word })).status, 200); // dobara bheja: aik hi dafa pohanche
  await until(() => a.events.some((e) => e.what === 'signal'));
  const got = a.events.filter((e) => e.what === 'signal');
  assert.deepEqual([got.length, got[0].cid, got[0].key], [1, word.cid, word.keys.ali]);
  // Ali ka internet toota aur wapas aaya: chhoota hua dobara milta hai, usi number ke sath
  const back = await ali.listen();
  back.ws.send('{"calls":true}');
  await until(() => back.events.length >= 2);
  assert.deepEqual(back.events.map((e) => [e.what, e.n]), a.events.filter((e) => e.n).map((e) => [e.what, e.n]));
  assert.equal((await omar.ring('ali')).error, 'busy');
  assert.equal((await ali.ring('omar')).error, 'in_call');
  assert.equal((await ali.call('call-beat', { id: c.id, seat: c.seat })).status, 200);
  await ali.call('call-end', { id: c.id, seat: c.seat, why: 'ended' });
  await until(() => s.events.some((e) => e.what === 'end'));
  await until(() => cloud.gone.includes('naam1')); // ijazat foran wapas
  assert.equal(o.events.length, 0);
  assert.equal(app.calls.count(), 0);
  for (const x of [a, s, s2, o, back]) x.ws.close();
});

test('sirf doston ko, aur mana karna kisi bhi device se', async () => {
  assert.equal((await sara.ring('omar')).error, 'no_chat');
  assert.equal((await ali.call('call-ring', { chat: 'ali:ali', id: b(16), seat: b(16), ...sealed('ali') })).error, 'no_chat');
  const word = sealed('omar');
  assert.equal((await ali.call('call-ring', { chat: 'ali:sara', id: word.cid, seat: b(16), ...word })).status, 400); // jise bulaya us ki chaabi nahi
  const a = await ali.listen();
  const c = await ali.ring('sara');
  assert.equal(c.there, false);
  assert.equal((await sara.call('call-now')).call.from, 'ali');
  assert.equal((await sara.call('me?brief=1')).call.id, c.id);
  assert.equal((await ali.call('call-now')).call, null);
  assert.equal((await ali.call('me')).relay, true);
  // Wohi request dobara (jawab raste mein kho gaya): nayi ghanti nahi
  assert.equal((await ali.ring('sara', c.id, c.seat)).status, 200);
  await sara.call('call-end', { id: c.id, seat: b(16), why: 'declined' });
  await until(() => a.events.some((e) => e.what === 'end'));
  assert.equal(a.events.find((e) => e.what === 'end').why, 'declined');
  assert.equal((await sara.call('call-answer', { id: c.id, seat: b(16) })).status, 404);
  // Dono ne aik sath dabaya: doosre ko pata chalta hai ke pehla use bula raha hai
  const d = await ali.ring('sara');
  assert.deepEqual((({ error, id }) => ({ error, id }))(await sara.ring('ali')), { error: 'calling_you', id: d.id });
  // Dosti khatam to call bhi
  await sara.call('unlink', { username: 'ali' });
  app.calls.tick();
  assert.equal(app.calls.count(), 0);
  a.ws.close();
});

// ---------- hisaab: apni ghari ke sath ----------
const rig = (options = {}) => {
  let t = Date.parse('2026-03-10T10:00:00Z');
  let friends = true;
  const said = [], woke = [], sums = [];
  let store = options.store ?? null;
  const relay = createRelay({ key: 'id', token: 'chaabi', ask, now: () => t, ...options }, { read: () => store, write: (v) => { store = v; } });
  const calls = createCalls({ relay, now: () => t, wait: 50, counted: (x) => sums.push(x), push: (u, m) => said.push([u, m]), there: () => true, wake: (u, why) => woke.push([u, why]), friends: () => friends, limit: () => {},
    fail: (status, code) => { throw Object.assign(new Error(code), { status }); }, seal: (body) => ({ cid: body.cid, box: body.box ?? 'x', key: 'k' }) });
  const ring = (me, to) => { const id = b(16), seat = b(16); calls.ring(me, [me, to].sort().join(':'), { id, cid: id, seat }); return { id, seat }; };
  const talk = async (me, to) => { const c = ring(me, to); const other = b(16); const { road } = await calls.answer(to, { id: c.id, seat: other }); return { ...c, other, road }; };
  return { relay, calls, said, woke, sums, ring, talk, pass: (ms) => { t += ms; }, part: () => { friends = false; }, store: () => store };
};

test('koi na uthaye to 45 second baad khud band, aur band phone ko teen dafa khabar', () => {
  const r = rig();
  r.ring('ali', 'sara');
  for (let i = 0; i < 9; i++) { r.pass(5000); r.calls.tick(); }
  assert.equal(r.woke.length, 3);
  assert.equal(r.calls.count(), 0);
  assert.deepEqual(r.said.at(-1), ['sara', { type: 'call', what: 'end', id: r.said[0][1].id, why: 'missed' }]);
  r.calls.stop();
});
test('portal ki ginti: har call aik dafa, kis tarah khatam hui aur kitni lambi, kabhi kis ki nahi', async () => {
  const r = rig();
  const last = () => r.sums.at(-1);
  const kept = (how, seconds, relayed) => ({ kind: 'two', how, seconds, relayed });
  const go = async (why, more = {}) => { const c = await r.talk('ali', 'sara'); r.pass(90_000); r.calls.end('ali', { ...c, why, ...more }); return c; };
  // Baat hui: relay ka pata app batati hai. Dobara "band karo" se dobara nahi ginte
  const c = await go('ended', { relayed: false });
  r.calls.end('sara', { id: c.id, seat: c.other, why: 'ended', relayed: true });
  assert.deepEqual(r.sums, [kept('answered', 90, false)]);
  await go('ended');
  assert.deepEqual(last(), kept('answered', 90, null)); // purani app: pata nahi
  // Aik dafa relay lagi to relay wali, aur ajeeb jawab ki parwah nahi
  const d = await r.talk('ali', 'sara');
  r.calls.beat('ali', { ...d, relayed: true });
  r.calls.beat('sara', { id: d.id, seat: d.other, relayed: false });
  r.calls.beat('ali', { ...d, relayed: 'ali' });
  r.pass(1000);
  r.calls.end('ali', { ...d, why: 'ended' });
  assert.deepEqual(last(), kept('answered', 1, true));
  // Uthayi magar juri nahi; jur kar tooti to baat hui thi
  await go('failed');
  assert.deepEqual(last(), kept('failed', 0, null));
  await go('failed', { relayed: false });
  assert.deepEqual(last(), kept('answered', 90, false));
  // Na uthayi, mana ki, bulane wale ne chhor di
  for (const [who, why, how] of [['sara', 'declined', 'declined'], ['ali', 'cancelled', 'missed']]) { const x = r.ring('ali', 'sara'); r.calls.end(who, { id: x.id, seat: x.seat, why }); assert.deepEqual(last(), kept(how, 0, null)); }
  // Aik taraf gum: jab aakhri dafa suna tab tak
  const e = await r.talk('ali', 'sara');
  r.pass(20_000);
  r.calls.beat('sara', { id: e.id, seat: e.other });
  for (let i = 0; i < 4; i++) { r.pass(20_000); r.calls.beat('ali', e); r.calls.tick(); }
  assert.deepEqual(last(), kept('answered', 20, null));
  // Server band ho raha hai: bajti hui ghanti "na uthayi" nahi
  const before = r.sums.length;
  r.ring('ali', 'sara');
  r.calls.stop();
  assert.equal(r.sums.length, before);
  assert.doesNotMatch(JSON.stringify(r.sums), /ali|sara/);
});
test('ginti database aur portal tak: sirf din aur number', async () => {
  const day = (d) => app.db.prepare('SELECT * FROM call_days ORDER BY day, kind').all().map((x) => ({ ...x })).filter((x) => !d || x.day === d);
  assert.equal((await ali.call('admin-open', { authKey: ali.authKey })).status, 200);
  const { today, callsNow, callDays } = await ali.call('admin');
  assert.deepEqual(callDays, []);
  assert.deepEqual(callsNow, day());
  const [two] = callsNow;
  assert.deepEqual(Object.keys(two).sort(), ['answered', 'day', 'declined', 'direct', 'failed', 'kind', 'missed', 'relayed', 'seconds']);
  assert.deepEqual([two.day, two.kind, two.answered, two.declined, two.missed], [today, 'two', 1, 1, 1]); // upar wale tests ki calls
  // 400 din baad khud mitti hai
  app.db.exec("INSERT INTO call_days (day, kind) VALUES ('2020-01-01', 'group')");
  app.sweep();
  assert.deepEqual([day('2020-01-01').length, day(today).length], [0, 1]);
  // Sirf team ke liye
  assert.equal((await sara.call('admin')).status, 403);
});
test('aik taraf ka app gayab: call hamesha atki nahi rehti', async () => {
  const r = rig();
  const c = await r.talk('ali', 'sara');
  for (let i = 0; i < 4; i++) { r.pass(20_000); r.calls.beat('ali', c); if (i < 2) r.calls.beat('sara', { id: c.id, seat: c.other }); r.calls.tick(); }
  assert.equal(r.calls.count(), 1);
  for (let i = 0; i < 2; i++) { r.pass(20_000); r.calls.beat('ali', c); r.calls.tick(); }
  assert.equal(r.calls.count(), 0);
  assert.equal(r.said.at(-1)[1].why, 'lost');
  r.calls.stop();
});
test('800 GB par nayi ijazat band, magar seedhi call chalti rehti hai', async () => {
  const day = '2026-03-10';
  const r = rig({ store: JSON.stringify({ days: { [day]: 800 * GB - VOICE * 60, '2026-01-01': 900 * GB }, real: null }) }); // 31 din se purana nahi gina
  const c = await r.talk('ali', 'sara');
  assert.equal(c.road.relay, true);
  r.pass(61_000);
  r.calls.tick();
  assert.ok(r.relay.state().used >= 800 * GB);
  r.calls.end('ali', { id: c.id, seat: c.seat, why: 'ended' });
  const n = cloud.n;
  const d = await r.talk('ali', 'sara');
  assert.deepEqual([d.road.relay, d.road.servers, cloud.n], [false, STUN, n]); // Cloudflare se poocha bhi nahi
  assert.equal(JSON.parse(r.store()).days['2026-01-01'], undefined);
  r.calls.stop();
});
test('Cloudflare ki asli ginti zyada ho to woh maani jati hai; na mile to apna andaza', async () => {
  const r = rig({ account: 'a', usage: 'u' });
  cloud.bytes = 799.9 * GB;
  await r.relay.look(false);
  assert.equal(r.relay.state().used, 799.9 * GB);
  assert.deepEqual(cloud.asked.at(-1).variables, { account: 'a', from: '2026-02-08', to: '2026-03-10' });
  assert.equal(r.relay.may('ali', 'sara'), true);
  r.relay.spent(0.2 * GB / VOICE, ['ali']); // agli ginti tak ka hisaab upar jurta hai
  assert.equal(r.relay.may('omar', 'sara'), false);
  cloud.down = true;
  r.pass(3_600_000 * 7);
  await r.relay.look(false);
  cloud.down = false;
  assert.equal(r.relay.may('omar', 'sara'), false);
  assert.match(r.relay.state().failed.why, /usage/);
  cloud.bytes = 0;
  r.calls.stop();
});
test('aik account din mein 8 ghante se zyada relay nahi le sakta, agle din phir', async () => {
  const r = rig();
  r.relay.spent(8 * 3600, ['ali']);
  assert.equal(r.relay.may('ali', 'sara'), false);
  assert.equal(r.relay.may('omar', 'sara'), true);
  r.pass(86_400_000);
  assert.equal(r.relay.may('ali', 'sara'), true);
  r.calls.stop();
});
test('Cloudflare jawab na de to call seedhi jurti hai; lambi call nayi ijazat leti hai', async () => {
  const r = rig();
  cloud.down = true;
  const c = await r.talk('ali', 'sara');
  cloud.down = false;
  assert.equal(c.road.relay, false);
  r.calls.end('ali', { id: c.id, seat: c.seat, why: 'ended' });
  const d = await r.talk('ali', 'sara');
  const first = cloud.n;
  await r.calls.road('ali', d);
  assert.equal(cloud.n, first);
  r.pass(46 * 60_000);
  assert.equal((await r.calls.road('ali', d)).road.relay, true);
  assert.equal(cloud.n, first + 1);
  r.calls.end('sara', { id: d.id, seat: d.other, why: 'ended' });
  await until(() => cloud.gone.includes(`naam${first}`) && cloud.gone.includes(`naam${first + 1}`));
  r.calls.stop();
});
test('app 40 minute baad maange to nayi ijazat milti hai: purani ghante par khatam ho kar call tor deti', async () => {
  const r = rig();
  const c = await r.talk('ali', 'sara');
  const n = cloud.n;
  r.pass(40 * 60_000);
  await r.calls.road('ali', c);
  await r.calls.road('sara', { id: c.id, seat: c.other }); // doosri app bhi: wohi nayi, teesri nahi
  assert.equal(cloud.n, n + 1);
  r.calls.stop();
});
test('Cloudflare ka aik jhatka: dobara poochte hain, magar us ka inkaar mante hain', async () => {
  const r = rig();
  cloud.fail = [503];
  assert.ok(await r.relay.open('ali'), 'doosri dafa mil gayi');
  Object.assign(cloud, { fail: [401, 401], tries: 0 });
  assert.equal(await r.relay.open('ali'), null);
  assert.equal(cloud.tries, 1);
  cloud.fail = [];
  assert.match(r.relay.state().failed.why, /401/);
  r.calls.stop();
});
test('shuru mein relay na mila to app baad mein maang kar le sakti hai', async () => {
  const r = rig();
  cloud.down = true;
  const c = await r.talk('ali', 'sara');
  await new Promise((go) => { setTimeout(go, 400); }); // doosri koshish bhi nakaam
  cloud.down = false;
  assert.equal(c.road.relay, false);
  const n = cloud.n;
  r.pass(3000);
  assert.equal((await r.calls.road('ali', c)).road.relay, false); // abhi abhi poocha tha
  r.pass(3000);
  assert.equal((await r.calls.road('ali', c)).road.relay, true);
  assert.equal(cloud.n, n + 1);
  r.calls.stop();
});
test('ghanti ke dauran rasta tayar: ijazat sirf un do ko, aur us waqt ka hisaab bhi', async () => {
  const r = rig();
  const c = r.ring('ali', 'sara');
  assert.equal((await r.calls.road('ali', c)).road.relay, true);
  assert.equal((await r.calls.road('sara', { id: c.id, seat: b(16) })).road.relay, true);
  await assert.rejects(async () => r.calls.road('ali', { id: c.id, seat: b(16) }), /call_over/); // bulane wale ki doosri tab
  await assert.rejects(async () => r.calls.road('omar', c), /call_over/);
  const was = r.relay.state().used;
  r.pass(10_000);
  r.calls.end('ali', { ...c, why: 'cancelled' });
  assert.equal(r.relay.state().used - was, 10 * VOICE);
  r.calls.stop();
});
test('jawab ke foran peeche bheja hua offer jawab se pehle nahi pohanchta', async () => {
  const r = rig();
  const c = r.ring('ali', 'sara'), seat = b(16);
  await Promise.all([r.calls.answer('sara', { id: c.id, seat }), r.calls.signal('sara', { id: c.id, seat, cid: b(16) })]);
  assert.deepEqual(r.said.filter(([u, m]) => u === 'ali' && m.n).map(([, m]) => [m.what, m.n]), [['answer', 1], ['signal', 2]]);
  r.calls.stop();
});
test('lambi call jis ka rasta baar baar toota: raste ki baat kabhi band nahi hoti, aur purani yaad nahi rehti', async () => {
  const r = rig();
  const c = await r.talk('ali', 'sara');
  for (let i = 0; i < 400; i++) {
    r.calls.signal('ali', { ...c, cid: b(16) });
    r.calls.beat('sara', { id: c.id, seat: c.other });
    if (i % 20 === 19) { r.pass(30_000); r.calls.tick(); }
  }
  const kept = r.calls.missed('sara');
  assert.ok(kept.length <= 80, `${kept.length}`);
  assert.equal(kept.at(-1).n, r.said.at(-1)[1].n);
  assert.throws(() => { for (let i = 0; i < 301; i++) r.calls.signal('ali', { ...c, cid: b(16) }); }, /too_many/); // aik dam bohat zyada ab bhi nahi
  r.calls.stop();
});
test('chaabi na ho to relay hai hi nahi, aur Cloudflare se kuch nahi poocha jata', async () => {
  const r = rig({ key: '' });
  const n = cloud.n;
  const c = await r.talk('ali', 'sara');
  assert.deepEqual([c.road.relay, cloud.n, r.relay.state().on], [false, n, false]);
  assert.equal(r.relay.look(true), null);
  r.calls.stop();
});
test('server band ho chuka, phir kisi connection ke band hone ki khabar aayi: kuch nahi girta', async () => {
  const late = createApp({ dbPath: ':memory:', filesPath: join(dir, 'late'), log: () => {} });
  await new Promise((r) => late.server.listen(0, '127.0.0.1', r));
  const [was, code] = [base, late.firstInvite];
  try {
    base = `http://127.0.0.1:${late.server.address().port}`;
    const c = new Client();
    await c.signup('late', code);
    await c.listen();
    const [ws] = late.sockets.get('late');
    const [heard] = ws.listeners('close').slice(-1);
    ws.off('close', heard); // bojh mein yeh khabar database ke baad pohanchti hai
    await late.close();
    assert.doesNotThrow(() => heard.call(ws, 1006));
    assert.equal(late.sockets.has('late'), false);
  } finally { base = was; }
});
