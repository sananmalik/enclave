// Database ka dhancha, aur pehle version ke data ko naye mein lana.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const directId = (a, b) => [a, b].sort().join(':');

const BASE = `
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY, name TEXT NOT NULL, is_admin INTEGER NOT NULL,
    salt TEXT NOT NULL, auth_hash BLOB NOT NULL,
    public_key TEXT NOT NULL, wrapped_key TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (
    hash BLOB PRIMARY KEY, username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS invites (hash BLOB PRIMARY KEY, expires INTEGER NOT NULL);
`;

// box = lock shuda cheez, keys = {username: us ke liye lock shuda chaabi}
const V2 = `
  ALTER TABLE users ADD COLUMN last_seen INTEGER;
  ALTER TABLE users ADD COLUMN profile TEXT;
  CREATE TABLE chats (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL,
    owner TEXT REFERENCES users ON DELETE SET NULL, info TEXT);
  CREATE TABLE chat_members (
    chat TEXT NOT NULL REFERENCES chats ON DELETE CASCADE,
    username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    since INTEGER NOT NULL DEFAULT 0, read_id INTEGER NOT NULL DEFAULT 0, delivered_id INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (chat, username));
  CREATE INDEX chat_members_user ON chat_members (username);
  CREATE TABLE msgs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat TEXT NOT NULL REFERENCES chats ON DELETE CASCADE,
    sender TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT, file TEXT, ts INTEGER NOT NULL,
    edited INTEGER, UNIQUE (sender, cid));
  CREATE INDEX msgs_chat ON msgs (chat, id);
  CREATE INDEX msgs_ts ON msgs (ts);
  CREATE TABLE reactions (
    message INTEGER NOT NULL REFERENCES msgs ON DELETE CASCADE,
    username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT NOT NULL,
    PRIMARY KEY (message, username));
  CREATE TABLE files (
    id TEXT PRIMARY KEY, chat TEXT NOT NULL, owner TEXT NOT NULL, size INTEGER NOT NULL, ts INTEGER NOT NULL);
`;

// links: do logon ka taalluq. a < b, aur by woh jis ne request bheji ya block kiya.
const V3 = `
  CREATE TABLE links (
    a TEXT NOT NULL REFERENCES users ON DELETE CASCADE, b TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    state TEXT NOT NULL, by TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (a, b), CHECK (a < b));
  CREATE INDEX links_b ON links (b);
  ALTER TABLE invites ADD COLUMN inviter TEXT REFERENCES users ON DELETE CASCADE;
  CREATE TABLE reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT, reporter TEXT NOT NULL,
    username TEXT NOT NULL REFERENCES users ON DELETE CASCADE, reason TEXT NOT NULL, ts INTEGER NOT NULL);
  CREATE TABLE push_subs (
    endpoint TEXT PRIMARY KEY, session BLOB NOT NULL REFERENCES sessions ON DELETE CASCADE,
    username TEXT NOT NULL REFERENCES users ON DELETE CASCADE, site TEXT NOT NULL, muted TEXT NOT NULL);
  CREATE INDEX push_subs_user ON push_subs (username);
  CREATE INDEX files_owner ON files (owner);
  -- Ab tak sab members aik doosre ko dekhte thay: un ka taalluq qaim rahe.
  INSERT INTO links SELECT x.username, y.username, 'friends', x.username, 0 FROM users x JOIN users y ON x.username < y.username;
`;

// pins: chat mein upar tika hua message. Message mitne par pin bhi khud mit jata hai.
const V4 = `
  CREATE TABLE pins (
    message INTEGER PRIMARY KEY REFERENCES msgs ON DELETE CASCADE,
    chat TEXT NOT NULL REFERENCES chats ON DELETE CASCADE,
    by TEXT NOT NULL, ts INTEGER NOT NULL);
  CREATE INDEX pins_chat ON pins (chat, ts);
`;

// hidden: jo messages kisi ne sirf apne liye mitaye. Baqi logon ke paas rehte hain.
const V5 = `
  CREATE TABLE hidden (
    username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    message INTEGER NOT NULL REFERENCES msgs ON DELETE CASCADE,
    PRIMARY KEY (username, message));
  CREATE INDEX hidden_message ON hidden (message);
`;

