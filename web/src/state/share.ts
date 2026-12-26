// Doosri app ke "Share" se aayi cheez: sw.js use pakar kar safhe ko deta hai, aur yahan se chat chun kar jati hai.
import { wordsOf } from '../lib/format';
import { toast } from '../lib/motion';
import { openChat } from './open';
import { offerFiles } from './outbox';
import { get, patchDraft, set, useApp } from './store';

export interface Shared { files: File[]; text: string }
type Raw = { title: string; text: string; url: string; files: File[] } | null;
const LOST = 'That could not be shared. Open Enclave once, then share it again.';
export async function takeShared(state: string) {
  const worker = navigator.serviceWorker?.controller;
  if (state !== '1' || !worker) return toast(LOST);
  const { port1, port2 } = new MessageChannel();
  const raw = await new Promise<Raw>((done) => {
    port1.onmessage = (e: MessageEvent<Raw>) => done(e.data);
    setTimeout(done, 8000, null);
    worker.postMessage('shared', [port2]);
  });
  port1.close();
  if (!raw) return toast(LOST);
  const shared = { files: raw.files, text: wordsOf(raw) };
  if (shared.files.length || shared.text) set({ shared });
}
/** Login aur app lock ke baad hi chat chunne ka safha. */
export function watchShared() {
  const look = () => {
    const { shared, phase, locked } = get();
    if (shared && phase === 'app' && !locked) set({ shared: null, info: { view: 'share', shared } });
  };
  useApp.subscribe(look);
}
export async function shareTo(chat: string, { files, text }: Shared) {
  await openChat(chat);
  if (get().current !== chat) return;
  const caption = text.length <= 2000 ? text : '';
  if (files.length) offerFiles(files, caption);
  if (!text || (caption && get().preview)) return;
  const was = get().drafts.get(chat)?.text.trimEnd();
  patchDraft(chat, { text: was ? `${was}\n${text}` : text });
}
