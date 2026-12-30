// Admin ke portal ka data: accounts aur activity safha safha, graphs ki ginti, aur jawab mein sirf woh tukre jo badle hon.
// Yahan sirf ginti aur woh baatein hain jo server chalane walon ko chahiyen. Kis ke kaun dost hain, kis group mein hai: yeh kabhi nahi.
import { createHash } from 'node:crypto';

const DAY = 86_400_000;
const PAGE = 50;
const MOST_ROWS = 2000; // aik jawab mein: bara safha sirf file banane ke liye
const FRESH = 30_000; // bhaari ginti itni der yaad rehti hai

/** Portal ki activity ki qismein: safhe ke upar wale khane. */
export const ACTIVITY = {
  accounts: ['suspend', 'allow', 'log-out', 'remove', 'note', 'note-gone', 'show-email'], reports: ['dismiss', 'report-again'], roles: ['role', 'hand-over'],
  security: ['block-ip', 'unblock-ip', 'seen'], bugs: ['bug-fixed', 'bug-closed', 'bug-again', 'bug-reply', 'bug-join', 'bug-apart', 'crash-fixed', 'crash-again', 'crash-delete'], server: ['cancel-invite', 'cancel-invites', 'join-mode', 'announce', 'announce-end', 'backup', 'settings'], exports: ['export'],
};
const tagOf = (v) => createHash('sha256').update(JSON.stringify(v)).digest('base64url').slice(0, 12);
/** Safhe ke paas jo tukra pehle se hai (?have=tag.tag) woh dobara nahi jata. */
export function changed(parts, have) {
  const had = new Set(String(have ?? '').slice(0, 500).split('.'));
  const tags = [], out = {};
  for (const part of parts) {
    const tag = tagOf(part);
    tags.push(tag);
    if (!had.has(tag)) Object.assign(out, part);
  }
  return { ...out, tags: tags.join('.') };
}
/** Safha, us ka size aur dhoond ka lafz: address mein kuch bhi likha ho, hadd ke andar. */
export function pageOf(url) {
  const whole = (key) => Math.trunc(Number(url.searchParams.get(key))) || 0;
  const size = Math.min(MOST_ROWS, Math.max(1, whole('size') || PAGE));
  return { size, from: Math.min(100_000, Math.max(0, whole('page'))) * size, word: (url.searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 100) };
}

// act: 0 is hafte, 1 is mahine, 2 purana, 3 maloom nahi, 4 us ne khud chhupaya. Asal waqt yahan se bahar nahi jata, tarteeb mein bhi nahi.
// ?1: abhi online (JSON), ?2: abhi ka waqt
const PEOPLE = `SELECT u.username, u.name, u.role, u.joined, u.email, u.suspended, u.suspended_until AS until, u.suspended_why AS why, COALESCE(f.n, 0) AS bytes,
  CASE WHEN u.hide_presence THEN 4 WHEN u.username IN (SELECT value FROM json_each(?1)) THEN 0 WHEN COALESCE(u.last_seen, u.joined) IS NULL THEN 3
    WHEN COALESCE(u.last_seen, u.joined) > ?2 - 604800000 THEN 0 WHEN COALESCE(u.last_seen, u.joined) > ?2 - 2592000000 THEN 1 ELSE 2 END AS act
  FROM users u LEFT JOIN (SELECT owner, SUM(size) AS n FROM files GROUP BY owner) f ON f.owner = u.username`;
const ACT = ['week', 'month', 'old', null, 'hidden'];

