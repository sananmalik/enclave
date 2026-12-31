// Baithak server: sirf encrypted messages aage pohanchata hai, parh nahi sakta.
import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync, readFileSync, readdirSync, rmSync, statfsSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompress, gzip, gzipSync } from 'node:zlib';
import { promisify } from 'node:util';
import { WebSocketServer } from 'ws';
import { lastBackup, startBackup } from './backup.js';
import { createBugs } from './bugs.js';
import { createNews, faultKey } from './news.js';
import { directId, openDb, openLog, tidyLog } from './db.js';
import { createMonitor } from './monitor.js';
import { createLimits, isShorter } from './settings.js';
import { createLogs, faultText, KEEP_DAYS, MOST_BLOCKS, netOf, readNet } from './logs.js';
import { createMailer, isEmail, maskEmail, tidyEmail } from './mail.js';
import { changed, createPortal } from './portal.js';
import { createCalls } from './calls.js';
import { createRooms } from './rooms.js';
import { createRelay } from './relay.js';
import { createPusher, isPushEndpoint, newVapidKey } from './push.js';
import { createApk } from './apk.js';
import { createUpdates, version } from './updates.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DAY = 86_400_000;
const SESSION_MS = 30 * DAY;
const INVITE_MS = 7 * DAY;
const MAX_BOX = 90_000; // base64 characters
const MAX_FILE = 25 * 1024 * 1024;
const MAX_GROUP = 64;
/** /api/me mein chat, shakhs ya profile ki shakal badle to yeh barhayein: warna app ke paas purani shakal wali cheez "wohi hai" keh kar reh jati hai. */
const LIST_SHAPE = 1;
const MAX_STORIES = 30; // ek waqt mein har shakhs ki
const MAX_NOTES = 50; // har deewar par
const MAX_SEALED = 3660 * DAY; // lifafa das saal tak band reh sakta hai
const MAX_NOTE_BOX = 30_000; // likhai hi hoti hai, message jitni jagah nahi chahiye
const MAX_CONTACTS = 500;
const PAGE = 50;
const MB = 1024 * 1024;
const MAX_EDITS = 50; // har message ki purani likhai rakhi jati hai: be-hisaab badalna disk bhar deta
const MAX_OWN_GROUPS = 50;
const MAX_REACTION = 4000; // aik emoji hai
const DEVICE_MS = 365 * DAY;
const PORTAL_MS = 15 * 60_000; // admin ka portal bina kisi kaam ke itni der khula
const RANK = { moderator: 1, admin: 2, owner: 3 };
const LOG_DAYS = 180; // portal mein kis ne kya kiya, itne din yaad rehta hai
const GRAPH_DAYS = 400;
const MAX_ANNOUNCEMENT = 240;
const MAX_WHY = 200; // rokne ki wajah
const MAX_STAFF_NOTES = 50; // har account par
const CODE_MS = 10 * 60_000; // email ka code
const PROOF_MS = 15 * 60_000; // sahi code ke baad naya password chunne ka waqt
const CODE_TRIES = 5;
const CODE_WAIT = 30_000, CODES_HOUR = 6, CODES_DAY = 12; // aik account ke codes: do ke darmiyan waqfa, aur hadden
const MAX_SHARES = 20; // har shakhs ke itne devices
const HERE_MS = 150_000; // khula hua portal har minute haal poochta hai: itni der chup to band samjho

const sha256 = (s) => createHash('sha256').update(s).digest();
const token = (bytes) => randomBytes(bytes).toString('base64url');
/** Server ki ghari ke hisaab se din: 2026-12-27. */
const dayOf = (ts) => { const d = new Date(ts); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };
/** 2026-12-30T21: din jaisa hi, sath mein server ka ghanta. */
const hourOf = (ts) => `${dayOf(ts)}T${String(new Date(ts).getHours()).padStart(2, '0')}`;

/** Resend apni ginti UTC ke din se karta hai. */
const utcDay = (ts) => new Date(ts).toISOString().slice(0, 10);

class HttpError extends Error {
  constructor(status, code, more) { super(code); this.status = status; this.code = code; this.more = more; }
}
const fail = (status, code, more) => { throw new HttpError(status, code, more); };

const isB64 = (v, bytes) =>
  typeof v === 'string' && /^[A-Za-z0-9_-]+$/.test(v) && Buffer.from(v, 'base64url').length === bytes;
const isB64Max = (v, max) => typeof v === 'string' && v.length <= max && /^[A-Za-z0-9_-]+$/.test(v);
const isUsername = (v) => typeof v === 'string' && /^[a-z0-9_]{3,20}$/.test(v);
// constructor, __proto__: JavaScript mein har cheez ke paas yeh naam pehle se hote hain, is liye naam se dhoondne wala code dhoka kha jata hai.
const isBuiltIn = (username) => username in {};
const keyFor = (keys, username) => (Object.hasOwn(keys, username) ? keys[username] : null);
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// { cid, box, keys: { username: key } } - server ke liye yeh sab be-maani data hai.
const checkSealed = (v) => {
  if (!isObject(v) || !isB64(v.cid, 16) || !isB64Max(v.box, MAX_BOX) || !isObject(v.keys)) fail(400, 'bad_request');
  const entries = Object.entries(v.keys);
  if (!entries.length || entries.length > 1000) fail(400, 'bad_request');
  for (const [u, k] of entries) if (!isUsername(u) || !isB64Max(k, 200)) fail(400, 'bad_request');
  return { cid: v.cid, box: v.box, keys: JSON.stringify(v.keys) };
};

/** Us se bara hissa (/48), jo aik hi grahak ko mil sakta hai. IPv4 waisa hi rehta hai. */
const wideOf = (net) => (net.includes(':') ? `${net.split(':').slice(0, 3).join(':')}|48` : net);

