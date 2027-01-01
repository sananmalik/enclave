// Awaz ka samaan jo do logon wali aur group wali call dono istemal karti hain: mic, speaker, awaz ka naap, ghanti, aur screen jagti rakhna.
import { toast } from '../lib/motion';
import { buzzing } from '../lib/local';
import { canBuzz } from '../lib/haptic';
import { sound, tune } from '../lib/tones';

const VOICE = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export const openMic = (deviceId?: string) => navigator.mediaDevices.getUserMedia({ audio: { ...VOICE, ...(deviceId && { deviceId: { exact: deviceId } }) } });
export const noMic = (e: unknown) => toast((e as Error)?.name === 'NotFoundError' ? 'No microphone was found on this device.' : 'Microphone access is blocked. Allow it in your phone or browser settings.');
/** Mic ki ijazat pehle se hai? Warna browser poochega, aur us jawab se pehle call uthani nahi chahiye. */
export const mayListen = async () => (await navigator.permissions?.query({ name: 'microphone' as PermissionName }).catch(() => null))?.state === 'granted';
export const shut = (stream: MediaStream | null) => { for (const t of stream?.getTracks() ?? []) { t.onended = null; t.stop(); } };
export const speakThrough = (audio: HTMLAudioElement, id: string) => (audio as HTMLAudioElement & { setSinkId(id: string): Promise<void> }).setSinkId(id);
export const canCall = () => 'RTCPeerConnection' in window && !!navigator.mediaDevices?.getUserMedia;

export interface Ear { from: MediaStreamAudioSourceNode; node: AnalyserNode; data: Uint8Array<ArrayBuffer> }
/** Sirf naap: yeh awaz kahin nahi bajti. */
export function hear(stream: MediaStream): Ear | null {
  try {
    const node = sound().createAnalyser();
    node.fftSize = 512;
    const from = sound().createMediaStreamSource(stream);
    from.connect(node);
    return { from, node, data: new Uint8Array(node.fftSize) };
  } catch { return null; } // dhaaga nahi hilta, awaz phir bhi aati jati hai
}
/** Is waqt kitna ooncha, 0 se 1. */
export function level(ear: Ear | null | undefined) {
  if (!ear) return 0;
  ear.node.getByteTimeDomainData(ear.data);
  let sum = 0;
  for (const v of ear.data) sum += (v - 128) ** 2;
  return Math.min(1, Math.sqrt(sum / ear.data.length) / 26);
}

/** Voice ko is se zyada nahi chahiye. */
export async function thin(pc: RTCPeerConnection | null, most = 40_000) {
  const sender = pc?.getSenders().find((s) => s.track?.kind === 'audio');
  const p = sender?.getParameters();
  if (!sender || !p?.encodings?.length) return;
  p.encodings[0]!.maxBitrate = most;
  await sender.setParameters(p).catch(() => {});
}
type Stat = Record<string, unknown>;
export async function statsOf(pc: RTCPeerConnection | null) {
  const all = await pc?.getStats().catch(() => null);
  if (!all) return null;
  const by = new Map<string, Stat>();
  all.forEach((r: { id: string }) => by.set(r.id, r as unknown as Stat));
  return by;
}
/** Awaz Cloudflare ke relay se ja rahi hai? null: abhi koi rasta chuna hi nahi gaya. */
export function isRelayed(by: ReadonlyMap<string, Stat>) {
  const pair = [...by.values()].find((r) => r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded');
  return !pair ? null : [pair.localCandidateId, pair.remoteCandidateId].some((id) => by.get(String(id))?.candidateType === 'relay');
}

export const ringTone = () => tune('ring', () => { if (buzzing.get() && canBuzz()) navigator.vibrate([420, 180, 420]); });
/** Kayi tabs khuli hon to aik hi bajti hai. ok: ab bhi baj sakti hai? stop: rokne wala jahan rakhna hai. */
export function ringOnce(ok: () => boolean, keep: (stop: () => void) => void) {
  if (!navigator.locks) return keep(ringTone());
  void navigator.locks.request('enclave-ring', { ifAvailable: true }, (lock) => (!lock || !ok() ? undefined : new Promise<void>((done) => {
    const stop = ringTone();
    keep(() => { stop(); done(); });
  }))).catch(() => {});
}

let lamp: { release(): Promise<void> } | null = null;
/** Baat ke dauran screen khud band na ho: kuch phones us ke sath mic bhi rok dete hain. */
export function awake(talking: () => boolean) {
  const lock = (navigator as { wakeLock?: { request(kind: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
  if (document.hidden || lamp || !talking()) return;
  lock?.request('screen').then((l) => { if (talking()) lamp = l; else void l.release(); }, () => {});
}
export const nap = () => { void lamp?.release().catch(() => {}); lamp = null; };
/** Safha chhupte hi browser khud chhor deta hai. */
export const napped = () => { lamp = null; };

/** Naya Chrome public website ko usi Wi-Fi ke doosre device se jurne se pehle poochta hai. Jawab na mile to call chup chaap atki rehti hai. null: masla yeh nahi. */
export async function localNetwork() {
  for (const name of ['local-network', 'local-network-access']) { // pehla naam naye Chrome ka
    const state = await navigator.permissions?.query({ name: name as PermissionName }).then((p) => p.state, () => null);
    if (state) return state === 'granted' ? null : state;
  }
  return null;
}
