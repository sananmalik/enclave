// Awaz ki call, do logon ki. Awaz seedhi aik app se doosri tak jati hai (WebRTC), hamare server se nahi guzarti.
// Raste ki baat (SDP, pate) message ki tarah dost ki chaabi se lock hoti hai: us mein awaz ki chaabi ka nishan bhi hai,
// is liye server ya relay beech mein baith kar sun nahi sakta.
//
// Tarteeb: ghanti (sirf "main bula raha hoon", koi pata nahi) > jawab > jawab dene wala offer bhejta hai > doosra answer > jur gaye.
// Uthane se pehle kisi ka internet ka pata doosre ko nahi jata. Rasta toote to hamesha jawab dene wala hi naya offer bhejta hai: dono aik sath nahi takrate.
import { create } from 'zustand';
import * as crypt from '../lib/crypto';
import { buzzing, hideAddress } from '../lib/local';
import { canBuzz } from '../lib/haptic';
import { line } from '../lib/line';
import { stopPlayer } from '../lib/media';
import { heat, isMine, isRough, stillRough, type Tally } from '../lib/signal';
import { toast } from '../lib/motion';
import { api, codeOf, errorText } from '../lib/net';
import { sound, tune, type Tune } from '../lib/tones';
import type { CallEvent, CallHow, Road } from '../types';
import { clearNotice, notifyBrowser } from './notify';
import { sendCall } from './outbox';
import { dropRecording, finishRecording, pauseRecording, record, useMeter } from './recorder';
import { blockedBy, directId, isOwn, peerOf, personName } from './select';
import { get, myself, useApp } from './store';
import { say } from './sync';

/** calling: ghanti bhej rahe hain. ringing: wahan baj rahi hai. joining: utha li, jur rahe hain. again: rasta toota, dobara. */
export type Stage = 'calling' | 'ringing' | 'incoming' | 'joining' | 'on' | 'again' | 'over';
export interface Call {
  id: string; chat: string; who: string; out: boolean; stage: Stage;
  since: number;    // kab jure. 0: abhi nahi
  muted: boolean;
  hushed: boolean;  // doosre ne apna mic band kiya hua hai
  small: boolean;   // patti: sath sath chat
  note: string;     // khatam kyun hui
  tip: string;      // na jure to kya karein
  laugh: number;    // kisi ne hansi bheji, kab
  broke: boolean;   // jur na saki ya toot gayi: report ka mauqa
  again: boolean;   // khatam, magar dobara call ya message ka mauqa
  weak: Weak;
}
/** Awaz kat rahi hai: mere internet se, dost ke, ya pata nahi (line). */
export type Weak = '' | 'me' | 'them' | 'line';
export interface Gear { id: string; label: string }
export const useCall = create(() => ({ call: null as Call | null, mics: [] as Gear[], speakers: [] as Gear[], mic: '', speaker: '' }));
export const nowCall = () => useCall.getState().call;

const VOICE = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const BEAT = 20_000;
const JOIN = 30_000;  // itni der mein na jure to nahi jurega
const LOST = 45_000;  // toota hua rasta itni der dhoondte hain
const RETRY = 5000;
const FRESH = 44 * 60_000; // relay ki ijazat ghante bhar ki hai: us se pehle nayi

interface Ear { from: MediaStreamAudioSourceNode; node: AnalyserNode; data: Uint8Array<ArrayBuffer> }
interface Wire {
  id: string; seat: string; chat: string; who: string; out: boolean;
  rang: boolean;             // server ne ghanti qubool kar li
  stream: MediaStream | null;
  pc: RTCPeerConnection | null;
  side: RTCDataChannel | null; // mic band hai, aur khuda hafiz: seedha, server ke baghair
  audio: HTMLAudioElement;
  ear: Ear | null;           // dost ki awaz ka naap
  mouth: Ear | null;         // meri awaz ka
  last: number;              // server ka aakhri suna hua number
  turn: number;              // kaun sa offer: purane ka jawab naye par na lage
  jobs: Promise<unknown>; posts: Promise<unknown>; // aayi hui aur jane wali baatein, apni tarteeb se
  found: RTCIceCandidateInit[]; early: RTCIceCandidateInit[];
  finding: number;
  hush: () => void;          // bajti hui dhun rokna
  timer: number;
  beat: number; troubled: number; tried: number; roadAt: number; began: number;
  relayed: boolean;
  tally: Tally | null; checked: number; hot: number; rough: boolean; // awaz kitni kat rahi hai
  best: number; asking: boolean; mine: boolean;     // server tak ka sab se tez jawab, aur kya masla mere internet ka hai
  theirs: number;                                   // dost ki app ne kab bataya ke us ka internet kamzor hai. 0: theek
  advised: boolean;
}
let wire: Wire | null = null;
let crossing: Extract<CallEvent, { what: 'ring' }> | null = null; // dono ne aik sath call ki
let clearing = 0;

