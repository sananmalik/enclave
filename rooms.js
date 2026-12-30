// Group ki awaz wali call: kaun andar hai, kis ko ghanti ja rahi hai, aur har do logon ke darmiyan raste ki baat pohanchana.
// Awaz yahan se nahi guzarti: har shakhs har doosre se seedha jurta hai, aur har jore ki baat unhi do ki chaabi se lock hoti hai.
// Sab kuch sirf yaad mein. Aik group mein aik waqt mein aik hi call, aur aik shakhs aik hi call mein.
import { randomBytes } from 'node:crypto';
import { createRoads } from './relay.js';

export const MOST = 8;    // har shakhs ka phone baqi sab ko awaz bhejta hai: is se zyada aam phone aur internet nahi uthate
const RING = 45_000;
const NUDGE = 20_000;     // phone band ho to notification dobara
const QUIET = 75_000;     // app har 20 second batati hai ke main hoon
const TICK = 5000;
const KEEP = 90_000;      // itni der purani raste ki baat: app khud nikal chuki hoti hai
const MAX_MAIL = 600;
const MAX_SIGNAL = 40_000;
const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{22}$/.test(v);

/** members: is group ke log. busy: do logon wali call mein hai. seal: lock shuda dabba jaancho. */
export function createRooms({ relay, push, members, busy, wake, seal, limit, fail, changed = () => {}, counted = () => {}, now = Date.now, wait = 2500 }) {
  const rooms = new Map(); // group -> room
  const at = new Map();    // username -> room
  const roads = createRoads({ relay, now, wait });
  let last = 0;
  let stopping = false;
  /** Barhti ginti jo server dobara chalne par bhi peeche nahi jati: app isi se purani khabar pehchanti hai. */
  const tick1 = () => (last = Math.max(last + 1, now()));

  const state = (r) => ({
    type: 'room', chat: r.chat, id: r.id, v: r.v, by: r.by, at: r.at, folk: [...r.folk].map(([u, p]) => ({ u, seat: p.seat, n: p.n })),
    ring: [...r.ring].map(([u, x]) => ({ u, left: Math.max(0, x.until - now()) })),
  });
  /** Group ke sab logon ko: kaun andar hai. Call mein na hon to unhein "Join" dikhta hai. */
  const tell = (r) => {
    r.v = tick1();
    const said = state(r);
    for (const u of members(r.chat)) push(u, said);
  };
  const seated = (me, { chat, seat }) => {
    const r = typeof chat === 'string' ? rooms.get(chat) : null;
    const p = r?.folk.get(me);
    return p && p.seat === seat ? { r, p } : fail(404, 'call_over');
  };
  /** Aik dafa bhi kisi jore ki awaz relay se gayi to relay wali call. */
  const heardWay = (r, { relayed }) => { if (typeof relayed === 'boolean') r.relayed = r.relayed || relayed; };
  /** Portal ke liye sirf ginti. back: server dobara chala tha, call wohi hai, is liye dobara nahi ginte: sirf us ka baqi waqt. */
  const sum = (r) => {
    const met = r.most > 1;
    if (!met && (r.back || stopping)) return;
    counted({ kind: 'group', how: r.back ? null : met ? 'answered' : 'missed', seconds: Math.round(r.talked / 1000), relayed: met && !r.back ? r.relayed : null });
  };
  /** Jitni der jitne jore the. Sab ko relay wala maante hain: ginti kabhi kam na nikle. */
  const count = (r) => {
    const t = now();
    const n = r.folk.size;
    if (n > 1) r.talked += t - r.counted;
    if (n > 1 && [...r.folk.values()].some((p) => p.roads.length)) relay.spent((t - r.counted) / 1000, [...r.folk.keys()], n * (n - 1) / 2);
    r.counted = t;
  };
  /** keep: foran koi aur aa raha hai, call khatam nahi hui. */
  const put = (r, who, keep = false) => {
    const p = r.folk.get(who);
    if (!p) return;
    count(r);
    r.folk.delete(who);
    if (at.get(who) === r) at.delete(who);
    roads.close(p);
    if (!r.folk.size && !keep) { rooms.delete(r.chat); r.ring.clear(); sum(r); }
    changed();
  };
  const callIn = (r, who) => {
    if (r.folk.has(who) || at.has(who) || busy(who)) return false;
    r.ring.set(who, { until: now() + RING, nudged: false });
    wake(who, r.chat, `call:${r.id}`);
    return true;
  };
  /** Kaun chup chaap chala gaya, kaun group mein nahi raha, aur kis ki ghanti khatam. */
  const check = (r) => {
    const t = now();
    const here = new Set(members(r.chat));
    let moved = false;
    for (const [u, p] of [...r.folk]) {
      if (!here.has(u) || t - p.heard > QUIET) {
        put(r, u);
        moved = true;
        if (!here.has(u)) push(u, { ...state(r), v: tick1(), folk: [], ring: [] }); // group se nikala gaya: us ke liye call khatam
        continue;
      }
      while (p.mail[0] && t - p.mail[0].at > KEEP) p.mail.shift();
    }
    for (const [u, x] of [...r.ring]) {
      if (!here.has(u) || t >= x.until) { r.ring.delete(u); moved = true; } else if (!x.nudged && t >= x.until - RING + NUDGE) { x.nudged = true; wake(u, r.chat, `call:${r.id}`); }
    }
    if (moved) tell(r);
    else if (t - r.counted > 60_000) count(r);
  };
  const tick = () => {
    for (const r of [...rooms.values()]) check(r);
    if (rooms.size) void relay.look(true);
  };
  const timer = setInterval(tick, TICK);
  timer.unref();

  return {
    tick, count: () => rooms.size, has: (me) => at.has(me),
    ringing: (id, who) => [...rooms.values()].some((r) => r.id === id && r.ring.has(who)),
    /** Mujhe abhi kis group se ghanti aa rahi hai: notification banane wale hisse ko. */
    now(me) { const r = [...rooms.values()].find((x) => x.ring.has(me)); return r ? { id: r.id, chat: r.chat, from: r.by, ts: r.at, group: true } : null; },
    /** App abhi juri: mere groups ki chalti calls, aur jo raste ki baat us se chhoot gayi. */
    missed(me) {
      const mine = [...rooms.values()].filter((r) => members(r.chat).includes(me));
      return [{ type: 'rooms', list: mine.map(state) }, ...(at.get(me)?.folk.get(me).mail.map((m) => m.said) ?? [])];
    },
    /** Group ke log badle. */
    check(chat) { const r = rooms.get(chat); if (r) check(r); },
    leave(me) { const r = at.get(me); if (r) { put(r, me); tell(r); } },

    /** may: naya call shuru kar sakta hai. again: wapas aana (internet ya server gaya tha), ghanti ke baghair. */
    async join(me, chat, { seat, id, again }, may) {
      if (!isId(seat) || (id !== undefined && !isId(id))) fail(400, 'bad_request');
      limit(`room|${me}`, 60, 10 * 60_000);
      if (busy(me) || (at.has(me) && at.get(me).chat !== chat)) fail(409, 'in_call');
      let r = rooms.get(chat);
      if (!r && !may) fail(403, 'forbidden');
      const was = r?.folk.get(me);
      if (r && !was && r.folk.size >= MOST) fail(409, 'room_full');
      const fresh = !r;
      if (!r) {
        r = { chat, id: again && id ? id : randomBytes(16).toString('base64url'), by: me, at: now(), v: 0, folk: new Map(), ring: new Map(), counted: now(), talked: 0, most: 0, since: 0, relayed: null, back: !!again };
        rooms.set(chat, r);
      }
      let p = was;
      if (was?.seat !== seat) { // doosre device se aaye: pehla khud hat jata hai
        if (was) put(r, me, true); else count(r);
        p = { seat, n: tick1(), heard: now(), mail: [], roads: [], over: false };
        r.folk.set(me, p);
        at.set(me, r);
        r.ring.delete(me);
        r.most = Math.max(r.most, r.folk.size);
        if (r.folk.size > 1) r.since ||= now();
        roads.open(p, me);
        if (fresh && !again) { const all = members(chat); if (all.length <= MOST) for (const u of all) if (u !== me) callIn(r, u); }
        tell(r);
        changed();
      } else p.heard = now();
      const road = await roads.of(p);
      if (r.folk.get(me) !== p) fail(404, 'call_over');
      return { room: state(r), road };
    },
    signal(me, body) {
      const { r, p } = seated(me, body);
      const { to, toSeat } = body;
      const them = typeof to === 'string' && to !== me ? r.folk.get(to) : null;
      if (!them || them.seat !== toSeat) fail(404, 'gone');
      const word = seal(body, to);
      if (word.box.length > MAX_SIGNAL) fail(413, 'too_big');
      p.heard = now();
      if (them.mail.some((m) => m.said.cid === word.cid)) return { ok: true };
      if (them.mail.length >= MAX_MAIL) fail(429, 'too_many');
      const said = { type: 'room-signal', chat: r.chat, id: r.id, from: me, seat: p.seat, toSeat, n: tick1(), ...word };
      them.mail.push({ at: now(), said });
      push(to, said);
      return { ok: true };
    },
    beat(me, body) { const { r, p } = seated(me, body); p.heard = now(); heardWay(r, body); return { ok: true }; },
    async road(me, body) {
      const { r, p } = seated(me, body);
      if (roads.old(p)) { count(r); roads.open(p, me); }
      return { road: await roads.of(p) };
    },
    /** Kisi khaas dost ko ghanti: bare group mein sab ko aik sath nahi jati. */
    ring(me, body) {
      const { r } = seated(me, body);
      const { to } = body;
      if (typeof to !== 'string' || to === me || !members(r.chat).includes(to)) fail(404, 'no_user');
      if (r.folk.has(to) || r.ring.has(to)) return { ok: true };
      if (r.folk.size >= MOST) fail(409, 'room_full');
      limit(`room-ring|${me}`, 40, 10 * 60_000);
      limit(`room-ring|${r.chat}|${to}`, 5, 10 * 60_000); // sab mil kar bhi aik shakhs ko tang na karein
      if (!callIn(r, to)) fail(409, 'busy');
      tell(r);
      return { ok: true };
    },
    /** Ghanti ka "Decline": mere sab devices par khamosh. Call baqi logon ki chalti rehti hai. */
    hush(me, { id }) {
      const r = [...rooms.values()].find((x) => x.id === id);
      if (r?.ring.delete(me)) tell(r);
      return { ok: true };
    },
    /** Aakhri jane wale ko batate hain ke woh aakhri tha: chat mein call ka nishan wohi likhta hai. */
    out(me, body) {
      const r = typeof body.chat === 'string' ? rooms.get(body.chat) : null;
      if (!r || r.folk.get(me)?.seat !== body.seat) return { last: false };
      heardWay(r, body);
      put(r, me);
      tell(r);
      return { last: !r.folk.size, most: r.most, seconds: r.since ? Math.round((now() - r.since) / 1000) : 0 };
    },
    stop() { stopping = true; clearInterval(timer); for (const r of [...rooms.values()]) for (const u of [...r.folk.keys()]) put(r, u); },
  };
}
