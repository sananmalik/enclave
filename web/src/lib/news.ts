// Team ki khabar ke lafz. Yehi public/sw.js mein bhi hain: app band ho to notification woh banata hai.
import type { NewsGroup, NewsKind } from '../types';

const WORDS: Record<NewsKind, [one: string, many: string]> = {
  reports: ['New report to review', 'reports to review'], bugs: ['New bug report', 'new bug reports'], crashes: ['The app crashed for someone', 'new app crashes'],
  security: ['Security alert', 'security alerts'], server: ['The server needs a look', 'server problems'],
};
export const newsText = ({ kind, n }: Pick<NewsGroup, 'kind' | 'n'>) => (n === 1 ? WORDS[kind][0] : `${n} ${WORDS[kind][1]}`);

/** Pichhli dafa ke baad jo aaya. was null: app abhi khuli hai, purani baat par shor nahi. */
export const freshNews = (now: readonly NewsGroup[], was: Readonly<Partial<Record<NewsKind, number>>> | null) => (was ? now.filter((g) => g.at > (was[g.kind] ?? 0)) : []);
