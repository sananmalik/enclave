// Group ki awaz wali call. Har shakhs har doosre se alag aur seedha jurta hai: awaz kisi server se ho kar nahi bantti, is liye do logon wali call jitni hi mehfooz.
// Har jore ki baat (SDP, pate) unhi do ki chaabi se lock hoti hai, aur us mein call aur dono ki kursi (seat) ka nishan bhi: purani baat dobara chala kar koi nahi ghus sakta.
//
// Tarteeb: andar aao > server batata hai kaun kaun hai > baad mein aane wala har aik ko offer bhejta hai > awaz.
// Koi jaye, wapas aaye ya us ka rasta toote to sirf us ka jora badalta hai, baqi call chalti rehti hai.
import { create } from 'zustand';
import * as crypt from '../lib/crypto';
import { laugh } from '../lib/life';
import { line } from '../lib/line';
import { hideAddress } from '../lib/local';
import { stopPlayer } from '../lib/media';
import { toast } from '../lib/motion';
import { api, codeOf } from '../lib/net';
import { askLater, FRESH, heat, isCut, isDue, isRough, needsRoad, stillRough, strive, type Flow, type Tally } from '../lib/signal';
import { sound, tune } from '../lib/tones';
import type { Road, RoomSignal, RoomState } from '../types';
import { crowd, gears, leaveCall, nowCall, shrink, useCall, type Call, type Crowd, type Mate } from './call';
import { clearNotice, notifyBrowser } from './notify';
import { sendCall } from './outbox';
import { dropRecording } from './recorder';
import { onlyAdmins, relationOf } from './select';
import { get, myself } from './store';
import { say } from './sync';
import { awake, canCall, hear, isRelayed, level, localNetwork, nap, napped, noMic, openMic, ringOnce, shut, speakThrough, statsOf, thin, type Ear } from './voice';

const BEAT = 20_000;
const JOIN = 30_000;
const LOST = 45_000;
const ALONE = 3 * 60_000;  // sab chale gaye: akele itni der, phir khud band
export const MOST = 8;

/** Har group ki chalti call, jaisi server ne batayi. Chat, list aur Calls ka khana isi se "Join" dikhate hain. */
export const useRooms = create(() => ({ rooms: new Map() as ReadonlyMap<string, RoomState> }));
export const roomOf = (chat: string) => useRooms.getState().rooms.get(chat);
/** Ghanti abhi baj rahi hai? Internet ja chuka ho to server ki khabar ka intezar nahi. */
const rung = (room: RoomState | undefined) => (room?.ring ?? []).filter((x) => Date.now() - (room!.got ?? 0) < x.left + 6000);

interface Peer {
  who: string; seat: string;
  first: boolean;            // offer main bhejta hoon: main us ke baad aaya
  key: string; their: string; // is raste ka nishan, mera aur us ka. Us ne naya banaya ho to purane par jorna mumkin nahi
  left: boolean;             // us ne khuda hafiz keh diya
  last: number;              // us ki aakhri suni hui baat ka number
  pc: RTCPeerConnection; side: RTCDataChannel; audio: HTMLAudioElement; ear: Ear | null;
  turn: number; posts: Promise<unknown>; jobs: Promise<unknown>;
  found: RTCIceCandidateInit[]; early: RTCIceCandidateInit[]; finding: number;
  met: boolean; began: number; troubled: number; tried: number; tries: number; roadAt: number;
  hushed: boolean; relayed: boolean | null; flow: Flow; tally: Tally | null; checked: number; hot: number; rough: boolean;
}
interface Hall {
  chat: string; id: string; seat: string;
  talked: boolean;           // koi aur mila: ghari tab se chalti hai
  inside: boolean;           // server ne andar le liya
  busy: boolean;             // andar jane ki koshish chal rahi hai
  rang: boolean;             // maine shuru ki aur ghanti gayi
  stream: MediaStream | null; mouth: Ear | null; speaker: string;
  road: Road | null; roadAt: number; asked: number; // asked: ijazat aakhri dafa kab maangi
  /** Meri taraf se kisi jore ki awaz relay se gayi? Server isay sirf ginta hai. Khaali: abhi pata nahi. */
  way?: boolean;
  peers: Map<string, Peer>;
  held: RoomSignal[];        // jis se abhi taaruf nahi hua us ki baat
  began: number; lost: number; alone: number; beat: number; advised: boolean;
  hush: () => void; timer: number;
}
let hall: Hall | null = null;
let clearing = 0;
const dismissed = new Set<string>(); // yeh ghanti chup kara di

