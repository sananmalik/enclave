// Khud utarne ka kaam: chat mein nazar aane wali file ko qataar mein lagana, aur on/off badalna.
import { useEffect } from 'react';
import { autoDownload, autoOn, type AutoKind } from '../lib/auto';
import { fileBlob, onDevice } from '../lib/media';
import type { FileInfo } from '../types';
import { get, set, useApp } from './store';

export function setAuto(kind: AutoKind, on: boolean) {
  const auto = { ...get().auto, [kind]: on };
  autoDownload.set(auto);
  set({ auto });
}

// Aik sath sirf do: warna kai bari files phone ki memory aur internet dono bhar deti hain. Sab se nayi pehle, wohi nazar aati hain.
const AT_ONCE = 2;
const waiting = new Map<string, FileInfo>();
let running = 0;
function pump() {
  while (running < AT_ONCE && waiting.size) {
    const [id, file] = [...waiting].at(-1)!;
    waiting.delete(id);
    if (onDevice(id)) continue;
    running++;
    fileBlob(file).catch(() => {}).finally(() => { running--; pump(); }); // na utre to ab bhi dabane par koshish hogi
  }
}
/** Message nazar se hat jaye (chat band) to qataar se nikal dete hain, jo shuru ho chuki woh poori hoti hai. */
export function useAutoFetch(kind: AutoKind, file: FileInfo | undefined, skip: boolean) {
  const on = useApp((s) => autoOn(s, kind));
  const id = file?.id;
  useEffect(() => {
    if (!on || skip || !id || !file || onDevice(id)) return;
    waiting.set(id, file);
    pump();
    return () => { waiting.delete(id); };
  }, [on, skip, id]);
}
