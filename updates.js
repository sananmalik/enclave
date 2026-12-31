// Settings > About: yeh server kis version par hai, aur GitHub par sab se naya kaunsa hai.
// GitHub se sirf server poochta hai, kisi ka phone nahi: warna sab ka IP wahan pohanchta. Kisi user ki koi baat sath nahi jati.
import { readFileSync } from 'node:fs';

export const REPO = 'https://github.com/sananmalik/enclave';
// API nahi, aam feed: API aik internet address se ghante mein sirf 60 sawal leti hai.
export const FEED = `${REPO}/releases.atom`;
const HOUR = 3_600_000;
export const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (s) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(\w{2,6}));/gi, (all, ten, hex, name) => {
  if (name) return SIGNS[name.toLowerCase()] ?? all;
  const n = ten ? Number(ten) : parseInt(hex, 16);
  return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : '';
});
const words = (html, most) => plain(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim().slice(0, most);

/** Feed se versions. Bahar ki cheez hai: sirf saada likhai aage jati hai, HTML kabhi nahi. */
export function readReleases(xml) {
  const list = [];
  for (const [, entry] of String(xml).slice(0, 1_000_000).matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const number = /<id>[^<]*\/v?(\d{1,4}(?:\.\d{1,4}){1,2})<\/id>/.exec(entry)?.[1];
    const date = Date.parse(/<updated>([^<]*)<\/updated>/.exec(entry)?.[1] ?? '');
    if (!number || !date) continue;
    const notes = [];
    const html = plain(/<content[^>]*>([\s\S]*?)<\/content>/.exec(entry)?.[1] ?? '');
    for (const [, tag, inside] of html.matchAll(/<(h[1-6]|li|p)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      const line = words(inside, 300);
      if (!line) continue;
      if (tag[0] === 'h') notes.push({ title: line, lines: [] });
      else (notes.at(-1) ?? notes[notes.push({ title: '', lines: [] }) - 1]).lines.push(line);
    }
    list.push({ version: number, date, notes: notes.filter((n) => n.lines.length).slice(0, 8).map((n) => ({ ...n, lines: n.lines.slice(0, 30) })) });
  }
  return list.sort((a, b) => compare(b.version, a.version)).slice(0, 5);
}
/** 5.10 naya hai 5.9 se, aur 5.3 wohi hai jo 5.3.0. */
export function compare(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

export function createUpdates({ ask = fetch, on = true, now = Date.now, installed = version } = {}) {
  let releases = [];
  let checked = null; // aakhri dafa GitHub ne kab jawab diya
  let next = 0;
  let job = null;
  const look = async () => {
    try {
      const res = await ask(FEED, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'enclave' } });
      const list = res.ok ? readReleases(await res.text()) : [];
      if (!list.length) throw new Error('no releases');
      releases = list;
      checked = now();
      next = now() + HOUR;
    } catch { next = now() + HOUR / 6; } // pichhla jawab rehta hai
  };
  return async () => {
    if (on && now() >= next) await (job ??= look().finally(() => { job = null; }));
    return { version: installed, repo: REPO, checking: on, checked, releases, update: releases.length ? compare(releases[0].version, installed) > 0 : null };
  };
}