const patch = (w: Wire, change: Partial<Call>) => useCall.setState((s) => (s.call?.id === w.id ? { call: { ...s.call, ...change } } : s));
export const shrink = (small: boolean) => useCall.setState((s) => (s.call && s.call.stage !== 'over' ? { call: { ...s.call, small } } : s));
export const canCall = () => 'RTCPeerConnection' in window && !!navigator.mediaDevices?.getUserMedia;

function open(id: string, chat: string, who: string, out: boolean): Wire {
  clearTimeout(clearing);
  if (nowCall()) dropNote();
  const audio = new Audio();
  audio.autoplay = true;
  const w: Wire = {
    id, seat: crypt.randomId(), chat, who, out, rang: !out, stream: null, pc: null, side: null, audio, ear: null, mouth: null, last: 0, turn: 0, jobs: Promise.resolve(), posts: Promise.resolve(),
    found: [], early: [], finding: 0, hush: () => {}, timer: 0, beat: Date.now(), troubled: 0, tried: 0, roadAt: 0, began: Date.now(), relayed: false, tally: null, checked: 0, hot: 0, rough: false, best: Infinity, asking: false, mine: false, theirs: 0, advised: false,
  };
  wire = w;
  line.busy = true;
  useCall.setState({ call: { id, chat, who, out, stage: out ? 'calling' : 'incoming', since: 0, muted: false, hushed: false, small: false, note: '', tip: '', laugh: 0, broke: false, again: false, weak: '' } });
  w.timer = window.setInterval(() => watch(w), 1000);
  setTimeout(() => { if (wire === w) warm(); }, 450); // dabba khul chuka, ghanti baj rahi hai
  return w;
}
/** Pehla RTCPeerConnection browser ka poora call wala hissa jagata hai: slow phone par adha second. Ghanti ke dauran ho jaye to Answer foran lagta hai. */
let warmed = false;
function warm() {
  if (warmed) return;
  warmed = true;
  try { new RTCPeerConnection().close(); } catch { /* asli wala khud batayega */ }
}
function sing(w: Wire, name: Tune | null) {
  w.hush();
  w.hush = name ? tune(name, name === 'ring' ? () => { if (buzzing.get() && canBuzz()) navigator.vibrate([420, 180, 420]); } : undefined) : () => {};
}

// ---------- mic aur speaker ----------
async function listen(w: Wire, deviceId?: string) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...VOICE, ...(deviceId && { deviceId: { exact: deviceId } }) } });
  if (wire !== w) { for (const t of stream.getTracks()) t.stop(); return false; }
  const [track] = stream.getAudioTracks();
  const old = w.stream;
  w.stream = stream;
  track!.enabled = !nowCall()?.muted;
  track!.onended = () => { if (wire === w && w.stream === stream) void listen(w).catch(() => {}); }; // headset nikal gaya: jo mic bacha hai
  await w.pc?.getSenders().find((s) => s.track?.kind === 'audio' || !s.track)?.replaceTrack(track!);
  for (const t of old?.getTracks() ?? []) { t.onended = null; t.stop(); }
  w.mouth?.from.disconnect();
  w.mouth = hear(stream);
  useCall.setState({ mic: track!.getSettings().deviceId ?? '' });
  void gears();
  return true;
}
async function gears() {
  const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  const list = (kind: MediaDeviceKind) => all.filter((d) => d.kind === kind && d.label && d.deviceId !== 'communications').map((d) => ({ id: d.deviceId, label: d.label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/, '') }));
  useCall.setState({ mics: list('audioinput'), speakers: 'setSinkId' in HTMLMediaElement.prototype ? list('audiooutput') : [] });
}
const noMic = (e: unknown) => toast((e as Error)?.name === 'NotFoundError' ? 'No microphone was found on this device.' : 'Microphone access is blocked. Allow it in your phone or browser settings.');
export function pickMic(id: string) { const w = wire; if (w) listen(w, id).catch(noMic); }
export function pickSpeaker(id: string) {
  const w = wire;
  if (w) (w.audio as HTMLAudioElement & { setSinkId(id: string): Promise<void> }).setSinkId(id).then(() => useCall.setState({ speaker: id }), () => toast('This speaker cannot be used right now.'));
}
export function toggleMute() {
  const w = wire;
  const call = nowCall();
  if (!w || !call) return;
  const muted = !call.muted;
  for (const t of w.stream?.getAudioTracks() ?? []) t.enabled = !muted;
  patch(w, { muted });
  whisper(w, { mute: muted });
}
/** Hansi: dono ke kirdaar hanste hain. Seedhi doosri app ko, server ke baghair. */
export function sendLaugh() {
  const call = nowCall();
  if (!wire || call?.stage !== 'on' || Date.now() - call.laugh < 700) return;
  patch(wire, { laugh: Date.now() });
  whisper(wire, { laugh: true });
}
function whisper(w: Wire, what: { mute: boolean } | { bye: true } | { laugh: true } | { weak: boolean }) { if (w.side?.readyState === 'open') w.side.send(JSON.stringify(what)); }
/** Sirf naap: yeh awaz kahin nahi bajti. */
function hear(stream: MediaStream): Ear | null {
  try {
    const node = sound().createAnalyser();
    node.fftSize = 512;
    const from = sound().createMediaStreamSource(stream);
    from.connect(node);
    return { from, node, data: new Uint8Array(node.fftSize) };
  } catch { return null; } // dhaaga nahi hilta, awaz phir bhi aati jati hai
}
/** Is waqt kaun kitna ooncha bol raha hai, 0 se 1. Sirf tab poochein jab chehra saamne ho. */
export const loudness = () => level(wire?.ear);
export const ownLoudness = () => (nowCall()?.muted ? 0 : level(wire?.mouth));
function level(ear: Ear | null | undefined) {
  if (!ear) return 0;
  ear.node.getByteTimeDomainData(ear.data);
  let sum = 0;
  for (const v of ear.data) sum += (v - 128) ** 2;
  return Math.min(1, Math.sqrt(sum / ear.data.length) / 26);
}

