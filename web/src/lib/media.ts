// Photos, voice notes aur files.
import { create } from 'zustand';
import type { FileInfo } from '../types';
import { SPEEDS, voiceSpeed, type Quality } from './local';
import { strip } from './strip';
import { codeOf, download, failure } from './net';
import { openBytes } from './open';
import { closeShelf, isKept, keepFile, ownerOf, spoiled, take, usedFile } from './shelf';
import { planVideo } from './size';
import { stopTransfers, track, type Track } from './transfers';

export interface Opened { url: string; blob: Blob }
const urls = new Map<string, Promise<Opened>>(); // file id -> khuli hui file

export function fileBlob(file: FileInfo, once = false): Promise<Opened> {
  const { id, key } = file;
  if (!id || !key) return Promise.reject(failure('no_file'));
  let job = urls.get(id);
  if (!job) {
    const mine = job = fetchFile(id, key, file, once);
    job.catch(() => { if (urls.get(id) === mine) urls.delete(id); });
    urls.set(id, job);
  }
  return job;
}
/** File khuli hui hai (ya utar rahi hai): foran dikhti hai. */
export const hasFile = (id: string) => urls.has(id);
/** Khuli hui, ya device ki almari mein: dikhane mein koi data nahi lagta. */
export const onDevice = (id: string) => urls.has(id) || isKept(id);
async function fetchFile(id: string, key: string, file: FileInfo, once: boolean): Promise<Opened> {
  const kept = once ? null : await take(id);
  if (kept) {
    try {
      const { out, data } = await openBytes(kept, key);
      usedFile(id, data);
      const blob = new Blob([out as BufferSource], { type: safeType(file.type) });
      return { blob, url: URL.createObjectURL(blob) };
    } catch { spoiled(id); } // kharab nakal: server se dobara
  }
  const job = track(id, file.size);
  try {
    const got = await download(id, job, once);
    await job.locking(got.length);
    if (job.signal.aborted) throw failure('stopped');
    const { out, data } = await openBytes(got, key);
    if (job.signal.aborted) throw failure('stopped');
    const owner = once ? undefined : ownerOf(file);
    if (owner) keepFile(id, data, owner);
    const blob = new Blob([out as BufferSource], { type: safeType(file.type) });
    job.end();
    return { blob, url: URL.createObjectURL(blob) };
  } catch (e) {
    const code = codeOf(e);
    job.end(code === 'stopped' ? undefined : code === 'no_file' ? 'gone' : 'failed');
    throw e;
  }
}
export const rememberBlob = (id: string, blob: Blob) => urls.set(id, Promise.resolve({ blob, url: URL.createObjectURL(blob) }));

/** Ek dafa wali photo band hote hi is device ki yaad se bhi nikal jati hai. */
export function forgetFile(id: string) {
  urls.get(id)?.then((f) => URL.revokeObjectURL(f.url), () => {});
  urls.delete(id);
}
export function forgetFiles(shared: boolean) {
  stopTransfers();
  closeShelf(shared);
  for (const job of urls.values()) job.then((f) => URL.revokeObjectURL(f.url), () => {});
  urls.clear();
  for (const job of small.values()) job.then((url) => URL.revokeObjectURL(url), () => {});
  small.clear();
  made.clear();
}

