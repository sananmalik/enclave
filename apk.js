// Android app ki sab se nayi file. GitHub ki release se sirf server mangwata hai aur apne paas rakhta hai: phones GitHub par jate to wahan sab ka IP pohanchta.
// App aur website ka version aik hi hai: jis release ("v7.3.0") ke sath "enclave.apk" lagi ho woh app ki bhi hai. Na lagi ho to app pichhle version par rehti hai.
// Yahan se aayi file par andha bharosa nahi: phone sirf wohi update leta hai jo pehle wali app ki chabi se dastakhat hui ho.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { FEED, REPO, compare, readReleases } from './updates.js';

const HOUR = 3_600_000, MB = 1024 * 1024;
const NONE = { version: null };

export function createApk({ dir, ask = fetch, on = true, now = Date.now, log = () => {}, room = () => {}, mostMb = 200, most = 30, each = 3 } = {}) {
  let have = null; // { version, date, notes, size, sha256 }
  let next = 0;
  let job = null;
  const file = (version) => join(dir, `enclave-${version}.apk`);
  if (dir) {
    try {
      const kept = JSON.parse(readFileSync(join(dir, 'app.json'), 'utf8'));
      if (statSync(file(kept.version)).size === kept.size) have = kept;
    } catch { /* abhi tak koi nahi */ }
  }

  /** false: is release ke sath app ki file nahi (ya abhi nahi lagi). */
  const fetchFile = async (release) => {
    const res = await ask(`${REPO}/releases/download/v${release.version}/enclave.apk`, { signal: AbortSignal.timeout(20 * 60_000), headers: { 'User-Agent': 'enclave' } });
    if (!res.ok) {
      await res.body?.cancel();
      if (res.status === 404) return false;
      throw new Error(`GitHub answered ${res.status}`);
    }
    room(Number(res.headers.get('content-length')) || mostMb * MB);
    const part = join(dir, 'next.part'), hash = createHash('sha256');
    let size = 0, start = null;
    try {
      await pipeline(res.body, new Transform({
        transform(chunk, _, done) {
          start = start?.length >= 4 ? start : Buffer.concat([start ?? Buffer.alloc(0), chunk.subarray(0, 4)]);
          if ((size += chunk.length) > mostMb * MB) return done(new Error('too large'));
          hash.update(chunk);
          done(null, chunk);
        },
      }), createWriteStream(part, { mode: 0o600 }));
      if (start?.subarray(0, 4).toString('latin1') !== 'PK\x03\x04') throw new Error('not an app file');
      const fresh = { version: release.version, date: release.date, notes: release.notes.flatMap((n) => n.lines).slice(0, 12), size, sha256: hash.digest('hex') };
      renameSync(part, file(fresh.version));
      writeFileSync(join(dir, 'app.json'), JSON.stringify(fresh));
      have = fresh;
    } catch (e) { rmSync(part, { force: true }); throw e; }
    // Purani file: jo abhi utar rahe hain un ki khuli hui file mitne ke baad bhi poori milti hai (Linux). Windows par agli dafa.
    for (const f of readdirSync(dir)) if (/^enclave-[\d.]+\.apk$/.test(f) && f !== `enclave-${have.version}.apk`) try { rmSync(join(dir, f)); } catch { /* agli dafa */ }
    return true;
  };
  const look = async () => {
    next = now() + HOUR / 6;
    try {
      const res = await ask(FEED, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'enclave' } });
      if (!res.ok) return;
      const fresher = readReleases(await res.text()).filter((r) => !have || compare(r.version, have.version) > 0);
      if (fresher.length) mkdirSync(dir, { recursive: true });
      for (const r of fresher) if (await fetchFile(r)) { log(`The Android app ${r.version} is ready to download.`); break; }
      // Release abhi abhi bani aur file us ke sath nahi: shayad lag rahi hai, is liye das minute baad phir. Purani ho to ghante baad.
      if (!fresher.length || have?.version === fresher[0].version || now() - fresher[0].date > 3 * HOUR) next = now() + HOUR;
    } catch (e) { log(`The new Android app could not be fetched: ${e.message}`); }
  };
  /** Jawab foran, jo paas hai woh. Nayi ki talash peeche chalti hai: kisi ka phone GitHub ka intezar nahi karta. */
  const newest = () => {
    if (dir && on && !job && now() >= next) job = look().finally(() => { job = null; });
    return have ?? NONE;
  };

  // File login ke baghair milti hai (website ka button bhi isi par), is liye aik waqt mein kitne utar sakte hain us ki hadd.
  const busy = new Map();
  let all = 0;
  const send = (req, res, who) => {
    const it = newest();
    if (!it.version) return res.writeHead(404).end();
    const headers = {
      'Content-Type': 'application/vnd.android.package-archive', 'Content-Disposition': `attachment; filename="enclave-${it.version}.apk"`,
      'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes', ETag: `"${it.sha256}"`,
    };
    // Raste mein ruki hui download wahin se aage: "bytes=1000-". File badal chuki ho (If-Range) to shuru se.
    const same = !req.headers['if-range'] || req.headers['if-range'] === headers.ETag;
    const from = same ? Number(/^bytes=(\d{1,12})-$/.exec(req.headers.range ?? '')?.[1] ?? 0) : 0;
    if (from >= it.size) return res.writeHead(416, { 'Content-Range': `bytes */${it.size}` }).end();
    if (from) headers['Content-Range'] = `bytes ${from}-${it.size - 1}/${it.size}`;
    headers['Content-Length'] = it.size - from;
    if (req.method === 'HEAD') return res.writeHead(from ? 206 : 200, headers).end();
    const mine = busy.get(who) ?? 0;
    if (all >= most || mine >= each) return res.writeHead(503, { 'Retry-After': '60' }).end();
    all++; busy.set(who, mine + 1);
    res.writeHead(from ? 206 : 200, headers);
    return pipeline(createReadStream(file(it.version), { start: from }), res).catch(() => res.destroy()).finally(() => {
      all--;
      if (busy.get(who) > 1) busy.set(who, busy.get(who) - 1); else busy.delete(who);
    });
  };
  return { newest, send, done: () => job };
}
