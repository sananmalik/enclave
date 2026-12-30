import type { Role } from '../types';
import { ipText } from '../lib/watch';
import { count, hoursText, ROLES } from './facts';
import { api, keyOf, Problem } from './server';
import { useDesk } from './ui';

const namesOf = (users: string[]) => (users.length > 4 ? `${users.slice(0, 4).join(', ')} and ${users.length - 4} more` : users.join(', '));
const one = (users: string[]) => (users.length === 1 ? users[0]! : count(users.length, 'account'));
/** Aik aik kar ke. Beech mein kuch ghalat ho to jitne ho gaye woh bata do. */
async function each(users: string[], path: string, body: object, done: string) {
  let n = 0;
  try { for (const username of users) { await api(path, { username, ...body }); n++; } } catch (e) {
    if (e instanceof Problem && n && e.code !== 'admin_locked') e.message = `${e.message} ${n} of ${users.length} were done.`;
    throw e;
  }
  return `${done}: ${namesOf(users)}.`;
}
/** Accounts par saare kaam, poochne samet. Jawab: ho gaya (true) ya mana kar diya. */
export function useDeeds() {
  const { run, ask, me } = useDesk();
  return {
    /** reports: Reports ke safhe se. Is account ki itni khuli reports bhi sath hi band ho jati hain. */
    async suspend(users: string[], reports = 0) {
      const how = await ask({ title: `Suspend ${one(users)}?`, text: `${namesOf(users)} will be logged out everywhere and cannot log in. Nothing is deleted.${reports ? ` ${reports === 1 ? 'The report moves' : `All ${reports} open reports about this account move`} to Done.` : ''}`, yes: 'Suspend', suspend: true });
      if (!how) return false;
      await run(() => each(users, 'suspend', { on: true, days: how.days, why: how.why, ...(reports > 0 && { reports: true }) }, 'Suspended'));
      return true;
    },
    async allow(users: string[]) { await run(() => each(users, 'suspend', { on: false }, 'Allowed again')); return true; },
    async logOut(users: string[]) {
      if (!await ask({ title: `Log out ${one(users)}?`, text: `${namesOf(users)} will be logged out on every device. They can log in again with their password.`, yes: 'Log out' })) return false;
      await run(() => each(users, 'log-out-user', {}, 'Logged out everywhere'));
      return true;
    },
    async remove(username: string) {
      if (!await ask({ title: `Delete ${username}?`, text: 'This deletes the account, its messages and its files for everyone. It cannot be undone.', yes: 'Delete account', danger: true, word: username })) return false;
      await run(() => each([username], 'remove', {}, 'Deleted'));
      return true;
    },
    async setRole(username: string, role: Role | null) {
      const text = role === 'admin' ? `${username} will be able to delete accounts, change server settings and publish announcements.`
        : role ? `${username} will be able to see every account, review reports, write notes, and suspend or log out accounts.` : `${username} will no longer be able to open this page.`;
      if (!await ask({ title: role ? `Give ${username} the ${ROLES[role]} role?` : `Take away the role of ${username}?`, text, yes: role ? 'Give role' : 'Take away' })) return false;
      await run(async () => { await api('role', { username, role }); return role ? `${username} is now ${role === 'admin' ? 'an admin' : 'a moderator'}.` : `${username} no longer has a role.`; });
      return true;
    },
    async handOver(username: string) {
      const answer = await ask({ title: `Make ${username} the owner?`, text: `${username} will control this server and every role on it. You become an admin, and only ${username} can change that back.`, yes: 'Hand over', danger: true, password: true });
      if (!answer) return false;
      await run(async () => { await api('hand-over', { username, authKey: await keyOf(me, answer.password) }); return `${username} is now the owner.`; });
      return true;
    },
    /** ip khaali: dabbe mein likhte hain. */
    async block(ip = '') {
      const how = await ask({ title: ip ? `Block ${ipText(ip)}?` : 'Block an address', text: 'Nobody can log in, create an account or ask for a code from this address until the time ends. People who are already logged in there stay logged in. On mobile internet many people can share one address.', yes: 'Block', danger: true, block: ip && ipText(ip) });
      if (!how) return false;
      await run(async () => { await api('block-ip', { ip: how.ip, hours: how.hours, why: how.why }); return `${how.ip} is blocked for ${hoursText(how.hours)}.`; });
      return true;
    },
    unblock: (ip: string) => run(async () => { await api('unblock-ip', { ip: ipText(ip) }); return `${ipText(ip)} is no longer blocked.`; }),
    seen: (key: string) => run(async () => { await api('alert-seen', { key }); return 'Marked as seen for the whole team.'; }),
    take: (id: number, on: boolean) => run(async () => { await api('take-report', { id, on }); return on ? 'The others can see that you are on it.' : 'You are no longer on this report.'; }),
    bugTake: (id: number, on: boolean) => run(async () => { await api('bug-take', { id, on }); return on ? 'The person sees that it is being fixed.' : 'You are no longer on this one.'; }),
    /** reply na ho to purana jawab rehta hai. true: ho gaya. */
    async bugAnswer(id: number, state: 'fixed' | 'closed' | 'doing' | null, reply?: string) {
      let ok = false;
      await run(async () => {
        await api('bug-answer', { id, state, ...(reply !== undefined && { reply }) });
        ok = true;
        return state === 'fixed' ? 'Marked as fixed. The person is told in the app.' : state === 'closed' ? 'Closed. The person sees your reason.' : state === 'doing' ? 'It is open again.' : 'Your answer is sent.';
      });
      return ok;
    },
    /** to: kis report wala masla hai. null: phir se alag. */
    bugJoin: (id: number, to: number | null) => run(async () => { await api('bug-join', { id, to }); return to === null ? 'It is a report of its own again.' : 'Put together. One answer now goes to everyone who reported it.'; }),
    crashFixed: (id: number, on: boolean) => run(async () => { await api('crash-fixed', { id, on }); return on ? 'Marked as fixed. If it happens again, it comes back here.' : 'It is open again.'; }),
    crashDelete: (id: number) => run(async () => { await api('crash-delete', { id }); return 'The crash is deleted.'; }),
    dismiss: (id: number, why: string) => run(async () => { await api('dismiss', { id, why }); return 'The report is dismissed. You find it under Done.'; }),
    reportAgain: (id: number) => run(async () => { await api('report-again', { id }); return 'The report is open again.'; }),
  };
}