const squeezed = new Map(); // file ka hash -> chhoti shakal. Tests aik hi process mein kayi server chalate hain: har dafa wohi files nahi dabatein
export function createApp({ dbPath, filesPath, ttlDays = 7, maxStorageMb = 5000, maxUserMb = 500, maxUsers = 2000, maxAttempts = 100_000, trustProxy = false, log = console.log, pushFetch, ackMs = 6000, updates = {}, apk = {}, mail = {}, turn = {}, backupPath, backupDays = 3, minFreeMb = 100 }) {
  const db = openDb(dbPath);
  const events = openLog(db, token(9), LIST_SHAPE); // kisi bhi aur tabdeeli se pehle: is dafa ka shuru yahin se ginte hain
  mkdirSync(filesPath, { recursive: true });

  const cache = new Map();
  const q = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
    return cache.get(sql);
  };

  // Khula hua portal aik connection khula rakhta hai (GET /api/admin-live). Us par sirf "kuch badla" jata hai, kya badla woh khud pooch leta hai.
  const watchers = new Set();
  let stirring = null; // { at, timer }
  const stir = (wait = 700) => {
    if (!watchers.size || (stirring && stirring.at <= performance.now() + wait)) return;
    clearTimeout(stirring?.timer);
    stirring = { at: performance.now() + wait, timer: setTimeout(() => { stirring = null; for (const w of watchers) w.res.write('data: 1\n\n'); }, wait) };
    stirring.timer.unref();
  };
  let newsTimer = null;
  /** Shayad team ke liye kuch naya hai (news.js). Hamla ho to log second mein kayi dafa likha jata hai: dekhna second mein aik dafa. */
  const newsSoon = () => {
    newsTimer ??= setTimeout(() => { newsTimer = null; if (!closing) safely(() => news.look()); }, 1000);
    newsTimer.unref();
  };
  const logs = createLogs(q, () => { stir(); newsSoon(); });
  const portal = createPortal(q);
  const bugs = createBugs(q, { fail, room: (bytes) => { if (bytes > diskFree() || written() + bytes > limits.now.storageMb * MB) fail(507, 'storage_full'); } });
  /** Portal ki Settings se badalti hain, is liye har dafa yahin se parhein. */
  const limits = createLimits(q, { messageDays: ttlDays, storageMb: maxStorageMb, userMb: maxUserMb, accounts: maxUsers });
  /** Terminal mein bhi, aur portal ke Server log mein bhi. */
  const report = (level, area, text) => { log(text); logs.server(level, area, text); };
  const fault = (e, area = 'server') => { log('server error:', e); logs.server('error', area, faultText(e)); };

  // Kayi tabdeeliyan ek sath: disk par ek hi dafa likhna parta hai, har line par alag nahi.
  // Andar await ya push na ho: khabar tab jaye jab baat disk par mehfooz ho chuki.
  const together = (work) => {
    db.exec('BEGIN');
    try {
      const out = work();
      db.exec('COMMIT');
      return out;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  // Ghalat username par bhi salt wapas jata hai, taake bahar wala members ka pata na laga sake.
  q('INSERT OR IGNORE INTO meta VALUES (?, ?)').run('salt_secret', token(32));
  const saltSecret = q('SELECT value FROM meta WHERE key = ?').get('salt_secret').value;

  const setting = (key) => q('SELECT value FROM meta WHERE key = ?').get(key).value;
  // open: koi bhi account bana sakta hai. invite: sirf admin ke link se.
  q("INSERT OR IGNORE INTO meta VALUES ('join', 'open')").run();
  if (!q("SELECT 1 FROM meta WHERE key = 'vapid'").get()) q("INSERT INTO meta VALUES ('vapid', ?)").run(newVapidKey());
  const about = createUpdates(updates);
  const phoneApp = createApk({ log: (text) => report('info', 'server', text), room: (bytes) => { if (bytes > diskFree()) throw new Error('the disk is almost full'); }, ...apk });
  const pusher = createPusher(setting('vapid'), pushFetch);

  // ---------- invites ----------
  const newInvite = (inviter = null) => {
    const code = token(12);
    q('INSERT INTO invites VALUES (?, ?, ?)').run(sha256(code), Date.now() + INVITE_MS, inviter);
    return code;
  };
  const findInvite = (code) => (typeof code === 'string' &&
    q('SELECT * FROM invites WHERE hash = ? AND expires > ?').get(sha256(code), Date.now())) || null;
  let firstInvite = null;
  if (!q('SELECT 1 FROM users LIMIT 1').get()) {
    q('DELETE FROM invites').run();
    firstInvite = newInvite();
  }

  // ---------- safai (auto-delete) ----------
  const filePath = (id) => join(filesPath, id);
  const dropFiles = (rows) => {
    for (const { id } of rows) {
      q('DELETE FROM files WHERE id = ?').run(id);
      rmSync(filePath(id), { force: true });
    }
  };
  let tellGone = () => {}; // pushChat neeche banta hai; tab tak koi sun bhi nahi raha
  /** Jin messages ki apni muddat poori ho gayi: sab ke paas se foran ghaib. */
  const dropExpired = () => {
    const now = Date.now();
    const gone = q('SELECT id, chat, file FROM msgs WHERE expires IS NOT NULL AND expires < ?').all(now);
    if (gone.length) {
      q('DELETE FROM msgs WHERE expires IS NOT NULL AND expires < ?').run(now);
      dropFiles(gone.filter((m) => m.file).map((m) => ({ id: m.file })));
      for (const m of gone) tellGone(m);
    }
  };
  /** Agle ki muddat safai ke agle chakkar se pehle poori ho rahi hai to theek usi waqt, 10 minute baad nahi. Sab se chhota timer 1 ghante
      ka hai, is liye naya message bhejte waqt yahan dekhna nahi parta. */
  const SWEEP_MS = 10 * 60_000;
  let expiring = null;
  const watchExpiry = () => {
    clearTimeout(expiring);
    const { at } = q('SELECT MIN(expires) at FROM msgs WHERE expires IS NOT NULL').get();
    if (at === null || at > Date.now() + SWEEP_MS) return;
    expiring = setTimeout(() => safely(() => { dropExpired(); watchExpiry(); }), Math.max(0, at - Date.now()) + 5);
    expiring.unref();
  };
  /** Waqt par khud chalne wale kaam: aik dafa ki ghalti (disk bhar gayi waghera) se poora server band na ho. */
  const safely = (work) => { try { work(); } catch (e) { fault(e); } };
  // Assigned after the live-connection registry is initialized.
  let closeExpiredSessions = () => {};
  /** Jin ki sazaa ka waqt poora hua woh khud khul jate hain. */
  const endSuspensions = () => q('UPDATE users SET suspended = NULL, suspended_until = NULL, suspended_why = NULL WHERE suspended_until <= ?').run(Date.now());
  const sweep = () => {
    const now = Date.now();
    dropExpired();
    const old = q('SELECT id, file FROM stories WHERE expires <= ?').all(now);
    if (old.length) {
      q('DELETE FROM stories WHERE expires <= ?').run(now);
      dropFiles(old.filter((s) => s.file).map((s) => ({ id: s.file })));
    }
    if (limits.now.messageDays) {
      q('DELETE FROM msgs WHERE ts < ?').run(now - limits.now.messageDays * DAY);
      // Deewar par lagi photo utarne tak rehti hai.
      dropFiles(q('SELECT id FROM files WHERE ts < ? AND id NOT IN (SELECT file FROM notes WHERE file IS NOT NULL)').all(now - limits.now.messageDays * DAY));
    }
    const expiredSessions = q('SELECT hash FROM sessions WHERE expires <= ?').all(now).map((s) => Buffer.from(s.hash));
    q('DELETE FROM sessions WHERE expires <= ?').run(now);
    closeExpiredSessions(expiredSessions);
    q('DELETE FROM invites WHERE expires < ?').run(now);
    q('DELETE FROM group_links WHERE expires < ?').run(now);
    q('DELETE FROM admin_log WHERE ts < ?').run(now - LOG_DAYS * DAY);
    q('DELETE FROM reports WHERE done < ?').run(now - LOG_DAYS * DAY);
    q('DELETE FROM days WHERE day < ?').run(dayOf(now - GRAPH_DAYS * DAY));
    q('DELETE FROM call_days WHERE day < ?').run(dayOf(now - GRAPH_DAYS * DAY));
    q('DELETE FROM hours WHERE hour < ?').run(hourOf(now - 3 * DAY));
    q('DELETE FROM codes WHERE ts < ?').run(now - DAY); // din bhar rehte hain: usi se ginte hain ke aik account ko kitne gaye
    q('DELETE FROM mails WHERE day < ?').run(utcDay(now - 40 * DAY));
    logs.tidy();
    bugs.tidy();
    if (diskFree() + minFreeMb * MB < 1000 * MB) logs.server('warning', 'disk', 'Less than 1 GB is free on the disk.', DAY);
    tidyLog(db);
    for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
    for (const [k, p] of portals) if (p.until < now) portals.delete(k);
    endSuspensions();
    // WAL file mein delete kiya hua data para rehta hai: use khali karein.
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    watchExpiry();
  };
  const monitor = createMonitor({ sockets: () => [...sockets.values()].reduce((n, set) => n + set.size, 0), warn: (text) => logs.server('warning', 'load', text, 0) });
  const portals = new Map(); // login (session) -> { who, until: portal kab tak khula, seen: aakhri request }. Sirf memory mein: server dobara chale to phir password
  const startedAt = Date.now();
  const attempts = new Map(); // ginti sirf memory mein. Disk par IP sirf login ke waqt, 30 din ke liye (logs.js)
  // A body can take a while to arrive. Count its reserved space until its file row is written,
  // so parallel uploads cannot all pass the quota check against the same free space.
  let reservedFileBytes = 0;
  const reservedFileBytesByUser = new Map();
  /** Disk bilkul bhar jaye to database likh nahi pata aur poora server ruk jata hai. Us se pehle naya likhna band; parhna, login aur mitana chalta rehta hai. */
  let disk = { at: -Infinity, free: Infinity };
  const diskFree = () => {
    if (performance.now() - disk.at > 5000) {
      let free = Infinity;
      try { const s = statfsSync(filesPath); free = s.bavail * s.bsize; } catch { /* yeh disk apni jagah nahi batati */ }
      disk = { at: performance.now(), free };
    }
    return disk.free - minFreeMb * MB;
  };
  // Likhai (messages, purani likhai, vote...) ki bhi hadd hai, files se alag ginti: har shakhs ki MAX_USER_MB, sab ki mila kar MAX_STORAGE_MB.
  // Har message par poora hisaab nahi (lakhon messages par woh aadha second leta hai): sirf jab koi pichhli ginti se itna aur likh chuka ho.
  // Hadd jitni door, agli ginti utni der se.
  const countEvery = () => Math.min(5, limits.now.userMb / 10) * MB;
  const textOf = new Map(); // username -> { fresh: pichhli ginti ke baad likha, next: itne par agli ginti, full: kab tak bhara hua maanein }
  const textUsed = (u) => q(`SELECT
    (SELECT COALESCE(SUM(octet_length(box) + octet_length(COALESCE(keys, ''))), 0) FROM msgs WHERE sender = ?1)
    + (SELECT COALESCE(SUM(octet_length(e.box) + octet_length(e.keys)), 0) FROM msgs m JOIN edits e ON e.message = m.id WHERE m.sender = ?1)
    + (SELECT COALESCE(SUM(octet_length(box) + octet_length(keys)), 0) FROM votes WHERE username = ?1)
    + (SELECT COALESCE(SUM(octet_length(box) + octet_length(keys)), 0) FROM reactions WHERE username = ?1)
    + (SELECT COALESCE(SUM(octet_length(box) + octet_length(keys)), 0) FROM scheduled WHERE sender = ?1)
    + (SELECT COALESCE(SUM(octet_length(box) + octet_length(keys) + octet_length(COALESCE(letter, ''))), 0) FROM notes WHERE owner = ?1) AS n`).get(u).n;
  /** Database mein likhai ne kitni jagah li hai. */
  const written = () => q('SELECT (a.page_count - f.freelist_count) * s.page_size AS n FROM pragma_page_count a, pragma_freelist_count f, pragma_page_size s').get().n;
  const spend = (username, { box, keys }) => {
    const bytes = box.length + keys.length;
    const n = written();
    if (bytes > diskFree() || n + bytes > limits.now.storageMb * MB) fail(507, 'storage_full');
    const now = Date.now();
    const t = textOf.get(username) ?? { fresh: 0, next: countEvery(), full: 0 };
    textOf.set(username, t);
    if (t.full > now) fail(507, 'text_full');
    if ((t.fresh += bytes) <= t.next) return;
    const left = limits.now.userMb * MB - textUsed(username) - bytes;
    if (left < 0) { t.full = now + 20_000; fail(507, 'text_full'); }
    t.fresh = 0;
    t.next = Math.max(countEvery(), left / 4);
  };
  const reserveFileSpace = (username, declared) => {
    if ((declared ?? MAX_FILE) > diskFree() - reservedFileBytes) fail(507, 'storage_full');
    const globalFree = limits.now.storageMb * 1024 * 1024 - q('SELECT COALESCE(SUM(size), 0) n FROM files').get().n - reservedFileBytes;
    const userFree = limits.now.userMb * 1024 * 1024 - q('SELECT COALESCE(SUM(size), 0) n FROM files WHERE owner = ?').get(username).n - (reservedFileBytesByUser.get(username) ?? 0);
    if (declared !== null) {
      if (declared > globalFree) fail(507, 'storage_full');
      if (declared > userFree) fail(507, 'quota_full');
    } else {
      if (globalFree <= 0) fail(507, 'storage_full');
      if (userFree <= 0) fail(507, 'quota_full');
    }
    const bytes = declared ?? Math.min(MAX_FILE + 100, globalFree, userFree);
    const overLimit = globalFree <= userFree ? 'storage_full' : 'quota_full';
    reservedFileBytes += bytes;
    reservedFileBytesByUser.set(username, (reservedFileBytesByUser.get(username) ?? 0) + bytes);
    let released = false;
    return {
      bytes,
      overLimit,
      release() {
        if (released) return;
        released = true;
        reservedFileBytes -= bytes;
        const left = (reservedFileBytesByUser.get(username) ?? 0) - bytes;
        if (left) reservedFileBytesByUser.set(username, left);
        else reservedFileBytesByUser.delete(username);
      },
    };
  };
  /** Naye naye pate aur naam memory na bhar dein. Jagah na ho to kisi ko rokna nahi (warna aik shakhs sab ko bahar rakh deta):
      pehle guzri hui ginti, phir sab se kam wali bhoolein. Jo baar baar koshish kar raha hai us ki ginti sab se aakhir mein jati hai. */
  const forgetSome = (now) => {
    for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
    const extra = attempts.size - Math.floor(maxAttempts * 0.9);
    if (extra > 0) for (const [k] of [...attempts].sort((x, y) => x[1].n - y[1].n).slice(0, extra)) attempts.delete(k);
  };
  const limit = (key, max, windowMs = 15 * 60_000) => {
    const now = Date.now();
    let a = attempts.get(key);
    if (!a || a.reset < now) {
      if (!a && attempts.size >= maxAttempts) forgetSome(now);
      attempts.set(key, (a = { n: 0, reset: now + windowMs }));
    }
    if (++a.n > max) fail(429, 'too_many');
  };
  sweep();

  // ---------- roz ka backup ----------
  let backup = null;
  let retryAt = 0;
  let backupFailed = false;
  /** now: admin ne khud kaha hai, chahe aaj ka ban chuka ho. */
  const backUp = async (now = false) => {
    if (!backupPath || !backupDays || backup || (!now && Date.now() < retryAt)) return;
    try {
      if (!now && Date.now() - lastBackup(backupPath) < DAY) return;
      backup = startBackup({ dbPath, filesPath, dir: backupPath, keep: backupDays });
      await backup.done;
      backupFailed = false;
      report('info', 'backup', 'Backup done.');
    } catch (e) {
      retryAt = Date.now() + 60 * 60_000;
      backupFailed = true;
      if (!closing) report('error', 'backup', `BACKUP FAILED: ${e.message}. Trying again in an hour.`);
    } finally { backup = null; }
  };
  const backupIfDue = () => backUp();
  let closing = false;
  let shut = false; // database band: is ke baad aane wali koi khabar use na chhuye
  backupIfDue();
  const sweeper = setInterval(() => { safely(sweep); backupIfDue(); newsSoon(); }, SWEEP_MS);
  sweeper.unref();
  const releaser = setInterval(() => safely(releaseDue), 15_000); // scheduled messages zyada se zyada 15 second der se
  releaser.unref();
  const counter = setInterval(() => safely(countDay), 5 * 60_000);
  counter.unref();
  const knocker = setInterval(() => safely(keepLive), 25_000);
  knocker.unref();

  // ---------- live connections ----------
  const sockets = new Map(); // username -> Set<WebSocket>
  const sessionIsActive = (ws) => !!q('SELECT 1 FROM sessions WHERE hash = ? AND expires > ?').get(ws.sessionHash, Date.now());
  closeExpiredSessions = (hashes) => {
    if (!hashes.length) return;
    for (const set of sockets.values()) {
      for (const ws of set) if (hashes.some((hash) => hash.equals(ws.sessionHash))) ws.close(4001, 'session_expired');
    }
  };
  const sendText = (username, text) => {
    for (const ws of sockets.get(username) ?? []) {
      if (ws.readyState !== 1) continue;
      if (sessionIsActive(ws)) ws.send(text);
      else ws.close(4001, 'session_expired');
    }
  };
  const push = (username, data) => { if (sockets.has(username)) sendText(username, JSON.stringify(data)); };
  // Android app band ho to us ka background connection sirf notification ke liye hota hai, "online" nahi ginte.
  const isOnline = (username) => [...(sockets.get(username) ?? [])].some((ws) => !ws.background);

  // ---------- contacts ----------
  const linkOf = (x, y) => q('SELECT * FROM links WHERE a = ? AND b = ?').get(...[x, y].sort());
  const setLink = (x, y, state, by) => q('INSERT OR REPLACE INTO links VALUES (?, ?, ?, ?, ?)').run(...[x, y].sort(), state, by, Date.now());
  const dropLink = (x, y) => q('DELETE FROM links WHERE a = ? AND b = ?').run(...[x, y].sort());
  const areFriends = (x, y) => linkOf(x, y)?.state === 'friends';
  const linksOf = (u) => q('SELECT CASE WHEN a = ?1 THEN b ELSE a END AS peer, state, by, ts FROM links WHERE a = ?1 OR b = ?1').all(u);
  const friendsOf = (u) => linksOf(u).filter((l) => l.state === 'friends').map((l) => l.peer);
  // Jin ke naam aur key chahiye: apne contacts, aur apne groups ke log (woh bhi jo ja chuke lekin un ke messages hain).
  const visibleTo = (u) => new Set([
    ...friendsOf(u),
    ...q(`SELECT DISTINCT o.username FROM chat_members m JOIN chats c ON c.id = m.chat AND c.kind = 'group'
          JOIN chat_members o ON o.chat = c.id WHERE m.username = ?1 AND o.username != ?1`).all(u).map((r) => r.username),
    ...q(`SELECT DISTINCT s.sender FROM chat_members m JOIN chats c ON c.id = m.chat AND c.kind = 'group'
          JOIN msgs s ON s.chat = c.id AND s.id > m.since WHERE m.username = ?1 AND s.sender != ?1`).all(u).map((r) => r.sender),
    // Group chalane wale ko link se aaye logon ki key chahiye, taake manzoori par group ki maloomat un ke liye lock ho.
    ...q(`SELECT r.username FROM group_requests r JOIN chats c ON c.id = r.chat
          WHERE c.owner = ?1 OR EXISTS (SELECT 1 FROM json_each(COALESCE(c.admins, '[]')) WHERE value = ?1)`).all(u).map((r) => r.username),
    // Group chhor jane wale ka note deewar par rehta hai: jis ke paas us ki chaabi hai usay likhne wale ki key bhi chahiye.
    ...q(`SELECT DISTINCT n.owner FROM chat_members m JOIN chats c ON c.id = m.chat AND c.kind = 'group' JOIN notes n ON n.chat = c.id
          WHERE m.username = ?1 AND n.owner != ?1 AND EXISTS (SELECT 1 FROM json_each(n.keys) WHERE key = ?1)`).all(u).map((r) => r.owner),
  ]);
  const pushAll = (usernames, data) => {
    const text = JSON.stringify(data); // sab ko wohi baat: ek hi dafa likhi jati hai
    for (const u of usernames) sendText(u, text);
  };
  // Raaz: jo apna online/last seen ya "parh liya" chhupata hai, woh doosron ka bhi nahi dekhta.
  const settingsOf = (u) => q('SELECT hide_presence, no_receipts, no_typing FROM users WHERE username = ?').get(u) ?? { hide_presence: 0, no_receipts: 0, no_typing: 0 };
  const hidesPresence = (u) => !!settingsOf(u).hide_presence;
  const hidesReceipts = (u) => !!settingsOf(u).no_receipts;
  const readSeenBy = (viewer, reader) => viewer === reader || (!hidesReceipts(viewer) && !hidesReceipts(reader));
  const pushPresence = (name, data) => {
    if (hidesPresence(name)) return;
    pushAll(friendsOf(name).filter((f) => !hidesPresence(f)), data);
  };

  // ---------- portal ko foran khabar ----------
  const watchLive = (req, res, me) => {
    requireStaff(me, req);
    const id = portalOf(req);
    if ([...watchers].filter((w) => w.id === id).length >= 6) fail(429, 'too_many');
    const w = { id, res, session: sessionHash(req) };
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.write('retry: 4000\n\n');
    watchers.add(w);
    res.on('close', () => watchers.delete(w));
  };
  /** Portal band ya login khatam: connection bhi. Baqi ko halki si dastak, warna beech ka proxy khamosh connection kaat deta hai. */
  const keepLive = () => { for (const w of watchers) if (portals.get(w.id)?.until > Date.now() && sessionIsActive({ sessionHash: w.session })) w.res.write(':\n\n'); else w.res.end(); };

  // ---------- portal ke graphs ----------
  let sent = 0; // pichhli ginti ke baad kitne messages gaye
  /** Aaj ki aur is ghante ki ginti: kitne log aaye, kitne messages gaye, kitni jagah lagi. Kaun aaya ya kis ne bheja, yeh nahi likhte. */
  const countDay = () => {
    const now = Date.now();
    const online = [...sockets.keys()].filter(isOnline);
    const since = (ts) => q('SELECT COUNT(*) active FROM users WHERE last_seen >= ? OR username IN (SELECT value FROM json_each(?))').get(ts, JSON.stringify(online)).active;
    const space = q('SELECT COALESCE(SUM(size), 0) n FROM files').get().n + written();
    q(`INSERT INTO days (day, active, messages, space) VALUES (?, ?, ?, ?)
       ON CONFLICT (day) DO UPDATE SET active = MAX(active, excluded.active), messages = messages + excluded.messages, space = excluded.space`).run(dayOf(now), since(new Date(now).setHours(0, 0, 0, 0)), sent, space);
    q(`INSERT INTO hours (hour, active, messages, space) VALUES (?, ?, ?, ?)
       ON CONFLICT (hour) DO UPDATE SET active = MAX(active, excluded.active), messages = messages + excluded.messages, space = excluded.space`).run(hourOf(now), since(new Date(now).setMinutes(0, 0, 0)), sent, space);
    q("INSERT OR IGNORE INTO call_days (day, kind) VALUES (?, 'two')").run(dayOf(now)); // bina call wala din bhi: sifar aur "gina nahi" mein farq rahe
    sent = 0;
  };

  const befriend = (x, y) => {
    for (const u of [x, y]) if (friendsOf(u).length >= MAX_CONTACTS) fail(400, 'too_many_contacts');
    setLink(x, y, 'friends', x);
    pushAll([x, y], { type: 'members' });
  };

  // iPhone aur browsers: app band ho to push service ke zariye khabar.
  const RETRY = [3000, 15_000, 60_000, 300_000, 1_200_000]; // ghar ka internet chand minute bhi ja sakta hai
  const retrying = new Set(); // aik device ke liye aik hi silsila, chahe is dauran das message aayein
  const dead = new Set(); // push service ne yeh pate band kar diye: browser inhein dobara laye to naya mangein
  let refusedAt = 0;
  /** Jis baat ki khabar deni hai woh ab bhi baqi hai? why: chat, 'requests', 'team', 'join:<chat>', ya 'call:<id>'. */
  const waiting = (username, why) => why === 'requests' || (why === 'team' && news.waiting(username)) || (why.startsWith('call:') && (calls.ringing(why.slice(5)) || rooms.ringing(why.slice(5), username))) || !!(why.startsWith('join:')
    ? q('SELECT 1 FROM group_requests WHERE chat = ? LIMIT 1').get(why.slice(5))
    : q('SELECT 1 FROM msgs JOIN chat_members m ON m.chat = msgs.chat WHERE msgs.chat = ? AND m.username = ? AND sender != ? AND msgs.id > m.read_id AND NOT silent AND NOT gone LIMIT 1').get(why, username, username));
  /** why na ho to yeh Settings ka test hai. Jawab: 'ok', 'gone', inkaar ka number, ya 'later' (dobara koshish hogi). */
  const signal = (s, why = null, turn = 0) => pusher.wake(s.endpoint, s.site).then((answer) => {
    if (closing) return answer;
    if (answer === 'gone') {
      if (dead.size > 1000) dead.clear();
      dead.add(s.endpoint);
      q('DELETE FROM push_subs WHERE endpoint = ?').run(s.endpoint);
    } else if (answer !== 'ok' && Date.now() - refusedAt > 3_600_000) {
      refusedAt = Date.now();
      report('warning', 'notifications', `Notifications: ${new URL(s.endpoint).hostname} said ${answer}. Is the clock of this server right?`);
    }
    return answer;
  }, () => {
    if (turn < (why ? RETRY.length : 2) && !retrying.has(s.endpoint)) {
      retrying.add(s.endpoint);
      setTimeout(() => {
        retrying.delete(s.endpoint);
        if (!closing && q('SELECT 1 FROM push_subs WHERE endpoint = ?').get(s.endpoint) && (!why || waiting(s.username, why))) signal(s, why, turn + 1);
      }, RETRY[turn]).unref();
    }
    return 'later';
  });
  const wake = (username, chat, why = chat) => {
    const awake = [...(sockets.get(username) ?? [])].filter((ws) => !ws.background);
    for (const s of q('SELECT * FROM push_subs WHERE username = ?').all(username)) {
      if (JSON.parse(s.muted).includes(chat)) continue;
      // Jis device par app khuli hai usay ishara nahi chahiye. Magar connection chup chaap mara hua bhi ho sakta hai:
      // jab tak device kuch na bole, chat yaad rakhte hain, aur connection toota nikle to ishara tab jata hai.
      const here = awake.filter((ws) => ws.sessionHash.equals(s.session));
      if (!here.length) { signal(s, why); continue; }
      for (const ws of here) ws.unsure.add(why);
      // "pong" browser khud deta hai, chahe safha soya hua ho. Is liye app har khabar ki raseed deti hai (got); na aaye to push.
      const at = Date.now();
      if (here.every((ws) => ws.acks)) setTimeout(() => {
        const seen = [...(sockets.get(username) ?? [])].some((ws) => ws.saw >= at && ws.sessionHash.equals(s.session));
        if (closing || seen || !here.every((ws) => ws.unsure.has(why)) || !waiting(username, why)) return;
        for (const ws of here) ws.unsure.delete(why);
        signal(s, why);
      }, ackMs).unref();
    }
  };
  /** Connection jawab diye baghair mar gaya: is dauran jo aaya us ki khabar is device ko nahi mili. */
  const wakeMissed = (username, ws) => {
    const why = [...ws.unsure].find((w) => waiting(username, w));
    if (!why || [...(sockets.get(username) ?? [])].some((o) => !o.background && o.sessionHash.equals(ws.sessionHash))) return;
    ws.unsure.clear();
    for (const s of q('SELECT * FROM push_subs WHERE username = ?').all(username)) if (ws.sessionHash.equals(s.session)) signal(s, why);
  };

  // ---------- calls ----------
  const relay = createRelay(turn, {
    read: () => q("SELECT value FROM meta WHERE key = 'relay'").get()?.value ?? null,
    write: (text) => safely(() => q("INSERT OR REPLACE INTO meta VALUES ('relay', ?)").run(text)),
    log: (text) => report('warning', 'calls', text),
  });
  const sealTo = (body, to) => { const { cid, box } = checkSealed(body); return { cid, box, key: keyFor(body.keys, to) ?? fail(400, 'bad_request') }; };
  /** Aik call khatam: aaj ki ginti mein aik aur. how khaali: wohi call jo server dobara chalne se pehle gini ja chuki, sirf us ka baqi waqt. */
  const counted = ({ kind, how, seconds, relayed }) => safely(() => q(`INSERT INTO call_days (day, kind, answered, missed, declined, failed, seconds, relayed, direct) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (day, kind) DO UPDATE SET answered = answered + excluded.answered, missed = missed + excluded.missed, declined = declined + excluded.declined, failed = failed + excluded.failed,
      seconds = seconds + excluded.seconds, relayed = relayed + excluded.relayed, direct = direct + excluded.direct`)
    .run(dayOf(Date.now()), kind, ...['answered', 'missed', 'declined', 'failed'].map((x) => Number(x === how)), seconds, Number(relayed === true), Number(relayed === false)));
  const calls = createCalls({
    relay, limit, fail, wait: turn.wait, now: turn.now,
    push: (username, data) => push(username, data), there: (username) => sockets.has(username), friends: (x, y) => areFriends(x, y),
    wake: (username, why) => wake(username, 'call', why), // chat khamosh (mute) ho to bhi call aati hai
    seal: sealTo, counted,
    changed: () => stir(), away: (username) => rooms.has(username),
  });
  const rooms = createRooms({
    relay, limit, fail, wait: turn.wait, now: turn.now, seal: sealTo, push: (username, data) => push(username, data), members: (chat) => usersIn(chat), busy: (username) => calls.has(username),
    wake: (username, chat, why) => wake(username, chat, why), // group ki ghanti: chat khamosh (mute) ho to nahi
    changed: () => stir(), counted,
  });

  // ---------- helpers ----------
  const ringNow = (username) => calls.now(username) ?? rooms.now(username);
  const clientIp = (req) => {
    const fwd = trustProxy && req.headers['x-forwarded-for'];
    return netOf(fwd ? fwd.split(',').at(-1).trim() : req.socket.remoteAddress);
  };
  /** Portal ke Security log mein aik line. Mulk Cloudflare batata hai, khud kisi se nahi poochte. */
  const watch = (req, what, username = null, known = null) => logs.security(what, {
    username, known, ip: clientIp(req), device: String(req.headers['user-agent'] ?? '').slice(0, 200) || null,
    place: (trustProxy && /^(?!XX)([A-Z]{2}|T1)$/.exec(req.headers['cf-ipcountry'] ?? '')?.[1]) || null,
  });
  /** Portal se roka hua pata: login, naya account aur codes band. Jo pehle se andar hain un par asar nahi: mobile internet par bohat log aik hi pate se aate hain. */
  const refuseBlocked = (req) => {
    const ip = clientIp(req);
    const until = logs.blockOf(ip);
    if (!until) return;
    if (!tries(`refused|${ip}`)) { limit(`refused|${ip}`, Infinity, 3_600_000); watch(req, 'refused'); }
    fail(403, 'blocked_ip', { wait: until - Date.now() });
  };
  // ---------- login ki koshishein ----------
  // Sirf ghalat koshish ginti hai. Teen ghere: yeh jagah, yeh jagah is account par, aur poora account.
  const tries = (key) => { const a = attempts.get(key); return a && a.reset >= Date.now() ? a.n : 0; };
  const missed = (key) => { try { limit(key, Infinity); } catch (e) { if (!(e instanceof HttpError)) throw e; } };
  /** Jis device se is account mein pehle login ho chuka hai us ke paas server ki mohar hoti hai (cookie). Us ki ginti alag hai:
      koi aur jitni marzi ghalat koshishein kare, asal malik apne device se andar aa sakta hai. Mohar mein naam nahi likha, aur akeli kisi kaam ki nahi. */
  const deviceMark = (username, id) => createHmac('sha256', saltSecret).update(`device|${username}|${id}`).digest('base64url');
  const deviceOf = (req, username) => {
    const [, id, mark] = /(?:^|;\s*)dev=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})(?:;|$)/.exec(req.headers.cookie ?? '') ?? [];
    return id && timingSafeEqual(Buffer.from(mark), Buffer.from(deviceMark(username, id))) ? id : null;
  };
  /** Aisa account na ho to log mein naam nahi jata: log kabhi ghalti se password wahan likh dete hain. */
  const realName = (username) => q('SELECT username FROM users WHERE username = ?').get(username)?.username ?? null;
  /** Rokta hai ya chup rehta hai. Jawab: ghalat nikle to kin khanon mein likhna hai. */
  const mayTry = (req, username) => {
    const device = deviceOf(req, username);
    const hold = () => { // har 15 minute mein aik line, har koshish par nahi
      const key = `held|${clientIp(req)}`;
      if (!tries(key)) { missed(key); watch(req, 'held', realName(username)); }
      fail(429, 'too_many');
    };
    if (device) {
      if (tries(`login-device|${device}`) >= 10) hold();
      return [`login-device|${device}`];
    }
    const near = clientIp(req);
    const wide = wideOf(near); // IPv6 mein aik shakhs ke paas hazaron ghar (/64) ho sakte hain
    const all = tries(`login|${username}`);
    // Account par bohat koshishein ho rahi hon to har nayi jagah ko kam mauqe, magar band nahi: warna koi bhi malik ko bahar rakh sakta tha.
    const each = all >= 60 ? 3 : 10;
    if (all >= 1000 || tries(`login-ip|${near}`) >= 60 || tries(`login-ip|${wide}`) >= 240
      || tries(`login|${username}|${near}`) >= each || tries(`login|${username}|${wide}`) >= each * 3) hold();
    return [`login|${username}`, ...new Set([`login-ip|${near}`, `login-ip|${wide}`, `login|${username}|${near}`, `login|${username}|${wide}`])];
  };
  /** Andar aa chuke shakhs se password dobara poochna. Bahar walon ki ghalat koshishein yahan nahi lagtin. */
  const confirmPassword = (me, authKey, req) => {
    if (tries(`confirm|${me.username}`) >= 20) fail(429, 'too_many');
    if (isB64(authKey, 32) && timingSafeEqual(sha256(authKey), Buffer.from(me.auth_hash))) return;
    missed(`confirm|${me.username}`);
    watch(req, 'wrong-again', me.username);
    fail(403, 'bad_password');
  };
  const sessionHash = (req) => {
    const m = /(?:^|;\s*)sid=([A-Za-z0-9_-]+)/.exec(req.headers.cookie ?? '');
    return m ? sha256(m[1]) : null;
  };
  const currentUser = (req) => {
    const h = sessionHash(req);
    return h && q(`SELECT u.* FROM sessions s JOIN users u USING (username)
                   WHERE s.hash = ? AND s.expires > ?`).get(h, Date.now());
  };
  const isSecureRequest = (req) => !!req.socket.encrypted ||
    (trustProxy && String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase() === 'https');
  // Origin is scheme + host + port. Comparing only .host permits a scheme mismatch.
  const sameOrigin = (req) => {
    try {
      const origin = new URL(req.headers.origin);
      if (origin.origin !== req.headers.origin || origin.username || origin.password) return false;
      const protocol = isSecureRequest(req) ? 'https:' : 'http:';
      const expected = new URL(`${protocol}//${req.headers.host}`);
      return (origin.protocol === 'http:' || origin.protocol === 'https:') && origin.origin === expected.origin;
    } catch { return false; }
  };
  const cookie = (req, value, maxAge) =>
    `sid=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isSecureRequest(req) ? '; Secure' : ''}`;
  const startSession = (req, res, username) => {
    const sid = token(32);
    const device = String(req.headers['user-agent'] ?? '').slice(0, 200) || null; // sirf is login ki fehrist ke liye
    q('INSERT INTO sessions (hash, username, expires, created, device) VALUES (?, ?, ?, ?, ?)').run(sha256(sid), username, Date.now() + SESSION_MS, Date.now(), device);
    const id = deviceOf(req, username) ?? token(16);
    res.setHeader('Set-Cookie', [cookie(req, sid, SESSION_MS / 1000),
      `dev=${id}.${deviceMark(username, id)}; Path=/api/login; HttpOnly; SameSite=Strict; Max-Age=${DEVICE_MS / 1000}${isSecureRequest(req) ? '; Secure' : ''}`]);
  };
  // Jo app istemal hoti rahe us ka login khatam nahi hota.
  const extendSession = (req, res) => {
    const h = sessionHash(req);
    const { expires } = q('SELECT expires FROM sessions WHERE hash = ?').get(h);
    if (expires - Date.now() > SESSION_MS - 7 * DAY) return false;
    if (!res) return true; // live connection par cookie nahi di ja sakti: app aik aam request karti hai
    q('UPDATE sessions SET expires = ? WHERE hash = ?').run(Date.now() + SESSION_MS, h);
    res.setHeader('Set-Cookie', cookie(req, /(?:^|;\s*)sid=([A-Za-z0-9_-]+)/.exec(req.headers.cookie)[1], SESSION_MS / 1000));
  };
  /** Apni chat ("Message yourself"): dono taraf main hi hoon, is liye id mein aik hi naam do dafa. */
  const isOwn = (id) => { const [a, b] = id.split(':'); return a === b; };
  // Direct chat tab tak khulti hai jab tak dono aik doosre ke contact hain.
  const findChat = (username, id) => {
    const c = typeof id === 'string' &&
      q('SELECT c.*, m.since, m.read_id FROM chats c JOIN chat_members m ON m.chat = c.id WHERE c.id = ? AND m.username = ?').get(id, username);
    return c && (c.kind === 'group' || isOwn(c.id) || areFriends(...c.id.split(':'))) ? c : null;
  };
  const requireChat = (me, id) => findChat(me.username, id) ?? fail(404, 'no_chat');
  const adminsOf = (chat) => (chat.admins ? JSON.parse(chat.admins) : []);
  const runsGroup = (chat, username) => chat.owner === username || adminsOf(chat).includes(username);
  const TIMERS = [0, 3600, 86_400, 604_800]; // band, 1 ghanta, 1 din, 7 din
  const usersIn = (chat) => q('SELECT username FROM chat_members WHERE chat = ?').all(chat).map((r) => r.username);
  const pushChat = (chat, data) => pushAll(usersIn(chat), data);
  tellGone = (m) => pushChat(m.chat, { type: 'deleted', chat: m.chat, id: m.id });
  /** "Parh liya" sirf unhein jinhein dikhna chahiye; baqi ko sirf "pohanch gaya". */
  const pushReceipt = (chat, username, read, delivered) => {
    for (const u of usersIn(chat)) {
      push(u, readSeenBy(u, username) ? { type: 'receipt', chat, username, read, delivered } : { type: 'receipt', chat, username, delivered });
    }
  };

  // Do doston ki chat pehle message par khud ban jati hai.
  /** Jo chat mein hai hi nahi us ki chaabi kisi kaam ki nahi, sirf jagah leti hai. */
  const sealedIn = (me, chat, body) => {
    const sealed = checkSealed(body);
    const here = new Set(usersIn(chat.id));
    const keys = JSON.stringify(Object.fromEntries(Object.entries(body.keys).filter(([u]) => here.has(u))));
    spend(me.username, { ...sealed, keys });
    return { ...sealed, keys };
  };
  const chatFor = (me, id) => {
    const pair = typeof id === 'string' ? id.split(':') : [];
    if (pair.length === 2 && pair.every(isUsername) && pair.includes(me.username) && id === directId(...pair)) {
      if (!isOwn(id) && !areFriends(...pair)) fail(404, 'no_chat');
      if (!q('SELECT 1 FROM chats WHERE id = ?').get(id)) {
        q("INSERT INTO chats (id, kind) VALUES (?, 'direct')").run(id);
        for (const u of new Set(pair)) q('INSERT INTO chat_members (chat, username) VALUES (?, ?)').run(id, u);
      }
    }
    return requireChat(me, id);
  };

  // Har shakhs ko sirf us ki apni chaabi milti hai.
  const sealedFor = (username, v) => v && ({ cid: v.cid, box: v.box, key: keyFor(JSON.parse(v.keys), username) });
  // Message, reactions aur votes ek dafa parh kar har shakhs ki nakal usi se banti hai: bare group mein yehi sab se bhaari kaam tha.
  const readyMessage = (m) => {
    const open = (rows) => rows.map((r) => ({ from: r.username, cid: r.cid, box: r.box, keys: JSON.parse(r.keys) }));
    const keys = m.keys && JSON.parse(m.keys);
    const reactions = open(q('SELECT * FROM reactions WHERE message = ?').all(m.id));
    const votes = open(q('SELECT * FROM votes WHERE message = ?').all(m.id));
    const mine = (username, list) => list.map(({ from, cid, box, keys }) => ({ from, cid, box, key: keyFor(keys, username) }));
    return (username) => ({
      id: m.id, chat: m.chat, from: m.sender, cid: m.cid, box: m.box, ts: m.ts, edited: !!m.edited, expires: m.expires ?? null,
      v1: m.keys === null && !m.gone, key: keys && keyFor(keys, username), ...(m.gone ? { gone: true } : {}),
      reactions: mine(username, reactions), votes: mine(username, votes),
      ...(m.once ? { opened: openedFor(username, m) } : {}),
    });
  };
  const messageFor = (username, m) => readyMessage(m)(username);
  // Ek dafa wali photo kis ne khol li: bhejne wale ko sab (raaz ki setting ke mutabiq), baqi ko sirf apna.
  const openedFor = (username, m) => q('SELECT username FROM opened WHERE message = ?').all(m.id).map((r) => r.username)
    .filter((u) => u === username || (m.sender === username && readSeenBy(username, u)));
  const messageById = (id) => (Number.isSafeInteger(id) && q('SELECT * FROM msgs WHERE id = ?').get(id)) || fail(404, 'no_message');
  // Jo message user ne sirf apne liye mitaya woh use kahin nahi dikhta.
  const NOT_HIDDEN = 'NOT EXISTS (SELECT 1 FROM hidden h WHERE h.username = ? AND h.message = msgs.id)';
  /** Mitaye hue message ki jagah sirf us app ko jati hai jo usay dikhana janti hai (gone=1). Purani app usay "khul na saka" samajhti. */
  const withGone = (url) => (url.searchParams.has('gone') ? '' : ' AND NOT gone');
  // Chat mein tike hue messages, naya pehle. Jo member ke judne se pehle ke hain woh use nahi dikhte.
  const MAX_PINS = 3;
  const pinsOf = (username, chat, since) => q(`SELECT msgs.* FROM pins p JOIN msgs ON msgs.id = p.message
                                               WHERE p.chat = ? AND msgs.id > ? AND ${NOT_HIDDEN} ORDER BY p.ts DESC, p.message DESC`)
    .all(chat, since, username).map((m) => messageFor(username, m));
  const pushMessage = (type, m) => {
    const copyFor = readyMessage(m);
    for (const u of usersIn(m.chat)) if (sockets.has(u)) push(u, { type, message: copyFor(u) });
  };
  /** Sirf likhna. Naya ho to true: tab tellDelivered se sab ko batayein. */
  const setDelivered = (chat, username, id) => q('UPDATE chat_members SET delivered_id = ?1 WHERE chat = ?2 AND username = ?3 AND delivered_id < ?1')
    .run(id, chat, username).changes > 0;
  const tellDelivered = (chat, username, id) => pushChat(chat, { type: 'receipt', chat, username, delivered: id });
  // Message chat mein daalna aur sab ko batana. Abhi bheja ho ya waqt par (scheduled).
  const post = (sender, chat, { cid, box, keys }, { file = null, once = false, closes = null, silent = false } = {}) => {
    // Wohi cid dobara aaye (network retry) to message double nahi hota.
    const now = Date.now();
    const { m, users, arrived } = together(() => {
      const { changes } = q(`INSERT INTO msgs (chat, sender, cid, box, keys, file, ts, expires, once, closes, silent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                             ON CONFLICT DO NOTHING`)
        .run(chat.id, sender, cid, box, keys, file, now, chat.ttl ? now + chat.ttl * 1000 : null, Number(once), closes, Number(silent));
      const m = q('SELECT * FROM msgs WHERE sender = ? AND cid = ?').get(sender, cid);
      const users = changes ? usersIn(chat.id) : [];
      return { m, users, arrived: users.filter((u) => sockets.has(u) && setDelivered(chat.id, u, m.id)) };
    });
    if (users.length) { sent++; stir(5000); pushMessage('message', m); }
    for (const u of arrived) tellDelivered(chat.id, u, m.id);
    if (!silent) for (const u of users) if (u !== sender) wake(u, chat.id); // khamosh message: notification nahi
    return m;
  };
  /** Sirf admin bolen, aur dheema group. Malik aur admins par yeh paabandi nahi. */
  const SLOW = [0, 10, 30, 60, 300, 900];
  const mayPost = (chat, username) => {
    if (chat.kind !== 'group' || runsGroup(chat, username)) return;
    if (chat.announce) fail(403, 'announce_only');
    if (chat.slow) {
      const last = q('SELECT MAX(ts) ts FROM msgs WHERE chat = ? AND sender = ?').get(chat.id, username).ts ?? 0;
      if (Date.now() - last < chat.slow * 1000) fail(429, 'slow_mode');
    }
  };
  /** Jin ka waqt aa gaya woh ab jate hain. Jo ab chat mein nahi (contact hata, group chhora) us ka message nahi jata. */
  const releaseDue = () => {
    for (const s of q('SELECT s.* FROM scheduled s JOIN users u ON u.username = s.sender WHERE s.due <= ?1 AND (u.suspended IS NULL OR u.suspended_until <= ?1) ORDER BY s.due, s.id').all(Date.now())) safely(() => { // ek ki ghalti baqi ko na roke
      const chat = findChat(s.sender, s.chat);
      let no = !chat && 'no_chat';
      try { if (chat) mayPost(chat, s.sender); } catch (e) { if (!(e instanceof HttpError)) throw e; no = e.code; }
      if (no === 'slow_mode') return; // apni bari ka intezar: message rakha rehta hai
      if (!no) post(s.sender, chat, s, { silent: !!s.silent }); // warna ab chat nahi, ya sirf admin bol sakte hain
      q('DELETE FROM scheduled WHERE id = ?').run(s.id); // pehle bheja, phir mitaya: beech mein ghalti ho to agli dafa phir jata hai, aur wohi cid double nahi hota
    });
  };
  // Story kaun dekh sakta hai: bhejne wala khud, ya woh jis ke liye lock hui aur jo ab bhi contact hai (block ya hataya hua nahi).
  const mayWatch = (s, username) => s.owner === username || (Object.hasOwn(JSON.parse(s.keys), username) && areFriends(s.owner, username));
  const storyById = (me, id) => {
    const s = Number.isSafeInteger(id) && q('SELECT * FROM stories WHERE id = ? AND expires > ?').get(id, Date.now());
    return s && mayWatch(s, me.username) ? s : fail(404, 'no_story');
  };
  // ---------- wall ----------
  /** Note aur us par sab ke nishan, aik shakhs ke liye. null: us ke paas is ki chaabi nahi (baad mein group mein aaya).
      Band lifafe ka khat (letter) waqt aane tak sirf likhne wale ko: doosron ke app ke paas khat hota hi nahi, is liye koi jaldi nahi khol sakta. */
  const noteFor = (username, n) => {
    const key = keyFor(JSON.parse(n.keys), username);
    return key ? { id: n.id, chat: n.chat, from: n.owner, ts: n.ts, edited: !!n.edited, cid: n.cid, box: n.box, key,
      ...(n.letter && (username === n.owner || n.opens <= Date.now()) && { letter: sealedFor(username, JSON.parse(n.letter)) }),
      marks: q('SELECT * FROM note_marks WHERE note = ?').all(n.id).map((m) => ({ from: m.username, ...sealedFor(username, m) })).filter((m) => m.key) } : null;
  };
  const pushNote = (id) => {
    const n = q('SELECT * FROM notes WHERE id = ?').get(id);
    for (const u of usersIn(n.chat)) {
      const note = sockets.has(u) && noteFor(u, n);
      if (note) push(u, { type: 'note', chat: n.chat, note });
    }
  };
  const noteById = (me, id) => {
    const n = Number.isSafeInteger(id) && q('SELECT * FROM notes WHERE id = ?').get(id);
    const chat = n && findChat(me.username, n.chat);
    return chat && Object.hasOwn(JSON.parse(n.keys), me.username) ? { n, chat } : fail(404, 'no_note');
  };
  const checkNote = (me, chat, body) => (typeof body.box === 'string' && body.box.length > MAX_NOTE_BOX ? fail(400, 'note_too_long') : sealedIn(me, chat, body));
  const thingsAt = (username) => q('SELECT n FROM things WHERE username = ?').get(username)?.n ?? 0;
  // ---------- roles ----------
  // owner sab kuch, aur wohi role deta hai. admin: baqi sab. moderator: reports, suspend aur log out.
  const rankOf = (u) => RANK[u.role] ?? 0;
  const mustBe = (me, role) => {
    if (!rankOf(me)) fail(403, 'not_admin');
    if (rankOf(me) < RANK[role]) fail(403, 'not_allowed');
  };
  /** Apne barabar ya apne se upar wale par koi hukm nahi chalta. */
  const under = (me, u) => { if (rankOf(u) >= rankOf(me)) fail(403, 'higher_role'); return u; };
  const setRole = (username, role) => {
    q('UPDATE users SET role = ?, is_admin = ? WHERE username = ?').run(role, Number(role === 'owner'), username);
    if (!role) q('UPDATE reports SET taken = NULL WHERE taken = ?').run(username);
    if ((RANK[role] ?? 0) < RANK.admin) bugs.leave(username);
  };
  /** Portal mein kiya hua har kaam: kis ne, kya, kis ke sath. */
  const noteDown = (me, what, target = null, more = null) => { q('INSERT INTO admin_log (ts, who, what, target, more) VALUES (?, ?, ?, ?, ?)').run(Date.now(), me.username, what, target, more); stir(); };
  /** Apni (ya apne barabar wale ki) shikayat khud dekh kar hatayi na ja sake: woh sirf owner ko jati hai. */
  const mayJudge = (me, u) => me.role === 'owner' || rankOf(me) > rankOf(u);
  const reportsFor = (me) => (rankOf(me) ? q('SELECT r.*, u.name, u.role, u.suspended, u.suspended_until AS until FROM reports r JOIN users u USING (username) WHERE r.done IS NULL ORDER BY r.id DESC').all().filter((r) => mayJudge(me, r)) : []);
  /** Report band: mitti nahi, "Done" mein jati hai. Kab, kis ne, aur kya kiya. */
  const finish = (me, id, how, days, why) => q('UPDATE reports SET done = ?, done_by = ?, how = ?, days = ?, why = ?, taken = NULL WHERE id = ? AND done IS NULL').run(Date.now(), me.username, how, days, why, id);
  /** Team ki likhi hui wajah: aik satar, ya null. */
  const whyOf = (v) => { const why = (typeof v === 'string' && v.replace(/\s+/g, ' ').trim()) || null; return why && why.length > MAX_WHY ? fail(400, 'too_long') : why; };
  // ---------- team ki khabar (news.js) ----------
  let space = { at: -Infinity, part: 0 };
  /** Kitni jagah bhar chuki. Sab files ka jor bhaari hai: minute mein aik dafa. */
  const fullness = () => {
    if (performance.now() - space.at > 60_000) space = { at: performance.now(), part: Math.max(q('SELECT COALESCE(SUM(size), 0) n FROM files').get().n, written()) / (limits.now.storageMb * MB) };
    return space.part;
  };
  const news = createNews(q, {
    together,
    may: (me, i) => (i.kind === 'reports' ? mayJudge(me, i) : rankOf(me) >= RANK.admin),
    staff: () => q('SELECT username, role FROM users WHERE role IS NOT NULL AND suspended IS NULL').all(),
    // Report, bug aur crash par khuli hui app ko pehle hi bataya ja chuka hota hai. Khatre aur server ki baat ka use yahin se pata chalta hai.
    ring: (username, kind) => { if (kind === 'security' || kind === 'server') push(username, { type: 'members' }); wake(username, 'team'); },
    open: (had) => {
      const now = Date.now();
      const free = diskFree() + minFreeMb * MB;
      return [
        ...q('SELECT r.id, r.username, r.reporter, r.reason, r.ts, r.how, u.role FROM reports r JOIN users u USING (username) WHERE r.done IS NULL').all().map((r) => ({ key: `report ${r.id}`, kind: 'reports', at: r.ts, by: r.reporter, quiet: r.how === 'again', username: r.username, role: r.role, text: r.reason.slice(0, 120) })),
        ...bugs.fresh().map((b) => ({ key: `bug ${b.id}`, kind: 'bugs', at: b.ts, by: b.username, username: b.username, text: b.text })),
        ...bugs.broken().map((c) => ({ key: `crash ${c.id}`, kind: 'crashes', at: c.ts, back: !!c.back, text: c.text })),
        ...logs.alerts(50).map((alert) => ({ key: alert.key, kind: 'security', at: alert.last, username: alert.username, alert })),
        // Backup dobara theek ban gaya ho to us ki purani ghalti khabar nahi rahi.
        ...logs.faultList().filter((f) => f.area !== 'backup' || backupFailed).map((f) => ({ key: faultKey(f.area, f.text), kind: 'server', at: f.last, area: f.area, text: f.text.slice(0, 120) })),
        // Hadd par aage peeche hoti jagah baar baar ghanti na bajaye: jab tak saaf farq na aaye, wohi khabar.
        ...(free < (had('disk') ? 1200 : 1000) * MB ? [{ key: 'disk', kind: 'server', at: now }] : []),
        ...(fullness() > (had('space') ? 0.88 : 0.9) ? [{ key: 'space', kind: 'server', at: now }] : []),
      ];
    },
  });
  const toFix = () => { const { fresh, crashes } = bugs.counts(); return fresh + crashes; };
  /** Nayi ya badli hui kharabi: khula hua portal, aur owner aur admins ki app mein ginti. */
  /** Team wale ki apni app: har qisam mein kitni nayi baatein. Naam, pata ya text yahan kabhi nahi. */
  const teamFor = (me, brief) => { safely(() => news.look()); return { news: news.groupsFor(me.username), ...(!brief && { kinds: news.kindsFor(me), off: news.offOf(me.username) }) }; };
  const tellTeam = () => { stir(); pushAll(q("SELECT username FROM users WHERE role IN ('owner', 'admin')").all().map((u) => u.username), { type: 'members' }); safely(() => news.look()); };
  const onlineNow = () => JSON.stringify([...sockets.keys()].filter(isOnline));
  /** Portal ko account ki sirf yeh baatein. Email chhupi hui; moderator ko sirf hai ya nahi. noted: team ke notes hain jo main parh sakta hoon. */
  const accountsFor = (me, list) => {
    const noted = new Set(q('SELECT DISTINCT username FROM staff_notes WHERE username IN (SELECT value FROM json_each(?))').all(JSON.stringify(list.map((u) => u.username))).map((r) => r.username));
    return list.map(({ email, ...u }) => ({ ...u, noted: noted.has(u.username) && mayRead(me, u), ...(mailer.on && { mail: rankOf(me) < RANK.admin ? !!email : !!email && maskEmail(email) }) }));
  };
  const bookPage = (page, url) => changed([{ ...page, names: portal.names(page.rows.map((r) => r.username)) }], url.searchParams.get('have'));
  const mayRead = (me, n) => n.username !== me.username && mayJudge(me, n);
  /** Sab users ke liye admin ka paigham. null: koi nahi, ya waqt guzar gaya. */
  const announcement = () => {
    const kept = q("SELECT value FROM meta WHERE key = 'announcement'").get();
    const a = kept && JSON.parse(kept.value);
    return a && (a.until === null || a.until > Date.now()) ? a : null;
  };
  /** Admin ke portal ke liye login kaafi nahi, password dobara (admin-open). Har kaam se muddat aage barhti hai; chhora hua computer khud band ho jata hai. */
  const portalOf = (req) => sessionHash(req).toString('hex');
  const requireStaff = (me, req, role = 'moderator') => {
    mustBe(me, role);
    const id = portalOf(req);
    if (!(portals.get(id)?.until > Date.now())) fail(403, 'admin_locked');
    openPortal(id, me);
    endSuspensions();
  };
  const openPortal = (id, me) => portals.set(id, { who: me.username, until: Date.now() + PORTAL_MS, seen: Date.now() });
  /** Is waqt portal mein kaun hai: taake do log aik hi kaam na karein. Jis ne apna online chhupaya, us ka yeh bhi nahi. */
  const inPortal = () => [...new Set([...portals.values()].filter((p) => p.seen > Date.now() - HERE_MS).map((p) => p.who))].filter((u) => rankOf(q('SELECT role FROM users WHERE username = ?').get(u) ?? {}) && !hidesPresence(u));
  const inviteId = (hash) => Buffer.from(hash).toString('hex').slice(0, 16);
  /** Us ke har device se log out. */
  const endAll = (username) => {
    q('DELETE FROM sessions WHERE username = ?').run(username);
    for (const ws of sockets.get(username) ?? []) ws.close(4001);
  };
  const requireOther = (me, username) => {
    if (!isUsername(username) || username === me.username) fail(400, 'bad_username');
    return q('SELECT * FROM users WHERE username = ?').get(username) ?? fail(404, 'no_user');
  };
  /** Malik ja raha hai (ya ja chuka): group pehle admin ka, admin na ho to sab se purane member ka. Koi bacha hi nahi to group khatam.
      App bhi yehi qaida khud jaanchti hai (takeOver), server apni marzi ka malik nahi bana sakta. Jawab: jo files ab kisi ki nahi. */
  const passOn = (chat, leaving = null) => {
    const left = q('SELECT username FROM chat_members WHERE chat = ? ORDER BY rowid').all(chat.id).map((r) => r.username).filter((u) => u !== leaving);
    if (!left.length) {
      const files = q('SELECT id FROM files WHERE chat = ?').all(chat.id);
      q('DELETE FROM chats WHERE id = ?').run(chat.id);
      return files;
    }
    const admins = adminsOf(chat).filter((a) => left.includes(a));
    const heir = admins[0] ?? left[0];
    q('UPDATE chats SET owner = ?, admins = ? WHERE id = ?').run(heir, JSON.stringify(admins.filter((a) => a !== heir)), chat.id);
    return [];
  };
  // Is se pehle ke server par jo groups be-malik reh gaye.
  safely(() => dropFiles(together(() => q("SELECT * FROM chats WHERE kind = 'group' AND (owner IS NULL OR id NOT IN (SELECT chat FROM chat_members))").all().flatMap((c) => passOn(c)))));
  const eraseUser = (username) => {
    calls.leave(username);
    rooms.leave(username);
    const affected = visibleTo(username);
    dropFiles(together(() => {
      const files = q(`SELECT id FROM files WHERE owner = ?1 OR chat IN
                       (SELECT c.id FROM chats c JOIN chat_members m ON m.chat = c.id WHERE c.kind = 'direct' AND m.username = ?1)`).all(username);
      for (const c of q("SELECT c.* FROM chats c JOIN chat_members m ON m.chat = c.id WHERE c.kind = 'group' AND m.username = ?").all(username)) {
        if (c.owner === username) files.push(...passOn(c, username));
        else if (adminsOf(c).includes(username)) q('UPDATE chats SET admins = ? WHERE id = ?').run(JSON.stringify(adminsOf(c).filter((a) => a !== username)), c.id);
      }
      q(`DELETE FROM chats WHERE kind = 'direct' AND id IN (SELECT chat FROM chat_members WHERE username = ?)`).run(username);
      q('UPDATE reports SET taken = NULL WHERE taken = ?').run(username);
      bugs.leave(username);
      bugs.gone(username);
      q('DELETE FROM users WHERE username = ?').run(username);
      logs.forget(username);
      return files;
    }));
    textOf.delete(username);
    for (const ws of sockets.get(username) ?? []) ws.close(4001);
    pushAll(affected, { type: 'members' });
  };

  // ---------- email ----------
  const mailer = createMailer(mail, (text) => report('warning', 'email', text));
  const mailed = () => {
    const day = utcDay(Date.now());
    return { today: q('SELECT sent FROM mails WHERE day = ?').get(day)?.sent ?? 0, month: q('SELECT COALESCE(SUM(sent), 0) n FROM mails WHERE day >= ?').get(`${day.slice(0, 8)}01`).n };
  };
  /** must: password bhoolne wale ka code. Aakhri 20 emails sirf us ke liye bachti hain, warna naye accounts sab kha jate. */
  const roomFor = (n, most, must) => !most || n < most - (must ? 0 : Math.min(20, Math.ceil(most / 5)));
  const mayMail = (must) => { const { today, month } = mailed(); return roomFor(today, mailer.daily, must) && roomFor(month, mailer.monthly, must); };
  const sendMail = async (kind, to, facts) => {
    const day = utcDay(Date.now());
    q('INSERT INTO mails VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET sent = sent + 1').run(day);
    let why = null;
    const gone = await mailer.send(kind, to, facts, token(16), (w) => { why = w; });
    if (closing) return gone;
    if (!gone) q('UPDATE mails SET sent = sent - 1 WHERE day = ?').run(day);
    logs.mail(kind, facts.who || null, maskEmail(to), why);
    return gone;
  };
  /** Khabar (password badla, email badli): na ja sake to kaam nahi rukta. */
  const notice = (kind, to, facts) => { if (mailer.on && to && mayMail(true)) sendMail(kind, to, facts).catch((e) => fault(e, 'email')); };
  const noMoreToday = (must) => { // kab dobara: aglay din (UTC), ya maheene ki hadd ho to aglay maheene
    const now = new Date(Date.now());
    const day = roomFor(mailed().month, mailer.monthly, must) ? [now.getUTCMonth(), now.getUTCDate() + 1] : [now.getUTCMonth() + 1, 1];
    fail(429, 'mail_limit', { wait: Date.UTC(now.getUTCFullYear(), ...day) - now });
  };
  /** Code maangne ki raftaar, us cheez par jo likhi gayi: account ho ya na ho, jawab aik jaisa. Wapas milta hai: "yeh na gino", jab email gayi hi nahi. */
  const paced = (req, what) => {
    if (!mailer.on) fail(404, 'not_found');
    const near = clientIp(req);
    const key = `${sha256(what).toString('base64url')}|${near}`;
    const full = (k, most) => (tries(k) >= most ? attempts.get(k).reset - Date.now() : 0);
    const soon = full(`code-wait|${key}`, 1);
    if (soon) fail(429, 'code_wait', { wait: soon });
    const counts = new Map([[`code-hour|${key}`, CODES_HOUR], [`code-day|${key}`, CODES_DAY], [`code-ip|${wideOf(near)}`, 100], [`code-ip|${near}`, 40]]); // IPv4 par aakhri do aik hi hain: chhoti hadd
    const wait = Math.max(...[...counts].map(([k, most]) => full(k, most)));
    if (wait) fail(429, 'code_many', { wait });
    limit(`code-wait|${key}`, Infinity, CODE_WAIT);
    for (const k of counts.keys()) limit(k, Infinity, k.startsWith('code-hour') ? 3_600_000 : DAY);
    return () => { for (const k of counts.keys()) if (tries(k)) attempts.get(k).n--; };
  };
  /** Kitni der baad jagah banegi; 0: abhi hai. rows: din bhar ke, naye pehle. */
  const tooMany = (rows) => Math.max(0, ...[[CODES_HOUR, 3_600_000], [CODES_DAY, DAY]].map(([most, ms]) => (rows[most - 1] ? rows[most - 1].ts + ms - Date.now() : 0)));
  /** Is pate par aaj kitne gaye, chahe kahin se bhi maange gaye hon. */
  const addressFull = (email) => tooMany(q("SELECT ts FROM codes WHERE email = ? AND kind != 'reset' AND ts > ? ORDER BY ts DESC").all(email, Date.now() - DAY));
  /** Is account ko kitne. Jane pehchane device ki ginti alag: koi aur maang maang kar asal malik ka mauqa khatam na kar de. */
  const accountFull = (username, device) => tooMany(q("SELECT ts FROM codes WHERE username = ? AND kind = 'reset' AND code IS NOT NULL AND device IS ? AND ts > ? ORDER BY ts DESC").all(username, device, Date.now() - DAY));
  const codeHash = (ticket, code) => createHmac('sha256', ticket).update(code).digest();
  /** Jawab mein ticket browser ko, aur code sirf email mein. code khaali: aisa ticket jis ka koi code nahi. */
  const newTicket = (kind, { username = null, email = null, device = null, code = null, ms = CODE_MS }) => {
    const ticket = token(24);
    q('INSERT INTO codes (ticket, kind, username, email, device, code, ts, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(sha256(ticket), kind, username, email, device, code && codeHash(ticket, code), Date.now(), Date.now() + ms);
    return ticket;
  };
  const newCode = () => String(randomInt(1_000_000)).padStart(6, '0');
  const ticketRow = (kind, ticket) => (typeof ticket === 'string' && ticket.length < 100
    && q('SELECT * FROM codes WHERE ticket = ? AND kind = ? AND expires > ? AND tries < ?').get(sha256(ticket), kind, Date.now(), CODE_TRIES)) || fail(400, 'code_over');
  const spent = (row) => q('UPDATE codes SET expires = 0 WHERE ticket = ?').run(row.ticket);
  /** Sahi code aik hi dafa chalta hai, aur 5 ghalat ke baad woh bhi nahi. */
  const checkCode = (req, kind, { ticket, code }) => {
    limit(`code-try|${clientIp(req)}`, 60);
    const row = ticketRow(kind, ticket);
    q('UPDATE codes SET tries = tries + 1 WHERE ticket = ?').run(row.ticket);
    const good = typeof code === 'string' && /^\d{6}$/.test(code) && timingSafeEqual(codeHash(ticket, code), row.code ? Buffer.from(row.code) : Buffer.alloc(32));
    if (!good) { watch(req, 'wrong-code', row.username); fail(403, 'bad_code', { left: CODE_TRIES - 1 - row.tries }); }
    spent(row);
    return row;
  };
  /** Naye pate par code. Pata kisi aur ka ho to maangne wale ko pata nahi chalta, khabar us pate ke malik ko jati hai. */
  const codeTo = async (kind, email, username) => {
    const wait = addressFull(email);
    if (wait) fail(429, 'code_many', { wait });
    if (!mayMail(false)) noMoreToday(false);
    const taken = q('SELECT username FROM users WHERE email = ?').get(email);
    const code = newCode();
    const ticket = newTicket(kind, { username, email, code: taken ? null : code });
    if (await (taken ? sendMail('have', email, { who: taken.username }) : sendMail(kind, email, { who: username ?? '', code }))) return { ticket };
    q('DELETE FROM codes WHERE ticket = ?').run(sha256(ticket));
    fail(409, 'mail_failed');
  };
  /** Purani chabi gayi: is account ko us se band ki hui koi cheez ab nahi khulegi. Contacts, naam aur role rehte hain; groups mein dobara manzoori lagti hai
      (warna group ki maloomat us ke liye band hi rehti). Doston ke paas us ke purane messages waise hi rehte hain. */
  const startOver = (username) => {
    const files = [];
    const tell = new Set(visibleTo(username));
    const without = (keys) => { const all = JSON.parse(keys); delete all[username]; return JSON.stringify(all); };
    const runners = [];
    for (const c of q("SELECT c.* FROM chats c JOIN chat_members m ON m.chat = c.id WHERE c.kind = 'group' AND m.username = ?").all(username)) {
      if (c.owner === username) files.push(...passOn(c, username));
      else if (adminsOf(c).includes(username)) q('UPDATE chats SET admins = ? WHERE id = ?').run(JSON.stringify(adminsOf(c).filter((a) => a !== username)), c.id);
      q('DELETE FROM chat_members WHERE chat = ? AND username = ?').run(c.id, username);
      const now = q('SELECT * FROM chats WHERE id = ?').get(c.id);
      if (!now) continue;
      q('INSERT OR IGNORE INTO group_requests (chat, username, ts) VALUES (?, ?, ?)').run(c.id, username, Date.now());
      for (const u of [now.owner, ...adminsOf(now)]) runners.push([u, c.id]);
    }
    q('UPDATE chat_members SET since = (SELECT COALESCE(MAX(id), 0) FROM msgs) WHERE username = ?').run(username);
    files.push(...q('SELECT file AS id FROM stories WHERE owner = ? AND file IS NOT NULL').all(username));
    q('DELETE FROM stories WHERE owner = ?').run(username);
    q('DELETE FROM scheduled WHERE sender = ?').run(username);
    q('DELETE FROM things WHERE username = ?').run(username);
    for (const n of q('SELECT id, keys FROM notes WHERE EXISTS (SELECT 1 FROM json_each(notes.keys) WHERE key = ?)').all(username)) q('UPDATE notes SET keys = ? WHERE id = ?').run(without(n.keys), n.id);
    // Doston ki photo aur status: chabi hatane se un ki app nayi key maan kar dobara band karti hai.
    for (const u of tell) {
      const kept = q('SELECT profile FROM users WHERE username = ?').get(u)?.profile;
      if (!kept) continue;
      const p = JSON.parse(kept);
      if (Object.hasOwn(JSON.parse(p.keys), username)) q('UPDATE users SET profile = ? WHERE username = ?').run(JSON.stringify({ ...p, keys: without(p.keys) }), u);
    }
    q('UPDATE users SET profile = NULL WHERE username = ?').run(username);
    return { files, tell, runners };
  };

  /** Yeh naam aur invite naya account bana sakte hain? */
  const mayJoin = ({ invite, username }) => {
    const isFirst = !q('SELECT 1 FROM users LIMIT 1').get(); // pehla account owner hai, is liye invite hamesha zaroori
    const found = findInvite(invite);
    if (!found && (isFirst || setting('join') !== 'open')) fail(403, 'bad_invite');
    if (!isUsername(username)) fail(400, 'bad_username');
    if (isBuiltIn(username) || q('SELECT 1 FROM users WHERE username = ?').get(username)) fail(409, 'username_taken');
    if (q('SELECT COUNT(*) n FROM users').get().n >= limits.now.accounts) fail(507, 'server_full');
    return { isFirst, found };
  };

  // ---------- API ----------
  const open = {
    // Login page ko batata hai ke invite chahiye ya nahi.
    'GET /api/info'() {
      const some = !!q('SELECT 1 FROM users LIMIT 1').get();
      return { join: some ? setting('join') : 'invite', mail: some && mailer.on }; // pehla account code ke baghair: email ki setting ghalat ho to bhi server chal pare
    },

    // Android app poochti hai ke us se naya version aaya ya nahi. File: /enclave.apk
    'GET /api/app': () => phoneApp.newest(),

    'POST /api/salt'({ body, req }) {
      limit(`salt|${clientIp(req)}`, 60);
      if (!isUsername(body.username)) fail(400, 'bad_username');
      const row = q('SELECT salt FROM users WHERE username = ?').get(body.username);
      return {
        salt: row?.salt ??
          createHmac('sha256', saltSecret).update(body.username).digest().subarray(0, 16).toString('base64url'),
      };
    },

    /** Naye account se pehle email par code. Naam aur invite yahin dekh lete hain, taake email zaya na ho. */
    async 'POST /api/signup-code'({ body, req }) {
      limit(`signup|${clientIp(req)}`, 30);
      const email = tidyEmail(body.email);
      mayJoin(body);
      if (!isEmail(email)) fail(400, 'bad_email');
      const uncount = paced(req, `signup|${email}`);
      return codeTo('signup', email, null).catch((e) => { uncount(); throw e; });
    },

    'POST /api/signup'({ body, req, res }) {
      limit(`signup|${clientIp(req)}`, 30);
      const { username, salt, authKey, publicKey, wrappedKey } = body;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const { isFirst, found } = mayJoin(body);
      if (!name || name.length > 40) fail(400, 'bad_name');
      if (!isB64(salt, 16) || !isB64(authKey, 32) || !isB64(publicKey, 32) || !isB64Max(wrappedKey, 200)) {
        fail(400, 'bad_request');
      }
      const email = mailer.on && !isFirst ? checkCode(req, 'signup', body).email : null;
      if (email && q('SELECT 1 FROM users WHERE email = ?').get(email)) fail(400, 'code_over'); // is dauran kisi ne le liya
      limit(`new|${clientIp(req)}`, 10, 3_600_000);
      limit('new', 300, 3_600_000);
      q(`INSERT INTO users (username, name, is_admin, role, salt, auth_hash, public_key, wrapped_key, joined, email)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(username, name, isFirst ? 1 : 0, isFirst ? 'owner' : null, salt, sha256(authKey), publicKey, wrappedKey, Date.now(), email);
      watch(req, 'signup', username);
      startSession(req, res, username);
      if (found) q('DELETE FROM invites WHERE hash = ?').run(found.hash);
      if (found?.inviter && friendsOf(found.inviter).length < MAX_CONTACTS) befriend(username, found.inviter);
      return { ok: true };
    },

    'POST /api/login'({ body, req, res }) {
      const { username, authKey } = body;
      if (!isUsername(username) || !isB64(authKey, 32)) fail(401, 'bad_login');
      const wrong = mayTry(req, username);
      endSuspensions();
      const u = q('SELECT * FROM users WHERE username = ?').get(username);
      const ok = timingSafeEqual(sha256(authKey), u ? Buffer.from(u.auth_hash) : Buffer.alloc(32));
      if (!u || !ok) { wrong.forEach(missed); watch(req, 'wrong', u?.username); fail(401, 'bad_login'); }
      if (u.suspended) { watch(req, 'suspended', username); fail(403, 'suspended', { until: u.suspended_until, why: u.suspended_why }); } // sahi password ke baad hi: warna koi bhi pooch leta ke kaun roka hua hai
      limit(`signin|${username}`, 60); // sahi password: sirf be-hisaab sessions na banein
      watch(req, 'login', username, !!deviceOf(req, username));
      startSession(req, res, username);
      return { publicKey: u.public_key, wrappedKey: u.wrapped_key };
    },

    'POST /api/logout'({ req, res }) {
      const h = sessionHash(req);
      if (h) {
        q('DELETE FROM sessions WHERE hash = ?').run(h);
        for (const set of sockets.values()) {
          for (const ws of set) if (ws.sessionHash.equals(h)) ws.close(4001);
        }
      }
      res.setHeader('Set-Cookie', cookie(req, '', 0));
      return { ok: true };
    },

    // ---------- password bhool gaya ----------
    /** who: username ya email. Aisa account ho ya na ho, us par email ho ya na ho: jawab hamesha aik jaisa, aur email peeche se jati hai. */
    'POST /api/forgot'({ body, req }) {
      const who = tidyEmail(body.who);
      if (!isUsername(who) && !isEmail(who)) fail(400, 'bad_who');
      if (mailer.on && !mayMail(true)) noMoreToday(true);
      const uncount = paced(req, `reset|${who}`);
      if (mailer.failed()) uncount(); // email ka nizaam band hai: sab ke liye aik jaisa, warna pata chal jata ke yeh account hai
      const u = who.includes('@') ? q('SELECT username, email FROM users WHERE email = ?').get(who) : q('SELECT username, email FROM users WHERE username = ?').get(who);
      const known = u && (Array.isArray(body.devices) ? body.devices.slice(0, 10) : []).find((id) => typeof id === 'string' && q('SELECT 1 FROM shares WHERE id = ? AND username = ?').get(id, u.username));
      if (!u?.email || accountFull(u.username, known ?? null)) return { ticket: newTicket('reset', { device: known ?? null }) };
      const code = newCode();
      const ticket = newTicket('reset', { username: u.username, device: known ?? null, code });
      setImmediate(() => { if (!closing) sendMail('reset', u.email, { who: u.username, code }).then((gone) => { if (!gone && !closing) q('UPDATE codes SET code = NULL WHERE ticket = ?').run(sha256(ticket)); }).catch((e) => fault(e, 'email')); }); // na gayi: ginti mein nahi
      return { ticket };
    },
    /** Code sahi: naye password ki ijazat, aur is device par rakhi hui chabi ka doosra aadha. */
    'POST /api/forgot-code'({ body, req }) {
      const row = checkCode(req, 'reset', body);
      endSuspensions();
      const u = q('SELECT * FROM users WHERE username = ?').get(row.username);
      if (u.suspended) fail(403, 'suspended', { until: u.suspended_until, why: u.suspended_why });
      const device = q('SELECT id, share FROM shares WHERE id = ? AND username = ?').get(row.device, u.username) ?? null;
      return { ticket: newTicket('proved', { username: u.username, device: row.device, ms: PROOF_MS }), username: u.username, publicKey: u.public_key, device };
    },
    /** Naya password. publicKey wohi: chabi is device ke paas thi, purane messages khulte rahenge. Doosri ho to app pehle bata chuki hai (fresh). */
    'POST /api/reset'({ body, req, res }) {
      limit(`reset|${clientIp(req)}`, 30);
      const { salt, authKey, publicKey, wrappedKey } = body;
      if (!isB64(salt, 16) || !isB64(authKey, 32) || !isB64(publicKey, 32) || !isB64Max(wrappedKey, 200)) fail(400, 'bad_request');
      const row = ticketRow('proved', body.ticket);
      endSuspensions();
      const u = q('SELECT * FROM users WHERE username = ?').get(row.username);
      if (u.suspended) fail(403, 'suspended', { until: u.suspended_until, why: u.suspended_why });
      const kept = publicKey === u.public_key;
      if (!kept && body.fresh !== true) fail(400, 'bad_request');
      // Settings se aaya jahan login hai: woh login rehta hai. Baqi har jagah se log out.
      const here = kept && currentUser(req)?.username === u.username ? sessionHash(req) : null;
      const over = together(() => {
        const lost = kept ? null : startOver(u.username);
        q('UPDATE users SET salt = ?, auth_hash = ?, public_key = ?, wrapped_key = ? WHERE username = ?').run(salt, sha256(authKey), publicKey, wrappedKey, u.username);
        q('UPDATE codes SET expires = 0 WHERE username = ?').run(u.username);
        q('DELETE FROM sessions WHERE username = ? AND hash IS NOT ?').run(u.username, here);
        q('DELETE FROM shares WHERE username = ? AND id IS NOT ?').run(u.username, kept ? row.device : null);
        return lost;
      });
      for (const [k, p] of portals) if (p.who === u.username) portals.delete(k);
      for (const ws of sockets.get(u.username) ?? []) if (!here || !ws.sessionHash.equals(here)) ws.close(4001);
      watch(req, 'reset', u.username);
      if (!here) startSession(req, res, u.username);
      if (over) {
        dropFiles(over.files);
        pushAll(over.tell, { type: 'members' });
        for (const [who, chat] of over.runners) wake(who, chat, `join:${chat}`);
      }
      notice('password', u.email, { who: u.username });
      return { ok: true };
    },
  };

  const secured = {
    'GET /api/me'({ me, req, res, url }) {
      const renew = extendSession(req, res);
      // brief: sirf notification banane ke liye, photos aur messages ke baghair.
      const brief = url.searchParams.has('brief');
      // since: app ke paas is nishan tak ki list hai. Jo tab se nahi badla us ki sirf khabar jati hai ke wohi hai.
      const base = url.searchParams.get('since');
      const ownToo = url.searchParams.has('self'); // purani app apni chat nahi janti: usay milti to us ki list na khulti
      const since = brief ? null : events.since(base);
      const same = (key) => since !== null && !events.changed(key, since);
      const arrived = [];
      // Notification sirf un messages ki jo khamosh nahi bheje gaye.
      const loudest = (c) => q(`SELECT id, sender AS "from", ts FROM msgs WHERE chat = ? AND id > ? AND ${NOT_HIDDEN} AND NOT silent AND NOT gone ORDER BY id DESC LIMIT 1`).get(c.id, c.since, me.username) ?? null;
      const asking = (chat) => {
        const list = q('SELECT username, ts FROM group_requests WHERE chat = ? ORDER BY ts').all(chat);
        return { asking: list.map((r) => r.username), askedAt: list.at(-1)?.ts ?? 0 };
      };
      const chats = together(() => q(`SELECT c.*, m.since, m.read_id FROM chats c JOIN chat_members m ON m.chat = c.id
                       WHERE m.username = ?`).all(me.username).filter((c) => findChat(me.username, c.id) && (ownToo || !isOwn(c.id))).map((c) => {
        const unread = q(`SELECT COUNT(*) n FROM msgs WHERE chat = ? AND sender != ? AND id > ? AND id > ? AND NOT gone AND ${NOT_HIDDEN}${brief ? ' AND NOT silent' : ''}`)
          .get(c.id, me.username, c.read_id, c.since, me.username).n;
        if (same(`chat ${c.id}`)) return { id: c.id, same: true, unread };
        const newest = q(`SELECT * FROM msgs WHERE chat = ? AND id > ? AND ${NOT_HIDDEN}${withGone(url)} ORDER BY id DESC LIMIT 1`).get(c.id, c.since, me.username);
        if (newest && setDelivered(c.id, me.username, newest.id)) arrived.push([c.id, newest.id]);
        const info = c.info && JSON.parse(c.info);
        return {
          id: c.id, kind: c.kind, owner: c.owner, ttl: c.ttl ?? 0, admins: adminsOf(c), announce: !!c.announce, slow: c.slow ?? 0,
          ...(c.kind === 'group' && runsGroup(c, me.username) ? asking(c.id) : {}),
          info: brief ? null : info && { from: info.from, ...sealedFor(me.username, info) },
          members: q('SELECT username, read_id AS read, delivered_id AS delivered FROM chat_members WHERE chat = ?').all(c.id)
            .map((m) => ({ ...m, read: readSeenBy(me.username, m.username) ? m.read : 0 })),
          unread,
          pinned: brief ? [] : pinsOf(me.username, c.id, c.since),
          last: brief ? loudest(c) : newest ? messageFor(me.username, newest) : null,
        };
      }));
      for (const [chat, id] of arrived) tellDelivered(chat, me.username, id);
      const profile = me.profile && JSON.parse(me.profile);
      const links = linksOf(me.username);
      const friends = new Set(links.filter((l) => l.state === 'friends').map((l) => l.peer));
      const blocked = new Set(links.filter((l) => l.state === 'blocked').map((l) => l.peer));
      const nameOf = (l) => ({ username: l.peer, name: q('SELECT name FROM users WHERE username = ?').get(l.peer).name, ts: l.ts });
      const pending = (mine) => links.filter((l) => l.state === 'pending' && (l.by === me.username) === mine).map(nameOf);
      const sameMe = same(`user ${me.username}`);
      return {
        ...(!brief && { token: events.token() }), ...(since !== null && { base }),
        me: {
          username: me.username, name: me.name, role: me.role, publicKey: me.public_key,
          ...(sameMe ? { same: true } : { profile: brief ? null : sealedFor(me.username, profile) }), profileFor: profile ? Object.keys(JSON.parse(profile.keys)) : [],
          hidePresence: !!me.hide_presence, noReceipts: !!me.no_receipts, hideTyping: !!me.no_typing,
          ...(mailer.on && !brief && { email: me.email }), // na ho to app email ka zikr nahi karti
        },
        ...(renew && !res && { renew }), ...(brief ? { call: ringNow(me.username) } : { relay: relay.on }),
        ttlDays: limits.now.messageDays, maxFile: MAX_FILE, vapid: pusher.publicKey, ...(!brief && { things: thingsAt(me.username) }),
        canInvite: rankOf(me) >= RANK.admin || setting('join') === 'open',
        reports: reportsFor(me).length, bugs: { ...bugs.newsOf(me.username), waiting: rankOf(me) < RANK.admin ? 0 : toFix() }, announcement: brief ? null : announcement(),
        ...(me.role && { team: teamFor(me, brief) }),
        members: [...visibleTo(me.username)].map((name) => q('SELECT * FROM users WHERE username = ?').get(name)).map((u) => ({
          username: u.username, name: u.name, publicKey: u.public_key, friend: friends.has(u.username),
          ...(same(`user ${u.username}`) ? { same: true } : { profile: brief || blocked.has(u.username) ? null : sealedFor(me.username, u.profile && JSON.parse(u.profile)) }),
          // Online aur last seen sirf contacts ko.
          ...(friends.has(u.username) && !u.hide_presence && !me.hide_presence ? { online: isOnline(u.username), lastSeen: u.last_seen } : {}),
        })),
        requests: pending(false), sent: pending(true),
        blocked: links.filter((l) => l.state === 'blocked' && l.by === me.username).map(nameOf),
        chats,
      };
    },

    // Settings > About. GitHub ka jawab ghanta bhar yaad rehta hai, chahe kitne log kholein.
    'GET /api/about': () => about(),

    'GET /api/messages'({ me, url }) {
      const id = url.searchParams.get('chat');
      if (id?.split(':').includes(me.username) && !q('SELECT 1 FROM chats WHERE id = ?').get(id)) return { messages: [], more: false };
      const chat = requireChat(me, id);
      const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
      const rows = q(`SELECT * FROM msgs WHERE chat = ? AND id > ? AND id < ? AND ${NOT_HIDDEN}${withGone(url)} ORDER BY id DESC LIMIT ?`)
        .all(chat.id, chat.since, before, me.username, PAGE + 1);
      return { messages: rows.slice(0, PAGE).reverse().map((m) => messageFor(me.username, m)), more: rows.length > PAGE };
    },

    // Chat ki files, nayi pehle ya bari pehle (sort=size). Server ko sirf itna pata hai ke message ke sath file hai aur kitni bari: photo hai ya kuch aur, yeh app kholne par dekhti hai.
    // Ek dafa wali photo yahan nahi aati. before aur size: pichhle safhe ki aakhri file.
    'GET /api/files'({ me, url }) {
      const id = url.searchParams.get('chat');
      if (id?.split(':').includes(me.username) && !q('SELECT 1 FROM chats WHERE id = ?').get(id)) return { files: [], more: false };
      const chat = requireChat(me, id);
      const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
      const rows = url.searchParams.get('sort') === 'size'
        ? q(`SELECT msgs.*, f.size FROM msgs JOIN files f ON f.id = msgs.file WHERE msgs.chat = ? AND msgs.id > ? AND msgs.file IS NOT NULL AND NOT msgs.once
             AND (f.size, msgs.id) < (?, ?) AND ${NOT_HIDDEN} ORDER BY f.size DESC, msgs.id DESC LIMIT ?`)
          .all(chat.id, chat.since, Number(url.searchParams.get('size')) || Number.MAX_SAFE_INTEGER, before, me.username, PAGE + 1)
        : q(`SELECT msgs.*, f.size FROM msgs JOIN files f ON f.id = msgs.file WHERE msgs.chat = ? AND msgs.id > ? AND msgs.id < ? AND msgs.file IS NOT NULL AND NOT msgs.once
             AND ${NOT_HIDDEN} ORDER BY msgs.id DESC LIMIT ?`).all(chat.id, chat.since, before, me.username, PAGE + 1);
      return { files: rows.slice(0, PAGE).map((m) => ({ size: m.size, message: messageFor(me.username, m) })), more: rows.length > PAGE };
    },
    /** Kis chat ki files kitni jagah leti hain, aur meri apni kul jagah (stories aur Wall ki photos bhi isi mein). */
    'GET /api/storage'({ me }) {
      const rows = q(`SELECT msgs.chat, COUNT(*) files, SUM(f.size) bytes, SUM(CASE WHEN msgs.sender = ?1 THEN f.size ELSE 0 END) mine
                      FROM chat_members cm JOIN msgs ON msgs.chat = cm.chat AND msgs.id > cm.since JOIN files f ON f.id = msgs.file
                      WHERE cm.username = ?1 AND msgs.file IS NOT NULL AND NOT msgs.once AND NOT EXISTS (SELECT 1 FROM hidden h WHERE h.username = ?1 AND h.message = msgs.id)
                      GROUP BY msgs.chat ORDER BY bytes DESC`).all(me.username);
      return {
        chats: rows.filter((r) => findChat(me.username, r.chat)),
        used: q('SELECT COALESCE(SUM(size), 0) n FROM files WHERE owner = ?').get(me.username).n, most: limits.now.userMb * 1048576,
      };
    },

    'POST /api/send'({ me, body }) {
      limit(`send|${me.username}`, 120, 60_000);
      const chat = chatFor(me, body.chat);
      const { cid, box, keys } = sealedIn(me, chat, body);
      const file = body.file ?? null;
      if (file !== null && !q('SELECT 1 FROM files WHERE id = ? AND chat = ? AND owner = ?').get(String(file), chat.id, me.username)) {
        fail(400, 'no_file');
      }
      const { once = false, closes = null, silent = false } = body;
      if (typeof once !== 'boolean' || typeof silent !== 'boolean' || (once && file === null) || (closes !== null && !Number.isSafeInteger(closes))) fail(400, 'bad_request');
      // Retry par wohi message: paabandi dobara na lage.
      if (!q('SELECT 1 FROM msgs WHERE sender = ? AND cid = ?').get(me.username, cid)) mayPost(chat, me.username);
      return { message: messageFor(me.username, post(me.username, chat, { cid, box, keys }, { file: file && String(file), once, closes, silent })) };
    },

    // ---------- stories ----------
    'GET /api/stories'({ me }) {
      const mine = friendsOf(me.username);
      const rows = [me.username, ...mine].flatMap((u) => q('SELECT * FROM stories WHERE owner = ? AND expires > ? ORDER BY id').all(u, Date.now()));
      return {
        stories: rows.filter((s) => mayWatch(s, me.username)).map((s) => ({
          id: s.id, from: s.owner, ts: s.ts, expires: s.expires, ...sealedFor(me.username, s),
          ...(s.owner === me.username
            ? { seen: true, views: q('SELECT username, ts FROM story_views WHERE story = ? ORDER BY ts DESC').all(s.id).filter((v) => readSeenBy(me.username, v.username)) }
            : { seen: !!q('SELECT 1 FROM story_views WHERE story = ? AND username = ?').get(s.id, me.username) }),
        })),
      };
    },
    'POST /api/story'({ me, body }) {
      limit(`story|${me.username}`, 60, 3_600_000);
      const { cid, box, keys } = checkSealed(body);
      spend(me.username, { box, keys });
      const readers = Object.keys(body.keys).filter((u) => u !== me.username);
      if (!Object.hasOwn(body.keys, me.username) || readers.some((u) => !areFriends(me.username, u))) fail(403, 'not_contact');
      const file = body.file ?? null;
      if (file !== null && !q("SELECT 1 FROM files WHERE id = ? AND chat = 'stories' AND owner = ?").get(String(file), me.username)) fail(400, 'no_file');
      const now = Date.now();
      // Wohi cid dobara aaye (network retry) to story double nahi hoti.
      if (!q('SELECT 1 FROM stories WHERE owner = ? AND cid = ?').get(me.username, cid)) {
        if (q('SELECT COUNT(*) n FROM stories WHERE owner = ? AND expires > ?').get(me.username, now).n >= MAX_STORIES) fail(400, 'too_many_stories');
        q('INSERT INTO stories (owner, cid, box, keys, file, ts, expires) VALUES (?, ?, ?, ?, ?, ?, ?)').run(me.username, cid, box, keys, file && String(file), now, now + DAY);
        pushAll([me.username, ...readers], { type: 'stories' });
      }
      return { ok: true };
    },
    'POST /api/story-seen'({ me, body }) {
      const s = storyById(me, body.id);
      if (s.owner === me.username) return { ok: true };
      const { changes } = q('INSERT OR IGNORE INTO story_views VALUES (?, ?, ?)').run(s.id, me.username, Date.now());
      if (changes) {
        push(me.username, { type: 'stories' }); // mere doosre devices par bhi dekhi hui
        if (readSeenBy(s.owner, me.username)) push(s.owner, { type: 'stories' });
      }
      return { ok: true };
    },
    'POST /api/story-delete'({ me, body }) {
      const s = storyById(me, body.id);
      if (s.owner !== me.username) fail(404, 'no_story');
      q('DELETE FROM stories WHERE id = ?').run(s.id);
      if (s.file) dropFiles([{ id: s.file }]);
      pushAll(Object.keys(JSON.parse(s.keys)), { type: 'stories' });
      return { ok: true };
    },

    // ---------- wall ----------
    // Har deewar ka khulasa: kitne note, doosron ka aakhri kaun sa ("naya" ka nishan app khud banati hai),
    // aur lifafe: due: doosron ka jo aakhir mein khulne laiq hua, next: agla kab.
    'GET /api/walls'({ me }) {
      const rows = q(`SELECT n.chat, COUNT(*) AS notes, MAX(CASE WHEN n.owner != ?1 THEN n.id ELSE 0 END) AS last,
                      MAX(CASE WHEN n.owner != ?1 AND n.opens <= ?2 THEN n.opens ELSE 0 END) AS due, MIN(CASE WHEN n.opens > ?2 THEN n.opens END) AS next
                      FROM chat_members m JOIN notes n ON n.chat = m.chat
                      WHERE m.username = ?1 AND EXISTS (SELECT 1 FROM json_each(n.keys) WHERE key = ?1) GROUP BY n.chat`).all(me.username, Date.now());
      return { walls: rows.filter((r) => findChat(me.username, r.chat)), now: Date.now() }; // now: lifafa server ki ghari se khulta hai, phone ki se nahi
    },
    'GET /api/wall'({ me, url }) {
      const id = url.searchParams.get('chat');
      if (id?.split(':').includes(me.username) && !q('SELECT 1 FROM chats WHERE id = ?').get(id)) return { notes: [] };
      const chat = requireChat(me, id);
      return { notes: q('SELECT * FROM notes WHERE chat = ? ORDER BY id').all(chat.id).flatMap((n) => noteFor(me.username, n) ?? []) };
    },
    // Naya note, ya wohi cid dobara: likhne wala apna note badal raha hai (ya network retry).
    'POST /api/note'({ me, body }) {
      limit(`note|${me.username}`, 120, 60_000);
      const chat = chatFor(me, body.chat);
      const { cid, box, keys } = checkNote(me, chat, body);
      if (!Object.hasOwn(body.keys, me.username)) fail(400, 'bad_request');
      if (chat.kind === 'group' && chat.announce && !runsGroup(chat, me.username)) fail(403, 'announce_only');
      const now = Date.now();
      const file = body.file ?? null;
      if (file !== null && !q('SELECT 1 FROM files WHERE id = ? AND chat = ? AND owner = ?').get(String(file), chat.id, me.username)) fail(400, 'no_file');
      const opens = body.opens ?? null;
      let letter = null;
      if (opens !== null) {
        if (file !== null) fail(400, 'bad_request'); // photo band nahi hoti: us ki file chat ka koi bhi mangwa sakta hai
        letter = checkNote(me, chat, isObject(body.letter) ? body.letter : {});
        if (!Object.hasOwn(body.letter.keys, me.username)) fail(400, 'bad_request');
        letter = JSON.stringify({ cid: letter.cid, box: letter.box, keys: letter.keys });
      }
      const old = q('SELECT * FROM notes WHERE owner = ? AND cid = ?').get(me.username, cid);
      if (old && old.chat !== chat.id) fail(404, 'no_note');
      if (old?.opens && old.opens <= now) fail(400, 'already_open'); // log parh chuke: ab khat badla nahi ja sakta
      if (opens !== null && (!Number.isSafeInteger(opens) || opens < now + 20_000 || opens > now + MAX_SEALED)) fail(400, 'bad_time');
      if (old) {
        q('UPDATE notes SET box = ?, keys = ?, file = ?, opens = ?, letter = ?, edited = 1 WHERE id = ?').run(box, keys, file, opens, letter, old.id);
        if (old.file && old.file !== file) dropFiles([{ id: old.file }]);
      } else {
        if (body.edit === true) fail(404, 'no_note'); // is dauran utar chuka: badalne se wapas na lage
        if (q('SELECT COUNT(*) n FROM notes WHERE chat = ?').get(chat.id).n >= MAX_NOTES) fail(400, 'wall_full');
        q('INSERT INTO notes (chat, owner, cid, box, keys, ts, file, opens, letter) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(chat.id, me.username, cid, box, keys, now, file, opens, letter);
      }
      const n = q('SELECT * FROM notes WHERE owner = ? AND cid = ?').get(me.username, cid);
      pushNote(n.id);
      return { note: noteFor(me.username, n) };
    },
    // Mera nishan is note par: tick, jagah, reaction. Har shakhs ka aik, is liye do log aik sath tick karein to koi doosre ka nahi mitata.
    'POST /api/note-mark'({ me, body }) {
      limit(`note-mark|${me.username}`, 240, 60_000);
      const { n, chat } = noteById(me, body.id);
      const { cid, box, keys } = checkNote(me, chat, body);
      q('INSERT OR REPLACE INTO note_marks VALUES (?, ?, ?, ?, ?)').run(n.id, me.username, cid, box, keys);
      pushNote(n.id);
      return { ok: true };
    },
    // Utarna: likhne wala, ya group mein malik aur admin.
    'POST /api/note-delete'({ me, body }) {
      const { n, chat } = noteById(me, body.id);
      if (n.owner !== me.username && !(chat.kind === 'group' && runsGroup(chat, me.username))) fail(403, 'not_owner');
      q('DELETE FROM notes WHERE id = ?').run(n.id);
      if (n.file) dropFiles([{ id: n.file }]);
      pushChat(n.chat, { type: 'note-gone', chat: n.chat, id: n.id });
      return { ok: true };
    },

    'POST /api/schedule'({ me, body }) {
      limit(`send|${me.username}`, 120, 60_000);
      const chat = chatFor(me, body.chat);
      const { cid, box, keys } = sealedIn(me, chat, body);
      const now = Date.now();
      if (!Number.isSafeInteger(body.due) || body.due < now + 30_000 || body.due > now + 30 * DAY) fail(400, 'bad_time');
      if (chat.kind === 'group' && chat.announce && !runsGroup(chat, me.username)) fail(403, 'announce_only');
      if (q('SELECT COUNT(*) n FROM scheduled WHERE sender = ?').get(me.username).n >= 100) fail(400, 'too_many_scheduled');
      q('INSERT OR IGNORE INTO scheduled (chat, sender, cid, box, keys, due, silent) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(chat.id, me.username, cid, box, keys, body.due, Number(body.silent === true));
      return { ok: true };
    },
    'GET /api/scheduled'({ me, url }) {
      const chat = requireChat(me, url.searchParams.get('chat'));
      return {
        scheduled: q('SELECT * FROM scheduled WHERE chat = ? AND sender = ? ORDER BY due').all(chat.id, me.username)
          .map((s) => ({ id: s.id, chat: s.chat, due: s.due, ...sealedFor(me.username, s) })),
      };
    },
    'POST /api/unschedule'({ me, body }) {
      if (!Number.isSafeInteger(body.id)) fail(400, 'bad_request');
      q('DELETE FROM scheduled WHERE id = ? AND sender = ?').run(body.id, me.username);
      return { ok: true };
    },

    'POST /api/edit'({ me, body }) {
      limit(`edit|${me.username}`, 60, 60_000);
      const m = messageById(body.id);
      if (m.gone) fail(404, 'no_message');
      const chat = requireChat(me, m.chat);
      if (m.sender !== me.username || m.cid !== body.cid) fail(404, 'no_message');
      const { box, keys } = sealedIn(me, chat, body);
      if (q('SELECT COUNT(*) n FROM edits WHERE message = ?').get(m.id).n >= MAX_EDITS) fail(400, 'too_many_edits');
      together(() => {
        q('INSERT INTO edits (message, box, keys, ts) VALUES (?, ?, ?, ?)').run(m.id, m.box, m.keys ?? '{}', Date.now());
        q('UPDATE msgs SET box = ?, keys = ?, edited = 1 WHERE id = ?').run(box, keys, m.id);
      });
      pushMessage('update', messageById(m.id));
      return { ok: true };
    },

    // Purani likhai: wohi cid, har shakhs ki apni chaabi. Sab se purani pehle.
    'GET /api/edits'({ me, url }) {
      const m = messageById(Number(url.searchParams.get('id')));
      if (requireChat(me, m.chat).since >= m.id) fail(404, 'no_message');
      return {
        edits: q('SELECT * FROM edits WHERE message = ? ORDER BY ts').all(m.id)
          .map((e) => ({ ts: e.ts, cid: m.cid, box: e.box, key: keyFor(JSON.parse(e.keys), me.username) })),
      };
    },

    'POST /api/react'({ me, body }) {
      limit(`react|${me.username}`, 120, 60_000);
      const m = messageById(body.id);
      if (m.gone) fail(404, 'no_message');
      const chat = requireChat(me, m.chat);
      if (chat.since >= m.id) fail(404, 'no_message');
      if (body.box?.length > MAX_REACTION) fail(400, 'bad_request');
      const sealed = body.box ? sealedIn(me, chat, body) : null;
      together(() => {
        q('DELETE FROM reactions WHERE message = ? AND username = ?').run(m.id, me.username);
        if (sealed) q('INSERT INTO reactions VALUES (?, ?, ?, ?, ?)').run(m.id, me.username, sealed.cid, sealed.box, sealed.keys);
      });
      pushMessage('update', m);
      return { ok: true };
    },

    'POST /api/pin'({ me, body }) {
      limit(`pin|${me.username}`, 60, 60_000);
      const m = messageById(body.id);
      if (m.gone) fail(404, 'no_message');
      const chat = requireChat(me, m.chat);
      if (chat.since >= m.id) fail(404, 'no_message');
      if (typeof body.pinned !== 'boolean') fail(400, 'bad_request');
      if (chat.kind === 'group' && chat.announce && !runsGroup(chat, me.username)) fail(403, 'announce_only'); // tikana bhi sab ke samne bolna hai
      if (!body.pinned) {
        q('DELETE FROM pins WHERE message = ?').run(m.id);
      } else if (!q('SELECT 1 FROM pins WHERE message = ?').get(m.id)) {
        if (q('SELECT COUNT(*) n FROM pins WHERE chat = ?').get(chat.id).n >= MAX_PINS) fail(400, 'too_many_pins');
        q('INSERT INTO pins (message, chat, by, ts) VALUES (?, ?, ?, ?)').run(m.id, chat.id, me.username, Date.now());
      }
      for (const u of usersIn(chat.id)) {
        const since = q('SELECT since FROM chat_members WHERE chat = ? AND username = ?').get(chat.id, u).since;
        push(u, { type: 'pins', chat: chat.id, pinned: pinsOf(u, chat.id, since) });
      }
      return { ok: true };
    },

    // Sirf apne liye mitana: ek ya kayi messages. Mere doosre devices ko bhi khabar.
    'POST /api/hide'({ me, body }) {
      limit(`hide|${me.username}`, 60, 60_000);
      const { ids } = body;
      if (!Array.isArray(ids) || !ids.length || ids.length > 100 || !ids.every(Number.isSafeInteger)) fail(400, 'bad_request');
      const byChat = new Map();
      for (const id of new Set(ids)) {
        const m = q('SELECT id, chat FROM msgs WHERE id = ?').get(id);
        const chat = m && findChat(me.username, m.chat);
        if (!chat || chat.since >= m.id) continue; // pehle hi mit chuka, ya kabhi dikha hi nahi
        q('INSERT OR IGNORE INTO hidden (username, message) VALUES (?, ?)').run(me.username, m.id);
        byChat.set(m.chat, [...(byChat.get(m.chat) ?? []), m.id]);
      }
      for (const [chat, list] of byChat) push(me.username, { type: 'hidden', chat, ids: list });
      return { ok: true };
    },

    // Chat sirf apne liye khali: ab tak ke saare messages mere liye "pehle ke" ho jate hain.
    'POST /api/clear'({ me, body }) {
      const chat = requireChat(me, body.chat);
      const top = q('SELECT MAX(id) id FROM msgs WHERE chat = ?').get(chat.id).id ?? 0;
      const files = isOwn(chat.id) ? q('SELECT file AS id FROM msgs WHERE chat = ? AND file IS NOT NULL').all(chat.id) : [];
      if (top > chat.since) {
        if (isOwn(chat.id)) q('DELETE FROM msgs WHERE chat = ?').run(chat.id); // koi aur parhne wala nahi: server par rakhne ki wajah bhi nahi
        q(`UPDATE chat_members SET since = ?1, read_id = MAX(read_id, ?1), delivered_id = MAX(delivered_id, ?1)
           WHERE chat = ?2 AND username = ?3`).run(top, chat.id, me.username);
        q('DELETE FROM hidden WHERE username = ? AND message IN (SELECT id FROM msgs WHERE chat = ? AND id <= ?)').run(me.username, chat.id, top);
        if (top > chat.read_id) pushReceipt(chat.id, me.username, top, top);
      }
      dropFiles(files);
      push(me.username, { type: 'chats' });
      return { ok: true };
    },

    // Poll par vote: reaction ki tarah, har shakhs ka ek. Khali box = vote wapas.
    'POST /api/vote'({ me, body }) {
      limit(`vote|${me.username}`, 120, 60_000);
      const m = messageById(body.id);
      if (m.gone) fail(404, 'no_message');
      const chat = requireChat(me, m.chat);
      if (chat.since >= m.id) fail(404, 'no_message');
      if (m.closes !== null && m.closes <= Date.now()) fail(403, 'poll_closed');
      const sealed = body.box ? sealedIn(me, chat, body) : null;
      together(() => {
        q('DELETE FROM votes WHERE message = ? AND username = ?').run(m.id, me.username);
        if (sealed) q('INSERT INTO votes VALUES (?, ?, ?, ?, ?)').run(m.id, me.username, sealed.cid, sealed.box, sealed.keys);
      });
      pushMessage('update', m);
      return { ok: true };
    },

    // Ek dafa wali photo khul gayi: ab isay dobara file nahi milti. Sab dekh lein to file server se bhi mit jati hai.
    'POST /api/open'({ me, body }) {
      const m = messageById(body.id);
      if (requireChat(me, m.chat).since >= m.id || !m.once || m.sender === me.username) fail(404, 'no_message');
      const { changes } = q('INSERT OR IGNORE INTO opened (message, username) VALUES (?, ?)').run(m.id, me.username);
      if (!changes) return { ok: true };
      const waiting = q(`SELECT 1 FROM chat_members WHERE chat = ?1 AND username != ?2 AND since < ?3
                         AND username NOT IN (SELECT username FROM opened WHERE message = ?3) LIMIT 1`).get(m.chat, m.sender, m.id);
      if (!waiting) dropFiles([{ id: m.file }]);
      pushMessage('update', m);
      return { ok: true };
    },

    // Ghaib hone ka timer. Sirf naye messages par lagta hai. Group mein malik ya admin, do logon ki chat mein koi bhi.
    'POST /api/timer'({ me, body }) {
      const chat = requireChat(me, body.chat);
      if (!TIMERS.includes(body.ttl)) fail(400, 'bad_request');
      if (chat.kind === 'group' && !runsGroup(chat, me.username)) fail(403, 'not_owner');
      q('UPDATE chats SET ttl = ? WHERE id = ?').run(body.ttl || null, chat.id);
      pushChat(chat.id, { type: 'chats' });
      return { ok: true };
    },

    // Naya password: wohi secret key naye password se lock. Baqi devices se log out.
    'POST /api/password'({ me, req, body }) {
      confirmPassword(me, body.authKey, req);
      const { salt, newAuthKey, wrappedKey } = body;
      if (!isB64(salt, 16) || !isB64(newAuthKey, 32) || !isB64Max(wrappedKey, 200)) fail(400, 'bad_request');
      q('UPDATE users SET salt = ?, auth_hash = ?, wrapped_key = ? WHERE username = ?').run(salt, sha256(newAuthKey), wrappedKey, me.username);
      const mine = sessionHash(req);
      const others = q('SELECT hash FROM sessions WHERE username = ?').all(me.username).map((s) => Buffer.from(s.hash)).filter((h) => !h.equals(mine));
      for (const h of others) q('DELETE FROM sessions WHERE hash = ?').run(h);
      for (const ws of sockets.get(me.username) ?? []) if (!ws.sessionHash.equals(mine)) ws.close(4001);
      q('UPDATE codes SET expires = 0 WHERE username = ?').run(me.username);
      q('DELETE FROM shares WHERE username = ? AND session IS NOT ?').run(me.username, mine);
      watch(req, 'password', me.username);
      notice('password', me.email, { who: me.username });
      return { ok: true, loggedOut: others.length };
    },

    // ---------- email ----------
    /** Email lagana ya badalna. Password dobara: khula chhora hua phone kisi aur ki email na laga de. */
    async 'POST /api/email-code'({ me, req, body }) {
      if (!mailer.on) fail(404, 'not_found');
      const email = tidyEmail(body.email);
      if (!isEmail(email)) fail(400, 'bad_email');
      confirmPassword(me, body.authKey, req);
      if (email === me.email) fail(400, 'same_email');
      const uncount = paced(req, `email|${me.username}`);
      return codeTo('email', email, me.username).catch((e) => { uncount(); throw e; });
    },
    'POST /api/email-set'({ me, req, body }) {
      const row = checkCode(req, 'email', body);
      if (row.username !== me.username || q('SELECT 1 FROM users WHERE email = ?').get(row.email)) fail(400, 'code_over');
      q('UPDATE users SET email = ? WHERE username = ?').run(row.email, me.username);
      q('UPDATE codes SET expires = 0 WHERE username = ?').run(me.username); // purane pate par gaya hua code ab nahi chalta
      watch(req, 'email', me.username);
      notice('moved', me.email, { who: me.username, to: maskEmail(row.email) });
      push(me.username, { type: 'chats' });
      return { email: row.email };
    },
    /** "Mera device": app apni chabi is device par band kar ke rakhti hai aur kholne ka aadha hissa yahan. Akela server ya akela device kuch nahi khol sakta. */
    'POST /api/my-device'({ me, req, body }) {
      if (!mailer.on || !me.email) fail(400, 'no_email');
      limit(`my-device|${me.username}`, 60, 3_600_000);
      const mine = sessionHash(req);
      if (typeof body.id === 'string' && q('UPDATE shares SET session = ?, ts = ? WHERE id = ? AND username = ?').run(mine, Date.now(), body.id, me.username).changes) return { id: body.id };
      const [id, share] = [token(16), token(32)];
      q('INSERT INTO shares (id, username, share, session, ts) VALUES (?, ?, ?, ?, ?)').run(id, me.username, share, mine, Date.now());
      q('DELETE FROM shares WHERE username = ?1 AND id NOT IN (SELECT id FROM shares WHERE username = ?1 ORDER BY ts DESC, rowid DESC LIMIT ?2)').run(me.username, MAX_SHARES);
      return { id, share };
    },

    // Login ki fehrist: kahan kahan login hai. id sirf pehchan ke liye hai, us se login nahi ho sakta.
    'GET /api/devices'({ me, req }) {
      const mine = sessionHash(req);
      const list = q('SELECT hash, created, device, expires FROM sessions WHERE username = ? AND expires > ? ORDER BY COALESCE(created, 0) DESC').all(me.username, Date.now());
      return { devices: list.map((s) => ({ id: Buffer.from(s.hash).toString('hex').slice(0, 16), created: s.created, device: s.device, current: Buffer.from(s.hash).equals(mine) })) };
    },
    /** Apne account ka haal: kab kahan se login hua, ghalat password, badla hua password. */
    'GET /api/my-log': ({ me }) => ({ rows: logs.mine(me.username), days: KEEP_DAYS }),
    // Aik device (id) ya apne ke ilawa sab (others) se log out. Apna device logout se hota hai.
    'POST /api/device-end'({ me, req, body }) {
      const mine = sessionHash(req);
      const all = q('SELECT hash FROM sessions WHERE username = ?').all(me.username).map((s) => Buffer.from(s.hash));
      let gone;
      if (body.others === true) gone = all.filter((h) => !h.equals(mine));
      else if (typeof body.id === 'string' && /^[0-9a-f]{16}$/.test(body.id)) gone = all.filter((h) => h.toString('hex').slice(0, 16) === body.id && !h.equals(mine));
      else fail(400, 'bad_request');
      if (body.others !== true && !gone.length) fail(404, 'not_found');
      for (const h of gone) {
        q('DELETE FROM sessions WHERE hash = ?').run(h);
        q('DELETE FROM shares WHERE session = ?').run(h); // khoya hua phone: us par rakhi chabi ab email se bhi nahi khulti
      }
      if (body.others === true) q('DELETE FROM shares WHERE username = ? AND session IS NOT ?').run(me.username, mine);
      for (const ws of sockets.get(me.username) ?? []) if (gone.some((h) => h.equals(ws.sessionHash))) ws.close(4001);
      return { ok: true, loggedOut: gone.length };
    },

    'POST /api/privacy'({ me, body }) {
      const { hidePresence, noReceipts, hideTyping = !!me.no_typing } = body;
      if (typeof hidePresence !== 'boolean' || typeof noReceipts !== 'boolean' || typeof hideTyping !== 'boolean') fail(400, 'bad_request');
      q('UPDATE users SET hide_presence = ?, no_receipts = ?, no_typing = ? WHERE username = ?')
        .run(Number(hidePresence), Number(noReceipts), Number(hideTyping), me.username);
      // Sab ki list taaza: kis ka online aur kis ke blue ticks dikhte hain, badal gaya.
      pushAll([me.username, ...visibleTo(me.username)], { type: 'chats' });
      return { ok: true };
    },

    // ---------- calls (calls.js) ----------
    /** Ghanti: sirf do doston ki apni chat mein. Pehli call se chat khud ban jati hai. */
    'POST /api/call-ring'({ me, body }) {
      const chat = chatFor(me, body.chat);
      if (chat.kind !== 'direct' || isOwn(chat.id)) fail(404, 'no_chat');
      return calls.ring(me.username, chat.id, body);
    },
    'POST /api/call-answer': ({ me, body }) => calls.answer(me.username, body),
    'POST /api/call-signal': ({ me, body }) => calls.signal(me.username, body),
    'POST /api/call-beat': ({ me, body }) => calls.beat(me.username, body),
    'POST /api/call-road': ({ me, body }) => calls.road(me.username, body),
    'POST /api/call-end': ({ me, body }) => calls.end(me.username, body),
    /** Notification banane wala hissa (sw.js) dekhta rehta hai ke ghanti ab bhi baj rahi hai. */
    'GET /api/call-now': ({ me }) => ({ call: ringNow(me.username) }),

    // ---------- group calls (rooms.js) ----------
    'POST /api/room-join'({ me, body }) {
      const chat = requireChat(me, body.chat);
      if (chat.kind !== 'group') fail(404, 'no_chat');
      return rooms.join(me.username, chat.id, body, !chat.announce || runsGroup(chat, me.username));
    },
    'POST /api/room-signal': ({ me, body }) => rooms.signal(me.username, body),
    'POST /api/room-beat': ({ me, body }) => rooms.beat(me.username, body),
    'POST /api/room-road': ({ me, body }) => rooms.road(me.username, body),
    'POST /api/room-ring': ({ me, body }) => rooms.ring(me.username, body),
    'POST /api/room-hush': ({ me, body }) => rooms.hush(me.username, body),
    'POST /api/room-leave': ({ me, body }) => rooms.out(me.username, body),

    'POST /api/read'({ me, body }) {
      const chat = requireChat(me, body.chat);
      const id = q('SELECT MAX(id) id FROM msgs WHERE chat = ? AND id <= ?')
        .get(chat.id, Number.isSafeInteger(body.id) ? body.id : 0).id;
      if (id > chat.read_id) {
        q('UPDATE chat_members SET read_id = ?1, delivered_id = MAX(delivered_id, ?1) WHERE chat = ?2 AND username = ?3')
          .run(id, chat.id, me.username);
        pushReceipt(chat.id, me.username, id, id);
        push(me.username, { type: 'read', chat: chat.id, id });
      }
      return { ok: true };
    },

    'POST /api/delete'({ me, body }) {
      const m = messageById(body.id);
      if (m.sender !== me.username) fail(404, 'no_message');
      if (m.gone) return { ok: true };
      if (isOwn(m.chat)) { // apni chat mein "mitaya gaya" kis ko batana
        q('DELETE FROM msgs WHERE id = ?').run(m.id);
        if (m.file) dropFiles([{ id: m.file }]);
        pushChat(m.chat, { type: 'deleted', chat: m.chat, id: m.id });
        return { ok: true };
      }
      // WhatsApp ki tarah jagah rehti hai: mawad, chaabiyan, file, reactions, vote, pin aur purani likhai sab mit jate hain.
      together(() => {
        q("UPDATE msgs SET box = '', keys = '{}', file = NULL, once = 0, closes = NULL, edited = 0, gone = 1 WHERE id = ?").run(m.id);
        for (const t of ['reactions', 'votes', 'pins', 'edits', 'opened']) q(`DELETE FROM ${t} WHERE message = ?`).run(m.id);
      });
      if (m.file) dropFiles([{ id: m.file }]);
      // "deleted" se notification hatti hai aur purani app message hata deti hai; nayi app us ki jagah dikhati hai.
      const copyFor = readyMessage(messageById(m.id));
      for (const u of usersIn(m.chat)) if (sockets.has(u)) push(u, { type: 'deleted', chat: m.chat, id: m.id, message: copyFor(u) });
      return { ok: true };
    },

    // Naya group, ya owner ki taraf se naam, photo aur members ki tabdeeli.
    'POST /api/group'({ me, body }) {
      limit(`group|${me.username}`, 60, 60_000);
      const { id } = body;
      if (typeof id !== 'string' || !/^g:[A-Za-z0-9_-]{22}$/.test(id)) fail(400, 'bad_request');
      const sealed = checkSealed(body);
      const wanted = Object.keys(JSON.parse(sealed.keys));
      if (!wanted.includes(me.username) || wanted.length > MAX_GROUP) fail(400, 'bad_request');
      const info = JSON.stringify({ from: me.username, ...sealed });
      const existing = q('SELECT * FROM chats WHERE id = ?').get(id);
      if (existing && (!usersIn(id).includes(me.username) || !runsGroup(existing, me.username))) fail(403, 'not_owner');
      const owner = existing?.owner ?? me.username;
      // Admin sab kuch badal sakta hai siwaye malik aur doosre admins ke. Admin sirf malik chunta hai.
      const kept = existing ? adminsOf(existing) : [];
      if (!wanted.includes(owner) || (owner !== me.username && kept.some((a) => !wanted.includes(a)))) fail(403, 'not_owner');
      let admins = kept;
      if (owner === me.username && Array.isArray(body.admins)) {
        if (!body.admins.every(isUsername) || body.admins.length > MAX_GROUP) fail(400, 'bad_request');
        admins = [...new Set(body.admins)].filter((a) => a !== owner);
      }
      admins = admins.filter((a) => wanted.includes(a));
      const before = usersIn(id);
      // Kisi ajnabi ko us ki marzi ke baghair group mein nahi dala ja sakta.
      const asking = new Set(existing ? q('SELECT username FROM group_requests WHERE chat = ?').all(id).map((r) => r.username) : []);
      for (const u of wanted) if (u !== me.username && !before.includes(u) && !asking.has(u) && !areFriends(me.username, u)) fail(403, 'not_contact');
      if (!existing) {
        if (q("SELECT COUNT(*) n FROM chats WHERE kind = 'group' AND owner = ?").get(me.username).n >= MAX_OWN_GROUPS) fail(400, 'too_many_groups');
        limit(`group-new|${me.username}`, 20, 3_600_000);
      }
      // Aik hi shakhs ko bar bar kheenchna: naye groups mein, ya usi mein jis se woh nikal gaya.
      for (const u of wanted) if (u !== me.username && !before.includes(u) && !asking.has(u)) limit(`group-add|${me.username}|${u}`, 20, 3_600_000);
      spend(me.username, { box: sealed.box, keys: '' });
      if (existing) q('UPDATE chats SET info = ?, admins = ? WHERE id = ?').run(info, JSON.stringify(admins), id);
      else q("INSERT INTO chats (id, kind, owner, info, admins) VALUES (?, 'group', ?, ?, ?)").run(id, me.username, info, JSON.stringify(admins));

      // Naya member sirf apne aane ke baad ke messages dekhta hai.
      const since = q('SELECT COALESCE(MAX(id), 0) id FROM msgs').get().id;
      for (const u of wanted) {
        q('INSERT OR IGNORE INTO chat_members (chat, username, since, read_id, delivered_id) VALUES (?1, ?2, ?3, ?3, ?3)').run(id, u, since);
      }
      for (const u of before) if (!wanted.includes(u)) q('DELETE FROM chat_members WHERE chat = ? AND username = ?').run(id, u);
      for (const u of wanted) q('DELETE FROM group_requests WHERE chat = ? AND username = ?').run(id, u);
      for (const u of new Set([...before, ...wanted])) push(u, { type: 'chats' });
      rooms.check(id); // nikala gaya shakhs group ki call mein ho to wahan se bhi
      return { ok: true };
    },

    // Sirf admin bolen / dheema group. Malik ya admin.
    'POST /api/group-settings'({ me, body }) {
      const chat = requireChat(me, body.chat);
      if (chat.kind !== 'group' || !runsGroup(chat, me.username)) fail(403, 'not_owner');
      if (typeof body.announce !== 'boolean' || !SLOW.includes(body.slow)) fail(400, 'bad_request');
      q('UPDATE chats SET announce = ?, slow = ? WHERE id = ?').run(Number(body.announce), body.slow, chat.id);
      pushChat(chat.id, { type: 'chats' });
      return { ok: true };
    },

    // Group ka link: kayi log istemal kar sakte hain, 7 din. Naya banane se purana band.
    'POST /api/group-link'({ me, body }) {
      const chat = requireChat(me, body.chat);
      if (chat.kind !== 'group' || !runsGroup(chat, me.username)) fail(403, 'not_owner');
      if (body.off === true) { q('DELETE FROM group_links WHERE chat = ?').run(chat.id); return { ok: true }; }
      const code = token(16);
      q('INSERT OR REPLACE INTO group_links (hash, chat, expires) VALUES (?, ?, ?)').run(sha256(code), chat.id, Date.now() + 7 * DAY);
      return { code, days: 7 };
    },

    // Link kholne wala darkhwast deta hai; group chalane wala manzoor kare to andar.
    'POST /api/join-group'({ me, body }) {
      limit(`join|${me.username}`, 30);
      const link = typeof body.code === 'string' && body.code.length < 100 && q('SELECT * FROM group_links WHERE hash = ? AND expires > ?').get(sha256(body.code), Date.now());
      if (!link) fail(404, 'bad_group_link');
      if (usersIn(link.chat).includes(me.username)) return { member: true, chat: link.chat };
      if (usersIn(link.chat).length >= MAX_GROUP) fail(400, 'group_full');
      if (q('SELECT COUNT(*) n FROM group_requests WHERE chat = ?').get(link.chat).n >= 100) fail(400, 'too_many_requests');
      const chat = q('SELECT * FROM chats WHERE id = ?').get(link.chat);
      const blockedBy = [chat.owner, ...adminsOf(chat)].some((a) => linkOf(a, me.username)?.state === 'blocked');
      if (!blockedBy) {
        q('INSERT OR IGNORE INTO group_requests (chat, username, ts) VALUES (?, ?, ?)').run(link.chat, me.username, Date.now());
        for (const a of [chat.owner, ...adminsOf(chat)]) { push(a, { type: 'members' }); wake(a, link.chat, `join:${link.chat}`); }
      }
      return { asked: true };
    },
    'POST /api/group-decline'({ me, body }) {
      const chat = requireChat(me, body.chat);
      if (chat.kind !== 'group' || !runsGroup(chat, me.username) || !isUsername(body.username)) fail(403, 'not_owner');
      q('DELETE FROM group_requests WHERE chat = ? AND username = ?').run(chat.id, body.username);
      for (const a of [chat.owner, ...adminsOf(chat)]) push(a, { type: 'chats' });
      return { ok: true };
    },

    'POST /api/leave'({ me, body }) {
      const chat = requireChat(me, body.chat);
      if (chat.kind !== 'group') fail(400, 'bad_request');
      const users = usersIn(chat.id);
      if (chat.owner === me.username) {
        dropFiles(q('SELECT id FROM files WHERE chat = ?').all(chat.id));
        q('DELETE FROM chats WHERE id = ?').run(chat.id);
      } else {
        q('DELETE FROM chat_members WHERE chat = ? AND username = ?').run(chat.id, me.username);
        q('UPDATE chats SET admins = ? WHERE id = ?').run(JSON.stringify(adminsOf(chat).filter((a) => a !== me.username)), chat.id);
      }
      for (const u of users) push(u, { type: 'chats' });
      rooms.check(chat.id);
      return { ok: true };
    },

    'POST /api/profile'({ me, body }) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 40) fail(400, 'bad_name');
      const sealed = checkSealed(body);
      const had = me.profile ? Object.keys(JSON.parse(JSON.parse(me.profile).keys)) : [];
      q('UPDATE users SET name = ?, profile = ? WHERE username = ?').run(name, JSON.stringify(sealed), me.username);
      // quiet: profile wohi hai, sirf naye doston ke liye lock hui hai.
      if (body.quiet) for (const u of Object.keys(body.keys)) { if (!had.includes(u)) push(u, { type: 'members' }); }
      else pushAll([me.username, ...visibleTo(me.username)], { type: 'members' });
      return { ok: true };
    },

    // ---------- apni cheezein, sab devices par ----------
    'GET /api/things'({ me }) {
      return q('SELECT n, cid, box, key FROM things WHERE username = ?').get(me.username) ?? { n: 0 };
    },
    /** base: likhne wale device ne kis number tak dekha hai. Is dauran doosre device ne likha ho to pehle woh dekhe, phir apna milaye: koi kisi ka likha na mitaye. */
    'POST /api/things'({ me, body }) {
      limit(`things|${me.username}`, 300);
      const { cid, box, keys } = checkSealed(body);
      const key = keyFor(JSON.parse(keys), me.username);
      if (!key || !Number.isSafeInteger(body.base)) fail(400, 'bad_request');
      if (body.base !== thingsAt(me.username)) fail(409, 'changed');
      const n = body.base + 1;
      q('INSERT INTO things (username, n, cid, box, key) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (username) DO UPDATE SET n = ?2, cid = ?3, box = ?4, key = ?5').run(me.username, n, cid, box, key);
      push(me.username, { type: 'things', n });
      return { n };
    },

    // ---------- contacts ----------
    'POST /api/invite'({ me }) {
      if (setting('join') !== 'open' && rankOf(me) < RANK.admin) fail(403, 'not_admin');
      limit(`invite|${me.username}`, 30, 3_600_000);
      return { code: newInvite(me.username), days: INVITE_MS / DAY };
    },

    // Account wala shakhs kisi ka invite link khole: seedha contact ban jata hai.
    'POST /api/connect'({ me, body }) {
      limit(`find|${me.username}`, 40);
      const found = findInvite(body.code);
      if (!found?.inviter || found.inviter === me.username) fail(403, 'bad_invite');
      if (linkOf(me.username, found.inviter)?.state === 'blocked') fail(403, 'bad_invite');
      if (!areFriends(me.username, found.inviter)) befriend(me.username, found.inviter);
      q('DELETE FROM invites WHERE hash = ?').run(found.hash);
      return { username: found.inviter };
    },

    // Poora username likhna zaroori hai: members ki koi list ya andaze wali search nahi.
    'POST /api/find'({ me, body }) {
      limit(`find|${me.username}`, 40);
      const u = requireOther(me, body.username);
      const l = linkOf(me.username, u.username);
      if (l?.state === 'blocked' && l.by !== me.username) fail(404, 'no_user');
      return { username: u.username, name: u.name, state: !l ? 'none' : l.state !== 'pending' ? l.state : l.by === me.username ? 'sent' : 'received' };
    },

    'POST /api/request'({ me, body }) {
      const { username } = requireOther(me, body.username);
      const l = linkOf(me.username, username);
      if (l?.state === 'blocked') fail(404, 'no_user');
      if (l?.state === 'friends' || (l && l.by === me.username)) return { ok: true };
      if (l) befriend(me.username, username); // us ki request pehle se aayi hui hai
      else {
        limit(`request|${me.username}`, 30, 3_600_000);
        if (linksOf(me.username).filter((x) => x.state === 'pending' && x.by === me.username).length >= 100) fail(429, 'too_many');
        setLink(me.username, username, 'pending', me.username);
        pushAll([me.username, username], { type: 'members' });
        wake(username, 'requests');
      }
      return { ok: true };
    },

    'POST /api/accept'({ me, body }) {
      const { username } = requireOther(me, body.username);
      const l = linkOf(me.username, username);
      if (l?.state !== 'pending' || l.by === me.username) fail(404, 'no_user');
      befriend(me.username, username);
      return { ok: true };
    },

    // Request na-manzoor karna, apni request wapas lena, contact hatana, ya unblock.
    'POST /api/unlink'({ me, body }) {
      const { username } = requireOther(me, body.username);
      const l = linkOf(me.username, username);
      if (l && !(l.state === 'blocked' && l.by !== me.username)) {
        dropLink(me.username, username);
        pushAll(l.state === 'blocked' ? [me.username] : [me.username, username], { type: 'members' });
      }
      return { ok: true };
    },

    'POST /api/block'({ me, body }) {
      const { username } = requireOther(me, body.username);
      const l = linkOf(me.username, username);
      if (l?.state !== 'blocked') {
        setLink(me.username, username, 'blocked', me.username);
        pushAll([me.username, username], { type: 'members' });
      }
      return { ok: true };
    },

    'POST /api/report'({ me, body }) {
      limit(`report|${me.username}`, 10, DAY);
      const about = requireOther(me, body.username);
      const { username } = about;
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
      if (!reason) fail(400, 'no_reason');
      if (!linkOf(me.username, username) && !visibleTo(me.username).has(username)) fail(404, 'no_user');
      q('INSERT INTO reports (reporter, username, reason, ts) VALUES (?, ?, ?, ?)').run(me.username, username, reason, Date.now());
      stir();
      pushAll(q('SELECT username, role FROM users WHERE role IS NOT NULL').all().filter((u) => mayJudge(u, about)).map((u) => u.username), { type: 'members' });
      safely(() => news.look());
      return { ok: true };
    },

    // ---------- "Report a problem" ----------
    'GET /api/bugs': ({ me }) => ({ bugs: bugs.mine(me.username) }),
    'POST /api/bug'({ me, body }) {
      limit(`bug|${me.username}`, 10, DAY);
      const sent = together(() => bugs.send(me.username, body));
      tellTeam();
      return sent;
    },
    'POST /api/bugs-seen'({ me }) {
      if (bugs.markSeen(me.username).changes) push(me.username, { type: 'members' }); // doosre devices par bhi nishan hat jaye
      return { ok: true };
    },
    'POST /api/bug-delete'({ me, body }) {
      if (together(() => bugs.drop(me.username, body.id))) tellTeam();
      return { ok: true };
    },
    /** App toot gayi aur us ne khud "Send report" dabaya. Kis ne bheji, yeh na likhte hain na team ko batate hain. */
    'POST /api/crash'({ me, body }) {
      limit(`crash|${me.username}`, 10, DAY);
      if (together(() => bugs.crash(body))) tellTeam(); else stir();
      return { ok: true };
    },
    'GET /api/bug-picture': ({ me, url }) => bugs.picture(url.searchParams.get('id'), me.username),

    'POST /api/push'({ me, req, body }) {
      const muted = Array.isArray(body.muted) ? body.muted.filter((id) => typeof id === 'string' && id.length < 60).slice(0, 1000) : [];
      if (typeof body.endpoint !== 'string' || !isPushEndpoint(body.endpoint)) fail(400, 'bad_request');
      if (dead.has(body.endpoint)) return { gone: true };
      q('INSERT OR REPLACE INTO push_subs VALUES (?, ?, ?, ?, ?)')
        .run(body.endpoint, sessionHash(req), me.username, `https://${new URL(req.headers.origin).hostname}`, JSON.stringify(muted));
      q('DELETE FROM push_subs WHERE username = ?1 AND rowid NOT IN (SELECT rowid FROM push_subs WHERE username = ?1 ORDER BY rowid DESC LIMIT 10)').run(me.username);
      return { ok: true };
    },

    /** Usi raste se jis se asli khabar aati hai: Android service ka connection, ya browser ki push service. */
    async 'POST /api/test-notification'({ me, req }) {
      limit(`test|${me.username}`, 20);
      const h = sessionHash(req);
      const service = [...(sockets.get(me.username) ?? [])].filter((ws) => ws.service && ws.sessionHash.equals(h));
      for (const ws of service) ws.send('{"type":"test"}');
      const subs = q('SELECT * FROM push_subs WHERE username = ?').all(me.username).filter((s) => h.equals(s.session));
      const answers = await Promise.all(subs.map((s) => signal(s)));
      return { sent: service.length + answers.filter((a) => a === 'ok' || a === 'later').length, refused: answers.find((a) => typeof a === 'number') };
    },

    'POST /api/delete-account'({ me, req, body }) {
      confirmPassword(me, body.authKey, req);
      if (me.role === 'owner') fail(400, 'owner_stays'); // pehle kisi aur ko owner banaye
      eraseUser(me.username);
      return { ok: true };
    },

    // ---------- admin ka portal ----------
    'POST /api/admin-open'({ me, req, body }) {
      mustBe(me, 'moderator');
      confirmPassword(me, body.authKey, req);
      openPortal(portalOf(req), me);
      watch(req, 'portal', me.username);
      return { ok: true };
    },
    'POST /api/admin-close'({ me, req }) {
      mustBe(me, 'moderator');
      portals.delete(portalOf(req));
      keepLive(); // is ka khula hua connection bhi band
      stir();
      return { ok: true };
    },
    // Sirf jo server chalane ke liye chahiye. Kis ke kaun dost hain, kis group mein hai: yeh yahan jaan boojh kar nahi.
    // Kai tukre: jo safhe ke paas pehle se hai (?have) woh dobara nahi jata. Baray bohat se khane (accounts, logs) apne apne safhon se aate hain.
    'GET /api/admin'({ me, req, url }) {
      requireStaff(me, req);
      safely(countDay); // taake graph mein aaj abhi tak ka ho
      const today = dayOf(Date.now());
      const online = onlineNow();
      const free = diskFree() + minFreeMb * MB;
      let last = null; // null: backup band hai. 0: abhi tak koi nahi bana
      if (backupPath && backupDays) try { last = lastBackup(backupPath); } catch { last = 0; }
      const { files, ...counts } = portal.counts(online);
      const reports = reportsFor(me);
      safely(() => news.look()); // ghanti isi jawab jitni taaza ho
      const bell = news.listFor(me);
      const [team, newest, heaviest] = [portal.team(online), portal.newest(online), portal.heaviest(online)].map((list) => accountsFor(me, list));
      // Server ki baatein aur kis ne kya kiya: moderator ko nahi.
      const server = rankOf(me) < RANK.admin ? null : {
        join: setting('join'), announcement: announcement(),
        invites: q('SELECT hash, inviter, expires FROM invites WHERE expires > ? ORDER BY expires DESC').all(Date.now()).map((i) => ({ id: inviteId(i.hash), by: i.inviter, expires: i.expires })),
        started: startedAt, node: process.versions.node,
        backup: last, backupDays, backingUp: !!backup, backupFailed, logDays: LOG_DAYS, messageDays: limits.now.messageDays,
        calls: { now: calls.count() + rooms.count(), ...relay.state(), used: Math.round(relay.state().used / (10 * MB)) * 10 * MB },
        mail: mailer.on ? { ...mailed(), daily: mailer.daily, monthly: mailer.monthly, failed: mailer.failed() } : null,
        log: q('SELECT * FROM admin_log ORDER BY id DESC LIMIT 8').all(), logins: logs.latest(8),
        alerts: logs.alerts(), faults: logs.faults(), blocks: logs.blocks(), keepDays: KEEP_DAYS, myIp: clientIp(req),
        oneAddress: !trustProxy && !!req.headers['x-forwarded-for'], // aage proxy hai magar server ko bataya nahi: sab log aik hi pate se aate dikhte hain
      };
      const days = q('SELECT * FROM days ORDER BY day').all();
      const callDays = q('SELECT * FROM call_days ORDER BY day, kind').all();
      const hour = hourOf(Date.now());
      const hours = q('SELECT hour AS day, active, messages, space FROM hours WHERE hour >= ? ORDER BY hour').all(hourOf(Date.now() - 2 * DAY));
      return changed([
        { today, day: days.find((d) => d.day === today) ?? null, hour, hourNow: hours.find((h) => h.day === hour) ?? null, online: JSON.parse(online).length, here: inPortal(), files, text: written(), free: Number.isFinite(free) ? Math.round(free / (10 * MB)) * 10 * MB : null,
          memory: server && Math.round(process.memoryUsage().rss / (5 * MB)) * 5 * MB }, // har waqt hilne wale number isi chhote tukre mein
        { role: me.role, maxUsers: limits.now.accounts, version, most: limits.now.storageMb * MB, mostEach: limits.now.userMb * MB, counts, team, newest, heaviest, waiting: reports.length,
          reports: reports.slice(0, 100).map(({ suspended, ...r }) => ({ ...r, suspended: !!suspended })) },
        { callsNow: callDays.filter((d) => d.day === today) },
        { days: days.filter((d) => d.day < today), callDays: callDays.filter((d) => d.day < today), joins: portal.joins(Date.now() - GRAPH_DAYS * DAY) },
        { hours: hours.filter((h) => h.day < hour), joinHours: portal.joinHours(Date.now() - 2 * DAY) },
        { server, bugs: server && bugs.counts() },
        { bell, bellKinds: news.kindsFor(me), bellOff: news.offOf(me.username) },
        { names: portal.names([me.username, ...reports.flatMap((r) => [r.username, r.reporter, r.taken]), ...bell.map((i) => i.username), ...(server ? [...server.log.flatMap((l) => [l.who, l.target]), ...server.logins.map((l) => l.username), ...server.invites.map((i) => i.by), ...server.blocks.map((x) => x.who), ...server.alerts.map((a) => a.username)] : [])]) },
      ], url.searchParams.get('have'));
    },
    /** Accounts ka aik safha: ?page ?size ?q ?show ?sort ?down. */
    'GET /api/admin-accounts'({ me, req, url }) {
      requireStaff(me, req);
      const { rows, ...more } = portal.accounts(onlineNow(), url);
      return changed([{ rows: accountsFor(me, rows), ...more }], url.searchParams.get('have'));
    },
    /** Aik account ka poora safha. Logins, browser aur pate sirf owner aur admins ko. */
    'GET /api/admin-account'({ me, req, url }) {
      requireStaff(me, req);
      const username = url.searchParams.get('username');
      const found = isUsername(username) && portal.one(onlineNow(), username);
      if (!found) fail(404, 'no_user');
      const [account] = accountsFor(me, [found]);
      const reports = q('SELECT r.*, u.name, u.role FROM reports r JOIN users u USING (username) WHERE r.username = ? ORDER BY r.id DESC').all(username).filter((r) => mayJudge(me, r)).map(({ role, name, ...r }) => r);
      const notes = q('SELECT id, username, who, text, ts FROM staff_notes WHERE username = ? ORDER BY id DESC').all(username).filter((n) => mayRead(me, { ...n, role: found.role }));
      return changed([{ account, reports, notes, files: portal.filesOf(username), logins: rankOf(me) < RANK.admin ? null : portal.loginsOf(username), names: portal.names([username, ...reports.flatMap((r) => [r.reporter, r.done_by]), ...notes.map((n) => n.who)]) }], url.searchParams.get('have'));
    },
    'GET /api/admin-activity'({ me, req, url }) {
      requireStaff(me, req, 'admin');
      const page = portal.activity(url);
      return changed([{ ...page, names: portal.names([...page.people, ...page.rows.flatMap((l) => [l.who, l.target])]) }], url.searchParams.get('have'));
    },
    /** Overview ke baqi graphs. Messages ki ginti sab ko, logins ki sirf owner aur admins ko. */
    'GET /api/admin-insights'({ me, req, url }) {
      requireStaff(me, req);
      const weeks = Math.max(1, Math.min(4, Math.floor((limits.now.messageDays || 28) / 7)));
      return changed([{ hours: portal.hours(weeks * 7), zone: -new Date().getTimezoneOffset() }, { logins: rankOf(me) < RANK.admin ? null : portal.logins() }], url.searchParams.get('have'));
    },
    /** Live monitor. ?since: is waqt ke baad ke namoone. */
    'GET /api/admin-monitor'({ me, req, url }) {
      requireStaff(me, req, 'admin');
      return { ...monitor.state(Number(url.searchParams.get('since')) || 0), started: startedAt, online: JSON.parse(onlineNow()).length };
    },
    /** Server ki hadein. ?days: itne din rakhein to abhi kitna mit jayega. */
    'GET /api/admin-settings'({ me, req, url }) {
      requireStaff(me, req, 'owner');
      const days = Number(url.searchParams.get('days')) || 0;
      const since = Date.now() - days * DAY;
      return {
        now: limits.now, own: limits.own, chosen: limits.chosen(), rules: limits.rules,
        lose: Number.isSafeInteger(days) && isShorter(limits.now.messageDays, days) ? {
          messages: q('SELECT COUNT(*) n FROM msgs WHERE ts < ?').get(since).n,
          ...q('SELECT COUNT(*) AS files, COALESCE(SUM(size), 0) AS bytes FROM files WHERE ts < ? AND id NOT IN (SELECT file FROM notes WHERE file IS NOT NULL)').get(since),
        } : null,
      };
    },
    /** changes: { messageDays, storageMb, userMb, accounts }, null = server ki apni. Messages mit-te hon to password dobara. */
    'POST /api/admin-settings'({ me, req, body }) {
      requireStaff(me, req, 'owner');
      const plan = limits.plan(body.changes);
      if (!plan) fail(400, 'bad_limit');
      if (plan.to.userMb > plan.to.storageMb && plan.changed.some((c) => c.key === 'userMb' || c.key === 'storageMb')) fail(400, 'user_over_total');
      const days = plan.changed.find((c) => c.key === 'messageDays');
      const shorter = !!days && isShorter(days.from, days.to);
      if (shorter) confirmPassword(me, body.authKey, req);
      limits.save(plan);
      for (const c of plan.changed) noteDown(me, 'settings', null, JSON.stringify(c));
      if (plan.changed.some((c) => c.key === 'userMb')) textOf.clear(); // nayi hadd foran lage
      if (shorter) safely(sweep);
      return { ok: true };
    },
    /** File isi browser mein bani, magar team ko pata ho ke kis ne kaunsi list nikali. */
    'POST /api/admin-export'({ me, req, body }) {
      requireStaff(me, req);
      if (!['accounts', 'account', 'activity', 'security', 'server-log', 'emails', 'report', 'chart'].includes(body.what) || !['pdf', 'xlsx', 'csv'].includes(body.format) || !Number.isSafeInteger(body.rows) || body.rows < 0) fail(400, 'bad_request');
      noteDown(me, 'export', null, JSON.stringify({ what: body.what, format: body.format, rows: body.rows }));
      return { ok: true };
    },
    /** Tasveerein: sirf un ki jo is shakhs ko apni chat app mein bhi dikhti hain, aur waisi hi lock. Server in mein se koi nahi khol sakta. */
    'GET /api/admin-photos'({ me, req }) {
      requireStaff(me, req);
      const blocked = new Set(linksOf(me.username).filter((l) => l.state === 'blocked').map((l) => l.peer));
      return {
        people: [me.username, ...visibleTo(me.username)].filter((u) => !blocked.has(u)).map((u) => q('SELECT username, public_key, profile FROM users WHERE username = ?').get(u))
          .filter((u) => u?.profile).map((u) => ({ username: u.username, publicKey: u.public_key, profile: sealedFor(me.username, JSON.parse(u.profile)) })),
      };
    },
    // Teenon kitabein safha safha: ?page, ?q (dhoond), ?kind. IP address hain, is liye moderator ko nahi.
    'GET /api/admin-security'({ me, req, url }) { requireStaff(me, req, 'admin'); return bookPage(logs.securityPage(url), url); },
    'GET /api/admin-server-log'({ me, req, url }) { requireStaff(me, req, 'admin'); return bookPage(logs.serverPage(url), url); },
    'GET /api/admin-mails'({ me, req, url }) { requireStaff(me, req, 'admin'); return bookPage(logs.mailPage(url), url); },
    /** Is pate se login, naye account aur codes band, itne ghante. Apna pata nahi, aur na us ka jis par mera hukm nahi chalta: warna admin owner ko bahar rakh deta. */
    'POST /api/block-ip'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      const ip = readNet(body.ip) ?? fail(400, 'bad_ip');
      if (![1, 24, 168, 720].includes(body.hours)) fail(400, 'bad_request');
      const why = (typeof body.why === 'string' && body.why.replace(/\s+/g, ' ').trim()) || null;
      if (why && why.length > MAX_WHY) fail(400, 'too_long');
      if (ip === clientIp(req)) fail(400, 'own_ip');
      if (logs.usersAt(ip).some((u) => u !== me.username && rankOf(q('SELECT role FROM users WHERE username = ?').get(u) ?? {}) >= rankOf(me))) fail(403, 'team_ip');
      if (!logs.blockOf(ip) && logs.blocks().length >= MOST_BLOCKS) fail(400, 'too_many_blocks');
      logs.block(ip, Date.now() + body.hours * 3_600_000, me.username, why);
      noteDown(me, 'block-ip', null, JSON.stringify({ ip, hours: body.hours, why }));
      return { ok: true };
    },
    'POST /api/unblock-ip'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      const ip = readNet(body.ip) ?? fail(400, 'bad_ip');
      if (logs.unblock(ip)) noteDown(me, 'unblock-ip', null, JSON.stringify({ ip }));
      return { ok: true };
    },
    /** Khatre ki ghanti dekh li: sab ke liye hat jati hai, aur wohi baat phir ho to wapas aati hai. */
    'POST /api/alert-seen'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      const alert = logs.alerts().find((a) => a.key === body.key);
      if (!alert) return { ok: true };
      logs.seen(alert.key);
      noteDown(me, 'seen', alert.username ?? null, JSON.stringify({ kind: alert.kind, ip: alert.kind === 'ip' ? alert.ip : null }));
      return { ok: true };
    },
    /** Portal ki ghanti: yeh maine dekh li. Sirf mere liye, baqi team ki ghanti waisi hi rehti hai. */
    'POST /api/news-seen'({ me, req, body }) {
      requireStaff(me, req);
      if (!Array.isArray(body.keys) || body.keys.length > 200) fail(400, 'bad_request');
      if (news.markSeen(me, body.keys)) push(me.username, { type: 'members' });
      return { ok: true };
    },
    /** Phone par kaunsi khabar aaye. App ki Settings se bhi, is liye portal khula hona zaroori nahi: yeh sirf apni pasand hai. */
    'POST /api/news-choice'({ me, body }) {
      mustBe(me, 'moderator');
      if (!news.kindsFor(me).includes(body.kind) || typeof body.on !== 'boolean') fail(400, 'bad_request');
      news.choose(me, body.kind, body.on);
      push(me.username, { type: 'members' });
      return { off: news.offOf(me.username) };
    },
    /** Poora email pata sirf owner ko, aik aik kar ke, aur har dafa log mein. */
    'POST /api/show-email'({ me, req, body }) {
      requireStaff(me, req, 'owner');
      const u = isUsername(body.username) && q('SELECT username, email FROM users WHERE username = ?').get(body.username);
      if (!u) fail(404, 'no_user');
      if (!u.email) fail(404, 'no_email');
      noteDown(me, 'show-email', u.username);
      return { email: u.email };
    },
    /** Rokna: account aur us ka sab kuch waisa hi rehta hai, bas wapas ijazat milne tak login nahi. */
    'POST /api/suspend'({ me, req, body }) {
      requireStaff(me, req);
      const u = under(me, requireOther(me, body.username));
      if (typeof body.on !== 'boolean') fail(400, 'bad_request');
      const days = body.days ?? null; // null: jab tak wapas ijazat na mile
      if (days !== null && ![1, 3, 7, 30].includes(days)) fail(400, 'bad_request');
      const why = whyOf(body.why); // woh khud bhi login karte waqt parhega
      if (body.on === !!u.suspended && !(body.on && (body.days !== undefined || why))) return { ok: true };
      if (body.on) q('UPDATE users SET suspended = ?, suspended_until = ?, suspended_why = ? WHERE username = ?').run(Date.now(), days && Date.now() + days * DAY, why, u.username);
      else q('UPDATE users SET suspended = NULL, suspended_until = NULL, suspended_why = NULL WHERE username = ?').run(u.username);
      if (body.on) {
        // Reports ke safhe se roka: faisla ho gaya, is ke baare mein jitni khuli hain sab "Done" mein.
        if (body.reports === true) for (const r of q('SELECT id FROM reports WHERE username = ? AND done IS NULL').all(u.username)) finish(me, r.id, 'suspended', days, why);
        q('DELETE FROM invites WHERE inviter = ?').run(u.username);
        endAll(u.username);
      }
      noteDown(me, body.on ? 'suspend' : 'allow', u.username, body.on && (days || why) ? JSON.stringify({ days, why }) : null);
      if (body.reports === true) push(me.username, { type: 'members' });
      return { ok: true };
    },
    'POST /api/log-out-user'({ me, req, body }) {
      requireStaff(me, req);
      const { username } = under(me, requireOther(me, body.username));
      endAll(username);
      noteDown(me, 'log-out', username);
      return { ok: true };
    },
    'POST /api/dismiss'({ me, req, body }) {
      requireStaff(me, req);
      const why = whyOf(body.why);
      const r = q('SELECT r.id, r.username, r.done, u.role FROM reports r JOIN users u USING (username) WHERE r.id = ?').get(Number(body.id) || 0);
      if (!r) return { ok: true };
      if (!mayJudge(me, r)) fail(403, 'higher_role');
      if (r.done) return { ok: true }; // koi aur pehle hi band kar chuka: us ka likha hua nahi badalta
      finish(me, r.id, 'dismissed', null, why);
      noteDown(me, 'dismiss', r.username);
      push(me.username, { type: 'members' }); // khuli hui app ko bhi pata chale
      return { ok: true };
    },
    /** Band ki hui reports: ?page, ?q. */
    'GET /api/admin-reports-done'({ me, req, url }) {
      requireStaff(me, req);
      const page = portal.doneReports(url, me.role === 'owner' ? Infinity : rankOf(me));
      return changed([{ ...page, names: portal.names(page.rows.flatMap((r) => [r.username, r.reporter, r.done_by])) }], url.searchParams.get('have'));
    },
    /** Ghalti se band hui, ya baat phir uthi: wapas khuli hui mein. Rok (suspend) is se nahi hatti. */
    'POST /api/report-again'({ me, req, body }) {
      requireStaff(me, req);
      const r = q('SELECT r.id, r.username, r.done, u.role FROM reports r JOIN users u USING (username) WHERE r.id = ?').get(Number(body.id) || 0) ?? fail(404, 'no_report');
      if (!mayJudge(me, r)) fail(403, 'higher_role');
      if (!r.done) return { ok: true };
      q("UPDATE reports SET done = NULL, done_by = NULL, how = 'again', days = NULL, why = NULL WHERE id = ?").run(r.id);
      noteDown(me, 'report-again', r.username);
      push(me.username, { type: 'members' });
      return { ok: true };
    },
    /** "Main dekh raha hoon": taake do log aik hi shikayat par kaam na karein. */
    'POST /api/take-report'({ me, req, body }) {
      requireStaff(me, req);
      if (typeof body.on !== 'boolean') fail(400, 'bad_request');
      const r = q('SELECT r.id, r.username, u.role FROM reports r JOIN users u USING (username) WHERE r.id = ? AND r.done IS NULL').get(Number(body.id) || 0) ?? fail(404, 'no_report');
      if (!mayJudge(me, r)) fail(403, 'higher_role');
      q('UPDATE reports SET taken = ? WHERE id = ?').run(body.on ? me.username : null, r.id);
      stir();
      return { ok: true };
    },
    // App ki kharabiyan: sirf owner aur admin. Kis ne kya likha aur us ka device: moderator ke kaam ka nahi.
    'GET /api/admin-bugs'({ me, req, url }) { requireStaff(me, req, 'admin'); const page = bugs.page(url); return changed([{ ...page, names: portal.names(page.rows.flatMap((b) => [b.username, b.taken, ...b.more.map((m) => m.username)])) }], url.searchParams.get('have')); },
    'GET /api/admin-bug-picture'({ me, req, url }) { requireStaff(me, req, 'admin'); return bugs.picture(url.searchParams.get('id')); },
    'POST /api/bug-take'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      if (typeof body.on !== 'boolean') fail(400, 'bad_request');
      const b = bugs.take(me.username, body.id, body.on);
      pushAll(b.writers, { type: 'members' });
      tellTeam();
      return { ok: true };
    },
    'POST /api/bug-answer'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      const b = bugs.answer(me.username, body.id, body);
      noteDown(me, body.state === 'fixed' ? 'bug-fixed' : body.state === 'closed' ? 'bug-closed' : body.state ? 'bug-again' : 'bug-reply', b.username, `#${b.id}`);
      pushAll(b.writers, { type: 'members' }); // app khuli ho to foran pata chale
      tellTeam();
      return { ok: true };
    },
    /** to: kis report wala masla hai. null: us se alag karo. */
    'POST /api/bug-join'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      const b = together(() => (body.to === null ? bugs.apart(body.id) : bugs.join(body.id, body.to)));
      noteDown(me, body.to === null ? 'bug-apart' : 'bug-join', b.username, `#${b.id}`);
      pushAll(b.writers, { type: 'members' });
      tellTeam();
      return { ok: true };
    },
    'GET /api/admin-crashes'({ me, req, url }) { requireStaff(me, req, 'admin'); return changed([bugs.crashes()], url.searchParams.get('have')); },
    'POST /api/crash-fixed'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      if (typeof body.on !== 'boolean') fail(400, 'bad_request');
      const { id } = bugs.crashFixed(body.id, body.on);
      noteDown(me, body.on ? 'crash-fixed' : 'crash-again', null, `#${id}`);
      tellTeam();
      return { ok: true };
    },
    'POST /api/crash-delete'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      if (bugs.crashDrop(body.id)) { noteDown(me, 'crash-delete'); tellTeam(); }
      return { ok: true };
    },
    /** Kisi account ke baare mein portal walon ki apni yaad-dehani. Us shakhs ko, aur us ke barabar walon ko, nahi dikhti. */
    'POST /api/staff-note'({ me, req, body }) {
      requireStaff(me, req);
      const u = requireOther(me, body.username);
      if (!mayJudge(me, u)) fail(403, 'higher_role');
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text) fail(400, 'bad_request');
      if (text.length > 500) fail(400, 'too_long');
      if (q('SELECT COUNT(*) n FROM staff_notes WHERE username = ?').get(u.username).n >= MAX_STAFF_NOTES) fail(400, 'too_many_notes');
      q('INSERT INTO staff_notes (username, who, text, ts) VALUES (?, ?, ?, ?)').run(u.username, me.username, text, Date.now());
      noteDown(me, 'note', u.username);
      return { ok: true };
    },
    'POST /api/staff-note-delete'({ me, req, body }) {
      requireStaff(me, req);
      const n = q('SELECT n.id, n.username, n.who, u.role FROM staff_notes n JOIN users u USING (username) WHERE n.id = ?').get(Number(body.id) || 0);
      if (!n) return { ok: true };
      if (!mayRead(me, n)) fail(403, 'higher_role');
      if (n.who !== me.username && rankOf(me) < RANK.admin) fail(403, 'not_allowed'); // doosre ki likhi hui sirf admin
      q('DELETE FROM staff_notes WHERE id = ?').run(n.id);
      noteDown(me, 'note-gone', n.username);
      return { ok: true };
    },
    'POST /api/remove'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      const { username } = under(me, requireOther(me, body.username));
      eraseUser(username);
      noteDown(me, 'remove', username);
      return { ok: true };
    },
    'POST /api/cancel-invites'({ me, req }) {
      requireStaff(me, req, 'admin');
      q('DELETE FROM invites').run();
      noteDown(me, 'cancel-invites');
      return { ok: true };
    },
    'POST /api/cancel-invite'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      const found = q('SELECT hash FROM invites').all().find((i) => inviteId(i.hash) === body.id);
      if (!found) return { ok: true }; // istemal ho chuka, ya koi aur pehle hi band kar chuka
      q('DELETE FROM invites WHERE hash = ?').run(found.hash);
      noteDown(me, 'cancel-invite');
      return { ok: true };
    },
    'POST /api/join-mode'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      if (!['open', 'invite'].includes(body.join)) fail(400, 'bad_request');
      if (body.join === setting('join')) return { ok: true };
      q("UPDATE meta SET value = ? WHERE key = 'join'").run(body.join);
      noteDown(me, 'join-mode', null, body.join);
      push(me.username, { type: 'members' });
      return { ok: true };
    },
    /** Sab ko aik paigham. Yeh lock shuda nahi: server ka apna elaan hai. text khaali ho to hata do. hours null: jab tak hataya na jaye. */
    'POST /api/announce'({ me, req, body }) {
      requireStaff(me, req, 'admin');
      const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
      if (text.length > MAX_ANNOUNCEMENT) fail(400, 'too_long');
      if (body.hours !== null && !(Number.isSafeInteger(body.hours) && body.hours > 0 && body.hours <= 24 * 30)) fail(400, 'bad_request');
      const now = Date.now();
      if (text) q("INSERT OR REPLACE INTO meta VALUES ('announcement', ?)").run(JSON.stringify({ id: token(6), text, ts: now, until: body.hours && now + body.hours * 3_600_000 }));
      else q("DELETE FROM meta WHERE key = 'announcement'").run();
      noteDown(me, text ? 'announce' : 'announce-end', null, text || null);
      pushAll([...sockets.keys()], { type: 'announcement', announcement: announcement() });
      return { ok: true };
    },
    /** Jawab foran; banne mein der lag sakti hai, us ka haal GET /api/admin batata hai. */
    'POST /api/backup-now'({ me, req }) {
      requireStaff(me, req, 'admin');
      if (!backupPath || !backupDays) fail(400, 'no_backup');
      if (backup) return { ok: true };
      limit('backup', 6, 3_600_000);
      void backUp(true);
      noteDown(me, 'backup');
      return { ok: true };
    },
    'POST /api/role'({ me, req, body }) {
      requireStaff(me, req, 'owner');
      const u = under(me, requireOther(me, body.username));
      if (![null, 'admin', 'moderator'].includes(body.role)) fail(400, 'bad_request');
      if (u.role === body.role) return { ok: true };
      if (body.role && u.suspended) fail(400, 'is_suspended');
      setRole(u.username, body.role);
      noteDown(me, 'role', u.username, body.role);
      push(u.username, { type: 'members' });
      return { ok: true };
    },
    /** Server kisi aur ke hawale. Password dobara, kyunke yeh wapas sirf naya owner kar sakta hai. Dene wala admin rehta hai. */
    'POST /api/hand-over'({ me, req, body }) {
      requireStaff(me, req, 'owner');
      confirmPassword(me, body.authKey, req);
      const u = requireOther(me, body.username);
      if (u.suspended) fail(400, 'is_suspended');
      together(() => { setRole(me.username, 'admin'); setRole(u.username, 'owner'); });
      noteDown(me, 'hand-over', u.username);
      pushAll([me.username, u.username], { type: 'members' });
      return { ok: true };
    },
  };

  // ---------- photos, voice notes, files (pehle se lock shuda) ----------
  const upload = async (req, me, url) => {
    limit(`file|${me.username}`, 60, 60_000);
    const to = url.searchParams.get('chat');
    const chat = to === 'stories' ? { id: 'stories' } : chatFor(me, to);
    const rawLength = req.headers['content-length'];
    const declared = rawLength === undefined ? null : Number(rawLength);
    if (declared !== null && (!Number.isSafeInteger(declared) || declared < 0)) fail(400, 'bad_request');
    if (declared !== null && declared > MAX_FILE + 100) fail(413, 'too_big');
    const reservation = reserveFileSpace(me.username, declared);
    const id = token(16);
    let size = 0;
    try {
      try {
        await pipeline(req, async function* (source) {
          for await (const chunk of source) {
            size += chunk.length;
            if (size > MAX_FILE + 100) fail(413, 'too_big');
            if (size > reservation.bytes) fail(declared === null ? 507 : 400, declared === null ? reservation.overLimit : 'bad_request');
            yield chunk;
          }
        }, createWriteStream(filePath(id), { mode: 0o600 }));
      } catch (e) {
        throw e instanceof HttpError ? e : new HttpError(400, 'bad_request');
      }
      q('INSERT INTO files VALUES (?, ?, ?, ?, ?)').run(id, chat.id, me.username, size, Date.now());
      return { id };
    } catch (e) {
      rmSync(filePath(id), { force: true });
      throw e;
    } finally {
      reservation.release();
    }
  };
  const download = (res, me, url) => {
    const f = q('SELECT * FROM files WHERE id = ?').get(url.searchParams.get('id') ?? '') ?? fail(404, 'no_file');
    if (f.chat === 'stories') {
      const s = q('SELECT * FROM stories WHERE file = ? AND expires > ?').get(f.id, Date.now());
      if (!s || !mayWatch(s, me.username)) fail(404, 'no_file');
    } else requireChat(me, f.chat);
    const shot = q('SELECT id, sender FROM msgs WHERE file = ? AND once = 1').get(f.id);
    // once=1: app khud batati hai ke woh aisi photo ko samajhti hai. Purani app isay aam photo ki tarah hamesha dikhati rehti.
    if (shot && (url.searchParams.get('once') !== '1' || shot.sender === me.username || q('SELECT 1 FROM opened WHERE message = ? AND username = ?').get(shot.id, me.username))) fail(404, 'no_file');
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': f.size, 'Cache-Control': 'no-store' });
    pipeline(createReadStream(filePath(f.id)), res).catch(() => res.destroy());
  };

  // ---------- static files ----------
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
    '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.apk': 'application/vnd.android.package-archive',
  };
  const files = new Map();
  const addFile = (url, path) => {
    let body = readFileSync(join(ROOT, path));
    if (linked.has(url)) body = Buffer.from(body.toString().replace(LINK, (all, q, dot, name) => (scripts.has(name) ? `${q}${dot}${name}?v=${versionOf(name)}${q}` : all)));
    const type = MIME[extname(path)];
    if (['.html', '.css'].includes(extname(path))) body = Buffer.from(stamped(body.toString()));
    if (url === '/sw.js') body = Buffer.from(body.toString().replace('const SHELL = [];', () => `const SHELL = ${JSON.stringify(shell())};`));
    const hash = sha256(body).toString('base64url');
    const f = { type, body, etag: `"${hash}"`, v: linked.has(url) ? versionOf(url.slice(1)) : hash.slice(0, 12), gzip: null, br: null };
    files.set(url, f);
    if (['.png', '.apk', '.woff2'].includes(extname(path))) return;
    if (!squeezed.has(hash)) {
      // Brotli aur chhoti hoti hai magar banane mein waqt leti hai: server ka shuru hona us ke liye nahi rukta.
      squeezed.set(hash, { gzip: gzipSync(body), br: new Promise((ok) => { brotliCompress(body, (e, small) => ok(e ? null : small)); }) });
    }
    const small = squeezed.get(hash);
    f.gzip = small.gzip;
    small.br.then((br) => { f.br = br; });
  };
  // Har file ke pate mein us ki pehchan (?v=...) hoti hai. Is liye browser use hamesha rakh sakta hai aur dobara poochta nahi;
  // file badle to pata bhi badal jata hai.
  const known = (url) => `${url}?v=${files.get(url).v}`;
  const stamped = (text) => text.replace(/((?:href|src)="|url\()(\/[\w.-]+)(?=[")])/g, (all, before, url) => (files.has(url) ? before + known(url) : all));
  // JavaScript ki files bhi aik doosre ko pehchan ke sath mangwati hain. Warna beech ki koi cache (Cloudflare) saade pate wali purani file
  // ghanton rakh leti hai, aur update ke baad nayi app.js ke sath purani actions.js chalti hai.
  // Ye files aik doosre ko ulta seedha mangwati hain, is liye un sab ki pehchan aik hi: app wali alag, portal wali alag, taaruf wali alag. Jo kisi ko nahi mangwati us ki apni.
  const LINK = /(["'`])((?:\.?\/)?)([\w-]+\.js)\1/g;
  const scripts = new Map(readdirSync(join(ROOT, 'public')).filter((f) => f.endsWith('.js') && f !== 'sw.js').map((f) => [f, readFileSync(join(ROOT, 'public', f), 'utf8')]));
  const linked = new Set([...scripts].filter(([, text]) => [...text.matchAll(LINK)].some((m) => scripts.has(m[3]))).map(([f]) => `/${f}`));
  const versions = new Map();
  const kind = (name) => (/^(admin|welcome)/.exec(name)?.[0] ?? 'app');
  const versionOf = (name) => {
    const group = linked.has(`/${name}`) ? kind(name) : name;
    if (!versions.has(group)) versions.set(group, sha256(group === name ? scripts.get(name) : [...scripts].filter(([f]) => kind(f) === group).flat().join('\n')).toString('base64url').slice(0, 12));
    return versions.get(group);
  };
  // Admin ka portal (admin.*) aur taaruf ka safha (welcome.*) app ke sath nahi utarte: app mein un ka kaam nahi.
  const shell = () => ['/', ...[...files.keys()].filter((url) => !/^\/(admin|welcome)/.test(url) && ( /\.(js|css|svg|woff2|webmanifest)$/.test(url) || url === '/icon-192.png')).filter((url) => url !== '/baloo-urdu.woff2')].map(known);
  // Tarteeb: jo doosron ka pata likhta hai woh baad mein.
  const last = ['.css', '.html'];
  const names = readdirSync(join(ROOT, 'public')).filter((f) => MIME[extname(f)] && f !== 'sw.js').sort((a, b) => last.indexOf(extname(a)) - last.indexOf(extname(b)));
  for (const f of names) addFile(`/${f}`, `public/${f}`);
  files.set('/', files.get('/index.html'));
  files.set('/admin', files.get('/admin.html'));
  files.set('/welcome', files.get('/welcome.html'));
  addFile('/sw.js', 'public/sw.js');
  addFile('/vendor/libsodium.js', 'node_modules/libsodium-sumo/dist/modules-sumo/libsodium-sumo.js');
  addFile('/vendor/sodium.js', 'node_modules/libsodium-wrappers-sumo/dist/modules-sumo/libsodium-wrappers.js');

  const SECURITY = {
    // Yehi file Android app bhi istemal karti hai.
    'Content-Security-Policy': readFileSync(join(ROOT, 'public/csp.txt'), 'utf8').trim(),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };

  const readBody = async (req) => {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) fail(415, 'bad_request');
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      if ((size += c.length) > 400_000) fail(413, 'too_big');
      chunks.push(c);
    }
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString()); } catch { fail(400, 'bad_request'); }
    if (!body || typeof body !== 'object') fail(400, 'bad_request');
    return body;
  };

  const failed = (e, what) => {
    if (e instanceof HttpError) return [e.status, { ...e.more, error: e.code }];
    monitor.failed();
    fault(e, what);
    return [500, { error: 'server' }];
  };
  /** Jawab banane mein kitna waqt laga. Monitor ka apna safha nahi ginte: warna woh khud ko naapta. */
  const timed = async (key, work) => {
    const from = performance.now();
    try { return await work(); } finally { if (key !== 'GET /api/admin-monitor') monitor.note(key.slice(key.indexOf('/api/') + 5), performance.now() - from); }
  };
  const handleApi = async (req, res, url) => {
    const key = `${req.method} ${url.pathname}`;
    const ctx = { req, res, url };
    if (req.method === 'POST') {
      if (!sameOrigin(req)) fail(403, 'bad_origin');
      if (key === 'POST /api/file') monitor.note('file', null);
      if (key === 'POST /api/file') return upload(req, currentUser(req) || fail(401, 'signed_out'), url);
      ctx.body = await readBody(req);
    }
    if (key === 'GET /api/admin-live') return watchLive(req, res, currentUser(req) || fail(401, 'signed_out'));
    if (key === 'GET /api/file') monitor.note('file', null);
    if (key === 'GET /api/file') return download(res, currentUser(req) || fail(401, 'signed_out'), url);
    if (Object.hasOwn(open, key)) {
      if (req.method === 'POST' && key !== 'POST /api/logout') refuseBlocked(req);
      return timed(key, () => open[key](ctx));
    }
    if (!Object.hasOwn(secured, key)) fail(404, 'not_found');
    ctx.me = currentUser(req) || fail(401, 'signed_out');
    return timed(key, () => secured[key](ctx));
  };

  const server = createServer(async (req, res) => {
    for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
    if (isSecureRequest(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { return res.writeHead(400).end(); }

    if (url.pathname.startsWith('/api/')) {
      let status = 200, out;
      try {
        out = await handleApi(req, res, url);
      } catch (e) {
        [status, out] = failed(e, url.pathname.slice(1));
      }
      if (res.headersSent) return; // file download khud jawab bhejta hai
      let body = Buffer.from(JSON.stringify(out));
      const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
      if (body.length > 1400 && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
        body = await promisify(gzip)(body);
        headers['Content-Encoding'] = 'gzip';
      }
      return res.writeHead(status, { ...headers, 'Content-Length': body.length }).end(body);
    }

    // Doosri app ne kuch share kiya magar service worker (sw.js) abhi is device par nahi: file yahan nahi rakhte, bas app khol dete hain.
    if (url.pathname === '/share') return res.writeHead(303, { Location: '/#shared=lost', Connection: 'close' }).end();
    if (url.pathname === '/enclave.apk' && ['GET', 'HEAD'].includes(req.method)) return phoneApp.send(req, res, clientIp(req));
    const f = files.get(url.pathname);
    if (!f || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end();
    // no-transform: beech wala (Cloudflare) safhe mein apni script na daale. Hamari CSP use rokti hai, magar safha waise hi jaye jaise yahan bana.
    const asIs = f.type.startsWith('text/html') ? ', no-transform' : '';
    const headers = { 'Content-Type': f.type, 'Cache-Control': (url.searchParams.get('v') === f.v ? 'public, max-age=31536000, immutable' : 'no-cache') + asIs, ETag: f.etag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === f.etag) return res.writeHead(304, headers).end();
    const how = ['br', 'gzip'].find((h) => f[h] && new RegExp(`\\b${h}\\b`).test(req.headers['accept-encoding'] ?? ''));
    if (how) headers['Content-Encoding'] = how;
    const body = how ? f[how] : f.body;
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body);
  });

  // Tailscale (ya koi aur proxy) connection khula rakh kar dobara istemal karta hai. Node use 5 second baad band kar deta tha:
  // usi lamhe koi page khole to use error milta tha.
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;
  server.requestTimeout = 30 * 60_000; // dheeme internet par 25 MB ki file bhi poori aa sake

  // ---------- WebSocket: server -> app, foran khabar ----------
  // Chhoti requests bhi isi khule raste se: phone ke internet par har naya connection 3, 4 chakkar (kabhi poora second) leta hai.
  const LIVE = ['me', 'messages', 'files', 'storage', 'send', 'read', 'react', 'vote', 'edit', 'edits', 'delete', 'hide', 'clear', 'pin', 'open', 'timer', 'schedule', 'scheduled', 'unschedule',
    'group', 'group-settings', 'group-link', 'join-group', 'group-decline', 'leave', 'profile', 'things', 'privacy', 'invite', 'connect', 'find', 'request', 'accept', 'unlink', 'block', 'test-notification', 'stories', 'story', 'story-seen', 'story-delete', 'walls', 'wall', 'note', 'note-mark', 'note-delete',
    'call-ring', 'call-answer', 'call-signal', 'call-beat', 'call-road', 'call-end', 'room-join', 'room-signal', 'room-beat', 'room-road', 'room-ring', 'room-hush', 'room-leave'];
  const HELLO = JSON.stringify({ type: 'hello', calls: LIVE });
  const answer = async (ws, req, m) => {
    let status = 200, data;
    try {
      const url = new URL(`/api/${m.path}`, 'http://x');
      const key = `${m.body ? 'POST' : 'GET'} ${url.pathname}`;
      if (!LIVE.includes(url.pathname.slice(5)) || !Object.hasOwn(secured, key)) fail(404, 'not_found');
      const me = currentUser(req) || fail(401, 'signed_out');
      data = await timed(key, () => secured[key]({ me, req, url, body: m.body }));
    } catch (e) { [status, data] = failed(e, 'live connection'); }
    const text = JSON.stringify({ type: 'answer', id: m.id, status, data });
    const out = m.zip && text.length > 1400 ? await promisify(gzip)(text) : text;
    if (ws.readyState === 1) ws.send(out);
  };
  const wss = new WebSocketServer({ noServer: true, maxPayload: 400_000 });
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const background = req.url === '/ws?background=1';
    const me = (background || req.url === '/ws') && sameOrigin(req) && currentUser(req);
    if (!me) return socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    wss.handleUpgrade(req, socket, head, (ws) => {
      const name = me.username;
      if ((sockets.get(name)?.size ?? 0) >= 20) return ws.close(4008);
      ws.sessionHash = sessionHash(req);
      ws.alive = true;
      ws.unsure = new Set(); // in chats ki khabar bheji, magar abhi pakka nahi ke pohanchi
      ws.on('pong', () => { ws.alive = true; if (!ws.acks) ws.unsure.clear(); });
      ws.on('error', () => {});
      ws.background = ws.service = background;
      // "Online" tabhi badalta hai jab pehli khirki khule ya aakhri band ho.
      const change = (act) => {
        const was = isOnline(name);
        act();
        const online = isOnline(name);
        if (was === online || shut) return;
        stir();
        if (online) { push(name, { type: 'presence', username: name, online }); pushPresence(name, { type: 'presence', username: name, online }); return; }
        const lastSeen = Date.now();
        safely(() => q('UPDATE users SET last_seen = ? WHERE username = ?').run(lastSeen, name)); // disk bhari ho to bhi server na gire
        pushPresence(name, { type: 'presence', username: name, online, lastSeen });
      };
      change(() => {
        if (!sockets.has(name)) sockets.set(name, new Set());
        sockets.get(name).add(ws);
      });
      ws.send(HELLO);
      let lastTyping = 0;
      ws.on('message', (data) => {
        let m;
        try { m = JSON.parse(data); } catch { return; }
        if (!isObject(m)) return;
        if (m.acks === true) { ws.acks = true; return; } // yeh app raseed deti hai
        if (m.got) { // true: safha saamne khula hai. Warna is aik baat ki notification dikha di.
          if (m.got === true) ws.saw = Date.now();
          for (const o of sockets.get(name) ?? []) if (o.sessionHash.equals(ws.sessionHash)) if (m.got === true) o.unsure.clear(); else o.unsure.delete(m.got);
          return;
        }
        if (!ws.acks) ws.unsure.clear();
        if (m.calls === true) { for (const said of [...calls.missed(name), ...rooms.missed(name)]) ws.send(JSON.stringify(said)); return; } // app abhi juri: baj rahi ghanti, ya chhoote hue signal
        if (m.ping) return ws.send('{"type":"pong"}'); // app poochti hai: connection zinda hai?
        if (Number.isSafeInteger(m.id) && typeof m.path === 'string' && (m.body === undefined || isObject(m.body))) return void answer(ws, req, m);
        // App peeche gayi: connection thori der rehta hai taake wapsi foran ho, magar "online" nahi, aur notification push se jati hai.
        if (typeof m.away === 'boolean') return background ? undefined : change(() => { ws.background = m.away; if (m.away && ws.acks) wakeMissed(name, ws); });
        if (!['text', 'voice'].includes(m.typing) || typeof m.chat !== 'string' || Date.now() - lastTyping < 100) return;
        lastTyping = Date.now();
        if (settingsOf(name).no_typing) return; // "likh raha hai" chhupaya hua
        if (findChat(name, m.chat)) for (const u of usersIn(m.chat)) if (u !== name) push(u, { type: 'typing', chat: m.chat, username: name, kind: m.typing });
      });
      ws.on('close', (code) => {
        change(() => {
          const set = sockets.get(name);
          set.delete(ws);
          if (!set.size) sockets.delete(name);
        });
        if (code === 1006 && !closing && !ws.acks) wakeMissed(name, ws); // raseed dene wali app ka hisaab wake khud rakhta hai: shayad foran wapas jur jaye
      });
    });
  });
  let beat = 0;
  const heartbeat = setInterval(() => {
    beat++;
    for (const ws of wss.clients) {
      // A live socket must not outlive the database session that authorized it.
      if (!sessionIsActive(ws)) { ws.close(4001, 'session_expired'); continue; }
      if (ws.background && beat % 4) continue; // phone ki battery bachane ke liye har 2 minute
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 30_000);
  heartbeat.unref();

  // Shuru aur band hona bhi log mein. Pichhli dafa "Stopped" na likha gaya ho to server gira tha, ya bijli gayi.
  const kept = (key) => q('SELECT value FROM meta WHERE key = ?').get(key)?.value;
  const before = kept('last_version');
  if (kept('running') === 'yes') logs.server('error', 'server', 'The server did not close properly last time: a crash, a power cut, a forced restart, or a restored backup.', 0);
  logs.server('info', 'server', before && before !== version ? `Started, updated from version ${before} to ${version}.` : `Started, version ${version}.`, 0);
  q("INSERT OR REPLACE INTO meta VALUES ('running', 'yes'), ('last_version', ?)").run(version);
  newsSoon();
  const close = () => new Promise((resolve) => {
    if (!closing) safely(() => { logs.server('info', 'server', 'Stopped.', 0); q("UPDATE meta SET value = 'no' WHERE key = 'running'").run(); });
    closing = true;
    const stopped = backup?.stop();
    clearInterval(sweeper);
    clearTimeout(expiring);
    clearTimeout(newsTimer);
    news.stop();
    clearInterval(releaser);
    clearInterval(counter);
    clearInterval(knocker);
    calls.stop();
    rooms.stop();
    monitor.stop();
    clearTimeout(stirring?.timer);
    safely(countDay);
    clearInterval(heartbeat);
    for (const ws of wss.clients) ws.terminate();
    server.close(() => setTimeout(async () => { await stopped; shut = true; db.close(); resolve(); }, 50));
    server.closeAllConnections();
  });

  return { server, db, sockets, attempts, sweep, releaseDue, backupIfDue, firstInvite, mail: mailer.on, relay: relay.on, calls, rooms, messageDays: limits.now.messageDays, monitor, news, crashed: (e) => logs.server('error', 'server', `CRASHED: ${faultText(e)}`, 0), close };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT) || 3000;
  const ttlDays = Number(process.env.MESSAGE_DAYS ?? 7); // 0 = kabhi delete na karein
  const dbPath = process.env.DB_PATH || join(ROOT, 'data', 'baithak.db');
  const app = createApp({
    dbPath,
    filesPath: process.env.FILES_PATH || join(dirname(dbPath), 'files'),
    maxStorageMb: Number(process.env.MAX_STORAGE_MB) || 5000,
    maxUserMb: Number(process.env.MAX_USER_MB) || 500,
    maxUsers: Number(process.env.MAX_USERS) || 2000,
    ttlDays,
    backupPath: process.env.BACKUP_PATH,
    backupDays: Number(process.env.BACKUP_DAYS ?? 3), // 0 = band
    trustProxy: process.env.TRUST_PROXY === '1',
    updates: { on: process.env.UPDATE_CHECK !== '0' },
    apk: { dir: join(dirname(dbPath), 'app'), on: process.env.UPDATE_CHECK !== '0' },
    mail: {
      key: process.env.RESEND_API_KEY, from: process.env.MAIL_FROM,
      daily: Number(process.env.MAIL_PER_DAY || 100), monthly: Number(process.env.MAIL_PER_MONTH || 3000), // 0 = koi hadd nahi
    },
    turn: {
      key: process.env.TURN_KEY_ID, token: process.env.TURN_KEY_TOKEN, gb: Number(process.env.TURN_GB || 800),
      account: process.env.CLOUDFLARE_ACCOUNT_ID, usage: process.env.CLOUDFLARE_USAGE_TOKEN,
    },
  });
  app.server.listen(port, () => {
    console.log(`Enclave is running: http://localhost:${port}`);
    console.log(app.messageDays ? `Messages are deleted after ${app.messageDays} days${app.messageDays === ttlDays ? '' : ', set in the admin portal'}.` : 'Messages are kept until deleted.');
    console.log(app.relay ? 'Calls can use the relay.' : 'Calls connect directly only: TURN_KEY_ID and TURN_KEY_TOKEN are not set.');
    if (app.mail) console.log('Email is on.');
    else if (process.env.RESEND_API_KEY) console.log('Email is off: MAIL_FROM is missing or is not an address.');
    if (app.firstInvite) {
      console.log(`\nInvite code for the first (admin) account:\n\n    ${app.firstInvite}\n`);
    }
  });
  process.on('uncaughtExceptionMonitor', (e) => app.crashed(e)); // sirf likhta hai: server waise hi rukta aur dobara chalta hai
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => app.close().then(() => process.exit(0)));
}

