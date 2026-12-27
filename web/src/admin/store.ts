// Portal ki yaad-dasht: jo safha aik dafa aa chuka woh foran dikhta hai, aur server se sirf badli hui cheez aati hai.
// Sab kuch memory mein, disk par kabhi nahi: portal band hote hi forget() sab mita deta hai.
import { useEffect, useState } from 'react';
import { api, Problem } from './server';
import { useDesk } from './ui';

const MOST = 80; // itne safhe
type Answer = { tags: string; names?: Record<string, string | null> };
const pages = new Map<string, Answer>();
const coming = new Map<string, Promise<unknown>>();
const names = new Map<string, string | null>();
let life = 0; // forget() ke baad pahuncha hua jawab wapas na rakha jaye
export const forget = () => { life++; pages.clear(); coming.clear(); names.clear(); };

/** Fehriston mein naam pehle se hai: server use names mein dobara nahi bhejta. */
function learn(got: object) {
  for (const list of Object.values(got)) if (Array.isArray(list)) for (const r of list as Partial<{ username: string; name: string }>[]) if (r?.username && typeof r.name === 'string') names.set(r.username, r.name);
  for (const [u, name] of Object.entries((got as Answer).names ?? {})) names.set(u, name);
}
/** Naam maloom na ho to username. */
export const nameOf = (username: string) => names.get(username) ?? username;
/** Mit chuka account. */
export const isGone = (username: string) => names.get(username) === null;

/** Jo tukre (tags) pehle se hain server unhein dobara nahi bhejta. Kuch na badla ho to wohi purani cheez wapas: React bhi kuch dobara nahi banata. */
export function load<T>(path: string): Promise<T> {
  const waiting = coming.get(path);
  if (waiting) return waiting as Promise<T>;
  const mine = life;
  const old = pages.get(path);
  const work = api<Answer>(old ? `${path}${path.includes('?') ? '&' : '?'}have=${old.tags}` : path).then((got) => {
    const now = old && Object.keys(got).length === 1 ? old : { ...old, ...got };
    if (mine === life) {
      learn(got);
      pages.delete(path); // sab se naya aakhir mein
      pages.set(path, now);
      if (pages.size > MOST) pages.delete(pages.keys().next().value!);
    }
    return now;
  }).finally(() => { if (coming.get(path) === work) coming.delete(path); });
  coming.set(path, work);
  return work as unknown as Promise<T>;
}
/** Aik dafa ka kaam (file banana): bara safha yaad nahi rakhte, sirf naam. */
export async function once<T>(path: string): Promise<T> {
  const got = await api<Answer>(path);
  learn(got);
  return got as unknown as T;
}
/** Kursor kisi cheez par aaya: shayad kholega, pehle se mangwa lo. */
export const prefetch = (path: string) => { if (!pages.has(path)) load(path).catch(() => {}); };

export type Query = Record<string, string | number | null>;
export const urlOf = (path: string, query: Query) => {
  const q = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v ? [[k, String(v)]] : [])));
  return q.size ? `${path}?${q}` : path;
};
/** Aik safha: yaad ho to foran, aur har taazgi (tick) par naya. Naya aane tak pichhla rehta hai (old). */
export function useData<T>(path: string) {
  const { tick, trouble } = useDesk();
  const [shown, setShown] = useState<{ path: string; got: T } | null>(null);
  const [lost, setLost] = useState(false); // jis ka poocha tha woh account hai hi nahi
  useEffect(() => {
    let on = true;
    load<T>(path).then((got) => { if (on) { setLost(false); setShown({ path, got }); } }, (e: unknown) => { if (on) { if (e instanceof Problem && e.code === 'no_user') setLost(true); else trouble(e); } });
    return () => { on = false; };
  }, [path, tick, trouble]);
  const kept = pages.get(path) as T | undefined;
  return { got: kept ?? shown?.got ?? null, old: !kept && !!shown && shown.path !== path, lost };
}
/** Is browser mein rakhi hui pasand (khane, patti, rang). Kisi account ka data yahan nahi jata. */
export function useKept<T>(key: string, first: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => { try { return (JSON.parse(localStorage.getItem(`enclave.admin.${key}`)!) as T) ?? first; } catch { return first; } });
  return [value, (v) => { setValue(v); try { localStorage.setItem(`enclave.admin.${key}`, JSON.stringify(v)); } catch { /* jagah nahi: is dafa ke liye kaafi */ } }];
}
