// Notifications: Android service, service worker, aur khuli hui browser tab.
import { native } from '../lib/local';
import { hasMouse } from '../lib/motion';
import { line } from '../lib/line';
import { api } from '../lib/net';
import { unsent } from './outbox';
import { titleOf } from './select';
import { ask, get, set, useApp } from './store';

/** true: notification dikh gayi. */
export async function notifyBrowser(tag: string, title: string, body: string): Promise<boolean> {
  // Computer par khirki saamne ho magar kaam kisi aur khirki mein: tab bhi. Phone par app peeche ho to yeh kaam push ka hai.
  if (native || on || !(document.hidden || (hasMouse() && !document.hasFocus())) || window.Notification?.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    // Service worker ke zariye: phone browsers sirf yehi mante hain, aur chat parhne par hatayi bhi ja sakti hai (clearNotice).
    // renotify ke baghair usi chat ka doosra message chup chaap pehle ki jagah le leta hai.
    if (reg?.active) await reg.showNotification(title, { body, tag, renotify: true, icon: '/icon-192.png', data: tag } as NotificationOptions);
    else {
      const n = new Notification(title, { body, tag, icon: '/icon-192.png' });
      n.onclick = () => { window.focus(); window.baithak.open(tag); n.close(); };
    }
    rememberSeen();
    return true;
  } catch { return false; }
}
/** Yahan tak ki chats yeh device dekh chuka: agli push sirf is ke baad ki batati hai. */
function rememberSeen() {
  const last = Math.max(0, ...[...get().chats.values()].map((c) => c.last?.ts ?? 0));
  if (last) window.caches?.open('enclave').then((c) => c.put('/local/shown', new Response(String(last)))).catch(() => {});
}

/** Team ki yeh khabar is device ne dekh li: agli push ise dobara nahi batati. */
export const toldTeam = (at: object) => void window.caches?.open('enclave').then((c) => c.put('/local/team', new Response(JSON.stringify(at)))).catch(() => {});

let on = false;   // phone: app peeche ho to push khabar deti hai
let kept = false; // server ke paas is device ka pata hai
let told = '';
export const pushOn = () => on;

// Notification banane wale hisse (Android service ya service worker) ko naam aur mute batana.
function tell() {
  const s = get();
  if (!s.me || (!native && !kept)) return;
  const list = JSON.stringify([...s.chats.values()].map((c) => ({ id: c.id, name: titleOf(s, c), group: c.kind === 'group', muted: !!s.muted[c.id] })));
  if (list === told) return;
  told = list;
  if (native) return native.chats(list);
  caches.open('enclave').then((c) => c.put('/local/chats', new Response(list))).catch(() => {});
  sendPush().catch(() => { told = ''; }); // agli tabdeeli par dobara
}
let onIcon = -1;
/** Installed app ke icon par ginti, jahan device dikha sake (Windows, Mac, iPhone). App band ho to sw.js likhta hai. */
function iconCount(n: number) {
  if (n === onIcon) return;
  onIcon = n;
  void navigator.setAppBadge?.(n).catch(() => {});
}
/** Title mein unread ginti, aur upar wali khabar jab bhi chats badlein. */
export function watchChats() {
  useApp.subscribe((s, was) => {
    if (s.chats === was.chats && s.people === was.people && s.muted === was.muted && s.phase === was.phase) return;
    const unread = [...s.chats.values()].reduce((n, c) => n + (s.muted[c.id] ? 0 : c.unread), 0);
    document.title = unread ? `(${unread}) Enclave` : 'Enclave';
    if (s.me || s.auth !== 'wait') iconCount(unread); // server band hone par pichhli ginti rehne do
    if (s.phase === 'app') tell();
  });
  document.addEventListener('visibilitychange', () => {
    if (!get().me || native) return;
    onIcon = -1; // peeche rehte hue sw.js ne badli ho sakti hai
    if (document.hidden) rememberSeen(); else if (!kept) void keepPush();
  });
}