export function createPortal(q) {
  const kept = new Map(); // bhaari ginti: key -> { at, value }
  const remember = (key, work) => {
    const old = kept.get(key);
    const now = performance.now();
    if (old && now - old.at < FRESH) return old.value;
    const value = work();
    kept.set(key, { at: now, value });
    return value;
  };
  const row = ({ act, email, suspended, ...u }) => ({ ...u, suspended: !!suspended, activity: ACT[act], email });
  const portal = {
    /** Naam: { username: 'Naam' }. Mit chuke account ka null. */
    names(list) {
      const all = [...new Set(list.filter((u) => typeof u === 'string'))];
      return Object.fromEntries(q('SELECT value AS u, name FROM json_each(?) LEFT JOIN users ON username = value').all(JSON.stringify(all)).map((r) => [r.u, r.name]));
    },
    /** Khanon mein kitne log. files: sab ki files ki jagah. */
    counts: (online, now = Date.now()) => ({ ...q(`SELECT COUNT(*) AS "all", COALESCE(SUM(role IS NOT NULL), 0) AS staff, COALESCE(SUM(joined > ?2 - 2592000000), 0) AS fresh, COALESCE(SUM(act = 2), 0) AS quiet,
      COALESCE(SUM(suspended IS NOT NULL), 0) AS suspended, COALESCE(SUM(bytes), 0) AS files FROM (${PEOPLE})`).get(online, now) }),
    team: (online, now = Date.now()) => q(`SELECT * FROM (${PEOPLE}) WHERE role IS NOT NULL ORDER BY lower(name), username`).all(online, now).map(row),
    newest: (online, now = Date.now()) => q(`SELECT * FROM (${PEOPLE}) WHERE joined IS NOT NULL ORDER BY joined DESC, username LIMIT 5`).all(online, now).map(row),
    heaviest: (online, now = Date.now()) => q(`SELECT * FROM (${PEOPLE}) WHERE bytes > 0 ORDER BY bytes DESC, username LIMIT 5`).all(online, now).map(row),
    one: (online, username, now = Date.now()) => { const u = q(`SELECT * FROM (${PEOPLE}) WHERE username = ?3`).get(online, now, username); return u ? row(u) : null; },
    /** ?q dhoond (theek wohi username sab se upar), ?show khana, ?sort aur ?down tarteeb. */
    accounts(online, url, now = Date.now()) {
      const { size, from, word } = pageOf(url);
      const show = url.searchParams.get('show') ?? '';
      const w = word.replace(/^@/, '');
      const total = q(`SELECT COUNT(*) n FROM (${PEOPLE}) WHERE (?3 = '' OR instr(username, ?3) OR instr(lower(name), ?3))
        AND CASE ?4 WHEN 'staff' THEN role IS NOT NULL WHEN 'fresh' THEN joined > ?2 - 2592000000 WHEN 'quiet' THEN act = 2 WHEN 'suspended' THEN suspended IS NOT NULL WHEN 'free' THEN role IS NULL AND suspended IS NULL ELSE 1 END`).get(online, now, w, show).n;
      const rows = q(`SELECT * FROM (SELECT *, CASE ?5 WHEN 'role' THEN CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END WHEN 'joined' THEN COALESCE(joined, 0)
        WHEN 'activity' THEN act WHEN 'bytes' THEN bytes WHEN 'status' THEN suspended IS NULL ELSE lower(name) END AS k FROM (${PEOPLE}))
        WHERE (?3 = '' OR instr(username, ?3) OR instr(lower(name), ?3))
        AND CASE ?4 WHEN 'staff' THEN role IS NOT NULL WHEN 'fresh' THEN joined > ?2 - 2592000000 WHEN 'quiet' THEN act = 2 WHEN 'suspended' THEN suspended IS NOT NULL WHEN 'free' THEN role IS NULL AND suspended IS NULL ELSE 1 END
        ORDER BY username = ?3 DESC, CASE WHEN ?6 = 0 THEN k END, CASE WHEN ?6 = 1 THEN k END DESC, username LIMIT ?7 OFFSET ?8`)
        .all(online, now, w, show, url.searchParams.get('sort') ?? 'name', Number(url.searchParams.get('down') === '1'), size, from).map(({ k, ...u }) => row(u));
      return { rows, total, size };
    },
    /** Band ki hui reports, abhi band hui pehle. rank: sirf is se neeche wale role walon ke baare mein (owner ke liye Infinity). */
    doneReports(url, rank) {
      const { size, from, word } = pageOf(url);
      const below = Number.isFinite(rank) ? rank : 99;
      const total = q(`SELECT COUNT(*) n FROM reports r JOIN users u USING (username) WHERE r.done IS NOT NULL AND CASE u.role WHEN 'owner' THEN 3 WHEN 'admin' THEN 2 WHEN 'moderator' THEN 1 ELSE 0 END < ?1
        AND (?2 = '' OR instr(lower(u.username || ' ' || u.name || ' ' || r.reporter || ' ' || r.reason || ' ' || COALESCE(r.why, '') || ' ' || r.done_by), ?2))`).get(below, word).n;
      const rows = q(`SELECT r.* FROM reports r JOIN users u USING (username) WHERE r.done IS NOT NULL AND CASE u.role WHEN 'owner' THEN 3 WHEN 'admin' THEN 2 WHEN 'moderator' THEN 1 ELSE 0 END < ?1
        AND (?2 = '' OR instr(lower(u.username || ' ' || u.name || ' ' || r.reporter || ' ' || r.reason || ' ' || COALESCE(r.why, '') || ' ' || r.done_by), ?2)) ORDER BY r.done DESC, r.id DESC LIMIT ?3 OFFSET ?4`).all(below, word, size, from);
      return { rows, total, size };
    },
    /** Portal mein kis ne kya kiya. people: jin jin ka kaam log mein hai. */
    activity(url) {
      const { size, from, word } = pageOf(url);
      const kind = url.searchParams.get('kind');
      const kinds = Object.hasOwn(ACTIVITY, kind) ? JSON.stringify(ACTIVITY[kind]) : null;
      const [who, target] = [url.searchParams.get('who') || null, url.searchParams.get('target') || null];
      const total = q(`SELECT COUNT(*) n FROM admin_log WHERE (?1 IS NULL OR what IN (SELECT value FROM json_each(?1))) AND (?2 IS NULL OR who = ?2) AND (?3 IS NULL OR target = ?3)
        AND (?4 = '' OR instr(lower(who || ' ' || COALESCE(target, '') || ' ' || COALESCE(more, '')), ?4))`).get(kinds, who, target, word).n;
      const rows = q(`SELECT * FROM admin_log WHERE (?1 IS NULL OR what IN (SELECT value FROM json_each(?1))) AND (?2 IS NULL OR who = ?2) AND (?3 IS NULL OR target = ?3)
        AND (?4 = '' OR instr(lower(who || ' ' || COALESCE(target, '') || ' ' || COALESCE(more, '')), ?4)) ORDER BY id DESC LIMIT ?5 OFFSET ?6`).all(kinds, who, target, word, size, from);
      return { rows, total, size, people: q('SELECT DISTINCT who FROM admin_log ORDER BY who').all().map((r) => r.who) };
    },

    // ---------- graphs ----------
    /** Har din kitne naye accounts, server ki ghari ke din se. */
    joins: (since) => q("SELECT strftime('%Y-%m-%d', joined / 1000, 'unixepoch', 'localtime') AS day, COUNT(*) AS n FROM users WHERE joined > ? GROUP BY day ORDER BY day").all(since),
    /** Wohi har ghante ka: 2026-12-30T21. */
    joinHours: (since) => q("SELECT strftime('%Y-%m-%dT%H', joined / 1000, 'unixepoch', 'localtime') AS day, COUNT(*) AS n FROM users WHERE joined > ? GROUP BY day ORDER BY day").all(since),
    /** Hafte ke kis din, kis ghante mein kitne messages. Sirf kul ginti: kis ne ya kis chat mein, yeh nahi. days: itne pichhle din (poore hafte). */
    hours: (days) => remember('hours', () => ({
      days, slots: q("SELECT CAST(strftime('%w', ts / 1000, 'unixepoch', 'localtime') AS INTEGER) AS day, CAST(strftime('%H', ts / 1000, 'unixepoch', 'localtime') AS INTEGER) AS hour, COUNT(*) AS n FROM msgs WHERE ts > ? GROUP BY day, hour").all(Date.now() - days * DAY),
    })),
    /** 30 din ke logins: har din sahi aur ghalat, browser aur mulk. */
    logins: () => remember('logins', () => ({
      days: q("SELECT strftime('%Y-%m-%d', ts / 1000, 'unixepoch', 'localtime') AS day, SUM(what IN ('login', 'signup', 'reset')) AS good, SUM(what IN ('wrong', 'wrong-code', 'wrong-again')) AS bad FROM security_log GROUP BY day ORDER BY day").all(),
      devices: q("SELECT device, COUNT(*) AS n FROM security_log WHERE what IN ('login', 'signup', 'reset') GROUP BY device ORDER BY n DESC LIMIT 300").all(),
      places: q("SELECT place, COUNT(*) AS n FROM security_log WHERE what IN ('login', 'signup', 'reset') GROUP BY place ORDER BY n DESC LIMIT 60").all(),
    })),
    /** Aik account ke safhe ke liye: 30 din mein kab, kis browser se aur kahan se. */
    loginsOf: (username) => ({
      days: q("SELECT strftime('%Y-%m-%d', ts / 1000, 'unixepoch', 'localtime') AS day, SUM(what IN ('login', 'signup', 'reset')) AS good, SUM(what IN ('wrong', 'wrong-code', 'wrong-again')) AS bad FROM security_log WHERE username = ? GROUP BY day ORDER BY day").all(username),
      devices: q("SELECT device, COUNT(*) AS n, MAX(ts) AS last FROM security_log WHERE username = ? AND what IN ('login', 'signup', 'reset', 'portal') GROUP BY device ORDER BY last DESC LIMIT 100").all(username),
      addresses: q("SELECT ip, MAX(place) AS place, COUNT(*) AS n, MAX(ts) AS last FROM security_log WHERE username = ? AND what IN ('login', 'signup', 'reset', 'portal') GROUP BY ip ORDER BY last DESC LIMIT 8").all(username),
    }),
    filesOf: (username) => q('SELECT COUNT(*) AS n, COALESCE(MAX(size), 0) AS biggest FROM files WHERE owner = ?').get(username),
  };
  return portal;
}
