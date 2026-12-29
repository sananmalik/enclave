import { create } from 'zustand';
import { startRecording, stopPlayer, type Recorder } from '../lib/media';
import { toast } from '../lib/motion';
import { canWrite, sendVoice } from './outbox';
import { sendTyping } from './actions';
import { get, set } from './store';
import { buzz } from '../lib/haptic';

/** Ungli mic par dabi hui: kitna baayein khiski. */
export interface Hold { left: number }
export const useMeter = create(() => ({ seconds: 0, levels: [] as { n: number; level: number }[], paused: false, hearing: false, hold: null as Hold | null }));
export const LIMIT = 900; // 15 minute
let recorder: Recorder | null = null;
let starting = false;

let apart = false; // chat ke khane se nahi, call ki screen se
/** to: jis ne call nahi uthayi. wanted: tayar hote hote call ka safha band to nahi ho gaya. */
export async function record(to?: string, wanted?: () => boolean) {
  const chat = canWrite(to);
  if (recorder || starting || !chat) return;
  starting = true;
  apart = !!to;
  useMeter.setState({ seconds: 0, levels: [], paused: false, hearing: false });
  let n = 0;
  try {
    stopPlayer();
    let warned = false;
    recorder = await startRecording((seconds, level) => {
      useMeter.setState((m) => ({ seconds, levels: [...m.levels.slice(-89), { n: n++, level }] }));
      sendTyping('voice');
      if (seconds > LIMIT - 60 && !warned) { warned = true; toast('1 minute left. The voice note is sent automatically at 15 minutes.'); }
      if (seconds > LIMIT) void finishRecording(true);
    });
    if (wanted ? wanted() : get().current === chat.id) set({ recording: chat.id, emoji: false }); else dropRecording();
  } catch {
    dropRecording();
    toast('Microphone access is blocked. Allow it in your phone or browser settings.');
  } finally {
    starting = false;
  }
}
// ---------- rukna, sunna, phir bolna ----------
let preview: { audio: HTMLAudioElement; url: string } | null = null;
function stopPreview() {
  if (!preview) return;
  preview.audio.pause();
  URL.revokeObjectURL(preview.url);
  preview = null;
  useMeter.setState({ hearing: false });
}
export function pauseRecording() {
  if (!recorder) return;
  recorder.pause();
  useMeter.setState({ paused: true });
}
export function resumeRecording() {
  if (!recorder) return;
  stopPreview();
  stopPlayer();
  recorder.resume();
  useMeter.setState({ paused: false });
}
/** Ruki hui recording sunna. Dobara bolne tak wohi nakal chalti hai. */
export async function togglePreview() {
  const r = recorder;
  if (!r || !useMeter.getState().paused) return;
  if (preview) {
    if (preview.audio.paused) await preview.audio.play(); else preview.audio.pause();
    return;
  }
  stopPlayer();
  try {
    const url = URL.createObjectURL(await r.peek());
    if (recorder !== r) return URL.revokeObjectURL(url);
    const audio = new Audio(url);
    preview = { audio, url };
    const sync = () => useMeter.setState({ hearing: !audio.paused });
    for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, sync);
    await audio.play();
  } catch {
    stopPreview();
    toast('This browser cannot play the recording before it is sent.');
  }
}

export function dropRecording() {
  useMeter.setState({ hold: null });
  stopPreview();
  void recorder?.cancel();
  recorder = null;
  if (get().recording) set({ recording: null });
}
export async function finishRecording(send: boolean) {
  const [r, chat] = [recorder, get().recording];
  if (!r || !chat) return;
  if (!send) return dropRecording();
  stopPreview();
  recorder = null;
  useMeter.setState({ hold: null });
  set({ recording: null });
  const { blob, seconds, peaks } = await r.finish();
  if (seconds >= 0.7 && get().chats.has(chat)) sendVoice(chat, blob, seconds, peaks, apart);
}
/** Abhi kitni oonchi awaz record ho rahi hai: call ki screen ka dhaaga isi se hilta hai. */
export const noteLevel = () => { const { paused, levels } = useMeter.getState(); return paused ? 0 : Math.min(1, (levels.at(-1)?.level ?? 0) * 1.6); };

// ---------- daba kar bolna ----------
const TAP = 350; // is se kam: sirf dabaya tha, recording khuli rehti hai
export const [CANCEL_AT, LOCK_AT] = [110, 80];
let letGo: (() => void) | null = null;
/** Mic dabate hi recording. Chhorne par jati hai, baayein khenchne par radd, upar khenchne par ungli uthane par bhi chalti rehti hai. */
export function holdToRecord(id: number, x: number, y: number, touch: boolean) {
  letGo?.();
  const since = Date.now();
  const off = new AbortController();
  const lock = letGo = () => { off.abort(); letGo = null; useMeter.setState({ hold: null }); };
  // Mic ki jagah ab Send hai: ungli uthne ka apna "click" us par na lage.
  const swallow = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
  if (touch) addEventListener('touchend', swallow, { once: true, passive: false });
  useMeter.setState({ hold: { left: 0 } });
  void record();
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== id || !get().recording) return;
    const left = Math.max(0, x - e.clientX);
    if (left > CANCEL_AT) {
      buzz('firm');
      lock();
      return void finishRecording(false);
    }
    if (y - e.clientY > LOCK_AT && left < CANCEL_AT / 2) { buzz('tick'); return lock(); }
    useMeter.setState({ hold: { left } });
  }, { signal: off.signal });
  addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    lock();
    // Mic ki ijazat poochi ja rahi ho, ya sirf dabaya ho: recording khuli rahe, kuch khud na jaye.
    if (Date.now() - since < TAP || !get().recording) return;
    if (useMeter.getState().seconds < 0.7) { void finishRecording(false); return toast('Hold the button while you speak, then let go to send.'); }
    void finishRecording(true);
  }, { signal: off.signal });
  addEventListener('pointercancel', (e) => { if (e.pointerId === id) { removeEventListener('touchend', swallow); lock(); } }, { signal: off.signal }); // call aa gayi waghera: na bhejo, na mitao
}