/** false: push service yeh pata band kar chuki hai. */
async function sendPush() {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  const s = get();
  return !!sub && !!s.me && !(await api<{ gone?: boolean }>('push', { endpoint: sub.endpoint, muted: Object.keys(s.muted) })).gone;
}
const TRIES = [5000, 30_000, 120_000, 600_000];
let tries = 0;
let trying = 0;
export async function keepPush() {
  const s = get();
  clearTimeout(trying);
  if (native || !s.me || !('PushManager' in window) || window.Notification?.permission !== 'granted') return;
  try {
    const { pushManager } = await navigator.serviceWorker.ready;
    const applicationServerKey = Uint8Array.from(atob(s.server.vapid.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const old = await pushManager.getSubscription();
    // Server ki chaabi badal chuki ho to purani subscription par kabhi kuch nahi aata.
    const key = old?.options?.applicationServerKey;
    if (key && String(new Uint8Array(key)) !== String(applicationServerKey)) await old.unsubscribe();
    const subscribe = () => pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    const sub = await subscribe();
    if (!await sendPush()) {
      await sub.unsubscribe();
      await subscribe();
      if (!await sendPush()) throw new Error('push');
    }
    kept = true;
    tries = 0;
    // Phone par app peeche jate hi connection chhor dete hain, taake server foran push bheje.
    on = matchMedia('(pointer: coarse)').matches;
    told = '';
    tell();
  } catch { // net ruka hua tha, ya is browser mein push nahi chalta (app khuli ho to notification phir bhi aati hai)
    if (tries < TRIES.length) trying = window.setTimeout(() => void keepPush(), TRIES[tries++]);
  }
}
export interface Health {
  allowed: boolean;    // ijazat
  battery: boolean;    // battery bachane wali rok nahi
  autostart: boolean;  // is brand ke phone par "Autostart" ka alag safha hai
  connected: boolean;  // service abhi server se juri hui hai
  blocked: boolean;    // browser mein mana kiya hua
  possible: boolean;   // yeh device notification dikha sakta hai
}
export function health(): Health {
  const base = { allowed: true, battery: true, autostart: false, connected: true, blocked: false, possible: true };
  if (native) return { ...base, ...(native.health && JSON.parse(native.health()) as Partial<Health>) };
  const state = window.Notification?.permission;
  return { ...base, possible: !!state, allowed: state === 'granted', blocked: state === 'denied' };
}
/** App band ho tab bhi khabar aayegi? */
export async function pushReady() {
  const reg = await navigator.serviceWorker?.getRegistration();
  return !!await reg?.pushManager?.getSubscription().catch(() => null);
}
/** Agli push test hai: push khali aati hai, is liye service worker ko yahan se pata chalta hai. */
export const markTest = async () => { if (!native) await caches.open('enclave').then((c) => c.put('/local/test', new Response(String(Date.now())))).catch(() => {}); };
/** Chat parh li: us ki purani notification bhi hat jaye. */
export function clearNotice(chat: string) {
  if (native) return;
  navigator.serviceWorker?.getRegistration().then(async (reg) => { for (const n of await reg?.getNotifications?.({ tag: chat }) ?? []) n.close(); }).catch(() => {});
}
export function forgetPush() {
  on = kept = false;
  tries = 0;
  clearTimeout(trying);
  told = '';
  navigator.serviceWorker?.getRegistration().then(async (reg) => { await (await reg?.pushManager?.getSubscription())?.unsubscribe(); }).catch(() => {});
  window.caches?.delete('enclave').catch(() => {});
}
/** Koi likhi hui baat, awaz ya file to nahi jo reload se chali jaye? */
const unsaved = () => line.busy || !!get().recording || !!unsent() || !!get().preview || [...get().drafts.values()].some((d) => d.text.trim() || d.edit || d.reply);
const idle = () => !unsaved() && !document.querySelector('dialog[open]') && ![...document.querySelectorAll('input, textarea')].some((i) => (i as HTMLInputElement).value);
const GAP = 60_000;
let looked = 0;
let looking = 0;
let look: (() => void) | null = null;
/** Server par naya version hai? App saamne aane par aur connection dobara banne par (server naya version lagate waqt band hota hai). Minute mein aik dafa. */
export function lookForNew() {
  if (!look || looking) return;
  looking = window.setTimeout(() => { looking = 0; looked = Date.now(); look!(); }, Math.max(0, looked + GAP - Date.now()));
}
/** Naya version lagao. Safha nazar mein ho to purani tasveer naye safhe ke tayar hone tak rehti hai, phir narmi se dhalti hai (theme.js, @view-transition). Reload par browser yeh nahi karta, usi pate par dobara jane par karta hai. */
function change() {
  if (document.hidden || location.hash || !('onpagereveal' in window)) location.reload();
  else location.replace(location.pathname + location.search);
}
/** Home ki patti ka "Update". */
export async function useNew() {
  if (!unsaved() || await ask('What you have not sent yet will be lost. Update now?', 'Update')) change();
}
export function watchWorker() {
  if (native || !navigator.serviceWorker) return;
  const { serviceWorker } = navigator;
  // Files is device par rakhna safha khulne ke baad ka kaam hai: pehli dafa khulne mein hissa na bataye.
  const keep = () => void serviceWorker.register('/sw.js').then((reg) => {
    looked = Date.now(); // register khud bhi dekhta hai
    look = () => { reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) lookForNew(); });
  }, () => {});
  if (document.readyState === 'complete') keep(); else addEventListener('load', keep, { once: true });
  // Server par naya version aaya aur us ki files utar chuki hain. Kaam ke beech safha khud kabhi nahi badalta: home par patti batati hai.
  if (serviceWorker.controller) serviceWorker.addEventListener('controllerchange', () => {
    if ((performance.now() < 15_000 ? !get().current : document.hidden) && idle()) return change(); // patti dikhaye baghair: warna list aik lamhe ke liye hilti hai. Chat khul chuki ho to us ke beech nahi
    if (get().newer) return;
    set({ newer: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden && idle()) change(); });
  });
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ open?: unknown }>) => {
    if (typeof e.data?.open === 'string') window.baithak.open(e.data.open);
  });
}
