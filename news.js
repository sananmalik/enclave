// Team ki khabar: portal ki ghanti, aur team ke apne phone par ishara. Phone par sirf itna ke "kuch aaya hai": koi naam, pata ya text nahi.
// Yahan nayi baat likhi nahi jati, sirf yeh yaad rehta hai ke kaunsi baat kab aayi aur kis ne dekh li. Baat khatam (report band, bug le liya) to khabar bhi khatam.
import { createHash } from 'node:crypto';

export const NEWS = ['reports', 'bugs', 'crashes', 'security', 'server'];
const DAY = 86_400_000;
const FRESH = 10 * 60_000; // is se purani baat par ghanti nahi bajti: server abhi update hua ho to purani reports par sab ke phone na bajein
/** Aik qisam ka ishara itni der mein aik dafa. Beech mein aur aaye to muddat ke baad aik aur, sab ka mila kar. */
const GAP = { reports: 5 * 60_000, bugs: 5 * 60_000, crashes: 30 * 60_000, security: 15 * 60_000, server: 60 * 60_000 };
const MOST = 100;

/**
 * open(had): jo baatein is waqt baqi hain: { key, kind, at, by?, quiet?, ...tafseel }. had(key): yeh pehle se khuli hai?
 * may(me, item): yeh shakhs yeh baat dekh sakta hai. staff(): team. ring(username, kind): us ke devices ko ishara. together: kayi likhaiyan aik sath.
 */
export function createNews(q, { open, may, staff, ring, together, gap = GAP, now = Date.now }) {
  const rang = new Map(); // "naam qisam" -> aakhri ishara
  const late = new Map(); // "naam qisam" -> timer: muddat ke baad wala ishara
  const offOf = (username) => new Set(JSON.parse(q('SELECT news_off FROM users WHERE username = ?').get(username)?.news_off ?? '[]'));
  const seenBy = (username) => new Set(q('SELECT key FROM news_seen WHERE username = ?').all(username).map((r) => r.key));
  let last = []; // pichhli dafa jo khula tha
  let stopped = false;

  const call = (username, kind) => {
    const id = `${username} ${kind}`;
    if (late.has(id)) return;
    const wait = (rang.get(id) ?? -Infinity) + gap[kind] - now();
    if (wait <= 0) { rang.set(id, now()); ring(username, kind); return; }
    const timer = setTimeout(() => {
      late.delete(id);
      if (stopped) return;
      const since = rang.get(id);
      look();
      if (!groupsFor(username).some((g) => g.kind === kind && g.at > since)) return; // is dauran dekh li, ya khatam ho gayi
      rang.set(id, now());
      ring(username, kind);
    }, wait);
    timer.unref();
    late.set(id, timer);
  };

  /** Jo naya hai use likho aur batao, jo khatam ho gaya use mitao. */
  function look() {
    if (stopped) return;
    const known = new Set(q('SELECT key FROM staff_news').all().map((r) => r.key));
    const list = open((key) => known.has(key)).sort((a, b) => b.at - a.at);
    const here = new Set(list.map((i) => i.key));
    const ts = now();
    const isLoud = (i) => i.at > ts - FRESH && !i.quiet;
    const gone = [...known].filter((key) => !here.has(key));
    const added = list.filter((i) => !known.has(i.key));
    last = list;
    if (!gone.length && !added.length) return;
    together(() => {
      for (const key of gone) q('DELETE FROM staff_news WHERE key = ?').run(key);
      for (const i of added) {
        q('INSERT INTO staff_news (key, ts, came) VALUES (?, ?, ?)').run(i.key, i.at, isLoud(i) ? ts : 0);
        if (i.by) q('INSERT INTO news_seen (key, username) SELECT ?, username FROM users WHERE username = ? AND role IS NOT NULL').run(i.key, i.by); // apni likhi hui baat khud ko khabar nahi
      }
    });
    const fresh = added.filter(isLoud);
    if (fresh.length) for (const me of staff()) {
      const off = offOf(me.username);
      for (const kind of NEWS) if (!off.has(kind) && fresh.some((i) => i.kind === kind && i.by !== me.username && may(me, i))) call(me.username, kind);
    }
  }
  const mine = (me) => last.filter((i) => may(me, i));
  const roleOf = (username) => q('SELECT username, role FROM users WHERE username = ? AND role IS NOT NULL').get(username);

  /** Phone ke liye: har qisam mein kitni nayi, aur sab se nayi kab aayi (0: purani hai, us par khamoshi). Bas itna hi. */
  function groupsFor(username) {
    const me = roleOf(username);
    if (!me) return [];
    const [off, seen] = [offOf(username), seenBy(username)];
    const came = new Map(q('SELECT key, came FROM staff_news').all().map((r) => [r.key, r.came]));
    return NEWS.flatMap((kind) => {
      const some = off.has(kind) ? [] : mine(me).filter((i) => i.kind === kind && !seen.has(i.key));
      const at = Math.max(0, ...some.map((i) => came.get(i.key) ?? 0));
      return some.length ? [{ kind, n: some.length, at: at > now() - DAY ? at : 0 }] : [];
    });
  }

  return {
    look, groupsFor,
    /** Kaunsi qismein is ke liye hain. */
    kindsFor: (me) => NEWS.filter((kind) => kind === 'reports' || ['owner', 'admin'].includes(me.role)),
    offOf: (username) => [...offOf(username)],
    waiting: (username) => groupsFor(username).some((g) => g.at),
    /** Portal ki ghanti: poori baat, nayi pehle. */
    listFor(me) {
      const seen = seenBy(me.username);
      const since = new Map(q('SELECT key, ts FROM staff_news').all().map((r) => [r.key, r.ts])); // baat kab shuru hui: jari baat (hamla, bhari disk) ka waqt har lamhe naya nahi hota
      return mine(me).map((i) => ({ ...i, at: since.get(i.key) ?? i.at, seen: seen.has(i.key) })).sort((a, b) => b.at - a.at).slice(0, MOST);
    },
    choose(me, kind, on) {
      const off = offOf(me.username);
      if (on) off.delete(kind); else off.add(kind);
      q('UPDATE users SET news_off = ? WHERE username = ?').run(off.size ? JSON.stringify([...off]) : null, me.username);
    },
    /** Sirf woh jo is waqt khuli hain aur jo yeh shakhs dekh sakta hai. */
    markSeen(me, keys) {
      const wanted = new Set(keys);
      let n = 0;
      for (const { key } of mine(me)) if (wanted.has(key)) n += Number(q('INSERT OR IGNORE INTO news_seen (key, username) SELECT key, ?2 FROM staff_news WHERE key = ?1').run(key, me.username).changes);
      return n;
    },
    stop() { stopped = true; for (const t of late.values()) clearTimeout(t); },
  };
}
/** Server ki aik hi ghalti har ghante likhi jati hai: khabar aik. */
export const faultKey = (area, text) => `fault ${area} ${createHash('sha256').update(text).digest('base64url').slice(0, 12)}`;
