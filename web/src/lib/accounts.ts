// Admin ke safhe ki list: kaun se accounts, kis tarteeb se.
export type Activity = 'week' | 'month' | 'old' | 'hidden' | null;
export interface Account { username: string; name: string; isAdmin: boolean; joined: number | null; activity: Activity; bytes: number; suspended: boolean }

export const FILTERS = [['all', 'All'], ['quiet', 'Inactive'], ['suspended', 'Suspended'], ['files', 'Most files']] as const;
export type Filter = (typeof FILTERS)[number][0];
/** Kaun se accounts, kis tarteeb se. */
export function pickAccounts(all: Account[], filter: Filter, word: string) {
  const w = word.trim().toLowerCase().replace(/^@/, '');
  const list = all.filter((a) => (!w || a.username.includes(w) || a.name.toLowerCase().includes(w))
    && (filter === 'quiet' ? a.activity === 'old' : filter === 'suspended' ? a.suspended : filter === 'files' ? a.bytes > 0 : true));
  return list.sort((a, b) => (filter === 'files' ? b.bytes - a.bytes : Number(b.isAdmin) - Number(a.isAdmin)) || a.name.localeCompare(b.name) || (a.username < b.username ? -1 : 1));
}
