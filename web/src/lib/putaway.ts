// Log out ke baad is device par kya reh jata hai. Rakhe hue naam, khane, yaad dihaniyan aur doston ki pehchan (keys) sirf yahin hoti hain, is liye mitate nahi:
// apni key se aik dabbe mein band, aur login par wapas. Dabbe ke naam se bhi pata nahi chalta kis ka hai.
import * as crypt from './crypto';
import { NAMES, type GroupInfo } from './local';
import type { Session } from './session';
import type { Sealed } from '../types';

type Things = Record<string, Record<string, unknown>>;
const keyOf = (name: string, user: string) => `baithak.${name}.${user}`;
const boxOf = (secretKey: string) => `baithak.kept.${crypt.digest(`baithak-kept-v1|${secretKey}`)}`;
const from = (username: string) => ({ from: username, chat: 'kept' });
const selfOf = (secretKey: string) => crypt.sharedKey(crypt.publicKeyOf(secretKey), secretKey);

function lying(user: string) {
  const out: Things = {};
  for (const name of NAMES) {
    try {
      const v = JSON.parse(localStorage.getItem(keyOf(name, user)) ?? 'null') as unknown;
      if (v && typeof v === 'object' && Object.keys(v).length) out[name] = v as Things[string];
    } catch { /* kharab likhai kisi kaam ki nahi */ }
  }
  return out;
}
function opened({ username, secretKey }: Session): Things {
  try {
    const box = JSON.parse(localStorage.getItem(boxOf(secretKey)) ?? 'null') as Sealed | null;
    return ((box && crypt.unseal(box, from(username), selfOf(secretKey)))?.things ?? {}) as Things;
  } catch { return {}; }
}
/** Dono jagah kuch ho (doosri tab, ya purana version): naya jeetta hai. Magar dost ki pehli dekhi hui key wohi rehti hai, aur group ki maloomat peeche nahi jati. */
export function together(old: Things, now: Things): Things {
  const out: Things = { ...old };
  for (const [name, mine] of Object.entries(now)) {
    const was = old[name] ?? {};
    out[name] = name === 'pins' ? { ...mine, ...was } : { ...was, ...mine };
    if (name === 'groups') for (const [id, g] of Object.entries(was as Record<string, GroupInfo>)) if (g.version > ((mine[id] as GroupInfo | undefined)?.version ?? 0)) out[name][id] = g;
  }
  return out;
}
const clear = (user: string) => { for (const name of NAMES) localStorage.removeItem(keyOf(name, user)); };
/** Jagah kam ho to pehle group ki tasveerein chhorte hain: woh server se dobara aa jati hain. */
const lighter = (t: Things): Things => ({ ...t, ...(t.groups && { groups: Object.fromEntries(Object.entries(t.groups).map(([id, g]) => [id, { ...g as GroupInfo, photo: null }])) }) });

/** Log out: sab band. */
export function putAway(who: Session) {
  const now = lying(who.username);
  if (!Object.keys(now).length) return clear(who.username);
  const things = together(opened(who), now);
  const { username, secretKey } = who;
  const lock = (t: Things) => {
    const { cid, box, keys } = crypt.seal({ things: t }, { ...from(username), cid: crypt.randomId() }, [{ username, shared: selfOf(secretKey) }]);
    localStorage.setItem(boxOf(secretKey), JSON.stringify({ cid, box, key: keys[username] }));
  };
  const text = JSON.stringify(things);
  try { lock(things); } catch {
    // Khuli aur band dono sath nahi samate: pehle khuli hatao.
    clear(username);
    for (const t of [JSON.parse(text) as Things, lighter(things)]) try { lock(t); break; } catch { /* aur halka */ }
  }
  clear(username);
}
/** Login: sab wapas apni jagah. */
export function takeBack(who: Session) {
  const place = boxOf(who.secretKey);
  if (!localStorage.getItem(place)) return;
  const things = together(opened(who), lying(who.username));
  const put = (t: Things) => { for (const name of NAMES) if (t[name]) localStorage.setItem(keyOf(name, who.username), JSON.stringify(t[name])); };
  try { put(things); } catch { localStorage.removeItem(place); try { put(lighter(things)); } catch { /* jitna sama saka */ } }
  localStorage.removeItem(place);
}
/** Account hi mita diya: is device par bhi kuch nahi. */
export function throwAway(who: Session) {
  clear(who.username);
  localStorage.removeItem(boxOf(who.secretKey));
}