// Khano ke liye chhoti tasveer: sainkron poori photos aik sath kholne se phone ruk jata hai. Alag thread mein banti hai; kab banni hai, yeh Library.tsx tay karta hai.
const small = new Map<string, Promise<string>>();
const made = new Map<string, string>();
const SMALL = 300;
let maker: Worker | null | undefined; // null: is browser mein nahi chalta
const makings = new Map<number, (out: Blob | null) => void>();
let making = 0;
function inMaker(blob: Blob, wide: boolean): Promise<Blob | null> {
  if (maker === undefined) {
    try {
      maker = typeof OffscreenCanvas === 'undefined' ? null : new Worker('/small-worker.js');
      if (maker) {
        maker.onmessage = ({ data }: MessageEvent<{ n: number; out: Blob | null }>) => { makings.get(data.n)?.(data.out); makings.delete(data.n); };
        maker.onerror = () => { maker = null; for (const done of makings.values()) done(null); makings.clear(); };
      }
    } catch { maker = null; }
  }
  const to = maker;
  if (!to) return Promise.resolve(null);
  return new Promise((done) => { makings.set(++making, done); to.postMessage({ n: making, blob, side: SMALL, wide }); });
}
async function here(blob: Blob, wide: boolean) {
  const img = await createImageBitmap(blob, { ...(wide ? { resizeHeight: SMALL } : { resizeWidth: SMALL }), resizeQuality: 'medium' });
  const side = Math.min(img.width, img.height);
  const out = await canvasBlob(draw(img, SMALL, SMALL, { x: (img.width - side) / 2, y: (img.height - side) / 2, w: side, h: side }), 0.8);
  img.close();
  return out;
}
/** Pehle ban chuki ho to foran, warna ''. */
export const smallReady = (id: string) => made.get(id) ?? '';
export function smallPhoto(file: FileInfo): Promise<string> {
  const id = file.id!;
  let job = small.get(id);
  if (!job) {
    const mine = job = (async () => {
      const { blob } = await fileBlob(file);
      const wide = (file.w || 1) > (file.h || 1);
      const url = URL.createObjectURL(await inMaker(blob, wide) ?? await here(blob, wide));
      if (small.has(id)) made.set(id, url); // isi dauran log out na hua ho
      return url;
    })();
    small.set(id, mine);
    mine.catch(() => { if (small.get(id) === mine) small.delete(id); });
  }
  return job;
}

// HTML ya SVG jaisi file browser mein khul kar code na chala sake.
export const safeType = (type: string) => (/^(image\/(jpeg|png|gif|webp|avif)|video\/(mp4|webm|quicktime|3gpp)|audio\/[\w.+-]+(;.*)?|application\/pdf)$/.test(type) ? type : 'application/octet-stream');

const photoUrls = new Map<string, string>(); // chhoti tasveerein (base64) -> blob URL; CSP data: ki ijazat nahi deta
export function photoUrl(b64: string) {
  let url = photoUrls.get(b64);
  if (!url) {
    let bytes;
    try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { return undefined; }
    url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    photoUrls.set(b64, url);
  }
  return url;
}

const canvasBlob = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob>((ok, no) => {
  canvas.toBlob((b) => (b ? ok(b) : no(new Error('canvas'))), 'image/jpeg', quality);
});
export function toText(bytes: Uint8Array) {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}
const toBase64 = async (blob: Blob) => toText(new Uint8Array(await blob.arrayBuffer()));
function draw(source: ImageBitmap, w: number, h: number, crop = { x: 0, y: 0, w: source.width, h: source.height }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
  return canvas;
}