// Raaz ki settings, poll ke vote, ghaib hone wale messages aur group admins. Poll ke vote (reaction ki tarah lock shuda: server ko pata nahi kis ko vote diya).
const V6 = `
  ALTER TABLE users ADD COLUMN hide_presence INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE users ADD COLUMN no_receipts INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE votes (
    message INTEGER NOT NULL REFERENCES msgs ON DELETE CASCADE,
    username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT NOT NULL,
    PRIMARY KEY (message, username));
  -- Ghaib hone wale messages: chat ka timer (seconds), aur har message ki apni muddat jo bhejte waqt lagti hai.
  ALTER TABLE chats ADD COLUMN ttl INTEGER;
  ALTER TABLE msgs ADD COLUMN expires INTEGER;
  CREATE INDEX msgs_expires ON msgs (expires) WHERE expires IS NOT NULL;
  -- Group ke admins (JSON list). Malik hamesha admin hai, is list mein nahi.
  ALTER TABLE chats ADD COLUMN admins TEXT;
  -- Baad mein jane wale messages: bhejne wale ke device par lock ho chuke, server waqt aane tak rakhta hai.
  CREATE TABLE scheduled (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat TEXT NOT NULL REFERENCES chats ON DELETE CASCADE,
    sender TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT NOT NULL, due INTEGER NOT NULL,
    UNIQUE (sender, cid));
  CREATE INDEX scheduled_due ON scheduled (due);
`;

