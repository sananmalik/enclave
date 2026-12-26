// Roz ka backup. Alag thread mein chalta hai taake chat na ruke (WAL mein parhne wala likhne wale ko nahi rokta).
// Har backup poora hai: baithak.db + files/. Jo files pichle backup mein hain un ki hard link banti hai, dobara jagah nahi leti.
import { closeSync, copyFileSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Worker, isMainThread, workerData } from 'node:worker_threads';

const NAME = /^\d{4}-\d\d-\d\d_\d{4}$/; // sirf apne banaye hue folder; baqi ko kabhi haath nahi lagate
const PART = '.unfinished';
const RESERVE = 300 * 1024 * 1024; // backup ki wajah se chat ki disk kabhi na bhare

export const listBackups = (dir) => (existsSync(dir) ? readdirSync(dir).filter((n) => NAME.test(n)).sort() : []);

export function nameFor(ts) {
  const d = new Date(ts);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}`;
}

export function lastBackup(dir) {
  const [, y, m, d, h, min] = listBackups(dir).at(-1)?.match(/(\d+)-(\d+)-(\d+)_(\d\d)(\d\d)/) ?? [];
  return y ? new Date(y, m - 1, d, h, min).getTime() : 0;
}

const flush = (path) => { const fd = openSync(path, 'r'); try { fsyncSync(fd); } finally { closeSync(fd); } };
const sizeOf = (path) => statSync(path, { throwIfNoEntry: false })?.size;

export function makeBackup({ dbPath, filesPath, dir, keep, now = Date.now(), reserve = RESERVE }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const part = join(dir, PART);
  rmSync(part, { recursive: true, force: true });
  const room = (bytes) => {
    const { bavail, bsize } = statfsSync(dir);
    if (bavail * bsize < bytes + reserve) throw new Error('not enough free disk space');
  };
  try {
    room(sizeOf(dbPath) + (sizeOf(`${dbPath}-wal`) ?? 0));
    mkdirSync(join(part, 'files'), { recursive: true, mode: 0o700 });

    const copy = join(part, 'baithak.db');
    const live = new DatabaseSync(dbPath, { readOnly: true });
    try { live.prepare('VACUUM INTO ?').run(copy); } finally { live.close(); }
    const db = new DatabaseSync(copy, { readOnly: true });
    let ids;
    try {
      if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('the database copy is damaged');
      ids = db.prepare('SELECT id FROM files').all().map((r) => r.id);
    } finally { db.close(); }
    flush(copy);

    const before = listBackups(dir).at(-1);
    const fresh = [];
    let bytes = 0;
    for (const id of ids) {
      const size = sizeOf(join(filesPath, id));
      if (size === undefined) continue; // abhi abhi delete hui
      const old = before && join(dir, before, 'files', id);
      if (old && sizeOf(old) === size) {
        try { linkSync(old, join(part, 'files', id)); continue; } catch { /* is disk par link nahi bante: copy */ }
      }
      fresh.push(id);
      bytes += size;
    }
    room(bytes);
    for (const id of fresh) {
      const to = join(part, 'files', id);
      try { copyFileSync(join(filesPath, id), to); } catch (e) {
        if (e.code === 'ENOENT') continue;
        throw e;
      }
      flush(to);
    }

    const name = nameFor(now);
    rmSync(join(dir, name), { recursive: true, force: true });
    renameSync(part, join(dir, name)); // adhoora backup kabhi poora nazar nahi aata
    // Purane sirf naya ban jane ke baad hatte hain. Har din ka aik: admin baar baar "Back up now" dabaye to pichhle dinon wale na nikal jayein.
    const day = (n) => n.slice(0, 10);
    const all = listBackups(dir);
    const last = all.filter((n, i) => day(n) !== day(all[i + 1] ?? '')).slice(-keep);
    for (const n of all) if (!last.includes(n)) rmSync(join(dir, n), { recursive: true, force: true });
    return name;
  } catch (e) {
    rmSync(part, { recursive: true, force: true });
    throw e;
  }
}

export function startBackup(options) {
  const worker = new Worker(new URL(import.meta.url), { workerData: { backup: options } });
  const done = new Promise((resolve, reject) => {
    worker.once('error', reject);
    worker.once('exit', (code) => (code ? reject(new Error('stopped')) : resolve()));
  });
  return { done, stop: () => worker.terminate() };
}

if (!isMainThread && workerData?.backup) makeBackup(workerData.backup);
