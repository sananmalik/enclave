// "Report a problem": app mein kya kharab hai, team ko batana aur us ka jawab. Yeh lock nahi hoti: team ko parhni hai, aur form yeh saaf likhta hai.
// Logon ki shikayatein (reports) alag hain: woh yahan nahi.
export const BUG_PLACES = ['chats', 'calls', 'stories', 'wall', 'notifications', 'login', 'other'];
export const BUG_DAYS = 90; // theek ya band hone ke itne din baad khud mit jati hai
const DAY = 86_400_000;
const MAX_TEXT = 2000, MAX_REPLY = 1000;
const MAX_PICTURE = 280_000; // app isi tak chhoti kar ke bhejti hai
const MAX_KEPT = 50; // aik shakhs ki itni reports aik waqt mein
const PAGE = 20;
/** Device ki yehi baatein, aur itni lambi. Koi aur khana aaye to phenk diya jata hai. */
const FACTS = { version: 20, app: 60, screen: 40, error: 400 };
const DONE = ['fixed', 'closed'];
const MAX_CRASHES = 200; // itni alag alag ghaltiyan: is ke baad sab se purani jati hai

const typeOf = (b) => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg'
  : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : null);

/** room: itni jagah disk par hai ya nahi (nahi to khud mana karta hai). */
export function createBugs(q, { fail, room, now = Date.now }) {
  const idOf = (v) => (Number.isSafeInteger(Number(v)) ? Number(v) : 0);
  const find = (id) => q('SELECT * FROM bugs WHERE id = ?').get(idOf(id)) ?? fail(404, 'no_bug');
  const words = (v, most) => {
    const text = typeof v === 'string' ? v.trim() : '';
    if (text.length > most) fail(400, 'too_long');
    return text;
  };
  const factsOf = (v) => {
    if (v === null || typeof v !== 'object') return null;
    const kept = Object.entries(FACTS).flatMap(([k, most]) => (Object.hasOwn(v, k) && typeof v[k] === 'string' && v[k] ? [[k, v[k].slice(0, most)]] : []));
    return kept.length ? JSON.stringify(Object.fromEntries(kept)) : null;
  };
  const pictureOf = (v) => {
    if (v === null || v === undefined) return null;
    if (typeof v !== 'string' || !v || !/^[A-Za-z0-9+/]+={0,2}$/.test(v)) fail(400, 'bad_picture');
    const bytes = Buffer.from(v, 'base64');
    if (bytes.length > MAX_PICTURE) fail(413, 'too_big');
    return typeOf(bytes) ? bytes : fail(400, 'bad_picture');
  };
  const open = (b) => ({ ...b, device: b.device && JSON.parse(b.device), picture: !!b.picture });
  const mainOf = (b) => (b.same ? find(b.same) : b);
  /** Is masle ki sab reports: pehli, aur jo us se jori gayin. */
  const writers = (id) => q('SELECT DISTINCT username FROM bugs WHERE id = ?1 OR same = ?1').all(id).map((b) => b.username);
  /** Pehli report ja rahi hai: jo us se juri thin un mein se sab se purani us ki jagah le. */
  const passOn = (id, leaving) => {
    const next = q('SELECT MIN(id) id FROM bugs WHERE same = ? AND username <> ?').get(id, leaving).id;
    if (next) { q('UPDATE bugs SET same = ?1 WHERE same = ?2 AND id <> ?1').run(next, id); q('UPDATE bugs SET same = NULL WHERE id = ?').run(next); }
  };

  return {
    // ---------- likhne wala ----------
    send(username, { place, text: said, device, picture: shot }) {
      if (!BUG_PLACES.includes(place)) fail(400, 'bad_request');
      const text = words(said, MAX_TEXT);
      if (!text) fail(400, 'no_text');
      const [facts, picture] = [factsOf(device ?? null), pictureOf(shot)];
      if (q('SELECT COUNT(*) n FROM bugs WHERE username = ?').get(username).n >= MAX_KEPT) fail(400, 'too_many_bugs');
      room(text.length + (picture?.length ?? 0));
      const ts = now();
      const { lastInsertRowid: id } = q('INSERT INTO bugs (username, place, text, device, ts, changed) VALUES (?, ?, ?, ?, ?, ?)').run(username, place, text, facts, ts, ts);
      if (picture) q('INSERT INTO bug_pictures (bug, data) VALUES (?, ?)').run(id, picture);
      return { id: Number(id) };
    },
    /** Kis ne dekha ya jawab likha, yeh nahi batate: jawab team ka hai. */
    mine: (username) => q(`SELECT id, place, text, device, state, reply, ts, changed, seen = 0 AS news, EXISTS (SELECT 1 FROM bug_pictures p WHERE p.bug = b.id) AS picture
      FROM bugs b WHERE username = ? ORDER BY id DESC`).all(username).map(open).map((b) => ({ ...b, news: !!b.news })),
    /** news: kitne jawab abhi nahi dekhe. at: aakhri tabdeeli, taake khuli hui fehrist taaza ho. */
    newsOf: (username) => ({ ...q('SELECT COALESCE(SUM(seen = 0), 0) AS news, COALESCE(MAX(changed), 0) AS at FROM bugs WHERE username = ?').get(username) }),
    markSeen: (username) => q('UPDATE bugs SET seen = 1 WHERE username = ? AND seen = 0').run(username),
    drop(username, id) {
      const b = q('SELECT id FROM bugs WHERE id = ? AND username = ?').get(idOf(id), username);
      if (!b) return false;
      passOn(b.id, ''); // apni hi doosri report bhi jagah le sakti hai
      return q('DELETE FROM bugs WHERE id = ?').run(b.id).changes > 0;
    },
    /** Account mit raha hai: us ki reports se juri doosron ki reports bachi rahein. */
    gone(username) { for (const b of q('SELECT id FROM bugs WHERE username = ? AND same IS NULL').all(username)) passOn(b.id, username); },

    // ---------- tooti hui app ----------
    /** Sirf ghalti aur version. true: nayi hai, ya theek hone ke baad wapas aayi. */
    crash({ error, version }) {
      if (typeof error !== 'string' || typeof version !== 'string') fail(400, 'bad_request');
      const [line, at] = [error, version].map((t) => t.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()); // aik hi satar
      if (!line || !at || line.length > 300 || at.length > 20) fail(400, 'bad_request');
      const ts = now();
      const had = q('SELECT id, fixed FROM crashes WHERE error = ?').get(line);
      if (had) {
        q('UPDATE crashes SET n = n + 1, last = ?, version = ?, back = back OR fixed IS NOT NULL, fixed = NULL WHERE id = ?').run(ts, at, had.id);
        return had.fixed !== null;
      }
      room(line.length);
      q('DELETE FROM crashes WHERE id IN (SELECT id FROM crashes ORDER BY fixed IS NULL DESC, last DESC LIMIT -1 OFFSET ?)').run(MAX_CRASHES - 1);
      q('INSERT INTO crashes (error, version, n, first, last) VALUES (?, ?, 1, ?, ?)').run(line, at, ts, ts);
      return true;
    },
    crashes: () => ({ rows: q('SELECT * FROM crashes ORDER BY fixed IS NOT NULL, last DESC').all().map((c) => ({ ...c, back: !!c.back })) }),
    crashFixed(id, on) {
      const c = q('SELECT id FROM crashes WHERE id = ?').get(idOf(id)) ?? fail(404, 'no_crash');
      q('UPDATE crashes SET fixed = ?, back = 0 WHERE id = ?').run(on ? now() : null, c.id);
      return c;
    },
    crashDrop: (id) => q('DELETE FROM crashes WHERE id = ?').run(idOf(id)).changes > 0,

    // ---------- team ----------
    /** Jo abhi kisi ne nahi li. Chhota sa hissa: portal ki ghanti ke liye. */
    fresh: () => q("SELECT id, username, substr(text, 1, 120) AS text, ts FROM bugs WHERE state = 'new' AND same IS NULL ORDER BY id DESC LIMIT 100").all(),
    broken: () => q('SELECT id, substr(error, 1, 120) AS text, back, CASE WHEN back THEN last ELSE first END AS ts FROM crashes WHERE fixed IS NULL ORDER BY last DESC LIMIT 100').all(),
    /** username null: team. Warna sirf apni. */
    picture(id, username = null) {
      const row = q('SELECT p.data FROM bug_pictures p JOIN bugs b ON b.id = p.bug WHERE b.id = ?1 AND (?2 IS NULL OR b.username = ?2)').get(idOf(id), username) ?? fail(404, 'no_picture');
      const data = Buffer.from(row.data);
      return { type: typeOf(data), data: data.toString('base64') };
    },
    counts: () => ({ ...q("SELECT COALESCE(SUM(state = 'new'), 0) AS fresh, COALESCE(SUM(state = 'doing'), 0) AS doing FROM bugs WHERE same IS NULL").get(), crashes: q('SELECT COUNT(*) n FROM crashes WHERE fixed IS NULL').get().n }),
    /** Jo jori gayin woh apni pehli report ke andar (more) aati hain. Dhoond un mein bhi hoti hai. */
    page(url) {
      const ask = (k) => url.searchParams.get(k) ?? '';
      const state = ['new', 'doing', 'done', 'all'].includes(ask('state')) ? ask('state') : 'open';
      const place = BUG_PLACES.includes(ask('place')) ? ask('place') : null;
      const word = ask('q').trim().toLowerCase().slice(0, 60);
      const from = Math.min(10_000, Math.max(0, Math.trunc(Number(ask('page'))) || 0)) * PAGE;
      const total = q(`SELECT COUNT(*) n FROM bugs WHERE same IS NULL AND CASE ?1 WHEN 'all' THEN 1 WHEN 'open' THEN state IN ('new', 'doing') WHEN 'done' THEN state IN ('fixed', 'closed') ELSE state = ?1 END
        AND id IN (SELECT COALESCE(same, id) FROM bugs WHERE (?2 IS NULL OR place = ?2) AND (?3 = '' OR instr(lower(username || ' ' || text), ?3)))`).get(state, place, word).n;
      const line = ({ seen, same, ...b }) => ({ ...open(b), seen: !!seen });
      const rows = q(`SELECT b.*, EXISTS (SELECT 1 FROM bug_pictures p WHERE p.bug = b.id) AS picture FROM bugs b WHERE same IS NULL AND CASE ?1 WHEN 'all' THEN 1 WHEN 'open' THEN state IN ('new', 'doing') WHEN 'done' THEN state IN ('fixed', 'closed') ELSE state = ?1 END
        AND id IN (SELECT COALESCE(same, id) FROM bugs WHERE (?2 IS NULL OR place = ?2) AND (?3 = '' OR instr(lower(username || ' ' || text), ?3))) ORDER BY id DESC LIMIT ?4 OFFSET ?5`).all(state, place, word, PAGE, from);
      return { rows: rows.map((b) => ({ ...line(b), more: q(`SELECT b.*, EXISTS (SELECT 1 FROM bug_pictures p WHERE p.bug = b.id) AS picture FROM bugs b WHERE same = ? ORDER BY id LIMIT 100`).all(b.id).map(line) })), total, size: PAGE };
    },
    /** "Main dekh raha hoon", ya chhorna. Jo khatam ho chuki use pehle dobara kholna hota hai. */
    take(who, id, on) {
      const b = mainOf(find(id));
      if (DONE.includes(b.state)) fail(409, 'bug_done');
      q('UPDATE bugs SET state = ?1, taken = ?2, changed = ?3 WHERE id = ?4 OR same = ?4').run(on ? 'doing' : 'new', on ? who : null, now(), b.id);
      return { ...b, writers: writers(b.id) };
    },
    /** Jawab, haalat ya dono, us masle ki har report par. state na ho to wohi rehti hai. Band karne ki wajah zaroori hai: warna likhne wale ko kuch samajh na aaye. */
    answer(who, id, { reply: said, state = null }) {
      if (state !== null && state !== 'doing' && !DONE.includes(state)) fail(400, 'bad_request');
      const b = mainOf(find(id));
      const reply = said === undefined ? b.reply : words(said, MAX_REPLY) || null; // na likha ho to purana jawab rehta hai
      if (state === null && (said === undefined || !reply)) fail(400, 'no_text');
      if (state === 'closed' && !reply) fail(400, 'no_reason');
      const next = state ?? b.state;
      const ts = now();
      q('UPDATE bugs SET state = ?1, reply = ?2, taken = ?3, changed = ?4, done = ?5, seen = 0 WHERE id = ?6 OR same = ?6')
        .run(next, reply, next === 'new' ? b.taken : who, ts, DONE.includes(next) ? (DONE.includes(b.state) ? b.done : ts) : null, b.id);
      return { ...b, writers: writers(b.id) };
    },
    /** Aik hi masla, do reports: id aur us se juri sab ab `to` ke sath. Haalat aur jawab wahan wale; naya jawab mile to likhne wale ko pata chalta hai. */
    join(id, to) {
      const [b, main] = [find(id), mainOf(find(to))];
      if (main.id === b.id || main.id === b.same) fail(400, 'same_bug');
      const told = !!main.reply || DONE.includes(main.state);
      q(`UPDATE bugs SET same = ?1, state = ?2, taken = ?3, reply = COALESCE(?4, reply), done = ?5, changed = ?6, seen = CASE WHEN ?7 AND (reply IS NOT ?4 OR state <> ?2) THEN 0 ELSE seen END WHERE id = ?8 OR same = ?8`)
        .run(main.id, main.state, main.taken, main.reply, main.done, now(), told ? 1 : 0, b.id);
      return { ...b, writers: writers(main.id) };
    },
    /** Ghalat jori thi: phir se apni alag report, jis haalat mein hai usi mein. */
    apart(id) {
      const b = find(id);
      q('UPDATE bugs SET same = NULL, changed = ? WHERE id = ?').run(now(), b.id);
      return { ...b, writers: [b.username] };
    },
    /** Team mein nahi raha: jo dekh raha tha woh phir sab ke liye nayi hai. */
    leave: (username) => q("UPDATE bugs SET taken = NULL, state = CASE state WHEN 'doing' THEN 'new' ELSE state END WHERE taken = ?").run(username),
    tidy() {
      q('DELETE FROM bugs WHERE done < ?').run(now() - BUG_DAYS * DAY);
      q('DELETE FROM crashes WHERE COALESCE(fixed, last) < ?').run(now() - BUG_DAYS * DAY); // itne din phir nahi aayi
    },
  };
}
