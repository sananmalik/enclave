// Games ki haalat aur chaal bhejna. Chaal poll ke vote ke raste se jati hai: har khiladi ka aik hissa, sab ke liye lock.
import { create } from 'zustand';
import * as crypt from '../lib/crypto';
import { cornersOf, GAME_NAMES, NO_PLAY, ownChain, playLudo, playOf, playTtt, stamp, type Game, type GameType, type Ludo, type Play, type Plays, type Ttt } from '../lib/games';
import { toast } from '../lib/motion';
import { api, codeOf, errorText } from '../lib/net';
import type { Item } from '../types';
import { notifyBrowser } from './notify';
import { openChat } from './open';
import { sendGame } from './outbox';
import { recipients } from './read';
import { blockedBy, personName, titleOf } from './select';
import { ask, get, myself, set } from './store';
import { eyes, rows } from './sync';

/** Meri chaal jo abhi raste mein hai: screen par foran, chahe server ki purani khabar beech mein aa jaye. */
const useAhead = create<Readonly<Record<string, Play>>>()(() => ({}));
const merged = (item: Item, ahead: Play | undefined): Plays => {
  const plays = item.plays ?? {};
  const me = get().me?.username;
  return me && ahead && ahead.rev > (playOf(plays, me)?.rev ?? -1) ? { ...plays, [me]: ahead } : plays;
};
const keyOf = (plays: Plays) => Object.keys(plays).sort().map((u) => `${u}:${plays[u]!.rev}:${plays[u]!.t}:${plays[u]!.m.length}:${plays[u]!.m.at(-1)}:${plays[u]!.h.at(-1) ?? ''}`).join('|');
const done = new Map<string, { key: string; state: Ttt | Ludo }>(); // wohi chaalein: dobara nahi khelte
export function stateOf(item: Item, ahead = useAhead.getState()[item.cid]): Ttt | Ludo {
  const game = item.content!.game!;
  const plays = merged(item, ahead);
  const key = keyOf(plays);
  const was = done.get(item.cid);
  if (was?.key === key) return was.state;
  const state = game.type === 'ttt' ? playTtt(game, plays) : playLudo(game, plays);
  if (done.size > 60) done.clear();
  done.set(item.cid, { key, state });
  return state;
}
const isLudo = (s: Ttt | Ludo): s is Ludo => 'events' in s;
export function useGame<T extends Ttt | Ludo>(item: Item): T {
  return stateOf(item, useAhead((s) => s[item.cid])) as T;
}
export const lastMoveAt = (item: Item) => Math.max(item.ts, ...Object.values(merged(item, useAhead.getState()[item.cid])).map((p) => p.t));

const waitsFor = (game: Game, s: Ttt | Ludo, who: string) => {
  const seat = game.players.indexOf(who);
  if (seat < 0 || s.broken !== null) return false;
  if (!isLudo(s)) return s.turn === seat && !(s.last && s.round.cells.every((c) => c === null)); // naya round: jaldi nahi
  return s.stage === 'join' ? s.missing.includes(seat) : s.stage === 'play' && s.turn === seat;
};
export const isMyTurn = (item: Item, s = stateOf(item)) => waitsFor(item.content!.game!, s, myself().username);

let sending: Promise<unknown> = Promise.resolve();
function put(item: Item, change: (mine: Play) => Partial<Play>) {
  const s = get();
  const chat = s.chats.get(item.chat);
  const now = chat?.items.get(item.cid);
  if (!chat || !now?.id || !now.content?.game || blockedBy(s, chat)) return;
  const me = myself().username;
  const mine = playOf(merged(now, useAhead.getState()[item.cid]), me) ?? NO_PLAY;
  const next: Play = { ...mine, ...change(mine), rev: mine.rev + 1, t: Date.now() };
  useAhead.setState({ [item.cid]: next });
  const { id } = now;
  const waiting = () => !!get().me && useAhead.getState()[item.cid] === next; // is se nayi chaal line mein ho to us mein yeh bhi hai
  sending = sending.then(async () => {
    for (let tries = 0; waiting(); tries++) {
      try {
        await api('vote', { id, ...crypt.seal({ kind: 'play', target: item.cid, ...next }, { from: me, chat: chat.id, cid: crypt.randomId() }, recipients(eyes(), chat)) });
        return;
      } catch (e) {
        // Jawab nahi aaya: ho sakta hai chaal pahunch chuki ho. Wapas lene se doosri chaal pehli ko badal deti aur game toot jati, is liye wohi dobara.
        if (codeOf(e) === 'offline') {
          if (!tries && waiting()) toast('You are offline. Your move will be sent when you are back.');
          await soon(Math.min(10_000, 1000 * 2 ** tries));
          continue;
        }
        if (waiting()) useAhead.setState((a) => { const { [item.cid]: _gone, ...rest } = a; return rest; }, true);
        toast(errorText(e));
        return;
      }
    }
  });
}
/** Itni der, ya internet wapas aane tak. */
const soon = (ms: number) => new Promise<void>((go) => {
  const end = () => { clearTimeout(timer); removeEventListener('online', end); go(); };
  const timer = setTimeout(end, ms);
  addEventListener('online', end);
});
const chainFor = (game: Game) => ownChain(crypt.secretFor(myself().secretKey, game.id));

