// Group ki call: aana jana, ghanti, har do logon ki apni baat, aur kaun andar nahi aa sakta.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createApp } from '../server.js';
import { createRooms, MOST } from '../rooms.js';
import { createRelay, STUN, VOICE } from '../relay.js';

const b = (n) => randomBytes(n).toString('base64url');
const sealed = (...users) => ({ cid: b(16), box: b(300), keys: Object.fromEntries(users.map((u) => [u, b(104)])) });
const until = async (fn) => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail('waqt par nahi hua'); };
const cloud = { n: 0, gone: [] };
const ask = async (url) => {
  const back = /credentials\/([^/]+)\/revoke$/.exec(url);
  if (back) { cloud.gone.push(back[1]); return new Response(null, { status: 204 }); }
  return Response.json({ iceServers: [{ urls: ['turn:turn.cloudflare.com:3478'], username: `naam${++cloud.n}`, credential: 'raaz' }] }, { status: 201 });
};

const dir = mkdtempSync(join(tmpdir(), 'enclave-rooms-'));
const G = `g:${b(16)}`;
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
    assert.equal((await this.call('signup', { invite, username, name: username, salt: b(16), authKey: b(32), publicKey: b(32), wrappedKey: b(72) })).status, 200);
  }
  listen() {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { cookie: this.cookie, origin: base } });
    const events = [];
    return new Promise((resolve, reject) => { ws.on('message', (d) => { const e = JSON.parse(d); if (e.type === 'hello') resolve({ ws, events, last: () => events.filter((x) => x.type === 'room').at(-1) }); else if (/^room/.test(e.type)) events.push(e); }); ws.on('error', reject); });
  }
  async enter(chat = G, seat = b(16), more = {}) { this.seat = seat; return this.call('room-join', { chat, seat, ...more }); }
  exit(chat = G) { return this.call('room-leave', { chat, seat: this.seat }); }
}
const ali = new Client(), sara = new Client(), omar = new Client(), laila = new Client();
const make = (id, ...users) => ali.call('group', { id, ...sealed('ali', ...users), admins: [] });
before(async () => {
  app = createApp({ dbPath: ':memory:', filesPath: join(dir, 'files'), log: () => {}, ackMs: 100, turn: { key: 'id', token: 'chaabi', ask }, pushFetch: async () => ({ status: 201 }) });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  await ali.signup('ali', app.firstInvite);
  for (const [c, n] of [[sara, 'sara'], [omar, 'omar'], [laila, 'laila']]) await c.signup(n, (await ali.call('invite', { x: 1 })).code);
  assert.equal((await make(G, 'sara', 'omar')).status, 200);
});
after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });

test('shuru, ghanti, shamil hona, do ki apni baat, aur aakhri jane wala', async () => {
  const [a, s, o, l] = await Promise.all([ali.listen(), sara.listen(), omar.listen(), laila.listen()]);
  const r = await ali.enter();
  assert.equal(r.status, 200);
  assert.equal(r.road.relay, true);
  assert.deepEqual(r.room.ring.map((x) => x.u).sort(), ['omar', 'sara']);
  await until(() => s.last() && o.last());
  assert.deepEqual([s.last().by, s.last().folk.map((f) => f.u)], ['ali', ['ali']]);
  assert.deepEqual((({ id, chat, from, group }) => ({ id, chat, from, group }))((await sara.call('call-now')).call), { id: r.room.id, chat: G, from: 'ali', group: true });
  assert.equal((await ali.call('call-now')).call, null);
  // Omar ne mana kar diya: us ki ghanti band, call baqi
  await omar.call('room-hush', { id: r.room.id });
  assert.equal((await omar.call('call-now')).call, null);
  const j = await sara.enter();
  assert.deepEqual(j.room.folk.map((f) => f.u), ['ali', 'sara']);
  assert.ok(j.room.folk[1].n > j.room.folk[0].n, 'baad mein aane wale ka number bara: offer wohi bhejta hai');
  assert.equal(j.room.ring.length, 0);
  await until(() => a.last().folk.length === 2);
  // Do ki baat sirf un do tak, aur sirf usi seat par
  const word = sealed('ali', 'omar');
  const say = (more = {}) => sara.call('room-signal', { chat: G, seat: sara.seat, to: 'ali', toSeat: ali.seat, ...word, ...more });
  assert.equal((await say()).status, 200);
  assert.equal((await say()).status, 200); // dobara bheja: aik hi dafa pohanche
  assert.equal((await say({ toSeat: b(16) })).error, 'gone');
  assert.equal((await say({ seat: b(16) })).error, 'call_over');
  assert.equal((await say({ to: 'omar' })).error, 'gone');
  assert.equal((await say({ to: 'sara' })).error, 'gone');
  assert.equal((await say(sealed('omar'))).status, 400); // jis ko bheja us ki chaabi nahi
  await until(() => a.events.some((e) => e.type === 'room-signal'));
  const got = a.events.filter((e) => e.type === 'room-signal');
  assert.deepEqual([got.length, got[0].from, got[0].seat, got[0].key], [1, 'sara', sara.seat, word.keys.ali]);
  assert.equal([...s.events, ...o.events].some((e) => e.type === 'room-signal'), false);
  // Ali ka internet toota aur wapas aaya: chalti call aur chhooti hui baat dobara
  const back = await ali.listen();
  back.ws.send('{"calls":true}');
  await until(() => back.events.length >= 2);
  assert.deepEqual([back.events[0].type, back.events[0].list.length, back.events[1].cid], ['rooms', 1, word.cid]);
  // Jo group mein nahi: na dekh sake, na aa sake
  assert.equal((await laila.enter()).error, 'no_chat');
  assert.equal((await laila.call('room-signal', { chat: G, seat: b(16), to: 'ali', toSeat: ali.seat, ...sealed('ali') })).error, 'call_over');
  assert.equal(l.events.length, 0);
  // Do logon wali call aur group ki call aik sath nahi
  const w = sealed('ali');
  assert.equal((await omar.call('call-ring', { chat: 'ali:omar', id: w.cid, seat: b(16), ...w })).error, 'busy');
  const x = sealed('omar');
  assert.equal((await ali.call('call-ring', { chat: 'ali:omar', id: x.cid, seat: b(16), ...x })).error, 'in_call');
  assert.equal((await sara.exit()).last, false);
  const end = await ali.exit();
  assert.deepEqual([end.last, end.most], [true, 2]);
  await until(() => o.last().folk.length === 0);
  assert.equal(app.rooms.count(), 0);
  await until(() => cloud.gone.length === cloud.n); // har ijazat wapas
  for (const y of [a, s, o, l, back]) y.ws.close();
});