const patch = (h: Hall, change: Partial<Call>) => useCall.setState((s) => (hall === h && s.call?.folk ? { call: { ...s.call, ...change } } : s));
const talking = () => !!hall?.inside;

function open(chat: string, id: string, by: string, stage: Call['stage']): Hall {
  clearTimeout(clearing);
  if (nowCall()) leaveCall();
  const h: Hall = {
    chat, id, seat: crypt.randomId(), talked: false, inside: false, busy: false, rang: false, stream: null, mouth: null, speaker: '', road: null, roadAt: 0, asked: Date.now(), peers: new Map(), held: [],
    began: Date.now(), lost: 0, alone: 0, beat: Date.now(), advised: false, hush: () => {}, timer: 0,
  };
  hall = h;
  crowd.it = hand;
  line.busy = true;
  useCall.setState({ call: { id: `room:${chat}`, chat, who: by, out: stage !== 'incoming', stage, since: 0, muted: false, hushed: false, small: false, note: '', tip: '', laugh: 0, broke: false, again: false, weak: '', folk: [] } });
  h.timer = window.setInterval(() => watch(h), 1000);
  return h;
}

// ---------- server ki khabrein ----------
export function roomCame(state: RoomState) {
  const { rooms } = useRooms.getState();
  if ((rooms.get(state.chat)?.v ?? 0) > state.v) return;
  const next = new Map(rooms);
  if (state.folk.length) next.set(state.chat, { ...state, got: Date.now() }); else next.delete(state.chat);
  useRooms.setState({ rooms: next });
  look(state.chat);
}
/** Connection naya bana: jo call is fehrist mein nahi woh khatam ho chuki. */
export function roomsCame(list: RoomState[]) {
  const was = useRooms.getState().rooms;
  const next = new Map(list.map((r) => [r.chat, (was.get(r.chat)?.v ?? 0) > r.v ? was.get(r.chat)! : { ...r, got: Date.now() }]));
  useRooms.setState({ rooms: next });
  for (const chat of new Set([...was.keys(), ...next.keys(), ...(hall ? [hall.chat] : [])])) look(chat);
}
function look(chat: string) {
  const s = get();
  const me = s.me?.username;
  const room = roomOf(chat);
  if (!me) return;
  const h = hall;
  if (h?.chat === chat) {
    if (h.inside) return settle(h);
    if (nowCall()?.stage !== 'incoming') return; // andar ja raha hoon: jawab aane par
    if (!room?.ring.some((x) => x.u === me)) return finish(h);
    return mates(h);
  }
  const mine = room?.ring.find((x) => x.u === me);
  if (room && !mine) dismissed.delete(room.id); // agli ghanti nayi hai
  if (!room || !mine || !mine.left || dismissed.has(room.id) || s.muted[chat] || !s.chats.has(chat) || !canCall()) return;
  if (nowCall() && nowCall()!.stage !== 'over') return;
  const next = open(chat, room.id, room.by, 'incoming');
  next.began = Date.now() - 45_000 + mine.left;
  mates(next);
  void notifyBrowser('call', s.chats.get(chat)!.title, 'Incoming group call').then((shown) => { if (shown) say({ got: `call:${room.id}` }); });
  ringOnce(() => hall === next && nowCall()?.stage === 'incoming', (stop) => { next.hush(); next.hush = stop; });
}

