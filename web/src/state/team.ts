// Team (owner, admin, moderator) ki khabar chat app mein: sirf kitni aur kis qisam ki. Kaam portal mein hota hai, computer par.
import { toast } from '../lib/motion';
import { api } from '../lib/net';
import { freshNews, newsText } from '../lib/news';
import type { NewsGroup, NewsKind } from '../types';
import { notifyBrowser, toldTeam } from './notify';
import { get, set } from './store';

let heard: Partial<Record<NewsKind, number>> | null = null;
let whose = '';
/** Server ki har taaza list par. shown: notification dikh gayi, server ko push ki zaroorat nahi. */
export function hearTeam(who: string, news: readonly NewsGroup[], shown: () => void) {
  if (whose !== who) { whose = who; heard = null; }
  const fresh = freshNews(news, heard);
  heard = { ...heard, ...Object.fromEntries(news.filter((g) => g.at).map((g) => [g.kind, g.at])) };
  for (const g of fresh) void notifyBrowser(`team:${g.kind}`, 'Enclave team', newsText(g)).then((ok) => { if (ok) { shown(); toldTeam(heard!); } });
  if (document.hidden) return; // phone par app peeche hai: yeh khabar push deti hai
  toldTeam(heard);
  if (fresh[0]) toast(fresh.map(newsText).join(', '));
}
export async function chooseNews(kind: NewsKind, on: boolean) {
  const { off } = await api<{ off: NewsKind[] }>('news-choice', { kind, on });
  const { server } = get();
  if (server.team) set({ server: { ...server, team: { ...server.team, off } } });
}
