// Awaz ki call: ghanti, jawab, aur do logon ke darmiyan raste ki baat pohanchana. Awaz khud yahan se nahi guzarti.
// Raste ki baat (signal) message ki tarah lock hoti hai: server na parh sakta hai, na beech mein apna rasta daal sakta hai.
// Sab kuch sirf yaad mein: kis ne kis ko kab call ki, yeh kahin nahi likha jata. Bahar sirf aik ginti jati hai (counted), naam ke baghair.
import { createRoads } from './relay.js';

const RING = 45_000;      // itni der ghanti
const NUDGE = [15_000, 30_000]; // phone band ho to notification dobara
const QUIET = 75_000;     // dono mein se koi itni der khamosh: call khatam (app har 20 second batati hai)
const TICK = 5000;
const KEEP = 90_000;      // itni der purani raste ki baat: app us se pehle hi nikal chuki hoti hai
const MAX_MAIL = 300;     // aik taraf ke liye itne signal KEEP ke andar. Poori call par hadd hoti to kamzor internet wali lambi call dobara jur hi na pati
const MAX_SIGNAL = 40_000;
const ENDS = new Set(['ended', 'declined', 'cancelled', 'failed']);
const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{22}$/.test(v);

/** push: us shakhs ke khule apps ko. there: us ka koi app khula hai. friends: ab bhi baat kar sakte hain. seal: lock shuda dabba jaancho. away: kisi group ki call mein hai. */
export function createCalls({ relay, push, there, wake, friends, seal, limit, fail, away = () => false, changed = () => {}, counted = () => {}, now = Date.now, wait = 2500 }) {
  const calls = new Map(); // id -> call
  const at = new Map();    // username -> call: aik waqt mein aik
  let stopping = false;

  const other = (c, me) => (c.by === me ? c.to : c.by);
  const mineOf = (me, id) => { const c = isId(id) ? calls.get(id) : null; return c && (c.by === me || c.to === me) ? c : fail(404, 'call_over'); };
  /** Sirf woh tab jo call mein hai: baqi devices beech mein kuch na bhej sakein. */
  const seated = (me, { id, seat }) => { const c = mineOf(me, id); return c.on && c.seats[me] === seat ? c : fail(404, 'call_over'); };
  const ring = (c) => ({ type: 'call', what: 'ring', id: c.id, chat: c.chat, from: c.by, ...c.word, left: Math.max(0, c.at + RING - now()) });

  const roads = createRoads({ relay, now, wait }); // ijazat ghanti ke sath hi mangwa lete hain, taake jawab dete hi tayar ho
  /** Jitni der ijazat thi utni der gino. Ghanti ke dauran di ho to wahin se. */
  const count = (c) => {
    const from = c.counted || c.given || c.on;
    if (!from || !c.roads.length) return;
    const t = now();
    relay.spent((t - from) / 1000, c.on ? [c.by, c.to] : [c.by]); // sirf ghanti baji: jise bulaya us ke khate mein nahi
    c.counted = t;
  };
  /** App batati hai ke awaz relay se gayi ya seedhi. Aik dafa bhi relay lagi to relay wali call. */
  const heardWay = (c, { relayed }) => { if (typeof relayed === 'boolean') c.relayed = c.relayed || relayed; };
  /** Portal ke liye: aik call kaise khatam hui aur kitni lambi thi. Kis ki thi, yeh yahin reh jata hai. */
  const sum = (c, why) => {
    if (!c.on) { if (!stopping) counted({ kind: 'two', how: why === 'declined' ? 'declined' : 'missed', seconds: 0, relayed: null }); return; }
    if (why === 'failed' && c.relayed === null) return counted({ kind: 'two', how: 'failed', seconds: 0, relayed: null });
    const till = why === 'lost' ? Math.min(...Object.values(c.heard)) : now(); // aik gum ho gaya: baat usi waqt tak thi
    counted({ kind: 'two', how: 'answered', seconds: Math.round((till - c.on) / 1000), relayed: c.relayed });
  };
  const end = (c, why) => {
    if (c.over) return;
    count(c);
    sum(c, why);
    calls.delete(c.id);
    for (const u of [c.by, c.to]) if (at.get(u) === c) at.delete(u);
    roads.close(c);
    for (const u of [c.by, c.to]) push(u, { type: 'call', what: 'end', id: c.id, why });
    changed();
  };
  const tick = () => {
    for (const c of [...calls.values()]) {
      const t = now();
      for (const mail of Object.values(c.mail)) while (mail[0] && t - mail[0].at > KEEP) mail.shift();
      if (!friends(c.by, c.to)) end(c, 'ended');
      else if (!c.on && t - c.at >= RING) end(c, 'missed');
      else if (!c.on && t - c.at >= NUDGE[c.nudged]) { c.nudged++; wake(c.to, `call:${c.id}`); }
      else if (c.on && [c.by, c.to].some((u) => t - c.heard[u] > QUIET)) end(c, 'lost');
      else if (c.on && t - (c.counted ?? c.on) > 60_000) count(c);
    }
    void relay.look(calls.size > 0);
  };
  const timer = setInterval(tick, TICK);
  timer.unref();

  return {
    tick, count: () => calls.size, has: (me) => at.has(me),
    ringing: (id) => { const c = calls.get(id); return !!c && !c.on; },
    /** Mujhe abhi kaun bula raha hai: notification banane wale hisse ko. */
    now(me) { const c = at.get(me); return c && c.to === me && !c.on ? { id: c.id, chat: c.chat, from: c.by, ts: c.at } : null; },
    /** App abhi juri: jo us se chhoot gaya. Signal ki ginti (n) se app double nahi manti. */
    missed(me) {
      const c = at.get(me);
      if (!c) return [];
      if (!c.on) return c.to === me ? [ring(c)] : [];
      return c.mail[me].map((m) => m.said);
    },
    leave: (me) => { const c = at.get(me); if (c) end(c, 'ended'); },

    ring(me, chat, body) {
      const { id, seat } = body;
      const to = chat.split(':').find((u) => u !== me);
      if (!isId(seat) || !isId(id) || !to) fail(400, 'bad_request');
      const word = seal(body, to);
      if (word.cid !== id) fail(400, 'bad_request');
      const same = calls.get(id);
      if (same) return same.by === me && same.seats[me] === seat ? { there: there(to) } : fail(400, 'bad_request'); // jawab raste mein kho gaya tha, dobara bheja
      limit(`call|${me}`, 40, 10 * 60_000);
      limit(`call|${me}|${to}`, 15, 10 * 60_000);
      const mine = at.get(me);
      const theirs = at.get(to);
      if (mine && mine === theirs && mine.by === to && !mine.on) fail(409, 'calling_you', { id: mine.id }); // dono ne aik sath dabaya
      if (mine || away(me)) fail(409, 'in_call');
      if (theirs || away(to)) fail(409, 'busy');
      const c = { id, chat, by: me, to, at: now(), word, on: 0, seats: { [me]: seat }, heard: {}, mail: { [me]: [], [to]: [] }, n: 0, roads: [], over: false, nudged: 0, relayed: null, given: 0, saying: null };
      calls.set(id, c);
      at.set(me, c);
      at.set(to, c);
      roads.open(c, me, to);
      push(to, ring(c));
      wake(to, `call:${id}`);
      changed();
      return { there: there(to) };
    },
    async answer(me, { id, seat }) {
      const c = mineOf(me, id);
      if (!isId(seat)) fail(400, 'bad_request');
      if (c.to !== me || (c.on && c.seats[me] !== seat)) fail(409, 'call_over');
      if (!c.on) {
        c.on = now();
        c.seats[me] = seat;
        c.heard = { [c.by]: c.on, [me]: c.on };
        push(me, { type: 'call', what: 'taken', id, seat });
        c.saying = roads.of(c).then((road) => {
          c.saying = null;
          if (c.over) return;
          const said = { type: 'call', what: 'answer', id, n: ++c.n, road };
          c.mail[c.by].push({ at: now(), said });
          push(c.by, said);
        });
        changed();
      }
      await c.saying;
      if (c.over) fail(404, 'call_over');
      return { road: await roads.of(c) };
    },
    signal(me, body) {
      const c = seated(me, body);
      if (c.saying) return c.saying.then(() => this.signal(me, body)); // app jawab ke sath hi offer bhej deti hai: bulane wale ko pehle jawab mile
      const to = other(c, me);
      const word = seal(body, to);
      if (word.box.length > MAX_SIGNAL) fail(413, 'too_big');
      if (c.mail[to].length >= MAX_MAIL) fail(429, 'too_many');
      if (c.mail[to].some((m) => m.said.cid === word.cid)) return { ok: true };
      c.heard[me] = now();
      const said = { type: 'call', what: 'signal', id: c.id, n: ++c.n, ...word };
      c.mail[to].push({ at: now(), said });
      push(to, said);
      return { ok: true };
    },
    beat(me, body) { const c = seated(me, body); c.heard[me] = now(); heardWay(c, body); return { ok: true }; },
    /** Rasta dobara banana ho, ya ijazat purani ho gayi ho. Ghanti ke dauran bhi: dono apps apna rasta tayar rakhti hain, taake uthate hi jur jayein. */
    async road(me, body) {
      const c = mineOf(me, body.id);
      if (!c.on && (me === c.to || c.seats[me] === body.seat)) {
        const road = await roads.of(c);
        if (c.over) fail(404, 'call_over');
        if (road.relay) c.given ||= now();
        return { road };
      }
      seated(me, body);
      if (roads.old(c)) { count(c); roads.open(c, c.by, c.to); }
      return { road: await roads.of(c) };
    },
    /** Ghanti ke dauran bulaya gaya shakhs kisi bhi device se mana kar sakta hai; warna sirf woh tab jo call mein hai. */
    end(me, body) {
      const { id, seat, why } = body;
      const c = isId(id) ? calls.get(id) : null;
      if (!c || (c.by !== me && c.to !== me)) return { ok: true };
      const mayEnd = c.seats[me] === seat || (!c.on && c.to === me);
      if (mayEnd) { if (c.on) heardWay(c, body); end(c, ENDS.has(why) ? why : 'ended'); }
      return { ok: true };
    },
    stop() { stopping = true; clearInterval(timer); for (const c of [...calls.values()]) end(c, 'ended'); },
  };
}