// ---------- shuru karna aur andar aana ----------
/** Is group ki call: chal rahi ho to shamil, warna shuru. */
export function startRoom(chatId: string) {
  const s = get();
  const chat = s.chats.get(chatId);
  const now = nowCall();
  if (now && now.stage !== 'over') {
    if (now.chat !== chatId) return void toast('You are already on a call.');
    shrink(false);
    return now.stage === 'incoming' ? void enter() : undefined;
  }
  const room = roomOf(chatId);
  if (chat?.kind !== 'group' || (!room && onlyAdmins(s, chat))) return;
  if (!canCall()) return toast('Calls do not work in this browser.');
  if (chat.members.size < 2) return toast('Add someone to this group first.');
  open(chatId, room?.id ?? '', room?.by ?? s.me!.username, 'joining');
  if (room) mates(hall!);
  void enter();
}
const WHY: Record<string, string> = {
  room_full: `This call is full. Up to ${MOST} people can talk at once.`, in_call: 'You are on a call on another device', forbidden: 'Only admins can start a call here', offline: 'No internet connection',
  no_chat: 'You are no longer in this group',
};
async function enter() {
  const h = hall;
  if (!h || h.busy || h.inside) return;
  h.busy = true;
  sound(); // dabate hi: baad mein browser ijazat nahi deta
  h.hush();
  h.hush = () => {};
  navigator.vibrate?.(0);
  clearNotice('call');
  dropRecording();
  stopPlayer();
  patch(h, { stage: 'joining' });
  try { if (!await listen(h)) return; } catch (e) { noMic(e); return finish(h); }
  try {
    const { room, road } = await api<{ room: RoomState; road: Road }>('room-join', { chat: h.chat, seat: h.seat });
    if (hall !== h) return void bye(h);
    if (hideAddress.get() && !road.relay) { void bye(h); return finish(h, 'The relay is off right now, and you hide your internet address in calls'); }
    Object.assign(h, { id: room.id, inside: true, busy: false, road, roadAt: Date.now(), beat: Date.now(), rang: room.by === myself().username && room.ring.length > 0 });
    patch(h, { stage: 'on', since: Date.now(), who: room.by });
    tune('on');
    awake(talking);
    roomCame(room);
    settle(h);
  } catch (e) { if (hall === h) finish(h, WHY[codeOf(e) ?? ''] ?? 'Could not join the call'); }
}
/** Server ya internet wapas aaya aur woh mujhe andar nahi ginta: usi kursi par wapas. Awaz is dauran bhi seedhi chalti rehti hai. */
async function back(h: Hall) {
  if (h.busy) return;
  h.busy = true;
  h.lost ||= Date.now();
  // Jin se rasta zinda hai woh wahin rehte hain. Koi bhi na bacha ho to nayi kursi: sab ke liye nayi shuruaat.
  for (const p of [...h.peers.values()]) if (p.pc.connectionState !== 'connected') part(h, p);
  if (!h.peers.size) h.seat = crypt.randomId();
  try {
    const { room } = await api<{ room: RoomState }>('room-join', { chat: h.chat, seat: h.seat, again: true, id: h.id });
    if (hall !== h) return void bye(h);
    h.lost = 0;
    if (room.id !== h.id) { h.id = room.id; for (const p of [...h.peers.values()]) part(h, p); }
    roomCame(room);
    settle(h);
  } catch (e) {
    if (hall !== h) return;
    const code = codeOf(e);
    if (code === 'no_chat' || code === 'room_full' || code === 'in_call') finish(h, WHY[code]!);
    else if (Date.now() - h.lost > LOST) finish(h, 'The connection was lost');
  } finally { h.busy = false; }
}
async function listen(h: Hall, deviceId?: string) {
  const stream = await openMic(deviceId);
  if (hall !== h) { shut(stream); return false; }
  const [track] = stream.getAudioTracks();
  const old = h.stream;
  h.stream = stream;
  track!.enabled = !nowCall()?.muted;
  track!.onended = () => { if (hall === h && h.stream === stream) void listen(h).catch(() => {}); };
  await Promise.all([...h.peers.values()].map((p) => p.pc.getSenders().find((s) => s.track?.kind === 'audio' || !s.track)?.replaceTrack(track!)));
  shut(old);
  h.mouth?.from.disconnect();
  h.mouth = hear(stream);
  useCall.setState({ mic: track!.getSettings().deviceId ?? '' });
  void gears();
  return true;
}