// ---------- ghanti ----------
const seal = (w: Wire, content: object, cid = crypt.randomId()) =>
  crypt.seal(content, { from: myself().username, chat: w.chat, cid }, [{ username: w.who, shared: get().people.get(w.who)!.shared }]);

export async function startCall(chatId: string) {
  const s = get();
  const chat = s.chats.get(chatId);
  const already = nowCall();
  if (already && already.stage !== 'over') return shrink(false);
  if (!chat || chat.kind !== 'direct' || isOwn(chatId) || blockedBy(s, chat) || !s.people.get(peerOf(s, chat))?.friend) return;
  if (!canCall()) return toast('Calls do not work in this browser.');
  sound(); // dabate hi: baad mein browser ijazat nahi deta
  dropRecording();
  stopPlayer();
  const w = open(crypt.randomId(), chatId, peerOf(s, chat), true);
  try { if (!await listen(w)) return; } catch (e) { noMic(e); return void finish(w, 'quiet'); }
  try {
    const { there } = await api<{ there: boolean }>('call-ring', { chat: chatId, id: w.id, seat: w.seat, ...seal(w, { kind: 'ring' }, w.id) });
    w.rang = true;
    if (wire !== w) return void tell(w, 'cancelled'); // ghanti raste mein thi ke band kar di
    if (nowCall()?.stage !== 'calling') return; // jawab is se pehle aa chuka
    patch(w, { stage: there ? 'ringing' : 'calling' });
    sing(w, 'back');
  } catch (e) {
    if (wire !== w) return;
    const code = codeOf(e);
    if (code === 'calling_you') return void meet(w);
    if (code === 'busy') return void finish(w, 'busy');
    if (code !== 'in_call' && code !== 'offline') toast(errorText(e));
    finish(w, 'quiet', code === 'in_call' ? 'You are on a call on another device' : code === 'offline' ? 'No internet connection' : '');
  }
}
/** Dono ne aik doosre ko aik sath call ki: us ki call utha lo, ghanti ki zaroorat nahi. */
async function meet(w: Wire) {
  say({ calls: true });
  for (let i = 0; i < 30 && !crossing && wire === w; i++) await new Promise((go) => { setTimeout(go, 100); });
  const ring = crossing;
  crossing = null;
  if (wire !== w) return;
  if (!ring || ring.from !== w.who) return void finish(w, 'busy');
  const { stream } = w;
  w.stream = null;
  drop(w);
  const next = open(ring.id, w.chat, w.who, false);
  next.stream = stream;
  void answer();
}

