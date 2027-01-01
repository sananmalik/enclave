// Server se baat cheet.
import type { Track } from './transfers';
import { noteError } from './trouble';

const ERRORS: Record<string, string> = {
  bad_invite: 'This invite is not valid or has expired.',
  bad_username: 'Usernames are 3 to 20 characters: a-z, 0-9 and _',
  bad_name: 'Enter a name.',
  username_taken: 'That username is already taken.',
  bad_login: 'Incorrect username or password.',
  too_many: 'Too many attempts. Please try again in a few minutes.',
  too_big: 'This file is too large.',
  storage_full: 'The server is out of storage. Please tell the admin.',
  quota_full: 'Your file storage is full. Delete some files you sent, in Settings, Storage and data.',
  server_full: 'This server is not accepting new accounts right now.',
  no_user: 'No one was found with that username.',
  no_chat: 'You can only message people who are your contacts.',
  not_contact: 'You can only add your own contacts to a group.',
  too_many_contacts: 'The limit of 500 contacts has been reached.',
  bad_time: 'Choose a time between one minute and 30 days from now.',
  too_many_scheduled: 'You can have up to 100 scheduled messages. Cancel some first.',
  too_many_pins: 'You can pin up to 3 messages in a chat. Unpin one first.',
  announce_only: 'Only admins can send messages in this group.',
  slow_mode: 'Slow mode is on. Wait a little before sending again.',
  bad_group_link: 'This group link is not valid or has expired.',
  group_full: 'This group is full.',
  too_many_requests: 'This group has too many join requests right now.',
  too_many_groups: 'You can own up to 50 groups. Delete one first.',
  text_full: 'Your messages use all the space you have on this server. Delete some messages you sent.',
  too_many_edits: 'This message has been edited too many times. Send a new one.',
  too_many_stories: 'You can have up to 30 stories at a time. Delete one first.',
  wall_full: 'This wall is full. Take something down first.',
  no_note: 'This is no longer on the wall.',
  already_open: 'This letter has already opened, so it can no longer be changed.',
  note_too_long: 'This is too long for the wall. Make it shorter.',
  no_story: 'This story is no longer available.',
  poll_closed: 'This poll has closed.',
  bad_password: 'Incorrect password.',
  bad_email: 'This does not look like an email address.',
  same_email: 'This is already the email address of your account.',
  bad_who: 'Enter your username or your email address.',
  code_over: 'This code no longer works. Ask for a new one.',
  mail_failed: 'The email could not be sent. Check the address, or try again later.',
  no_text: 'Write what went wrong.',
  bad_picture: 'This picture cannot be sent. Try another one.',
  too_many_bugs: 'You have 50 reports here. Delete an old one first.',
  owner_stays: 'You own this server. Make someone else the owner first, on the admin page.',
  offline: 'Cannot reach the server. Check your internet connection.',
};
export class Failure extends Error {
  constructor(readonly code: string, message = code, readonly wait = 0) { super(message); }
}
export const failure = (code: string, message?: string) => new Failure(code, message);
export const codeOf = (e: unknown) => (e instanceof Failure ? e.code : null);
export function errorText(e: unknown) {
  if (e instanceof Failure) return e.message !== e.code ? e.message : ERRORS[e.code] ?? FALLBACK;
  noteError(e);
  console.error(e); // yeh server ka jawab nahi, code ki ghalti hai
  return FALLBACK;
}
/** Kab tak aur kyun, agar portal mein likha gaya ho. */
export const suspendedText = ({ until, why }: { until?: number | null; why?: string | null }) =>
  `This account is suspended${until ? ` until ${new Date(until).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}.${why ? ` Reason: ${why}` : ''} Questions? Ask the people who run this server.`;
const wrongCode = (left?: number) => `That code is not right. ${left ? `You have ${left} more ${left === 1 ? 'try' : 'tries'}.` : 'Ask for a new one.'}`;
/** Server bataata hai kitni der, waqt yahan ki ghari se: ghari ghalat ho to bhi faasla sahi. Poore minute upar, taake likha hua waqt jaldi ka na ho. */
export function againText(wait: number, now = Date.now()) {
  const at = Math.ceil((now + wait) / 60_000) * 60_000;
  const clock = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = (add: number) => new Date(now).setHours(24 * add, 0, 0, 0);
  return at < day(1) ? `at ${clock}` : at < day(2) ? `tomorrow at ${clock}` : `on ${new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}
const LATER: Record<string, (wait: number) => string> = {
  code_wait: (wait) => `Wait ${Math.ceil(wait / 1000)} seconds, then ask for a code again.`,
  code_many: (wait) => `Too many codes were asked for. You can ask again ${againText(wait)}.`,
  blocked_ip: (wait) => `Logging in from this internet connection is blocked. It opens again ${againText(wait)}. Try another connection, or ask the people who run this server.`,
  mail_limit: (wait) => `The server cannot send more emails right now. You can ask again ${againText(wait)}. Logging in and chatting work as usual.`,
};
/** Server ka inkaar, jo tafseel us ne di us ke sath. */
function refused(data: { error: string; until?: number | null; why?: string | null; left?: number; wait?: number }) {
  if (data.error === 'suspended') return failure('suspended', suspendedText(data));
  if (data.error === 'bad_code') return failure('bad_code', wrongCode(data.left));
  const wait = data.wait ?? 60_000;
  return new Failure(data.error, LATER[data.error]?.(wait), wait);
}
const FALLBACK = 'Something went wrong. Please try again.';

