// Admin ke portal ki teen kitabein: kaun login hua (security), server ka haal, aur emails. Sath mein roke hue pate aur khatre ki ghanti.
// Kisi message, contact ya group ka yahan zikr nahi aata. Sab kuch 30 din baad khud mit jata hai.
import { isIP } from 'node:net';
import { pageOf } from './portal.js';

const DAY = 86_400_000;
export const KEEP_DAYS = 30;
const MANY = 15; // din bhar mein aik jagah se (ya aik account par) itne ghalat password: khatra
const MOST_WRONG = 20_000; // ghalat koshishon ki qatarein: koi jaan boojh kar disk na bhar de. Asli login is ginti mein nahi aate
const MOST_LINES = 5000;
export const MOST_BLOCKS = 1000;

/** Aik ghar ko IPv6 mein arbon pate milte hain, pehla aadha (/64) sab ka aik hota hai: isi ko aik jagah ginte hain. */
export function netOf(ip) {
  const s = String(ip ?? '').split('%')[0];
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(s)?.[1];
  if (v4 || !s.includes(':')) return v4 ?? s.slice(0, 64);
  const [head, tail] = s.toLowerCase().split('::');
  const [a, b] = [head, tail ?? ''].map((p) => (p ? p.split(':') : []));
  const all = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '').slice(0, 4)).join(':');
}
/** Portal mein likha ya dabaya hua pata. "2001:db8:1:2::/64" bhi. Ghalat ho, ya khud is computer ka ho, to null. */
export function readNet(text) {
  if (typeof text !== 'string') return null;
  const s = text.trim().replace(/::\/64$/, '::');
  if (!isIP(s)) return null;
  const net = netOf(s);
  return /^(127\.|0\.|0:0:0:0$)/.test(net) ? null : net;
}
/** Server ki apni ghalti, do lafzon mein: kya hua aur code mein kahan. */
export function faultText(e) {
  if (!(e instanceof Error)) return String(e).slice(0, 300);
  const at = /([\w.-]+\.js:\d+):\d+\)?$/m.exec(String(e.stack).split('\n').slice(1).join('\n'))?.[1];
  return `${e.name}: ${e.message}`.replace(/\s+/g, ' ').slice(0, 300) + (at ? ` (${at})` : '');
}