export function callCame(e: CallEvent) {
  if (e.what === 'ring') return rang(e);
  const w = wire;
  if (!w || w.id !== e.id) return;
  if (e.what === 'taken') { if (e.seat !== w.seat) finish(w, 'quiet'); return; }
  if (e.what === 'end') return void finish(w, e.why === 'ended' && !nowCall()?.since && nowCall()?.stage === 'joining' ? 'failed' : e.why, '', false);
  if (e.n <= w.last) return; // connection dobara bana to server chhoote hue phir bhejta hai
  w.last = e.n;
  w.jobs = w.jobs.then(() => (wire === w ? take(w, e) : undefined)).catch((x: unknown) => { console.error(x); });
}
function rang(e: Extract<CallEvent, { what: 'ring' }>) {
  const s = get();
  const p = s.people.get(e.from);
  if (!s.me || !p?.friend || p.keyChanged || e.chat !== directId(s.me.username, e.from) || e.cid !== e.id || !canCall()) return;
  if (crypt.unseal(e, { from: e.from, chat: e.chat }, p.shared)?.kind !== 'ring') return; // server ki banayi hui, dost ki nahi
  const now = nowCall();
  if (now?.id === e.id) return;
  if (wire) { if (wire.out && !wire.rang && wire.who === e.from) crossing = e; return; }
  const w = open(e.id, e.chat, e.from, false);
  w.began = Date.now() - 45_000 + e.left;
  void notifyBrowser('call', personName(s, e.from), 'Incoming voice call').then((shown) => { if (shown) say({ got: `call:${e.id}` }); });
  // Kayi tabs khuli hon to aik hi bajti hai.
  if (!navigator.locks) return sing(w, 'ring');
  void navigator.locks.request('enclave-ring', { ifAvailable: true }, (lock) => (!lock || wire !== w || nowCall()?.stage !== 'incoming' ? undefined : new Promise<void>((done) => {
    sing(w, 'ring');
    const stop = w.hush;
    w.hush = () => { stop(); done(); };
  }))).catch(() => {});
}
/** Ghanti chup, magar call baqi: Escape ya phone ka back. */
export function silence() { if (wire && nowCall()?.stage === 'incoming') { sing(wire, null); navigator.vibrate?.(0); } shrink(true); }

/** Escape, back, ya neeche wala teer: ghanti chup, baat patti mein, khatam shuda band. */
export function putDown() {
  const stage = nowCall()?.stage;
  if (stage === 'over' && get().recording) { if (useMeter.getState().paused) void finishRecording(false); else pauseRecording(); return; } // awaz ghalti se zaya na ho: pehle rukti hai
  if (stage === 'incoming') silence(); else if (stage === 'over') leaveCall(); else shrink(true);
}

export async function answer() {
  const w = wire;
  if (!w || w.out || nowCall()?.stage !== 'incoming') return;
  sound();
  sing(w, null);
  navigator.vibrate?.(0);
  clearNotice('call');
  dropRecording();
  stopPlayer();
  patch(w, { stage: 'joining' });
  try { if (!w.stream && !await listen(w)) return; } catch (e) { noMic(e); return hangUp(); }
  try {
    const { road } = await api<{ road: Road }>('call-answer', { id: w.id, seat: w.seat });
    if (wire !== w) return;
    w.began = Date.now();
    if (build(w, road)) await offer(w);
  } catch (e) {
    if (wire !== w) return;
    finish(w, 'quiet', codeOf(e) === 'offline' ? 'No internet connection' : 'This call is over');
  }
}