// Version 6 ki kuch pehli shaklein (jo kisi ne beech mein chalayin) mein sab kuch nahi tha.
// Yeh qadam sirf woh daalta hai jo maujood nahi, is liye version 6 ya 7 ki kisi bhi shakal par chal sakta hai.
function fillGaps(db) {
  const has = (table, column) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
  const add = (table, column, type) => { if (!has(table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`); };
  add('users', 'hide_presence', 'INTEGER NOT NULL DEFAULT 0');
  add('users', 'no_receipts', 'INTEGER NOT NULL DEFAULT 0');
  add('chats', 'ttl', 'INTEGER');
  add('chats', 'admins', 'TEXT');
  add('msgs', 'expires', 'INTEGER');
  // Version 8. once: photo jo har shakhs sirf ek dafa khol sakta hai, aur opened: kis ne khol li. closes: poll band hone ka waqt.
  add('msgs', 'once', 'INTEGER NOT NULL DEFAULT 0');
  add('msgs', 'closes', 'INTEGER');
  // Version 9. sender bhi index mein hai: na parhe hue ginne aur group ke log dhoondne ke liye poore messages disk se nahi parhne parte.
  db.exec(`
    CREATE TABLE IF NOT EXISTS votes (
      message INTEGER NOT NULL REFERENCES msgs ON DELETE CASCADE,
      username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT NOT NULL,
      PRIMARY KEY (message, username));
    CREATE INDEX IF NOT EXISTS msgs_expires ON msgs (expires) WHERE expires IS NOT NULL;
    CREATE TABLE IF NOT EXISTS scheduled (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat TEXT NOT NULL REFERENCES chats ON DELETE CASCADE,
      sender TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT NOT NULL, due INTEGER NOT NULL,
      UNIQUE (sender, cid));
    CREATE INDEX IF NOT EXISTS scheduled_due ON scheduled (due);
    CREATE INDEX IF NOT EXISTS msgs_chat_sender ON msgs (chat, id, sender);
    DROP INDEX IF EXISTS msgs_chat;
    CREATE INDEX IF NOT EXISTS msgs_once ON msgs (file) WHERE once = 1;
    CREATE TABLE IF NOT EXISTS opened (
      message INTEGER NOT NULL REFERENCES msgs ON DELETE CASCADE,
      username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      PRIMARY KEY (message, username));
  `);
  // Version 10. Typing chhupana; sirf admin bolen (announce) aur dheema group (slow, seconds);
  // purani likhai (edits, lock shuda); group ka link aur us se aayi darkhwastein.
  add('users', 'no_typing', 'INTEGER NOT NULL DEFAULT 0');
  add('chats', 'announce', 'INTEGER NOT NULL DEFAULT 0');
  add('chats', 'slow', 'INTEGER NOT NULL DEFAULT 0');
  db.exec(`
    CREATE TABLE IF NOT EXISTS edits (
      message INTEGER NOT NULL REFERENCES msgs ON DELETE CASCADE,
      box TEXT NOT NULL, keys TEXT NOT NULL, ts INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS edits_message ON edits (message, ts);
    CREATE TABLE IF NOT EXISTS group_links (
      hash BLOB PRIMARY KEY, chat TEXT NOT NULL UNIQUE REFERENCES chats ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS group_requests (
      chat TEXT NOT NULL REFERENCES chats ON DELETE CASCADE,
      username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      ts INTEGER NOT NULL, PRIMARY KEY (chat, username));
    CREATE INDEX IF NOT EXISTS group_requests_user ON group_requests (username);
  `);
  // Version 11. Khamosh message ki notification na server ke ishare se banti hai, na us ginti se jo app band hone par li jati hai.
  add('msgs', 'silent', 'INTEGER NOT NULL DEFAULT 0');
  add('scheduled', 'silent', 'INTEGER NOT NULL DEFAULT 0');
  // Version 12. Stories: 24 ghante, sirf un contacts ke liye jin ki chaabi keys mein hai. story_views: kis ne dekhi.
  db.exec(`
    CREATE TABLE IF NOT EXISTS stories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT NOT NULL, file TEXT, ts INTEGER NOT NULL, expires INTEGER NOT NULL,
      UNIQUE (owner, cid));
    CREATE INDEX IF NOT EXISTS stories_expires ON stories (expires);
    CREATE INDEX IF NOT EXISTS stories_file ON stories (file) WHERE file IS NOT NULL;
    CREATE TABLE IF NOT EXISTS story_views (
      story INTEGER NOT NULL REFERENCES stories ON DELETE CASCADE,
      username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      ts INTEGER NOT NULL, PRIMARY KEY (story, username));
  `);
  // Version 13. Event log (keepLog) aur server ki har dafa (openLog).
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (n INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, start INTEGER NOT NULL, shape INTEGER NOT NULL);
  `);
  // Version 14. Sab ke liye mitaya hua message: jagah rehti hai ("This message was deleted"), mawad nahi.
  add('msgs', 'gone', 'INTEGER NOT NULL DEFAULT 0');
  // Version 15. Login ki fehrist: kab login hua aur kis device se. Purane logins mein khali rehta hai.
  add('sessions', 'created', 'INTEGER');
  add('sessions', 'device', 'TEXT');
  // Version 16. Wall: har chat ki saanjhi deewar. Messages ki muddat in par nahi lagti: utarne tak lage rehte hain.
  // file: polaroid ki photo. opens aur letter: band lifafa. Khat alag se lock hai, aur us waqt se pehle server kisi aur ko nahi deta.
  // note_marks: har shakhs ka apna aik nishan (tick, jagah, reaction). Lock shuda: server ko nahi pata kis ne kya tick kiya.
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat TEXT NOT NULL REFERENCES chats ON DELETE CASCADE,
      owner TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT NOT NULL, ts INTEGER NOT NULL, edited INTEGER NOT NULL DEFAULT 0,
      file TEXT, opens INTEGER, letter TEXT,
      UNIQUE (owner, cid));
    CREATE INDEX IF NOT EXISTS notes_chat ON notes (chat, id);
    CREATE TABLE IF NOT EXISTS note_marks (
      note INTEGER NOT NULL REFERENCES notes ON DELETE CASCADE,
      username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      cid TEXT NOT NULL, box TEXT NOT NULL, keys TEXT NOT NULL, PRIMARY KEY (note, username));
  `);
  // Version 17. Chat ki files aur un ki jagah ginne ke liye sirf file wale messages: baqi saari chat disk se nahi parhni parti.
  db.exec('CREATE INDEX IF NOT EXISTS msgs_files ON msgs (chat, id, file) WHERE file IS NOT NULL');
  // Version 18. Har shakhs ki apni cheezein (rakhe hue naam, khane, parday), usi ki key se lock, taake us ke sab devices par aik jaisi hon.
  // n: kitni dafa badli. Alag table: users ki qataar har request par parhi jati hai, yeh dabba us ke sath na aaye.
  db.exec(`
    CREATE TABLE IF NOT EXISTS things (
      username TEXT PRIMARY KEY REFERENCES users ON DELETE CASCADE,
      n INTEGER NOT NULL, cid TEXT NOT NULL, box TEXT NOT NULL, key TEXT NOT NULL);
  `);
  // Version 19. Admin ke safhe ke liye: account kab bana (purane accounts ka pata nahi), aur roka hua hai to kab se.
  add('users', 'joined', 'INTEGER');
  add('users', 'suspended', 'INTEGER');
  // Version 20. role: owner (aik hi), admin, moderator, ya khaali. is_admin ab sirf owner par: purana version kabhi wapas chale to wohi admin ho.
  // Pehla admin owner banta hai. admin_log: portal mein kis ne kab kya kiya. days: har din ki sirf ginti, kisi ka naam nahi.
  add('users', 'role', 'TEXT');
  db.exec(`
    UPDATE users SET role = CASE WHEN rowid = (SELECT MIN(rowid) FROM users WHERE is_admin) THEN 'owner' ELSE 'admin' END WHERE is_admin AND role IS NULL;
    UPDATE users SET is_admin = 0 WHERE role = 'admin';
    CREATE TABLE IF NOT EXISTS admin_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, target TEXT, more TEXT);
    CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, active INTEGER NOT NULL, messages INTEGER NOT NULL, space INTEGER NOT NULL);
  `);
  // Version 21. Rokna kab khud khatam ho (khaali: jab tak ijazat na mile) aur kyun. taken: shikayat kaun dekh raha hai.
  // staff_notes: portal walon ki aapas ki yaad-dehani, account ke sath mit jati hai.
  add('users', 'suspended_until', 'INTEGER');
  add('users', 'suspended_why', 'TEXT');
  add('reports', 'taken', 'TEXT');
  db.exec(`
    CREATE TABLE IF NOT EXISTS staff_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      who TEXT NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS staff_notes_username ON staff_notes (username);
  `);
  // Version 22. Email: password bhool jane par code isi par jata hai. codes: bheje hue codes, sirf hash. ticket maangne wale browser ke paas hota hai
  // aur hash usi se banta hai, is liye chori hui database se code nahi nikalta. username khaali: aisa account hai hi nahi, magar jawab wohi jata hai.
  // shares: har device par rakhi hui band chabi ka doosra aadha, sirf email ke code ke baad milta hai. mails: har din ki ginti (UTC, Resend bhi waise hi ginta hai).
  add('users', 'email', 'TEXT');
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (email) WHERE email IS NOT NULL;
    CREATE TABLE IF NOT EXISTS codes (
      ticket BLOB PRIMARY KEY, kind TEXT NOT NULL, username TEXT REFERENCES users ON DELETE CASCADE, email TEXT, device TEXT,
      code BLOB, tries INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS codes_username ON codes (username);
    CREATE INDEX IF NOT EXISTS codes_email ON codes (email);
    CREATE TABLE IF NOT EXISTS shares (
      id TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES users ON DELETE CASCADE, share TEXT NOT NULL, session BLOB, ts INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS shares_username ON shares (username);
    CREATE TABLE IF NOT EXISTS mails (day TEXT PRIMARY KEY, sent INTEGER NOT NULL);
  `);
  // Version 23. Portal ki kitabein (logs.js), 30 din: kaun kab kahan se login hua, server ka haal, aur kaunsi email gayi (pata chhupa hua).
  // username par foreign key nahi: account mite to forget() mitata hai. blocks: roke hue pate. seen: khatre ki kaunsi ghanti dekh li gayi.
  db.exec(`
    CREATE TABLE IF NOT EXISTS security_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, what TEXT NOT NULL, username TEXT, ip TEXT NOT NULL, place TEXT, device TEXT, known INTEGER);
    CREATE INDEX IF NOT EXISTS security_log_ts ON security_log (ts);
    CREATE INDEX IF NOT EXISTS security_log_ip ON security_log (ip);
    CREATE INDEX IF NOT EXISTS security_log_username ON security_log (username);
    CREATE TABLE IF NOT EXISTS server_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, last INTEGER NOT NULL, n INTEGER NOT NULL, level TEXT NOT NULL, area TEXT NOT NULL, text TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS mail_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, username TEXT, address TEXT NOT NULL, why TEXT);
    CREATE TABLE IF NOT EXISTS blocks (ip TEXT PRIMARY KEY, until INTEGER NOT NULL, ts INTEGER NOT NULL, who TEXT NOT NULL, why TEXT);
    CREATE TABLE IF NOT EXISTS seen (key TEXT PRIMARY KEY, ts INTEGER NOT NULL);
  `);
  // Version 24. "Report a problem" (bugs.js). state: new, doing, fixed, closed. done: kab khatam hui, is ke 90 din baad mit jati hai. seen: likhne wale ne jawab dekha.
  // Tasveer alag table mein: fehrist kholte waqt woh na parhi jaye.
  db.exec(`
    CREATE TABLE IF NOT EXISTS bugs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      place TEXT NOT NULL, text TEXT NOT NULL, device TEXT, state TEXT NOT NULL DEFAULT 'new', taken TEXT, reply TEXT,
      ts INTEGER NOT NULL, changed INTEGER NOT NULL, done INTEGER, seen INTEGER NOT NULL DEFAULT 1);
    CREATE INDEX IF NOT EXISTS bugs_username ON bugs (username);
    CREATE INDEX IF NOT EXISTS bugs_state ON bugs (state);
    CREATE TABLE IF NOT EXISTS bug_pictures (bug INTEGER PRIMARY KEY REFERENCES bugs ON DELETE CASCADE, data BLOB NOT NULL);
  `);
  // Version 25. same: yehi masla pehle wali report mein hai, jawab wahin se aata hai. crashes: tooti hui app ki khabar, aik ghalti aik qatar. Kis ne bheji, yeh likha hi nahi jata.
  add('bugs', 'same', 'INTEGER REFERENCES bugs ON DELETE SET NULL');
  db.exec(`
    CREATE INDEX IF NOT EXISTS bugs_same ON bugs (same);
    CREATE TABLE IF NOT EXISTS crashes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, error TEXT NOT NULL UNIQUE, version TEXT NOT NULL, n INTEGER NOT NULL,
      first INTEGER NOT NULL, last INTEGER NOT NULL, fixed INTEGER, back INTEGER NOT NULL DEFAULT 0);
  `);
  // Version 26. hours: days jaisi hi ginti, magar har ghante ki (2026-12-30T21). Portal ke "24 hours" ke liye, teen din baad mit jati hai.
  db.exec('CREATE TABLE IF NOT EXISTS hours (hour TEXT PRIMARY KEY, active INTEGER NOT NULL, messages INTEGER NOT NULL, space INTEGER NOT NULL)');
  // Version 27. Team ki khabar (news.js). ts: baat kab ki hai. came: ghanti kab baji, 0: bina ghanti. news_off: kis ne kaunsi qisam band ki.
  add('users', 'news_off', 'TEXT');
  db.exec(`
    CREATE TABLE IF NOT EXISTS staff_news (key TEXT PRIMARY KEY, ts INTEGER NOT NULL, came INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS news_seen (
      key TEXT NOT NULL REFERENCES staff_news ON DELETE CASCADE, username TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
      PRIMARY KEY (key, username)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS news_seen_user ON news_seen (username);
  `);
  // Version 28. Band ki hui report ab mitti nahi: done kab, done_by kis ne, how: dismissed ya suspended (days: kitne din, khaali: jab tak ijazat na mile), why: team ki likhi hui wajah.
  // Khuli report par how 'again': band ho chuki thi, kisi ne dobara kholi. 180 din baad khud mit jati hai (server.js).
  add('reports', 'done', 'INTEGER');
  add('reports', 'done_by', 'TEXT');
  add('reports', 'how', 'TEXT');
  add('reports', 'days', 'INTEGER');
  add('reports', 'why', 'TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS reports_done ON reports (done)');
  // Version 29. Calls ki sirf ginti, din ke hisaab se: kis ne kis ko ki aur kis waqt, yeh kahin nahi likha jata. kind: two ya group.
  // answered: baat hui, missed: kisi ne na uthayi, failed: uthayi magar juri nahi. seconds: kul baat. relayed aur direct: app ne bataya ke awaz kis raste gayi.
  db.exec(`CREATE TABLE IF NOT EXISTS call_days (
    day TEXT NOT NULL, kind TEXT NOT NULL, answered INTEGER NOT NULL DEFAULT 0, missed INTEGER NOT NULL DEFAULT 0, declined INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0,
    seconds INTEGER NOT NULL DEFAULT 0, relayed INTEGER NOT NULL DEFAULT 0, direct INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind)) WITHOUT ROWID`);
}

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  // WAL: backup aur likhna aik sath chal sakte hain. FULL: bijli jane par bhi bheja hua message mehfooz rehta hai.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;');
  const { user_version: version } = db.prepare('PRAGMA user_version').get();
  db.exec('BEGIN');
  try {
    if (version < 29) upgrade(db, version);
    keepLog(db); // har dafa: triggers hamesha isi code wale hon
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return db;
}
function upgrade(db, version) {
  if (version < 2) {
    db.exec(BASE + V2);
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'messages'").get()) fromV1(db);
  }
  if (version < 3) db.exec(V3);
  if (version < 4) db.exec(V4);
  if (version < 5) db.exec(V5);
  if (version < 6) db.exec(V6);
  fillGaps(db);
  db.exec('DELETE FROM runs; PRAGMA user_version = 29'); // database ki shakal badli: sab ko ek dafa poori list
}