// ---------- kaun kaun hai ----------
/** Fehrist mein nahi. Awaz ab bhi aa rahi ho to na katein: server dobara chala hai aur woh bhi abhi wapas aa raha hoga. Group se nikala gaya ho to foran. */
const isGone = (h: Hall, p: Peer) => p.left || p.pc.connectionState !== 'connected' || !get().chats.get(h.chat)?.members.has(p.who);
/** Server ki fehrist ke mutabiq: naye se jurna, gaye hue ko chhorna. */
function settle(h: Hall) {
  const room = roomOf(h.chat);
  const me = myself().username;
  const mine = room?.folk.find((f) => f.u === me);
  if (!room || !mine) return void back(h);
  if (mine.seat !== h.seat) return finish(h, 'You joined on another device');
  const here = new Map(room.folk.map((f) => [f.u, f]));
  for (const p of [...h.peers.values()]) { const f = here.get(p.who); if (f ? f.seat !== p.seat : isGone(h, p)) part(h, p); }
  for (const f of room.folk) if (f.u !== me && !h.peers.has(f.u)) meet(h, f, mine.n > f.n);
  for (const e of h.held.splice(0)) signalCame(e);
  mates(h);
}
/** Main us ke baad andar aaya? null: fehrist mein nahi. */
function isLater(h: Hall, who: string) {
  const n = (u: string) => roomOf(h.chat)?.folk.find((f) => f.u === u)?.n;
  const [mine, theirs] = [n(myself().username), n(who)];
  return mine && theirs ? mine > theirs : null;
}
/** Relay-only kab: main pata chhupata hoon, ya yeh group ka saathi mera contact nahi. Us ka internet ka pata mujhe, ya mera usay, kyun mile? */
function wayTo(h: Hall, who: string): RTCIceTransportPolicy | null {
  const s = get();
  const p = s.people.get(who);
  if (!p || p.keyChanged) return null; // chaabi badli hui: pehle tasdeeq
  if (p.friend && !hideAddress.get()) return 'all';
  if (h.road!.relay) return 'relay';
  return !hideAddress.get() && !s.server.relay && relationOf(s, who) !== 'blocked' ? 'all' : null; // jis server par relay hai hi nahi
}
const setup = (h: Hall, way: RTCIceTransportPolicy): RTCConfiguration => ({ iceServers: h.road!.servers, iceTransportPolicy: way, bundlePolicy: 'max-bundle' });
function meet(h: Hall, { u: who, seat }: { u: string; seat: string }, first: boolean): Peer | null {
  const way = wayTo(h, who);
  if (!way) return null;
  const pc = new RTCPeerConnection(setup(h, way));
  const audio = new Audio();
  audio.autoplay = true;
  if (h.speaker) void speakThrough(audio, h.speaker).catch(() => {});
  const side = pc.createDataChannel('side', { negotiated: true, id: 0 });
  const p: Peer = {
    who, seat, first, key: crypt.randomId(), their: '', left: false, last: 0, pc, side, audio, ear: null, turn: 0, posts: Promise.resolve(), jobs: Promise.resolve(), found: [], early: [], finding: 0,
    met: false, began: Date.now(), troubled: 0, tried: Date.now(), tries: 0, roadAt: h.roadAt, hushed: false, relayed: null, flow: { got: 0, at: 0, nudged: false }, tally: null, checked: 0, hot: 0, rough: false,
  };
  h.peers.set(who, p);
  for (const t of h.stream!.getTracks()) pc.addTrack(t, h.stream!);
  side.onopen = () => { if (nowCall()?.muted) whisper(p, { mute: true }); };
  side.onmessage = ({ data }) => {
    if (hall !== h) return;
    let m: { mute?: unknown; bye?: unknown; laugh?: unknown };
    try { m = JSON.parse(String(data)) as typeof m; } catch { return; }
    if (m.bye) { p.left = true; settle(h); }
    else if (typeof m.mute === 'boolean') { p.hushed = m.mute; mates(h); } else if (m.laugh === true && !get().locked) laugh(who);
  };
  pc.ontrack = ({ track }) => {
    const stream = new MediaStream([track]);
    audio.srcObject = stream;
    audio.play().catch(() => {});
    p.ear = hear(stream);
  };
  pc.onicecandidate = ({ candidate }) => {
    if (!candidate?.candidate) return;
    p.found.push(candidate.toJSON());
    p.finding ||= window.setTimeout(() => { p.finding = 0; post(h, p, { ice: p.found.splice(0) }); }, 60);
  };
  pc.onconnectionstatechange = () => { if (alive(h, p)) turned(h, p, pc.connectionState); };
  if (first) later(h, p, () => offer(h, p));
  return p;
}
/** Rasta naye siray se: jab doosri taraf ka naya ho, ya purana uth hi na raha ho. */
function remake(h: Hall, p: Peer) { part(h, p); const next = meet(h, { u: p.who, seat: p.seat }, p.first); if (next) Object.assign(next, { last: p.last, met: p.met, troubled: p.met ? p.troubled || Date.now() : 0, hushed: p.hushed }); return next; }
const alive = (h: Hall, p: Peer) => hall === h && h.peers.get(p.who) === p;
/** Aik shakhs ke kaam aik ke baad aik. */
function later(h: Hall, p: Peer, job: () => Promise<unknown>) {
  p.jobs = p.jobs.then(() => (alive(h, p) ? job() : undefined)).catch((e: unknown) => { if (alive(h, p)) console.error(e); });
}
function part(h: Hall, p: Peer) {
  if (h.peers.get(p.who) === p) h.peers.delete(p.who);
  clearTimeout(p.finding);
  p.pc.onconnectionstatechange = p.pc.onicecandidate = p.pc.ontrack = null;
  p.ear?.from.disconnect();
  p.audio.pause();
  p.audio.srcObject = null;
  setTimeout(() => p.pc.close(), 400); // "khuda hafiz" nikal jaye
}
const stageOf = (p: Peer): Mate['stage'] => {
  const now = Date.now();
  if (p.troubled && p.met) return now - p.troubled > LOST ? 'apart' : now - p.troubled > 1800 ? 'again' : 'on';
  return p.met ? 'on' : now - p.began > JOIN ? 'apart' : 'joining';
};
/** Screen ke liye fehrist. Naam ki tarteeb se, taake ghanti se andar aane tak kisi ki jagah na badle. Kuch na badla ho to chup. */
function mates(h: Hall) {
  const room = roomOf(h.chat);
  const me = myself().username;
  const known = new Set((room?.folk ?? []).map((f) => f.u));
  const names = [...known, ...[...h.peers.keys()].filter((u) => !known.has(u))].filter((u) => u !== me && !h.peers.get(u)?.left);
  const folk: Mate[] = names.map((who) => {
    const p = h.peers.get(who);
    return { who, stage: p ? stageOf(p) : !h.inside ? 'on' : 'apart', hushed: !!p?.hushed, rough: !!p?.rough };
  });
  for (const x of h.inside ? rung(room) : []) if (x.u !== me && !names.includes(x.u) && folk.length < MOST - 1) folk.push({ who: x.u, stage: 'ringing', hushed: false, rough: false });
  folk.sort((a, b) => a.who.localeCompare(b.who));
  const on = folk.filter((m) => m.stage === 'on' || m.stage === 'again');
  const bad = on.filter((m) => m.rough || m.stage === 'again').length;
  const weak = on.length > 1 && bad * 2 > on.length ? 'me' : ''; // aik se zyada se kharab: masla mere internet ka
  const met = !h.talked && on.length > 0 && h.inside;
  if (met) h.talked = true;
  const now = nowCall();
  if (!met && now?.weak === weak && JSON.stringify(now.folk) === JSON.stringify(folk)) return;
  patch(h, { folk, weak, ...(met && { since: Date.now() }) });
}