const SIZES: Record<Exclude<Quality, 'original'>, [side: number, quality: number]> = { saver: [1280, 0.66], standard: [1600, 0.78], high: [2560, 0.86] };
/** WebP usi shakal ki JPEG se chhoti hoti hai. Jo browser (Safari) WebP nahi bana sakta woh JPEG banata hai. */
async function packed(canvas: HTMLCanvasElement, quality: number) {
  const webp = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', quality));
  return webp?.type === 'image/webp' ? webp : canvasBlob(canvas, Math.min(0.95, quality + 0.04));
}
/** Bhejne wali photo. Location (GPS) kisi bhi quality mein nahi jati: dobara banane se khud nikal jati hai, asli mein se strip() nikalta hai. */
export async function preparePhoto(blob: Blob, quality: Quality = 'standard', most = Infinity) {
  const img = await createImageBitmap(blob);
  try {
    const long = Math.max(img.width, img.height);
    const sized = (side: number) => { const s = Math.min(1, side / long); return [Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s))] as const; };
    const bare = blob.type === 'image/gif' ? { bytes: null, type: '' } : strip(new Uint8Array(await blob.arrayBuffer()));
    const whole = bare?.bytes ? new Blob([bare.bytes as BufferSource], { type: bare.type }) : null;
    let [w, h] = sized(Infinity);
    let out: Blob | null = null;
    if (blob.type === 'image/gif') out = blob; // dobara banane se harkat khatam ho jati
    else if (quality === 'original') out = whole ?? await canvasBlob(draw(img, w, h), 0.95);
    const reduced = quality === 'original' && !!out && out.size > most && blob.type !== 'image/gif'; // server itni bari nahi leta
    if (!out || reduced) {
      const [side, q] = SIZES[quality === 'original' ? 'high' : quality];
      const small = await packed(draw(img, ...sized(side)), q);
      // Pehle se chhoti photo dobara banane se bari ho jaye to asli hi behtar hai.
      if (whole && long <= side && whole.size <= small.size) out = whole;
      else { out = small; [w, h] = sized(side); }
    }
    const thumb = await toBase64(await canvasBlob(draw(img, ...sized(32)), 0.5));
    return { blob: out, w, h, thumb, reduced };
  } finally { img.close(); }
}
type Prepared = Awaited<ReturnType<typeof preparePhoto>>;
const ready = new WeakMap<Blob, Map<Quality, Promise<Prepared>>>();
/** Dekhte waqt bani hui photo hi bhejte waqt jati hai, dobara nahi banti. */
export function readyPhoto(f: Blob, quality: Quality, most: number) {
  const known = ready.get(f) ?? new Map<Quality, Promise<Prepared>>();
  ready.set(f, known);
  let job = known.get(quality);
  if (!job) {
    known.set(quality, job = preparePhoto(f, quality, most));
    job.catch(() => known.delete(quality));
  }
  return job;
}
const ENDINGS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
/** Shakal badli ho to naam bhi: warna WebP file .jpg ke naam se save hoti. */
export function photoName(name: string, type: string) {
  const end = ENDINGS[type];
  if (!end || (end === 'jpg' ? /\.jpe?g$/i : new RegExp(`\\.${end}$`, 'i')).test(name)) return name;
  return `${name.replace(/\.[^.]{1,5}$/, '')}.${end}`;
}