export async function api<T = unknown>(path: string, body?: object): Promise<T> {
  // Kamzor internet par jawab kabhi aata hi nahi: hadd ke baghair app hamesha intezar karti rehti.
  // Sirf mangwane wali request khud dobara jati hai; bhejne wali ka faisla bulane wala karta hai.
  for (let left = body ? 0 : 2; ; left--) {
    try {
      return await ask<T>(path, body);
    } catch (e) {
      if (codeOf(e) !== 'offline' || !left || !navigator.onLine) throw e;
      await new Promise((go) => { setTimeout(go, left === 2 ? 400 : 1500); });
    }
  }
}
/** Khula hua live connection. Chhoti requests isi se jati hain: naye connection ke 3, 4 chakkar nahi lagte. null: yeh request is raste se nahi. */
type Road = (path: string, body?: object) => Promise<{ status: number; data: unknown }> | null;
let road: Road = () => null;
export const useRoad = (r: Road) => { road = r; };
/** Aam raaste se jawab aa gaya: internet aur server dono theek hain, live connection ho ya na ho. */
let reached = () => {};
export const onReached = (f: () => void) => { reached = f; };
/** Do dafa jayein to bhi aik hi rehti hain. */
const SAFE = new Set(['send', 'call-signal', 'room-signal']);
/** Call ki baat itni der mein na pohanche to rasta mara hua hai: call sirf 45 second intezar karti hai. */
const HURRY = 10_000;
const patience = (path: string, body?: object) => (/^(call|room)-/.test(path) ? HURRY : body ? 40_000 : 20_000);
/** Aam raaste ki requests jo abhi raste mein hain, aur dobara bhejna mehfooz hai: mangwane wali, aur upar wali. */
const going = new Set<{ at: number; stop: () => void }>();
/** Live connection wapas: purane raaste par atki hui requests chhoro. api() unhein dobara bhejta hai, is dafa live connection se. */
export function freeStuck() { for (const g of going) if (Date.now() - g.at > 3000) g.stop(); }

async function ask<T>(path: string, body?: object): Promise<T> {
  const live = await road(path, body);
  if (live) {
    if (live.status !== 200) throw refused(live.data as { error: string });
    return live.data as T;
  }
  let res: Response;
  let data;
  const over = new AbortController();
  const stop = () => over.abort();
  const timer = setTimeout(stop, patience(path, body));
  const mine = { at: Date.now(), stop };
  if (!body || SAFE.has(path)) going.add(mine);
  try {
    res = await fetch(`/api/${path}`, {
      signal: over.signal,
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    data = await res.json().catch((e: unknown) => { if (e instanceof SyntaxError) return { error: 'server' }; throw e; });
  } catch {
    throw failure('offline');
  } finally { clearTimeout(timer); going.delete(mine); }
  if (restarting(res.status)) throw failure('offline');
  if (data?.error !== 'server') reached(); // 'server': kisi aur ka safha (jaise hotel ka Wi-Fi login), ya server mein kharabi
  if (!res.ok) throw refused(data);
  return data;
}

/** Server abhi dobara chal raha hai: yeh jawab beech wale (proxy) ka hai, server ka inkaar nahi. */
const restarting = (status: number) => status >= 502 && status <= 504;

// fetch upload ki progress nahi batata, is liye XHR.
export function upload(chat: string, bytes: Uint8Array, { moved, signal }: Track): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/file?chat=${encodeURIComponent(chat)}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => moved(e.loaded, e.total);
    xhr.onerror = () => reject(failure('offline'));
    xhr.onabort = () => reject(failure('stopped'));
    signal.addEventListener('abort', () => xhr.abort());
    xhr.onload = () => (xhr.status === 200 ? resolve(xhr.response.id) : reject(failure(restarting(xhr.status) ? 'offline' : xhr.response?.error ?? 'server')));
    xhr.send(bytes as BufferSource as XMLHttpRequestBodyInit);
  });
}

export async function download(id: string, { moved, signal }: Track, once = false) {
  const parts: Uint8Array[] = [];
  let got = 0;
  const still = new AbortController(); // 30 second kuch na aaye to rasta band samjhein
  let timer = 0;
  const alive = () => { clearTimeout(timer); timer = window.setTimeout(() => still.abort(), 30_000); };
  signal.addEventListener('abort', () => still.abort());
  alive();
  try {
    const res = await fetch(`/api/file?id=${id}${once ? '&once=1' : ''}`, { signal: still.signal });
    if (!res.ok) throw failure(res.status === 404 ? 'no_file' : 'server');
    const all = Number(res.headers.get('Content-Length'));
    const reader = res.body!.getReader();
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      parts.push(next.value);
      got += next.value.length;
      alive();
      if (all) moved(got, all);
    }
  } catch (e) {
    throw e instanceof Failure ? e : failure(signal.aborted ? 'stopped' : 'offline');
  } finally { clearTimeout(timer); }
  const data = new Uint8Array(got);
  let at = 0;
  for (const part of parts) { data.set(part, at); at += part.length; }
  return data;
}