test('doosra device usi ki jagah leta hai, aur nikala gaya shakhs call se bhi nikalta hai', async () => {
  const s = await sara.listen();
  const id = (await ali.enter()).room.id;
  const was = ali.seat;
  assert.equal((await ali.enter()).room.id, id); // akela tha phir bhi wohi call
  assert.equal((await ali.call('room-beat', { chat: G, seat: was })).error, 'call_over');
  assert.equal((await ali.call('room-beat', { chat: G, seat: ali.seat })).status, 200);
  await sara.enter();
  assert.equal((await make(G, 'omar')).status, 200);
  await until(() => s.last()?.folk.length === 0);
  assert.equal((await sara.call('room-beat', { chat: G, seat: sara.seat })).error, 'call_over');
  await ali.exit();
  s.ws.close();
  assert.equal((await make(G, 'sara', 'omar')).status, 200);
});

test('sirf admin wale group mein baqi log shuru nahi kar sakte, shamil ho sakte hain', async () => {
  await ali.call('group-settings', { chat: G, announce: true, slow: 0 });
  assert.equal((await sara.enter()).error, 'forbidden');
  await ali.enter();
  assert.equal((await sara.enter()).status, 200);
  await sara.exit(); await ali.exit();
  await ali.call('group-settings', { chat: G, announce: false, slow: 0 });
  assert.equal((await ali.enter('ali:sara')).error, 'no_chat'); // do logon ki chat mein nahi
});

test('server dobara chala: wapas aane wale usi call mein, ghanti ke baghair', async () => {
  const id = b(16);
  const r = await ali.enter(G, b(16), { id, again: true });
  assert.deepEqual([r.room.id, r.room.ring], [id, []]);
  assert.equal((await sara.enter(G, b(16), { id, again: true })).room.id, id);
  await sara.exit(); await ali.exit();
});

// ---------- hisaab: apni ghari ke sath ----------
const rig = (users) => {
  let t = Date.parse('2026-03-10T10:00:00Z');
  const said = [], woke = [], sums = [];
  const relay = createRelay({ key: 'id', token: 'chaabi', ask, now: () => t });
  const limits = new Map();
  const rooms = createRooms({ relay, now: () => t, wait: 50, counted: (x) => sums.push(x), push: (u, m) => said.push([u, m]), members: () => users, busy: (u) => u === 'masroof', wake: (u, chat, why) => woke.push([u, why]),
    limit: (key, most) => { limits.set(key, (limits.get(key) ?? 0) + 1); if (limits.get(key) > most) throw new Error('rate_limited'); },
    fail: (status, code) => { throw Object.assign(new Error(code), { status }); }, seal: (body) => ({ cid: body.cid, box: body.box ?? 'x', key: 'k' }) });
  const seats = {};
  const join = async (u) => { seats[u] = b(16); return rooms.join(u, 'g', { seat: seats[u] }, true); };
  return { relay, rooms, said, woke, sums, seats, join, pass: (ms) => { t += ms; } };
};