/** Story ki khirki mein dikhne wali chhoti tasveer. Yeh lock shuda dabbe ke andar jati hai, is liye file utaare baghair nazar aati hai. */
async function storyPreview(img: ImageBitmap) {
  const t = Math.min(1, 280 / Math.max(img.width, img.height));
  return toBase64(await canvasBlob(draw(img, Math.max(1, Math.round(img.width * t)), Math.max(1, Math.round(img.height * t))), 0.7));
}
/** Wall ki photo aur us ki chhoti tasveer, jo note ke andar jati hai. most: base64 ke huroof. */
export async function prepareWall(f: Blob, most: number) {
  const { blob, w, h } = await preparePhoto(f);
  const img = await createImageBitmap(blob);
  try {
    for (const [side, quality] of [[320, 0.68], [260, 0.6], [200, 0.55], [120, 0.5]] as const) {
      const t = Math.min(1, side / Math.max(w, h));
      const preview = await toBase64(await canvasBlob(draw(img, Math.max(1, Math.round(img.width * t)), Math.max(1, Math.round(img.height * t))), quality));
      if (preview.length <= most) return { blob, w, h, preview };
    }
    return { blob, w, h, preview: '' };
  } finally { img.close(); }
}
/** Video ka aik frame, us ka size aur lambai. Browser video na khol sake to ghalti. */
async function videoStill(f: Blob, patience = 10_000) {
  const el = document.createElement('video');
  const url = URL.createObjectURL(f);
  const when = (event: string) => new Promise<void>((ok, no) => {
    const timer = setTimeout(() => no(new Error('video')), patience);
    el.addEventListener(event, () => { clearTimeout(timer); ok(); }, { once: true });
    el.addEventListener('error', () => { clearTimeout(timer); no(new Error('video')); }, { once: true });
  });
  try {
    const loaded = when('loadeddata');
    Object.assign(el, { muted: true, playsInline: true, preload: 'auto', src: url });
    await loaded;
    if (el.duration === Infinity) { // browser mein record hui video apni lambai nahi likhti: aakhir tak ja kar maloom hoti hai
      const end = when('seeked');
      el.currentTime = 1e7;
      await end;
    }
    const there = when('seeked');
    el.currentTime = Number.isFinite(el.duration) ? Math.min(0.2, el.duration / 2) : 0.05; // pehla frame aksar kaala hota hai
    await there;
    return { w: el.videoWidth, h: el.videoHeight, seconds: Number.isFinite(el.duration) ? el.duration : 0, preview: await storyPreview(await createImageBitmap(el)) };
  } finally {
    el.removeAttribute('src');
    el.load();
    URL.revokeObjectURL(url);
  }
}
export async function prepareStory(f: Blob) {
  if (!f.type.startsWith('image/')) return { blob: f, ...await videoStill(f) };
  const { blob, w, h } = await preparePhoto(f);
  return { blob, w, h, seconds: 0, preview: await storyPreview(await createImageBitmap(blob)) };
}
/** Chat ki video: tasveer lock shuda message ke andar jati hai, taake file utaare baghair nazar aaye. */
export async function prepareVideo(f: File) {
  const { preview, ...shape } = await videoStill(f, 5000);
  if (!shape.w || preview.length > 48_000) throw new Error('video'); // message ka dabba 90 KB tak ka hai
  return { ...shape, thumb: preview };
}

/** Chhoti ki hui video. null: yeh browser is video ko dobara nahi bana sakta, asal bhejo. */
export async function shrinkVideo(source: Blob, hd: boolean, max: number, job: Track) {
  job.squeezing(0);
  const { squeezeVideo } = await import('./squeeze').catch(() => { throw failure('offline'); });
  const made = await squeezeVideo(source, (shape) => planVideo(shape, hd, max), job.signal, job.squeezing).catch(() => null);
  if (made === 'long') throw failure('local', 'This video is too long to send. Cut it shorter and try again.');
  if (job.signal.aborted) throw failure('stopped');
  if (!made && source.size > max) throw failure('local', `This device could not make the video smaller. Videos can be up to ${Math.floor(max / 1048576)} MB here.`);
  return made && made.blob.size <= max ? made : null;
}

/** Report ka screenshot: likhai parhi ja sake magar 280 kB se chhota. Hamesha dobara banta hai, is liye jagah (GPS) jaisi chhupi baatein sath nahi jatin. */
export async function prepareShot(blob: Blob, most = 280_000) {
  const img = await createImageBitmap(blob).catch(() => { throw failure('local', 'This picture cannot be opened here. Try another one.'); });
  try {
    for (const [area, quality] of [[2.1e6, 0.8], [1.6e6, 0.7], [1.1e6, 0.6], [0.7e6, 0.5], [0.4e6, 0.4]] as const) {
      const s = Math.min(1, Math.sqrt(area / (img.width * img.height)));
      const out = await packed(draw(img, Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s))), quality);
      if (out.size <= most) return await toBase64(out);
    }
  } finally { img.close(); }
  throw failure('local', 'This picture has too much detail. Crop it to the part that matters.');
}

export async function prepareAvatar(blob: Blob) {
  const img = await createImageBitmap(blob);
  const side = Math.min(img.width, img.height);
  return toBase64(await canvasBlob(draw(img, 192, 192,
    { x: (img.width - side) / 2, y: (img.height - side) / 2, w: side, h: side }), 0.75));
}