/**
 * Event log: kaunsi chat ya shakhs kis number par badla, taake wapas aane wale ko sirf nayi cheezein bhejni paren.
 * Number hamesha barhta hai (AUTOINCREMENT). Har cheez ka sirf aakhri number rehta hai, is liye log kabhi be-hadd nahi barhta.
 * Database khud (triggers) likhta hai, usi transaction mein jis mein tabdeeli hui: na code ki koi tabdeeli is se chhoot sakti hai,
 * na kisi ke mitne se khud mitne wali cheez, aur na bijli jane par log aur data alag alag reh sakte hain.
 */
function keepLog(db) {
  const old = db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name GLOB 'log_*'").all();
  db.exec(old.map((t) => `DROP TRIGGER ${t.name};`).join(''));
  let id = 0;
  // DELETE phir INSERT, "OR REPLACE" nahi: bahar wala hukm OR IGNORE ho to SQLite andar bhi wohi lagata hai aur naya number reh jata.
  const on = (events, table, rows) => {
    for (const event of events) {
      db.exec(`CREATE TRIGGER log_${++id} AFTER ${event} ON ${table} BEGIN
        ${rows(event.startsWith('DELETE') ? 'OLD' : 'NEW').map((keys) => `
          DELETE FROM events WHERE key IN (${keys});
          INSERT INTO events (key) ${keys};`).join('')}
      END`);
    }
  };
  const all = ['INSERT', 'UPDATE', 'DELETE'];
  const chat = (value) => `SELECT 'chat ' || ${value}`;
  const user = (value) => `SELECT 'user ' || ${value}`;
  on(all, 'chats', (r) => [chat(`${r}.id`)]);
  on(all, 'chat_members', (r) => [chat(`${r}.chat`)]);
  on(all, 'msgs', (r) => [chat(`${r}.chat`)]);
  on(all, 'pins', (r) => [chat(`${r}.chat`)]);
  // Message mitne se yeh khud mit-te hain; tab message ki apni khabar kaafi hai.
  for (const table of ['reactions', 'votes', 'opened', 'hidden']) on(all, table, (r) => [`SELECT 'chat ' || chat FROM msgs WHERE id = ${r}.message`]);
  on(['INSERT', 'UPDATE OF name, public_key, profile'], 'users', (r) => [user(`${r}.username`)]);
  // "Parh liya" chhupana us ki har chat mein doosron ko dikhne wali list badalta hai.
  on(['UPDATE OF no_receipts'], 'users', (r) => [`SELECT 'chat ' || chat FROM chat_members WHERE username = ${r}.username`]);
  // Link se aane wala: group chalane walon ko us ka naam aur key bhi chahiye.
  on(all, 'group_requests', (r) => [chat(`${r}.chat`), user(`${r}.username`)]);
  on(all, 'links', (r) => [user(`${r}.a`), user(`${r}.b`)]);
}

