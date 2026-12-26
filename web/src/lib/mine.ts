// "Mera device": log out ke baad bhi is device par account ki chabi rehti hai, band. Kholne ka doosra aadha (share) server ke paas hai aur sirf email ke code ke baad milta hai.
// Akela device: band dabba. Akela server: be-maani number. Dabbe par kisi ka naam nahi likha.
import * as crypt from './crypto';
import type { Session } from './session';

interface Kept { id: string; tag: string; box: string }
const PLACE = 'baithak.mine';
const MOST = 6; // aik browser par itne accounts
const all = (): Kept[] => {
  try {
    const list = JSON.parse(localStorage.getItem(PLACE) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((k): k is Kept => !!k && ['id', 'tag', 'box'].every((f) => typeof (k as Record<string, unknown>)[f] === 'string')) : [];
  } catch { return []; }
};
const write = (list: Kept[]) => { if (list.length) localStorage.setItem(PLACE, JSON.stringify(list.slice(-MOST))); else localStorage.removeItem(PLACE); };
const tagOf = (secretKey: string) => crypt.digest(`enclave-mine-v1|${secretKey}`);

export const mine = {
  ids: () => all().map((k) => k.id),
  idFor: (secretKey: string) => { const tag = tagOf(secretKey); return all().find((k) => k.tag === tag)?.id ?? null; },
  keep({ username, secretKey }: Session, id: string, share: string) {
    const tag = tagOf(secretKey);
    write([...all().filter((k) => k.tag !== tag), { id, tag, box: crypt.lockOnDevice({ username, secretKey }, share) }]);
  },
  drop: (secretKey: string) => { const tag = tagOf(secretKey); write(all().filter((k) => k.tag !== tag)); },
  /** Chabi, agar yeh dabba waqai isi account ka hai aur key ab bhi wohi hai jo server ke paas. */
  open(id: string, share: string, username: string, publicKey: string): string | null {
    const kept = all().find((k) => k.id === id);
    const inside = kept && crypt.openOnDevice(kept.box, share) as Partial<Session> | null;
    try { return inside && inside.username === username && typeof inside.secretKey === 'string' && crypt.publicKeyOf(inside.secretKey) === publicKey ? inside.secretKey : null; } catch { return null; }
  },
};