/** wrote: kuch naya likha gaya, khule hue portal ko batao. */
export function createLogs(q, wrote = () => {}) {
  /** Kitab mein na likha ja sake (disk bhar gayi, server band ho raha hai) to asal kaam nahi rukta. */
  const quietly = (work) => { try { work(); wrote(); } catch { /* log ke baghair bhi login chalna chahiye */ } };
  const paged = (url) => ({ ...pageOf(url), kind: url.searchParams.get('kind') });
  const KINDS = {
    logins: ['login', 'signup', 'suspended'], wrong: ['wrong', 'wrong-code', 'wrong-again', 'held'],
    changes: ['password', 'reset', 'email'], blocked: ['refused'], portal: ['portal'],
  };
  const one = (list, v) => (list.includes(v) ? v : null);

  const logs = {
    /** what: login, wrong, held... username sirf jab aisa account ho: log kabhi ghalti se password wahin likh dete hain. */
    security(what, { username = null, ip, place = null, device = null, known = null }) {
      quietly(() => q('INSERT INTO security_log (ts, what, username, ip, place, device, known) VALUES (?, ?, ?, ?, ?, ?, ?)').run(Date.now(), what, username, ip, place, device, known === null ? null : Number(known)));
    },
    /** Wohi baat thori der mein phir ho to nayi line nahi, purani ki ginti. */
    server(level, area, text, within = 3_600_000) {
      quietly(() => {
        const now = Date.now();
        const { changes } = q('UPDATE server_log SET n = n + 1, last = ?1 WHERE id = (SELECT id FROM server_log WHERE text = ?2 AND area = ?3 AND level = ?4 AND ts > ?5 ORDER BY id DESC LIMIT 1)').run(now, text, area, level, now - within);
        if (!changes) q('INSERT INTO server_log (ts, last, n, level, area, text) VALUES (?1, ?1, 1, ?2, ?3, ?4)').run(now, level, area, text);
      });
    },
    mail(kind, username, address, why) {
      quietly(() => q('INSERT INTO mail_log (ts, kind, username, address, why) VALUES (?, ?, ?, ?, ?)').run(Date.now(), kind, username, address, why));
    },
    forget: (username) => { q('DELETE FROM security_log WHERE username = ?').run(username); q('DELETE FROM mail_log WHERE username = ?').run(username); },

    securityPage(url) {
      const { size, from, word, kind } = paged(url);
      const kinds = Object.hasOwn(KINDS, kind) ? JSON.stringify(KINDS[kind]) : null;
      const [ip, who] = [url.searchParams.get('ip') || null, url.searchParams.get('who') || null];
      const total = q(`SELECT COUNT(*) n FROM security_log WHERE (?1 IS NULL OR what IN (SELECT value FROM json_each(?1))) AND (?2 IS NULL OR ip = ?2) AND (?3 IS NULL OR username = ?3)
                       AND (?4 = '' OR instr(lower(COALESCE(username, '') || ' ' || ip || ' ' || COALESCE(device, '')), ?4))`).get(kinds, ip, who, word).n;
      const rows = q(`SELECT * FROM security_log WHERE (?1 IS NULL OR what IN (SELECT value FROM json_each(?1))) AND (?2 IS NULL OR ip = ?2) AND (?3 IS NULL OR username = ?3)
                      AND (?4 = '' OR instr(lower(COALESCE(username, '') || ' ' || ip || ' ' || COALESCE(device, '')), ?4)) ORDER BY id DESC LIMIT ?5 OFFSET ?6`).all(kinds, ip, who, word, size, from);
      return { rows, total, size };
    },
    serverPage(url) {
      const { size, from, word, kind } = paged(url);
      const level = one(['error', 'warning', 'info'], kind);
      const total = q("SELECT COUNT(*) n FROM server_log WHERE (?1 IS NULL OR level = ?1) AND (?2 = '' OR instr(lower(area || ' ' || text), ?2))").get(level, word).n;
      const rows = q("SELECT * FROM server_log WHERE (?1 IS NULL OR level = ?1) AND (?2 = '' OR instr(lower(area || ' ' || text), ?2)) ORDER BY last DESC, id DESC LIMIT ?3 OFFSET ?4").all(level, word, size, from);
      return { rows, total, size };
    },
    mailPage(url) {
      const { size, from, word, kind } = paged(url);
      const how = one(['sent', 'failed'], kind);
      const total = q("SELECT COUNT(*) n FROM mail_log WHERE (?1 IS NULL OR (why IS NULL) = (?1 = 'sent')) AND (?2 = '' OR instr(lower(COALESCE(username, '') || ' ' || address || ' ' || COALESCE(why, '')), ?2))").get(how, word).n;
      const rows = q("SELECT * FROM mail_log WHERE (?1 IS NULL OR (why IS NULL) = (?1 = 'sent')) AND (?2 = '' OR instr(lower(COALESCE(username, '') || ' ' || address || ' ' || COALESCE(why, '')), ?2)) ORDER BY id DESC LIMIT ?3 OFFSET ?4").all(how, word, size, from);
      return { rows, total, size };
    },
    latest: (n) => q('SELECT * FROM security_log ORDER BY id DESC LIMIT ?').all(n),
    /** Apna haal, Settings mein. Ghalat password kisi aur ne bhi likha ho sakta hai (naam milta julta): us ka pata nahi dikhate. */
    mine: (username) => q("SELECT id, ts, what, CASE WHEN what IN ('wrong', 'wrong-code', 'held', 'refused') THEN NULL ELSE ip END AS ip, place, device, known FROM security_log WHERE username = ? ORDER BY id DESC LIMIT 30").all(username),

    // ---------- roke hue pate ----------
    blockOf: (ip) => q('SELECT until FROM blocks WHERE ip = ? AND until > ?').get(ip, Date.now())?.until ?? null,
    blocks: () => q('SELECT * FROM blocks WHERE until > ? ORDER BY ts DESC').all(Date.now()),
    block: (ip, until, who, why) => q('INSERT OR REPLACE INTO blocks (ip, until, ts, who, why) VALUES (?, ?, ?, ?, ?)').run(ip, until, Date.now(), who, why),
    unblock: (ip) => q('DELETE FROM blocks WHERE ip = ?').run(ip).changes > 0,
    /** In 30 dinon mein yahan se login karne wale. */
    usersAt: (ip) => q("SELECT DISTINCT username FROM security_log WHERE ip = ? AND what IN ('login', 'signup', 'reset', 'portal') AND username IS NOT NULL").all(ip).map((r) => r.username),

    // ---------- khatre ki ghanti ----------
    /** Pichhle 24 ghante. "Seen" dabane ke baad sirf naya gina jata hai; ruka hua pata khatra nahi raha. */
    alerts(most = 5) {
      const now = Date.now();
      const from = now - DAY;
      return [
        ...q(`SELECT ip, MAX(place) place, COUNT(*) n, COUNT(DISTINCT username) accounts, MIN(ts) first, MAX(ts) last FROM security_log s
              WHERE what IN ('wrong', 'wrong-code', 'wrong-again') AND ts > MAX(?1, COALESCE((SELECT ts FROM seen WHERE key = 'ip ' || s.ip), 0))
              AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.ip = s.ip AND b.until > ?2) GROUP BY ip HAVING n >= ?3 ORDER BY n DESC LIMIT ?4`).all(from, now, MANY, most).map((a) => ({ key: `ip ${a.ip}`, kind: 'ip', ...a })),
        ...q(`SELECT username, COUNT(*) n, COUNT(DISTINCT ip) places, MIN(ts) first, MAX(ts) last FROM security_log s
              WHERE what IN ('wrong', 'wrong-code') AND username IS NOT NULL AND ts > MAX(?1, COALESCE((SELECT ts FROM seen WHERE key = 'account ' || s.username), 0))
              GROUP BY username HAVING n >= ?2 AND places > 1 ORDER BY n DESC LIMIT ?3`).all(from, MANY, most).map((a) => ({ key: `account ${a.username}`, kind: 'account', ...a })),
        // Portal wale kisi account mein nayi jagah se login: woh khud na hon to bari baat hai.
        ...q(`SELECT s.username, s.what, s.ip, s.place, s.device, MAX(s.ts) last FROM security_log s JOIN users u USING (username)
              WHERE u.role IS NOT NULL AND ((s.what = 'login' AND s.known = 0) OR s.what = 'reset') AND s.ts > MAX(?1, COALESCE((SELECT ts FROM seen WHERE key = 'team ' || s.username), 0))
              GROUP BY s.username ORDER BY last DESC LIMIT ?2`).all(from, most).map((a) => ({ key: `team ${a.username}`, kind: 'team', ...a })),
      ];
    },
    seen: (key) => q('INSERT OR REPLACE INTO seen (key, ts) VALUES (?, ?)').run(key, Date.now()),
    /** Aaj ki kharabiyan, server ke haal wale khane ke liye. */
    faults: () => q("SELECT COALESCE(SUM(n), 0) n FROM server_log WHERE level = 'error' AND last > ?").get(Date.now() - DAY).n,

    /** Aaj ki alag alag ghaltiyan: khabar ke liye. */
    faultList: () => q("SELECT area, text, MAX(last) AS last FROM server_log WHERE level = 'error' AND last > ? GROUP BY area, text ORDER BY last DESC LIMIT 20").all(Date.now() - DAY),

    tidy() {
      const now = Date.now();
      const old = now - KEEP_DAYS * DAY;
      q('DELETE FROM security_log WHERE ts < ?').run(old);
      q("DELETE FROM security_log WHERE what IN ('wrong', 'wrong-code', 'wrong-again', 'held', 'refused') AND id <= (SELECT id FROM security_log WHERE what IN ('wrong', 'wrong-code', 'wrong-again', 'held', 'refused') ORDER BY id DESC LIMIT 1 OFFSET ?)").run(MOST_WRONG);
      q('DELETE FROM server_log WHERE last < ?').run(old);
      q('DELETE FROM server_log WHERE id <= (SELECT id FROM server_log ORDER BY id DESC LIMIT 1 OFFSET ?)').run(MOST_LINES);
      q('DELETE FROM mail_log WHERE ts < ?').run(old);
      q('DELETE FROM blocks WHERE until <= ?').run(now);
      q('DELETE FROM seen WHERE ts < ?').run(now - DAY);
      // Portal ka log 180 din rehta hai, magar us mein likha IP address nahi.
      q("UPDATE admin_log SET more = NULL WHERE what IN ('block-ip', 'unblock-ip', 'seen') AND more IS NOT NULL AND ts < ?").run(old);
    },
  };
  return logs;
}