export const placeMark = (item: Item, cell: number) => { const s = stateOf(item) as Ttt; put(item, (p) => ({ m: [...p.m, cell], h: [...p.h, stamp(s.past)] })); };
export const joinGame = (item: Item) => put(item, () => ({ anchor: chainFor(item.content!.game!)[0]! }));
export function roll(item: Item) {
  const s = stateOf(item) as Ludo;
  const x = chainFor(item.content!.game!)[s.rolls[s.turn]! + 1];
  if (!x) return toast('This game is too long to continue.');
  put(item, (p) => ({ m: [...p.m, -1], h: [...p.h, stamp(s.past)], x }));
}
export const moveToken = (item: Item, token: number) => { const s = stateOf(item) as Ludo; put(item, (p) => ({ m: [...p.m, token], h: [...p.h, stamp(s.past)] })); };
export async function leaveGame(item: Item) {
  if (await ask('Leave this game? You cannot come back to it.', 'Leave')) put(item, () => ({ quit: true }));
}
/** Shuru se pehle: jo nahi aaye un ke baghair. */
export const startWithout = (item: Item) => {
  const { players } = item.content!.game!;
  const s = stateOf(item) as Ludo;
  put(item, (p) => ({ drops: [...p.drops, ...s.missing.map((i) => ({ who: players[i]!, at: -1 }))] }));
};
export async function removePlayer(item: Item, seat: number) {
  const who = item.content!.game!.players[seat]!;
  if (!await ask(`Remove ${personName(get(), who)} from this game? They cannot come back to it.`, 'Remove')) return;
  const s = stateOf(item) as Ludo;
  if (s.stage === 'play' && s.turn === seat) put(item, (p) => ({ drops: [...p.drops, { who, at: s.used[seat]! }] }));
}

export function startGame(chat: string, type: GameType, others: string[], tokens: number) {
  const { username, secretKey } = myself();
  const id = crypt.randomId();
  return sendGame(chat, { type, id, players: [username, ...others], tokens, anchor: type === 'ludo' ? ownChain(crypt.secretFor(secretKey, id))[0]! : '' });
}
export const cornerOf = (game: Game, seat: number) => cornersOf(game.players.length)[seat]!;

const called = new Map<string, boolean>();
/** Server se khabar aayi. Ab meri baari hai aur game samne nahi: bata do. */
export function gameNews(item: Item) {
  const s = get();
  const { content } = item;
  if (!content?.game || !s.me) return;
  const chat = s.chats.get(item.chat);
  const mine = isMyTurn(item);
  const before = called.get(item.cid) ?? false;
  called.set(item.cid, mine);
  if (!mine || before || !chat || s.muted[chat.id]) return;
  const words = `Your turn in ${GAME_NAMES[content.game.type]}`;
  void notifyBrowser(chat.id, titleOf(s, chat), words);
  if (s.game?.cid === item.cid || document.hidden || s.locked) return;
  const box = s.current === chat.id ? rows.get(item.cid)?.getBoundingClientRect() : null;
  if (box && box.bottom > 120 && box.top < innerHeight - 160) return;
  toast(`${words} with ${titleOf(s, chat)}`, () => void openChat(chat.id).then(async () => {
    if (content.game!.type === 'ludo') set({ game: { chat: chat.id, cid: item.cid } });
    else (await import('./actions')).jumpTo(item.cid);
  }));
}