test('ghanti 45 second, band phone ko do dafa, aur chup chaap jane wala 75 second baad bahar', async () => {
  const r = rig(['ali', 'sara', 'masroof']);
  const { room } = await r.join('ali');
  assert.deepEqual(room.ring.map((x) => x.u), ['sara']); // jo call par hai use nahi
  for (let i = 0; i < 9; i++) { r.pass(5000); r.rooms.beat('ali', { chat: 'g', seat: r.seats.ali }); r.rooms.tick(); }
  assert.equal(r.woke.length, 2);
  assert.equal(r.rooms.now('sara'), null);
  await r.join('sara');
  for (let i = 0; i < 16; i++) { r.pass(5000); r.rooms.beat('ali', { chat: 'g', seat: r.seats.ali }); r.rooms.tick(); }
  assert.deepEqual(r.said.at(-1)[1].folk.map((f) => f.u), ['ali']);
  // Khaas dost ko dobara ghanti, magar tang karne ki hadd hai
  r.rooms.ring('ali', { chat: 'g', seat: r.seats.ali, to: 'sara' });
  assert.equal(r.rooms.now('sara').from, 'ali');
  assert.throws(() => r.rooms.ring('ali', { chat: 'g', seat: r.seats.ali, to: 'masroof' }), /busy/);
  assert.throws(() => r.rooms.ring('ali', { chat: 'g', seat: r.seats.ali, to: 'ajnabi' }), /no_user/);
  assert.throws(() => { for (let i = 0; i < 9; i++) { r.rooms.hush('sara', { id: room.id }); r.rooms.ring('ali', { chat: 'g', seat: r.seats.ali, to: 'sara' }); } }, /rate_limited/);
  r.rooms.stop();
});
test('portal ki ginti: poora group aik call, sirf us waqt ki jab do ya zyada the', async () => {
  const r = rig(['ali', 'sara', 'omar']);
  const out = (u, more = {}) => r.rooms.out(u, { chat: 'g', seat: r.seats[u], ...more });
  await r.join('ali');
  r.pass(30_000); // akela intezar: baat nahi
  await r.join('sara');
  r.pass(60_000);
  await r.join('omar');
  r.pass(60_000);
  r.rooms.beat('omar', { chat: 'g', seat: r.seats.omar, relayed: true });
  out('omar', { relayed: false });
  r.pass(10_000);
  out('sara');
  r.pass(50_000); // phir akela
  assert.equal(r.sums.length, 0); // abhi chal rahi hai
  out('ali', { relayed: false });
  assert.deepEqual(r.sums, [{ kind: 'group', how: 'answered', seconds: 130, relayed: true }]);
  // Koi na aaya
  await r.join('ali');
  out('ali');
  assert.deepEqual(r.sums.at(-1), { kind: 'group', how: 'missed', seconds: 0, relayed: null });
  // Doosre device par jana nayi call nahi
  await r.join('ali'); await r.join('sara'); r.pass(5000); await r.join('ali'); r.pass(5000);
  out('sara'); out('ali');
  assert.deepEqual([r.sums.length, r.sums.at(-1).seconds], [3, 10]);
  // Server dobara chala: wohi call dobara nahi ginte, sirf baqi waqt
  for (const u of ['ali', 'sara']) { r.seats[u] = b(16); await r.rooms.join(u, 'g', { seat: r.seats[u], id: 'A'.repeat(22), again: true }, true); }
  r.pass(7000);
  out('ali'); out('sara');
  assert.deepEqual(r.sums.at(-1), { kind: 'group', how: null, seconds: 7, relayed: null });
  assert.doesNotMatch(JSON.stringify(r.sums), /ali|sara|omar/);
  r.rooms.stop();
});
test('bare group mein sab ko aik sath ghanti nahi, aur aath se zyada andar nahi', async () => {
  const users = Array.from({ length: 12 }, (_, i) => `u${i}`);
  const r = rig(users);
  assert.equal((await r.join('u0')).room.ring.length, 0);
  assert.equal(r.woke.length, 0);
  for (let i = 1; i < MOST; i++) await r.join(users[i]);
  await assert.rejects(r.join('u9'), /room_full/);
  assert.throws(() => r.rooms.ring('u0', { chat: 'g', seat: r.seats.u0, to: 'u9' }), /room_full/);
  // Relay ka hisaab: aath log yaani 28 jore
  const was = r.relay.state().used;
  r.pass(61_000);
  for (const u of users.slice(0, MOST)) r.rooms.beat(u, { chat: 'g', seat: r.seats[u] });
  r.rooms.tick();
  assert.equal(r.relay.state().used - was, 61 * 28 * VOICE);
  assert.equal(r.rooms.out('u3', { chat: 'g', seat: r.seats.u3 }).last, false);
  assert.equal((await r.join('u9')).room.folk.length, MOST);
  r.rooms.stop();
});
test('relay na mile to sirf seedhe raste, aur khabar ki ginti peeche nahi jati', async () => {
  const r = rig(['ali', 'sara']);
  r.relay.spent(9 * 3600, ['ali']);
  const a = await r.join('ali');
  assert.deepEqual(a.road, { servers: STUN, relay: false });
  const s = await r.join('sara');
  assert.equal(s.road.relay, true);
  assert.ok(s.room.v > a.room.v && a.room.v >= Date.parse('2026-03-10T10:00:00Z'));
  r.rooms.stop();
});
