import type { Content, Kind } from '../types';
import { STICKERS } from './stickers';

// toLocaleTimeString har dafa naya formatter banata hai: har message ke waqt par yeh mehnga parta tha.
const format = (options: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-GB', options); return (ts: number) => f.format(ts); };
export const clock = format({ hour: '2-digit', minute: '2-digit' });
const weekday = format({ weekday: 'long' });
const shortDay = format({ day: 'numeric', month: 'short' });
const fullDay = format({ day: 'numeric', month: 'short', year: 'numeric' });
export const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const sizeText = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
/** Aa chuka aur kul, dono aik hi paimane mein: 3.1 of 8.4 MB */
export const amountText = (got: number, total: number) => (total < 1048576 ? `${Math.round(got / 1024)} of ${sizeText(total)}` : `${(got / 1048576).toFixed(1)} of ${sizeText(total)}`);
export const leftText = (s: number) => (s < 60 ? `${Math.max(1, Math.ceil(s))} s left` : s < 3600 ? `${Math.ceil(s / 60)} min left` : `${Math.ceil(s / 3600)} h left`);
export const greeting = (hour: number) => (hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
export const midnight = (ts: number) => new Date(ts).setHours(0, 0, 0, 0);

/** Browser ke apne taaruf se "Chrome on Windows" jaisa naam. Pehchan na ho to "Unknown device". */
export function deviceName(agent: string | null) {
  if (!agent) return 'Unknown device';
  const os = /Android/i.test(agent) ? 'Android' : /iPhone|iPad|iPod/i.test(agent) ? 'iOS' : /Windows/i.test(agent) ? 'Windows' : /Mac OS X|Macintosh/i.test(agent) ? 'macOS' : /CrOS/i.test(agent) ? 'ChromeOS' : /Linux/i.test(agent) ? 'Linux' : '';
  const app = /Baithak|Enclave|; wv\)/i.test(agent) ? 'Enclave app' : /Edg\//i.test(agent) ? 'Edge' : /OPR\/|Opera/i.test(agent) ? 'Opera' : /Firefox\/|FxiOS/i.test(agent) ? 'Firefox' : /Chrome\/|CriOS/i.test(agent) ? 'Chrome' : /Safari\//i.test(agent) ? 'Safari' : '';
  return app && os ? `${app} on ${os}` : app || os || 'Unknown device';
}

export function dayName(ts: number, now = Date.now()) {
  const days = Math.round((midnight(now) - midnight(ts)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return weekday(ts);
  return (new Date(ts).getFullYear() === new Date(now).getFullYear() ? shortDay : fullDay)(ts);
}
export function lastSeen(ts: number, now = Date.now()) {
  const day = dayName(ts, now);
  return `Last seen ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : `on ${day}`} at ${clock(ts)}`;
}
/** Story kitni purani hai. 24 ghante se zyada kabhi nahi hoti. */
export function ageText(ts: number, now = Date.now()) {
  const m = Math.floor((now - ts) / 60_000);
  return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`;
}

/** 5.3.0 ki jagah 5.3, jaise GitHub par likha hota hai. */
export const shortVersion = (v: string) => v.replace(/^(\d+\.\d+)\.0$/, '$1');

export const dueText = (ms: number) => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
/** Poll kab band hoga: qareeb ho to baqi waqt, warna din aur waqt. */
export function closesText(ms: number, now = Date.now()) {
  const left = Math.ceil((ms - now) / 60_000);
  if (left <= 1) return 'Closes in a minute';
  if (left < 60) return `Closes in ${left} min`;
  return midnight(ms) === midnight(now) ? `Closes today at ${clock(ms)}` : `Closes ${dueText(ms)}`;
}
const pad = (n: number) => String(n).padStart(2, '0');
/** <input type="datetime-local"> apne hi waqt mein likhta hai. */
export const localTime = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const COMMON = /^(muhammad|mohammad|mohammed|muhammed|md|m|syed|sayyid|dr|mr|mrs|ms|محمد|سید)\.?$/i; // aksar naam in se shuru hote hain: akela "Muhammad" kisi ki pehchan nahi
/** Chhota naam: pehla lafz, aam laqab chhor kar. "Muhammad Zeeshan" se "Zeeshan". */
export function shortName(name: string) {
  const words = name.trim().split(/\s+/);
  return words.find((w) => !COMMON.test(w)) ?? words[0]!;
}
/** Chehron ke neeche chhote naam. Do aik jaise ho jayein to un dono ka poora naam. */
export function shortNames<T extends { name: string; person: boolean }>(list: readonly T[]): string[] {
  const short = list.map((x) => (x.person ? shortName(x.name) : x.name));
  return short.map((n, i) => (short.some((m, j) => j !== i && m.toLowerCase() === n.toLowerCase()) ? list[i]!.name : n));
}
export const hue = (text: string) => [...text].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 7) % 8;
const LABEL: Record<Exclude<Kind, 'text' | 'voice' | 'file' | 'poll' | 'sticker' | 'game' | 'call'>, string> = { image: 'Photo', video: 'Video' };
/** *bold* _italic_ ~strike~ `code`: nishan lafz ke bilkul sath hon, taake 2*3*4 ya mera_naam_ali na badle. */
export type Style = '*' | '_' | '~' | '`' | '|';
export type Piece = string | { style: Style; inside: Piece[] };
const STYLED = /(^|[\s([{"'“‘.,!?:;*_~-])([*_~`])(\S|\S[^\n]*?\S)\2(?=$|[\s)\]}"'”’.,!?:;*_~-])/;
// ||yeh|| chhupa hua (spoiler): dabane par khulta hai.
const SPOILER = /\|\|(\S|\S[^\n]*?\S)\|\|/;
// Doosre ki badli hui app kuch bhi bhej sakti hai: likhne ka khana 8,000 par rukta hai, us se kaafi aage aur itni tehon ke baad nishan sirf likhai hain.
const MOST = 12_000;
const DEEPEST = 8;
/** Loop hai, khud ko dobara bulana nahi: warna hazaron nishan wala aik message poori app band kar deta tha. */
export function styled(text: string, depth = 0): Piece[] {
  if (depth >= DEEPEST) return text ? [text] : [];
  const out: Piece[] = [];
  const end = Math.min(text.length, MOST);
  let at = 0;
  let hid: RegExpExecArray | null = null;
  let hidAt = -1; // chhupi baat kahan hai; Infinity: aage koi nahi, dobara mat dhoondo
  while (at < end) {
    const rest = text.slice(at, end);
    if (hidAt < at) { hid = SPOILER.exec(rest); hidAt = hid ? at + hid.index : Infinity; }
    const m = STYLED.exec(rest);
    if (hid && hidAt < Infinity && (!m || hidAt < at + m.index + m[1]!.length)) {
      if (hidAt > at) out.push(...styled(text.slice(at, hidAt), depth));
      out.push({ style: '|', inside: styled(hid[1]!, depth + 1) });
      at = hidAt + hid[0].length;
      continue;
    }
    if (!m) { out.push(rest); break; }
    const [all, lead, sign, inside] = m as unknown as [string, string, Style, string];
    const before = rest.slice(0, m.index) + lead;
    if (before) out.push(before);
    out.push({ style: sign, inside: sign === '`' ? [inside] : styled(inside, depth + 1) });
    at += m.index + all.length;
  }
  if (text.length > end) out.push(text.slice(end));
  return out;
}
export const plain = (text: string): string => {
  // Chhupi baat notification aur list mein bhi nahi dikhti.
  const flat = (p: Piece): string => (typeof p === 'string' ? p : p.style === '|' ? '▒▒▒' : p.inside.map(flat).join(''));
  return splitLinks(text).map((part, i) => (i % 2 ? part : styled(part).map(flat).join(''))).join('');
};
const CALLS = { ended: 'Voice call', missed: 'Voice call, no answer', declined: 'Voice call, declined', failed: 'Voice call, could not connect' };
/** 2:05, aur ghante se upar 1:02:05 */
export const spokenFor = (s: number) => (s < 3600 ? minutes(s) : `${Math.floor(s / 3600)}:${minutes(s % 3600).padStart(5, '0')}`);
export function previewOf(c: Content | null | undefined) {
  if (!c) return 'This message could not be opened';
  if (c.deleted) return 'This message was deleted';
  if (c.kind === 'poll') return `📊 ${plain(c.text)}`;
  if (c.kind === 'game') return `🎲 ${c.text}`;
  if (c.kind === 'call') return CALLS[c.call?.how ?? 'ended'] + (c.call?.seconds ? `, ${spokenFor(c.call.seconds)}` : '') + (c.call?.people ? `, ${c.call.people} people` : '');
  if (c.kind === 'sticker') return `${c.sticker ? STICKERS[c.sticker] : ''} sticker`.trim();
  if (c.once) return 'View-once photo';
  if (c.text || c.kind === 'text') return plain(c.text);
  if (c.kind === 'voice') return `Voice note ${minutes(c.file?.seconds ?? 0)}`;
  return c.kind === 'file' ? c.file?.name ?? 'File' : LABEL[c.kind];
}

// Aik emoji: jhanda, number wala dabba, ya tasveer (jild ke rang aur jure hue emoji samet, jaise khandan)
const ONE = String.raw`(?:\p{RI}\p{RI}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?[\u{E0020}-\u{E007F}]*(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)`;
const BIG = new RegExp(`^${ONE}{1,3}$`, 'u');
export const hasLaugh = (c: { text: string; deleted?: boolean; sticker?: string } | null | undefined) => !!c && !c.deleted && (c.sticker === 'laugh' || /😂|🤣|😹|😆/u.test(c.text));
export const isBigEmoji = (text: string) => BIG.test(text);
export const emojiIn = (text: string) => text.match(new RegExp(ONE, 'gu')) ?? [];
/** Message ka link: sirf chat aur message ki pehchan, likhai nahi. # ke baad hota hai, is liye server ke log mein nahi jata. */
export const messageLinkOf = (origin: string, chat: string, cid: string) => `${origin}/#${new URLSearchParams({ open: chat, message: cid })}`;
/** Apne hi server ka message link ho to (chat, message), warna null. Bahar se aaya hai: shakal jaanch kar hi aage jata hai. */
export function readMessageLink(href: string, origin: string): { chat: string; cid: string } | null {
  try {
    const url = new URL(href);
    if (url.origin !== origin) return null;
    const q = new URLSearchParams(url.hash.slice(1));
    const chat = q.get('open');
    const cid = q.get('message');
    return chat && cid && /^[\w:.-]{1,100}$/.test(chat) && /^[\w-]{16,32}$/.test(cid) ? { chat, cid } : null;
  } catch { return null; }
}
/** Taaq (odd) jagah wale tukre links hain. */
export const splitLinks = (text: string) => text.split(/(https?:\/\/[^\s<>"']+)/g);
export interface LinkInfo { host: string; title: string; icon: 'video' | 'photo' | 'file' | 'pin' | 'at' | 'play' | 'copy' }
const SITES: [RegExp, LinkInfo['icon'], (path: string[], query: URLSearchParams) => string | undefined][] = [
  [/^(m\.|music\.)?youtube\.com$/, 'video', ([a, b], q) => (q.has('v') ? 'YouTube video' : a === 'shorts' ? 'YouTube Short' : a === 'playlist' ? 'YouTube playlist' : a === 'live' ? 'YouTube live' : a?.startsWith('@') ? a : a === 'channel' || a === 'c' ? b : undefined)],
  [/^youtu\.be$/, 'video', ([a]) => a && 'YouTube video'],
  [/^github\.com$/, 'copy', ([owner, repo, kind, n]) => (repo ? `${owner}/${repo}${kind === 'pull' && n ? `, pull request ${n}` : kind === 'issues' && n ? `, issue ${n}` : ''}` : owner)],
  [/(^|\.)wikipedia\.org$/, 'file', ([a, b]) => (a === 'wiki' ? b?.replace(/_/g, ' ') : undefined)],
  [/^maps\.app\.goo\.gl$|^maps\.google\./, 'pin', () => 'Map location'],
  [/^google\.[a-z.]+$/, 'pin', ([a, b, c]) => (a !== 'maps' ? undefined : b === 'place' && c ? c.replace(/\+/g, ' ') : 'Map location')],
  [/^docs\.google\.com$/, 'file', ([a]) => ({ document: 'Google document', spreadsheets: 'Google spreadsheet', presentation: 'Google slides', forms: 'Google form' })[a ?? '']],
  [/^drive\.google\.com$/, 'file', ([, b]) => (b === 'folders' ? 'Google Drive folder' : 'Google Drive file')],
  [/^instagram\.com$/, 'photo', ([a]) => (a === 'p' ? 'Instagram post' : a === 'reel' || a === 'reels' ? 'Instagram reel' : a && `@${a}`)],
  [/^(vm\.|vt\.)?tiktok\.com$/, 'video', ([a]) => (a?.startsWith('@') ? `${a} on TikTok` : a && 'TikTok video')],
  [/^(x|twitter)\.com$/, 'at', ([a, b]) => a && (b === 'status' ? `Post by @${a}` : `@${a}`)],
  [/^open\.spotify\.com$/, 'play', (path) => ({ track: 'Song on Spotify', album: 'Album on Spotify', playlist: 'Playlist on Spotify', episode: 'Podcast on Spotify', artist: 'Artist on Spotify' })[path.at(-2) ?? '']],
];
/**
 * Link ka chhota taaruf, sirf uske apne pate se. Website se kuch nahi mangwate: warna us website ya hamare server ko pata chalta ke kisi ne yeh link bheja ya dekha.
 * null: pate mein parhne layak kuch nahi, saada link kaafi hai.
 */
export function linkInfo(link: string): LinkInfo | null {
  let url: URL;
  try { url = new URL(link); } catch { return null; }
  const host = url.hostname.replace(/^www\./, '');
  if (host.length > 60 || url.username || url.password) return null;
  const clean = (part: string) => {
    let text = part;
    try { text = decodeURIComponent(part); } catch { /* adhoora % code: jaisa hai waisa */ }
    return text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ''); // chhupe hue nishan likhai ka rukh badal kar dhoka de sakte hain
  };
  const path = url.pathname.split('/').filter(Boolean).map(clean);
  const site = SITES.find(([at]) => at.test(host));
  let title = site?.[2](path, url.searchParams);
  if (!site) { // khabar ya blog: aakhri hissa aksar unwan hota hai
    const words = (path.at(-1) ?? '').replace(/\.(html?|php|aspx?)$/i, '').split(/[-_+ ]+/).filter((w) => w && !/^\d+$/.test(w));
    if (words.length >= 3) title = words.join(' ').replace(/^./u, (c) => c.toUpperCase());
  }
  title = title?.trim().slice(0, 120);
  return title ? { host, title, icon: site?.[1] ?? 'file' } : null;
}
// Log aksar poora link paste karte hain, sirf code nahi.
export const codeFrom = (text: string) => text.trim().split('invite=').at(-1)!;
export const isUsername = (v: string) => /^[a-z0-9_]{3,20}$/.test(v);
/** Urdu, Arabi waghera: pehla harf jis rukh ka ho, wohi rukh. Browser ka dir="auto" bhi yehi karta hai. */
export const isRtl = (text: string) => /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(/\p{L}/u.exec(text)?.[0] ?? '');

/** Android link ko kabhi url mein deta hai, kabhi text mein; title aksar wohi baat dobara hoti hai. */
export function wordsOf({ title, text, url }: { title: string; text: string; url: string }) {
  const parts = [text.trim(), url.trim()].filter(Boolean);
  const words = parts[1] && parts[0]!.includes(parts[1]) ? parts[0]! : parts.join('\n');
  return (words || title.trim()).slice(0, 8000);
}

/** Sirf hindse, Urdu aur Arabic keyboard wale bhi: ۱۲۳ aur 123 aik hi hain. */
export const digitsOf = (text: string) => [...text.normalize('NFKC')].map((c) => (/[\u0660-\u0669]/.test(c) ? String(c.charCodeAt(0) - 0x660) : /[\u06f0-\u06f9]/.test(c) ? String(c.charCodeAt(0) - 0x6f0) : c)).join('').replace(/[^0-9]/g, '');
