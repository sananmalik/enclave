// Server ka haal, har 5 second: kitna masroof, kitni memory, kitni requests aur kitni der mein jawab. Sirf ginti: kis ne kya poocha, yeh kahin nahi.
// Pichhla aik ghanta, sirf memory mein. Disk par kuch nahi likhta, is liye server dobara chale to ginti naye siray se.
import { cpus, freemem, totalmem } from 'node:os';

export const EVERY = 5000;
const KEEP = 3_600_000 / EVERY; // itne namoone: aik ghanta
const LONG = 300_000 / EVERY; // itne namoone lagataar bure hon (5 minute) to Server log mein bhi
const MINUTE = 60_000;
const round = (n, k) => Math.round(n * k) / k;

/** Poora computer (Docker mein bhi poora computer, sirf yeh container nahi) aur khud Enclave. */
export function readComputer() {
  const list = cpus();
  let idle = 0, all = 0;
  for (const { times } of list) { idle += times.idle; for (const t of Object.values(times)) all += t; }
  const { user, system } = process.cpuUsage();
  return { cores: Math.max(1, list.length), idle, all, own: (user + system) / 1000, rss: process.memoryUsage.rss(), total: totalmem(), free: freemem() };
}

/** sockets: abhi kitni khuli connections. warn(text): der tak bura haal. */
export function createMonitor({ sockets, warn, read = readComputer }) {
  const points = []; // [waqt, Enclave ka cpu, poore computer ka cpu, Enclave ki memory, computer ki memory, requests, ghaltiyan, aam jawab ms, sust jawab ms, connections]
  const minutes = []; // { at, routes: naam -> { n, sum, max } }
  let last = { at: Date.now(), ...read() };
  let n = 0, errors = 0, times = [];
  const warned = new Map(); // baat -> kab likhi
  const say = (what, text, now) => { if (now - (warned.get(what) ?? -Infinity) < 3_600_000) return; warned.set(what, now); warn(text); };

  const tick = () => {
    const now = { at: Date.now(), ...read() };
    const ran = now.at - last.at, all = now.all - last.all;
    times.sort((a, b) => a - b);
    const pick = (part) => (times.length ? round(times[Math.min(times.length - 1, Math.floor(times.length * part))], 10) : null);
    points.push([now.at,
      ran > 0 ? round(Math.min(1, Math.max(0, (now.own - last.own) / (ran * now.cores))), 1000) : null,
      all > 0 ? round(Math.min(1, Math.max(0, 1 - (now.idle - last.idle) / all)), 1000) : null,
      now.rss, now.total - now.free, n, errors, pick(0.5), pick(0.95), sockets()]);
    if (points.length > KEEP) points.shift();
    last = now; n = 0; errors = 0; times = [];
    while (minutes.length && minutes[0].at < now.at - 60 * MINUTE) minutes.shift();
    const recent = points.slice(-LONG);
    if (recent.length < LONG) return;
    if (recent.every((p) => p[2] > 0.9)) say('cpu', 'The computer was more than 90% busy for 5 minutes. Answers may be slow.', now.at);
    if (recent.every((p) => p[4] > now.total * 0.95)) say('memory', 'More than 95% of the memory of the computer was in use for 5 minutes. If it runs out, the server may stop.', now.at);
  };
  const timer = setInterval(tick, EVERY);
  timer.unref();

  return {
    tick,
    /** Aik request poori hui. ms null: file aati ya jati rahi, us ka waqt bande ke internet ka hai, server ka nahi. */
    note(route, ms) {
      n++;
      if (ms === null) return;
      if (times.length < 5000) times.push(ms);
      const at = Math.floor(Date.now() / MINUTE) * MINUTE;
      if (minutes.at(-1)?.at !== at) minutes.push({ at, routes: new Map() });
      const { routes } = minutes.at(-1);
      const r = routes.get(route) ?? { n: 0, sum: 0, max: 0 };
      routes.set(route, { n: r.n + 1, sum: r.sum + ms, max: Math.max(r.max, ms) });
    },
    /** Server ki apni ghalti (500). */
    failed() { errors++; },
    /** since ke baad ke namoone: khula safha sirf naye mangwata hai. */
    state(since) {
      const routes = new Map();
      for (const m of minutes) for (const [name, r] of m.routes) {
        const t = routes.get(name) ?? { name, n: 0, sum: 0, max: 0 };
        routes.set(name, { name, n: t.n + r.n, sum: t.sum + r.sum, max: Math.max(t.max, r.max) });
      }
      return {
        every: EVERY, cores: last.cores, total: last.total, points: points.filter((p) => p[0] > since),
        slow: [...routes.values()].map(({ name, n: times, sum, max }) => ({ name, n: times, usual: round(sum / times, 10), most: round(max, 10) })).sort((a, b) => b.usual - a.usual).slice(0, 8),
      };
    },
    stop: () => clearInterval(timer),
  };
}