// ---------- rasta ----------
const relayOnly = (road: Road) => hideAddress.get() && road.relay;
const setup = (road: Road): RTCConfiguration => ({ iceServers: road.servers, iceTransportPolicy: relayOnly(road) ? 'relay' : 'all', bundlePolicy: 'max-bundle' });
function build(w: Wire, road: Road) {
  if (hideAddress.get() && !road.relay) { // chhupana maanga hai: chup chaap seedha nahi jorte
    void tell(w, 'failed');
    finish(w, 'failed', 'The relay is off right now, and you hide your internet address in calls');
    return false;
  }
  const pc = w.pc = new RTCPeerConnection(setup(road));
  w.roadAt = Date.now();
  for (const t of w.stream!.getTracks()) pc.addTrack(t, w.stream!);
  const side = w.side = pc.createDataChannel('side', { negotiated: true, id: 0 });
  side.onopen = () => { if (nowCall()?.muted) whisper(w, { mute: true }); };
  side.onmessage = ({ data }) => {
    if (wire !== w) return;
    let m: { mute?: unknown; bye?: unknown; laugh?: unknown; weak?: unknown };
    try { m = JSON.parse(String(data)) as typeof m; } catch { return; }
    if (m.bye) { void tell(w, 'ended'); finish(w, 'ended', '', false); } // us ki apni khabar server tak na pohanchi ho to agli call "masroof" na mile
    else if (typeof m.mute === 'boolean') patch(w, { hushed: m.mute });
    else if (typeof m.weak === 'boolean') { w.theirs = m.weak ? Date.now() : 0; blame(w); }
    else if (m.laugh === true && Date.now() - (nowCall()?.laugh ?? 0) > 700) patch(w, { laugh: Date.now() });
  };
  pc.ontrack = ({ track }) => {
    const stream = new MediaStream([track]);
    w.audio.srcObject = stream;
    w.audio.play().catch(() => {});
    w.ear = hear(stream);
  };
  pc.onicecandidate = ({ candidate }) => {
    if (!candidate?.candidate) return;
    w.found.push(candidate.toJSON());
    w.finding ||= window.setTimeout(() => { w.finding = 0; post(w, { ice: w.found.splice(0) }); }, 60); // chand aik sath: har pate par alag request nahi
  };
  pc.onconnectionstatechange = () => { if (wire === w && w.pc === pc) turned(w, pc.connectionState); };
  return true;
}
function turned(w: Wire, state: RTCPeerConnectionState) {
  if (state === 'connected') {
    w.troubled = 0;
    w.tally = null;
    const first = !nowCall()?.since;
    patch(w, { stage: 'on', ...(first && { since: Date.now(), tip: '' }) });
    if (first) { sing(w, 'on'); void thin(w); awake(); }
    void relayUsed(w);
  } else if (state === 'failed' || state === 'disconnected') {
    w.troubled ||= Date.now();
    if (state === 'failed') mend(w);
  }
}
/** Voice ko is se zyada nahi chahiye. */
async function thin(w: Wire) {
  const sender = w.pc?.getSenders().find((s) => s.track?.kind === 'audio');
  const p = sender?.getParameters();
  if (!sender || !p?.encodings?.length) return;
  p.encodings[0]!.maxBitrate = 40_000;
  await sender.setParameters(p).catch(() => {});
}
async function relayUsed(w: Wire) {
  const all = await w.pc?.getStats().catch(() => null);
  if (!all || wire !== w) return;
  const by = new Map<string, Record<string, unknown>>();
  all.forEach((r: { id: string }) => by.set(r.id, r as unknown as Record<string, unknown>));
  const pair = [...by.values()].find((r) => r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded');
  w.relayed = [pair?.localCandidateId, pair?.remoteCandidateId].some((id) => by.get(String(id))?.candidateType === 'relay');
}

type Word = { sdp?: { type: 'offer' | 'answer'; sdp: string }; turn?: number; ice?: RTCIceCandidateInit[]; again?: true };
/** Aik ke baad aik, taake pate offer se pehle na pohanchein. Internet na ho to wohi baat dobara: server double nahi karta. */
function post(w: Wire, word: Word) {
  w.posts = w.posts.then(async () => {
    const sealed = seal(w, { kind: 'signal', call: w.id, ...word });
    for (let i = 0; i < 12 && wire === w; i++) {
      try { return void await api('call-signal', { id: w.id, seat: w.seat, ...sealed }); } catch (e) {
        if (codeOf(e) !== 'offline') return;
        await new Promise((go) => { setTimeout(go, 700); });
      }
    }
  }).catch((e: unknown) => { console.error(e); });
}
async function offer(w: Wire) {
  const pc = w.pc!;
  w.tried = Date.now();
  await pc.setLocalDescription(await pc.createOffer({ iceRestart: w.turn > 0 }));
  post(w, { sdp: { type: 'offer', sdp: pc.localDescription!.sdp }, turn: ++w.turn });
}
async function take(w: Wire, e: Extract<CallEvent, { n: number }>) {
  if (e.what === 'answer') {
    sing(w, null);
    patch(w, { stage: 'joining' });
    w.began = Date.now();
    build(w, e.road);
    return;
  }
  const c = crypt.unseal(e, { from: w.who, chat: w.chat }, get().people.get(w.who)!.shared) as (Word & { kind?: string; call?: string }) | null;
  const { pc } = w;
  if (!pc || c?.kind !== 'signal' || c.call !== w.id) return;
  if (c.sdp && typeof c.sdp.sdp === 'string') {
    if (c.sdp.type === 'offer' && w.out) {
      await freshen(w);
      await pc.setRemoteDescription({ type: 'offer', sdp: c.sdp.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      post(w, { sdp: { type: 'answer', sdp: pc.localDescription!.sdp }, turn: c.turn });
    } else if (c.sdp.type === 'answer' && !w.out && c.turn === w.turn && pc.signalingState === 'have-local-offer') await pc.setRemoteDescription({ type: 'answer', sdp: c.sdp.sdp });
  }
  if (Array.isArray(c.ice)) w.early.push(...c.ice);
  if (pc.remoteDescription) for (const ice of w.early.splice(0)) await pc.addIceCandidate(ice).catch(() => {}); // purane raste ka pata: ab kisi kaam ka nahi
  if (c.again && !w.out && Date.now() - w.tried > 2000) await restart(w);
}
/** Relay ki ijazat purani ho rahi ho to nayi. */
async function freshen(w: Wire) {
  if (Date.now() - w.roadAt < FRESH) return;
  const got = await api<{ road: Road }>('call-road', { id: w.id, seat: w.seat }).catch(() => null);
  if (!got || wire !== w) return;
  w.roadAt = Date.now();
  if (hideAddress.get() && !got.road.relay) return;
  w.pc?.setConfiguration(setup(got.road));
}
async function restart(w: Wire) {
  await freshen(w);
  if (wire === w && w.pc) await offer(w);
}
/** Rasta toota: naya dhoondo. Awaz ki ungli pakre rehte hain, call band nahi hoti. */
function mend(w: Wire) {
  if (Date.now() - w.tried < RETRY - 500) return;
  w.tried = Date.now();
  if (w.out) post(w, { again: true }); else w.jobs = w.jobs.then(() => (wire === w ? restart(w) : undefined)).catch((e: unknown) => { console.error(e); });
}
/** Naya Chrome public website ko usi Wi-Fi ke doosre device se jurne se pehle poochta hai. Jawab na mile to call chup chaap atki rehti hai: bata do.
 *  Dono mein se aik ki ijazat kaafi hai, aur der se mile to bhi call lag jati hai. */
async function advise(w: Wire) {
  const { permissions } = navigator;
  for (const name of ['local-network', 'local-network-access']) { // pehla naam naye Chrome ka
    const state = await permissions?.query({ name: name as PermissionName }).then((p) => p.state, () => null);
    if (!state) continue;
    if (state !== 'granted') patch(w, { tip: state === 'denied' ? 'Your browser blocks devices on your network. Allow "Local network" in this site\'s settings, then call again.' : 'If your browser asks about devices on your local network, choose Allow.' });
    return;
  }
}
/** Har second: khamosh ghanti, na jurne wali call, toota rasta, aur server ko "main hoon". */
function watch(w: Wire) {
  if (wire !== w) return;
  const call = nowCall();
  const now = Date.now();
  if (!call) return;
  if (call.stage === 'incoming' || call.stage === 'ringing' || call.stage === 'calling') {
    if (now - w.began > 50_000) { if (w.out && w.rang) void tell(w, 'cancelled'); finish(w, 'missed'); } // server ki khabar raste mein kho gayi
    return;
  }
  if (!call.since) {
    if (!w.advised && now - w.began > 3500) { w.advised = true; void advise(w); }
    if (now - w.began > JOIN) { void tell(w, 'failed'); return void finish(w, 'failed'); }
    if (w.pc?.connectionState !== 'connected' && now - w.began > 9000) mend(w);
  } else if (w.troubled) {
    if (now - w.troubled > LOST) { void tell(w, 'ended'); return void finish(w, 'lost'); }
    if (now - w.troubled > 1800) { if (call.stage !== 'again') patch(w, { stage: 'again' }); mend(w); }
  } else if (w.relayed && !w.out && now - w.roadAt > FRESH) { w.tried = 0; mend(w); }
  if (call.since) void check(w);
  if (now - w.beat > BEAT) {
    w.beat = now;
    void relayUsed(w);
    void ask(w);
  }
}

// ---------- awaz kat rahi hai? ----------
const LATE = 3000;
/** Server ko "main hoon", aur sath hi apne internet ka naap. Server dobara chala ho to woh is call ko nahi janta. Awaz phir bhi seedhi chal rahi hai: na katein. */
async function ask(w: Wire) {
  const from = performance.now();
  const back = await Promise.race([
    api('call-beat', { id: w.id, seat: w.seat }).then(() => true, (e: unknown) => codeOf(e) !== 'offline'),
    new Promise<boolean>((no) => { setTimeout(() => no(false), LATE); }),
  ]);
  const ms = back ? performance.now() - from : Infinity;
  w.best = Math.min(w.best, ms);
  return ms;
}
async function check(w: Wire) {
  const lost = !!w.troubled; // rasta hi toota hua hai
  if (!lost) {
    const all = await w.pc?.getStats().catch(() => null);
    if (!all || wire !== w) return;
    const now: Tally = { lost: 0, got: 0, gaps: 0, heard: 0 };
    const way = { out: 0, trip: 0 };
    all.forEach((r: Record<string, unknown>) => {
      if ((r.kind ?? 'audio') !== 'audio') return;
      const n = (key: string) => Number(r[key]) || 0;
      if (r.type === 'inbound-rtp') Object.assign(now, { lost: n('packetsLost'), got: n('packetsReceived'), gaps: n('concealedSamples') - n('silentConcealedSamples'), heard: n('totalSamplesReceived') });
      if (r.type === 'remote-inbound-rtp') Object.assign(way, { out: n('fractionLost'), trip: n('roundTripTime') });
    });
    const was = w.tally;
    if (was && now.got - was.got < 60 && now.got >= was.got && Date.now() - w.checked < 2000) return; // do second ka hissa
    w.tally = now;
    w.checked = Date.now();
    if (!was) { if (w.best === Infinity) void ask(w); return; } // pehla naap: baat theek chal rahi hai
    w.hot = heat(w.hot, isRough(was, now, way));
    w.rough = stillRough(w.rough, w.hot);
  }
  if (w.rough || lost) void whose(w);
  else if (w.mine) { w.mine = false; whisper(w, { weak: false }); }
  blame(w);
}
/** Dono apne apne internet se poochte hain aur aik doosre ko batate hain: warna sirf awaz se pata nahi chalta ke kis taraf ka masla hai. */
async function whose(w: Wire) {
  if (w.asking) return;
  w.asking = true;
  const best = Math.min(w.best, 1000);
  const trips: number[] = [];
  for (let i = 0; i < 3 && wire === w; i++) trips.push(await ask(w));
  if (wire !== w) return;
  w.mine = isMine(trips, best);
  whisper(w, { weak: w.mine });
  blame(w);
  setTimeout(() => { w.asking = false; }, 5000);
}
function blame(w: Wire) {
  const them = !!w.theirs && Date.now() - w.theirs < 20_000;
  const weak: Weak = w.mine ? 'me' : them ? 'them' : w.rough && !w.troubled ? 'line' : '';
  if (nowCall()?.weak !== weak) patch(w, { weak });
}

// ---------- khatam ----------
const NOTES: Record<string, string> = { ended: 'Call ended', declined: 'Declined', missed: 'No answer', busy: 'On another call', failed: 'Could not connect', lost: 'The connection was lost' };
const tell = (w: Wire, why: string): Promise<unknown> => {
  const go = () => api('call-end', { id: w.id, seat: w.seat, why });
  return go().catch(() => new Promise((next) => { setTimeout(next, 1500); }).then(go).catch(() => {}));
};
export function hangUp() {
  const w = wire;
  const call = nowCall();
  if (!w || !call) return;
  const why = call.stage === 'incoming' ? 'declined' : w.out && ['calling', 'ringing'].includes(call.stage) ? 'cancelled' : 'ended';
  whisper(w, { bye: true });
  if (w.rang) void tell(w, why);
  finish(w, why === 'ended' ? 'ended' : 'quiet', '', true, why === 'cancelled' && w.rang ? 'missed' : undefined);
}
/** Mic, awaz aur rasta chhorna. Rasta zara der se, taake "khuda hafiz" nikal jaye. */
function drop(w: Wire) {
  if (wire === w) wire = null;
  line.busy = !!wire;
  clearInterval(w.timer);
  clearTimeout(w.finding);
  w.hush();
  if (w.stream) for (const t of w.stream.getTracks()) { t.onended = null; t.stop(); }
  w.ear?.from.disconnect();
  w.mouth?.from.disconnect();
  w.audio.pause();
  w.audio.srcObject = null;
  const { pc } = w;
  if (pc) { pc.onconnectionstatechange = pc.onicecandidate = pc.ontrack = null; setTimeout(() => pc.close(), 400); }
  void lamp?.release().catch(() => {});
  lamp = null;
}
/** how: quiet = koi wajah batane ki zaroorat nahi. mine: maine band ki. log: chat mein kya likhna hai. */
function finish(w: Wire, how: string, note = '', mine = false, log?: CallHow) {
  if (wire !== w) return;
  const call = nowCall()!;
  const seconds = call.since ? Math.max(1, Math.round((Date.now() - call.since) / 1000)) : 0;
  drop(w);
  clearNotice('call');
  navigator.vibrate?.(0);
  if (call.since || (w.out && w.rang && !mine)) tune('off');
  const wrote: CallHow | null = log ?? (seconds ? 'ended' : how === 'missed' || how === 'busy' ? 'missed' : how === 'declined' ? 'declined' : how === 'failed' || how === 'ended' || how === 'lost' ? 'failed' : null);
  if (w.out && wrote && get().me) sendCall(w.chat, wrote, seconds);
  // Uthane se pehle hi khatam ho gayi ya mana kar di: dabba foran jaye.
  const text = note || (call.stage === 'incoming' || (mine && !seconds) || how === 'cancelled' || how === 'quiet' ? '' : NOTES[how] ?? '');
  if (!text) return useCall.setState({ call: null });
  // Waqt dein ke parh saken: kyun nahi lagi, aur ab kya karein.
  const stuck = how === 'failed' && !note;
  const again = w.out && !note && ['missed', 'busy', 'declined', 'failed', 'lost'].includes(how); // yahin se dobara call ya message
  useCall.setState({ call: { ...call, stage: 'over', again, broke: !note && (how === 'failed' || how === 'lost'), note: text, tip: !stuck ? '' : call.tip.startsWith('Your') ? call.tip : get().server.relay ? '' : 'These two networks did not allow a direct call. Try another Wi-Fi or mobile data.' } });
  clearing = window.setTimeout(() => useCall.setState((s) => (s.call?.id === w.id ? { call: null } : s)), again ? 15_000 : stuck ? 6000 : note ? 3200 : 1500);
}
/** Khatam hui call ka safha foran band. */
export const leaveCall = () => { if (nowCall()?.stage === 'over') { clearTimeout(clearing); dropNote(); useCall.setState({ call: null }); } };
/** Call ki screen ja rahi hai. Us dost ki chat saamne ho to recording wahan chalti rehti hai, warna sunne wala koi button nahi bachta. */
const dropNote = () => { const { recording, current } = get(); if (recording && nowCall()?.stage === 'over' && recording !== current) dropRecording(); };
/** Nahi uthayi: wahin awaz ka paigham. Bhejne ya phenkne tak screen band nahi hoti. */
export async function leaveNote() {
  const call = nowCall();
  if (call?.stage !== 'over' || !call.again) return;
  clearTimeout(clearing);
  const here = () => nowCall()?.id === call.id;
  const rest = () => { if (here()) clearing = window.setTimeout(leaveCall, 15_000); };
  await record(call.chat, here);
  if (get().recording !== call.chat) return rest();
  const off = useApp.subscribe((s) => { if (s.recording !== call.chat) { off(); rest(); } });
}
export async function sendNote() {
  if (useMeter.getState().seconds < 0.7) return;
  await finishRecording(true);
  leaveCall();
}

/** Log out: chup chaap, chat mein kuch likhe baghair. */
export function dropCall() {
  if (wire) { whisper(wire, { bye: true }); if (wire.rang) void tell(wire, wire.out && !nowCall()?.since ? 'cancelled' : 'ended'); drop(wire); }
  useCall.setState({ call: null });
}

// ---------- screen, safha, aur network ----------
let lamp: { release(): Promise<void> } | null = null;
/** Baat ke dauran screen khud band na ho: kuch phones us ke sath mic bhi rok dete hain. */
function awake() {
  const lock = (navigator as { wakeLock?: { request(kind: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
  if (document.hidden || lamp || !nowCall()?.since) return;
  lock?.request('screen').then((l) => { if (wire) lamp = l; else void l.release(); }, () => {});
}
export function watchCalls() {
  document.addEventListener('visibilitychange', () => { if (document.hidden) lamp = null; else awake(); }); // chhupte hi browser khud chhor deta hai
  const moved = () => setTimeout(() => { const w = wire; if (w && nowCall()?.since) { w.tried = 0; w.troubled ||= Date.now(); mend(w); void settle(w); } }, 400);
  addEventListener('online', moved);
  const { connection } = navigator as { connection?: EventTarget & { type?: string } };
  let kind = connection?.type;
  connection?.addEventListener('change', () => { if (connection.type !== kind) { kind = connection.type; if (kind !== 'none') moved(); } });
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (wire) void gears(); });
  addEventListener('beforeunload', (e) => { if (nowCall()?.since && wire) e.preventDefault(); });
  addEventListener('pagehide', () => {
    if (!wire?.rang || nowCall()?.stage === 'incoming') return;
    whisper(wire, { bye: true });
    void fetch('/api/call-end', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: wire.id, seat: wire.seat, why: 'ended' }) }).catch(() => {});
  });
}
/** Network badla magar rasta jura raha: "Reconnecting" ki zaroorat nahi. */
async function settle(w: Wire) {
  await new Promise((go) => { setTimeout(go, 1500); });
  if (wire === w && w.pc?.connectionState === 'connected') w.troubled = 0;
}