/**
 * Log ko nishan (token) ki shakal mein parhna: "run.number".
 * Backup wapas lagne par number peeche chale jate hain aur wohi number dobara kisi aur cheez ko milte hain. Is liye server har dafa
 * chalne par apna naam aur us waqt ka number likhta hai. Nishan tabhi maante hain jab us dafa ka naam yahan ho aur number us se
 * agli dafa ke shuru hone se pehle ka ho. Purani database mein baad ki dafa ka naam hota hi nahi.
 * shape: list ki shakal ka number. Badal jaye to purane nishan kisi kaam ke nahi: un ke paas nayi cheez hoti hi nahi.
 */
export function openLog(db, run, shape) {
  const last = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'events'");
  const now = () => last.get()?.seq ?? 0;
  db.prepare('DELETE FROM runs WHERE shape != ?').run(shape);
  db.prepare('INSERT INTO runs (name, start, shape) VALUES (?, ?, ?)').run(run, now(), shape);
  db.exec('DELETE FROM runs WHERE id NOT IN (SELECT id FROM runs ORDER BY id DESC LIMIT 200)');
  const find = db.prepare('SELECT id FROM runs WHERE name = ?');
  const next = db.prepare('SELECT start FROM runs WHERE id > ? ORDER BY id LIMIT 1');
  const later = db.prepare('SELECT 1 FROM events WHERE key = ? AND n > ?');
  return {
    token: () => `${run}.${now()}`,
    /** Is nishan ka number, ya null: tab poori list bhejni hai. */
    since(token) {
      const [, name, n] = /^([\w-]+)\.(\d{1,15})$/.exec(token ?? '') ?? [];
      const known = name && find.get(name);
      return known && Number(n) <= (next.get(known.id)?.start ?? now()) ? Number(n) : null;
    },
    changed: (key, since) => !!later.get(key, since),
  };
}
/** Jo chats aur log ab hain hi nahi un ke naam log mein bhi na rahen. */
export const tidyLog = (db) => db.exec(`DELETE FROM events WHERE (key GLOB 'chat *' AND substr(key, 6) NOT IN (SELECT id FROM chats))
  OR (key GLOB 'user *' AND substr(key, 6) NOT IN (SELECT username FROM users))`);

// Purane messages waise hi rehte hain; keys khali hone se app unhein purane tareeqe se kholti hai.
function fromV1(db) {
  const addChat = db.prepare("INSERT OR IGNORE INTO chats (id, kind) VALUES (?, 'direct')");
  const addMember = db.prepare('INSERT OR IGNORE INTO chat_members (chat, username) VALUES (?, ?)');
  const addMessage = db.prepare('INSERT INTO msgs (id, chat, sender, cid, box, ts) VALUES (?, ?, ?, ?, ?, ?)');
  for (const m of db.prepare('SELECT * FROM messages ORDER BY id').all()) {
    const chat = directId(m.sender, m.recipient);
    addChat.run(chat);
    addMember.run(chat, m.sender);
    addMember.run(chat, m.recipient);
    addMessage.run(m.id, chat, m.sender, m.cid, m.box, m.ts);
  }
  const setRead = db.prepare('UPDATE chat_members SET read_id = ?1, delivered_id = ?1 WHERE chat = ?2 AND username = ?3');
  for (const r of db.prepare('SELECT * FROM reads').all()) setRead.run(r.last_id, directId(r.reader, r.peer), r.reader);
  db.exec('DROP TABLE reads; DROP TABLE messages;');
}