// ---------- voice note ----------
export async function startRecording(onTick: (seconds: number, level: number) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 32_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);

  const audio = new AudioContext();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 512;
  audio.createMediaStreamSource(stream).connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);
  const levels: number[] = [];
  // Ruki hui awaz ka waqt nahi ginte: sirf jitna bola gaya.
  let spent = 0;
  let since = Date.now();
  let paused = false;
  const elapsed = () => (spent + (paused ? 0 : Date.now() - since)) / 1000;
  const timer = setInterval(() => {
    if (paused) return;
    analyser.getByteTimeDomainData(samples);
    const level = Math.max(...samples.map((v) => Math.abs(v - 128))) / 128;
    levels.push(level);
    onTick(elapsed(), level);
  }, 100);
  recorder.start();

  const stop = () => new Promise<void>((resolve) => {
    clearInterval(timer);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      void audio.close();
      resolve();
    };
    recorder.stop();
  });
  return {
    cancel: stop,
    pause() {
      if (paused || recorder.state !== 'recording') return;
      recorder.pause();
      spent += Date.now() - since;
      paused = true;
    },
    resume() {
      if (!paused || recorder.state !== 'paused') return;
      recorder.resume();
      since = Date.now();
      paused = false;
    },
    /** Ab tak ki awaz, bhejne se pehle sunne ke liye. Recording chalti rehti hai. */
    peek: () => new Promise<Blob>((resolve) => {
      recorder.addEventListener('dataavailable', () => resolve(new Blob(chunks, { type })), { once: true });
      recorder.requestData();
    }),
    async finish() {
      const seconds = elapsed();
      await stop();
      return { blob: new Blob(chunks, { type }), seconds, peaks: squeeze(levels, 48) };
    },
  };
}
export type Recorder = Awaited<ReturnType<typeof startRecording>>;

export function squeeze(levels: number[], count: number) {
  const top = Math.max(0.05, ...levels);
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * levels.length) / count);
    const part = levels.slice(from, Math.max(Math.floor(((i + 1) * levels.length) / count), from + 1));
    return Math.round((Math.max(0, ...part) / top) * 100) / 100;
  });
}

// ---------- player: ek waqt mein ek hi awaz ----------
export const usePlayer = create(() => ({ cid: null as string | null, who: '', playing: false, at: 0, speed: voiceSpeed.get() }));
let audio: HTMLAudioElement | null = null;
function speaker() {
  if (audio) return audio;
  const a = audio = new Audio();
  const sync = () => usePlayer.setState({ playing: !a.paused, at: a.currentTime });
  for (const e of ['play', 'pause', 'timeupdate']) a.addEventListener(e, sync);
  a.addEventListener('ended', () => { a.currentTime = 0; sync(); });
  return a;
}

let chosen = 0; // aakhri dafa kis ko chalane ko kaha
export async function togglePlay(cid: string, file: FileInfo, who: string) {
  const a = speaker();
  const turn = ++chosen;
  if (usePlayer.getState().cid === cid) return a.paused ? a.play() : a.pause();
  const { url } = await fileBlob(file);
  if (turn !== chosen) return; // file aate aate kuch aur chala diya, ya recording shuru kar di
  a.src = url;
  a.playbackRate = usePlayer.getState().speed;
  usePlayer.setState({ cid, who, at: 0 });
  await a.play();
}
export function seekVoice(cid: string, seconds: number) {
  if (usePlayer.getState().cid === cid) speaker().currentTime = seconds;
}
export function nextSpeed() {
  const speed = SPEEDS[SPEEDS.indexOf(usePlayer.getState().speed) + 1] ?? 1;
  speaker().playbackRate = speed;
  voiceSpeed.set(speed); // agle voice notes bhi isi raftar se
  usePlayer.setState({ speed });
}
export function stopPlayer() {
  chosen++;
  audio?.pause();
  audio?.removeAttribute('src');
  usePlayer.setState({ cid: null, who: '', playing: false, at: 0 });
}