// ---------- rasta ----------
type Word = { sdp?: { type: 'offer' | 'answer'; sdp: string }; turn?: number; ice?: RTCIceCandidateInit[]; again?: true };
function post(h: Hall, p: Peer, word: Word) {
  const { turn } = p;
  const wanted = () => alive(h, p) && p.turn === turn; // mera naya offer ban chuka ho to purane ki baat chhor do
  p.posts = p.posts.then(async () => {
    if (!wanted()) return;
    const { shared } = get().people.get(p.who)!;
    const sealed = crypt.seal({ kind: 'signal', call: h.id, seat: h.seat, to: p.seat, pc: p.key, ...word }, { from: myself().username, chat: h.chat, cid: crypt.randomId() }, [{ username: p.who, shared }]);
    while (wanted()) {
      try { return void await api('room-signal', { chat: h.chat, seat: h.seat, to: p.who, toSeat: p.seat, ...sealed }); } catch (e) {
        if (codeOf(e) !== 'offline') return;
        await new Promise((go) => { setTimeout(go, 700); });
      }
    }
  }).catch((e: unknown) => { console.error(e); });
}
async function offer(h: Hall, p: Peer) {
  p.tried = Date.now();
  await p.pc.setLocalDescription(await p.pc.createOffer({ iceRestart: p.turn > 0 }));
  post(h, p, { sdp: { type: 'offer', sdp: p.pc.localDescription!.sdp }, turn: ++p.turn });
}
export function signalCame(e: RoomSignal) {
  const h = hall;
  if (!h || e.chat !== h.chat || e.toSeat !== h.seat) return;
  const p = h.peers.get(e.from);
  if (!h.inside || p?.seat !== e.seat) { if (!h.held.includes(e) && h.held.length < 200 && !(h.inside && roomOf(h.chat)?.folk.some((f) => f.seat === e.seat))) h.held.push(e); return; }
  if (e.n <= p.last) return; // connection dobara bana to server chhoote hue phir bhejta hai
  p.last = e.n;
  later(h, p, () => take(h, p, e));
}
async function take(h: Hall, p: Peer, e: RoomSignal) {
  const c = crypt.unseal(e, { from: p.who, chat: h.chat }, get().people.get(p.who)!.shared) as (Word & { kind?: string; call?: string; seat?: string; to?: string; pc?: string }) | null;
  if (c?.kind !== 'signal' || c.call !== h.id || c.seat !== p.seat || c.to !== h.seat || typeof c.pc !== 'string') return;
  const first = isLater(h, p.who) ?? p.first;
  if (first !== p.first && ((c.again && first) || (c.sdp?.type === 'offer' && !first))) { p.first = first; p.their ||= '-'; } // server dobara chala aur bari badal gayi
  if (p.their && c.pc !== p.their) { // us ka rasta naya hai: mera bhi naya ho. Offer mera kaam ho to naya khud bhejta hai
    if (!c.sdp && !c.again) return;
    const next = remake(h, p);
    if (next && c.sdp?.type === 'offer') later(h, next, () => take(h, next, e));
    return;
  }
  p.their = c.pc;
  const { pc } = p;
  if (c.sdp && typeof c.sdp.sdp === 'string') {
    if (c.sdp.type === 'offer' && !p.first) {
      await freshen(h, p);
      await pc.setRemoteDescription({ type: 'offer', sdp: c.sdp.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      post(h, p, { sdp: { type: 'answer', sdp: pc.localDescription!.sdp }, turn: c.turn });
    } else if (c.sdp.type === 'answer' && p.first && c.turn === p.turn && pc.signalingState === 'have-local-offer') await pc.setRemoteDescription({ type: 'answer', sdp: c.sdp.sdp });
  }
  if (Array.isArray(c.ice)) p.early.push(...c.ice);
  if (pc.remoteDescription) for (const ice of p.early.splice(0)) await pc.addIceCandidate(ice).catch(() => {});
  if (c.again && p.first && isDue(p, Date.now())) { strive(p, Date.now()); await restart(h, p); }
}
/** Relay ki ijazat purani ho rahi ho, ya shuru mein mili hi na ho, to nayi: aik hi dafa sab ke liye. */
let fetching: Promise<unknown> | null = null;
const needy = (h: Hall) => needsRoad(h.roadAt, !!h.road?.relay, get().server.relay, Date.now());
function renew(h: Hall) {
  h.asked = Date.now();
  return fetching ??= api<{ road: Road }>('room-road', { chat: h.chat, seat: h.seat }).then(({ road }) => {
    if (road.relay) Object.assign(h, { road, roadAt: Date.now() }); else if (h.road?.relay) h.roadAt = askLater(Date.now());
  }, () => {}).finally(() => { fetching = null; });
}
async function freshen(h: Hall, p: Peer) {
  if (needy(h)) await renew(h);
  if (!alive(h, p) || p.roadAt >= h.roadAt) return;
  p.roadAt = h.roadAt;
  const way = wayTo(h, p.who);
  if (way) p.pc.setConfiguration(setup(h, way));
}
async function restart(h: Hall, p: Peer) {
  await freshen(h, p);
  if (alive(h, p)) await offer(h, p);
}
function mend(h: Hall, p: Peer) {
  if (!isDue(p, Date.now())) return;
  strive(p, Date.now());
  if (p.first) later(h, p, () => restart(h, p)); else post(h, p, { again: true });
}
function turned(h: Hall, p: Peer, state: RTCPeerConnectionState) {
  if (state === 'connected') {
    p.troubled = 0;
    p.tally = null;
    p.met = true;
    void thin(p.pc, h.peers.size > 4 ? 28_000 : 40_000); // zyada log: har aik ko thori halki awaz
    patch(h, { tip: '' });
    void relayed(h, p);
  } else if (state === 'failed' || state === 'disconnected') {
    p.troubled ||= Date.now();
    if (p.met || state === 'failed') mend(h, p);
  }
  mates(h);
}
async function relayed(h: Hall, p: Peer) {
  const by = await statsOf(p.pc);
  if (!by) return;
  p.relayed = isRelayed(by) ?? p.relayed;
  if (p.relayed !== null) h.way = h.way || p.relayed;
}

/** Har second. */
function watch(h: Hall) {
  const call = nowCall();
  if (hall !== h || !call) return;
  const now = Date.now();
  if (call.stage === 'incoming') { if (now - h.began > 50_000) finish(h); return; }
  if (!h.inside) return;
  if (h.lost) void back(h);
  if (!h.road?.relay && now - h.asked > 6000 && needy(h)) void renew(h); // kuch saathi sirf relay se jur sakte hain (wayTo)
  const room = roomOf(h.chat);
  for (const p of [...h.peers.values()]) {
    if (!room?.folk.some((f) => f.u === p.who) && !h.lost && isGone(h, p)) { part(h, p); continue; }
    if (p.first && now - Math.max(p.began, p.troubled) > JOIN && (p.troubled || !p.met) && now - p.began > JOIN) { remake(h, p); continue; }
    if (!p.met) {
      if (now - p.began > 9000) mend(h, p);
      if (now - p.began > 3500 && !h.advised) { h.advised = true; void advise(h); }
    } else if (p.troubled) { if (now - p.troubled > 1800) mend(h, p); } else if (p.relayed && p.first && now - p.roadAt > FRESH) mend(h, p); else void check(h, p);
  }
  if (room?.folk.some((f) => f.seat !== h.seat && !h.peers.has(f.u) && wayTo(h, f.u))) settle(h); // naya member, jis ki chaabi abhi abhi aayi
  mates(h);
  if (h.peers.size || (room?.folk.length ?? 1) > 1 || rung(room).length || h.lost) h.alone = 0; else h.alone ||= now;
  if (h.alone && now - h.alone > ALONE) return void leave(h, 'Everyone else has left');
  if (now - h.beat > BEAT) {
    h.beat = now;
    for (const p of h.peers.values()) void relayed(h, p);
    api('room-beat', { chat: h.chat, seat: h.seat, relayed: h.way }).catch((e: unknown) => { if (hall === h && codeOf(e) === 'call_over') void back(h); });
  }
}
async function check(h: Hall, p: Peer) {
  const by = await statsOf(p.pc);
  if (!by || !alive(h, p)) return;
  const now: Tally = { lost: 0, got: 0, gaps: 0, heard: 0 };
  const way = { out: 0, trip: 0 };
  for (const r of by.values()) {
    const n = (key: string) => Number(r[key]) || 0;
    if ((r.kind ?? 'audio') !== 'audio') continue;
    if (r.type === 'inbound-rtp') Object.assign(now, { lost: n('packetsLost'), got: n('packetsReceived'), gaps: n('concealedSamples') - n('silentConcealedSamples'), heard: n('totalSamplesReceived') });
    if (r.type === 'remote-inbound-rtp') Object.assign(way, { out: n('fractionLost'), trip: n('roundTripTime') });
  }
  if (isCut(p.flow, now.got, Date.now())) mend(h, p);
  const was = p.tally;
  if (was && now.got >= was.got && now.got - was.got < 60 && Date.now() - p.checked < 2000) return;
  p.tally = now;
  p.checked = Date.now();
  if (!was) return;
  p.hot = heat(p.hot, isRough(was, now, way));
  p.rough = stillRough(p.rough, p.hot);
}
async function advise(h: Hall) {
  const state = await localNetwork();
  if (state) patch(h, { tip: state === 'denied' ? 'Your browser blocks devices on your network. Allow "Local network" in this site\'s settings, then join again.' : 'If your browser asks about devices on your local network, choose Allow.' });
}

// ---------- khatam ----------
const bye = (h: Hall) => api<{ last: boolean; most?: number; seconds?: number }>('room-leave', { chat: h.chat, seat: h.seat, relayed: h.way }).catch(() => null);
/** Mic, sab raste, aur screen chhorna. note na ho to dabba foran jata hai. */
function finish(h: Hall, note = '') {
  if (hall !== h) return;
  hall = null;
  crowd.it = null;
  line.busy = false;
  clearInterval(h.timer);
  h.hush();
  for (const p of [...h.peers.values()]) { whisper(p, { bye: true }); part(h, p); }
  shut(h.stream);
  h.mouth?.from.disconnect();
  nap();
  clearNotice('call');
  navigator.vibrate?.(0);
  if (h.inside) tune('off');
  const call = nowCall();
  if (!call?.folk) return;
  if (!note) return useCall.setState({ call: null });
  useCall.setState({ call: { ...call, stage: 'over', note, tip: '', weak: '' } });
  clearing = window.setTimeout(() => { if (nowCall() && nowCall()!.stage === 'over' && nowCall()!.chat === h.chat) useCall.setState({ call: null }); }, 3200);
}
/** Main ja raha hoon. Aakhri main tha to chat mein call ka nishan mujhe likhna hai: server ko pata hi nahi ke chat mein kya likha hai. */
async function leave(h: Hall, note = '') {
  const { inside, rang, chat } = h;
  finish(h, note);
  if (!inside) return;
  const end = await bye(h);
  if (!end?.last || !get().me) return;
  if ((end.most ?? 1) > 1) sendCall(chat, 'ended', Math.max(1, end.seconds ?? 0), end.most);
  else if (rang) sendCall(chat, 'missed', 0);
}
/** Ghanti ka "Decline": mere sab devices par khamosh. */
function refuse(h: Hall) {
  dismissed.add(h.id);
  void api('room-hush', { id: h.id }).catch(() => {});
  finish(h);
}

function whisper(p: Peer, what: { mute: boolean } | { bye: true } | { laugh: true }) { if (p.side.readyState === 'open') p.side.send(JSON.stringify(what)); }
let laughed = 0;
/** Jo button dono qisam ki call mein aik se hain (call.ts unhein yahan bhejta hai). */
const hand: Crowd = {
  answer: enter,
  hangUp() { const h = hall; if (h) { if (nowCall()?.stage === 'incoming') refuse(h); else void leave(h); } },
  drop() { const h = hall; if (h) { if (h.inside) void bye(h); finish(h); } },
  quiet() { if (hall && nowCall()?.stage === 'incoming') { hall.hush(); hall.hush = () => {}; navigator.vibrate?.(0); } },
  toggleMute() {
    const h = hall, call = nowCall();
    if (!h || !call) return;
    const muted = !call.muted;
    for (const t of h.stream?.getAudioTracks() ?? []) t.enabled = !muted;
    patch(h, { muted });
    for (const p of h.peers.values()) whisper(p, { mute: muted });
  },
  laugh() {
    if (!hall?.inside || Date.now() - laughed < 700) return;
    laughed = Date.now();
    laugh(myself().username);
    for (const p of hall.peers.values()) whisper(p, { laugh: true });
  },
  pickMic(id) { if (hall) listen(hall, id).catch(noMic); },
  pickSpeaker(id) {
    const h = hall;
    if (h) Promise.all([...h.peers.values()].map((p) => speakThrough(p.audio, id))).then(() => { h.speaker = id; useCall.setState({ speaker: id }); }, () => toast('This speaker cannot be used right now.'));
  },
  own: () => level(hall?.mouth),
  loudest: () => Math.max(0, ...[...hall?.peers.values() ?? []].map((p) => (p.hushed ? 0 : level(p.ear)))),
};
/** Is waqt yeh shakhs kitna ooncha bol raha hai. */
export const loudOf = (who: string) => { const p = hall?.peers.get(who); return !p || p.hushed ? 0 : level(p.ear); };
/** Jo abhi call mein nahi use ghanti. */
export async function ringMate(who: string, name: string) {
  const h = hall;
  if (!h?.inside) return;
  try { await api('room-ring', { chat: h.chat, seat: h.seat, to: who }); } catch (e) {
    const code = codeOf(e);
    toast(code === 'busy' ? `${name} is on another call.` : code === 'room_full' ? WHY.room_full! : code === 'offline' ? 'No internet connection.' : `${name} was called many times. Try again later.`);
  }
}

export function watchRooms() {
  document.addEventListener('visibilitychange', () => { if (document.hidden) napped(); else awake(talking); });
  const moved = () => setTimeout(() => { const h = hall; if (h?.inside) for (const p of h.peers.values()) if (p.met && p.pc.connectionState !== 'connected') { p.tried = 0; p.troubled ||= Date.now(); mend(h, p); } }, 1200);
  addEventListener('online', moved);
  (navigator as { connection?: EventTarget }).connection?.addEventListener('change', moved);
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (hall) void gears(); });
  addEventListener('beforeunload', (e) => { if (hall?.inside) e.preventDefault(); });
  addEventListener('pagehide', () => {
    const h = hall;
    if (!h?.inside) return;
    for (const p of h.peers.values()) whisper(p, { bye: true });
    void fetch('/api/room-leave', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat: h.chat, seat: h.seat, relayed: h.way }) }).catch(() => {});
  });
}
/** Log out: agla account purane ki calls na dekhe. */
export function forgetRooms() { dismissed.clear(); useRooms.setState({ rooms: new Map() }); }
