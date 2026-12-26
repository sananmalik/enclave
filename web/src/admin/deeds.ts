import type { Role } from '../types';
import { count, ROLES } from './facts';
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
    async suspend(users: string[]) {
      const how = await ask({ title: `Suspend ${one(users)}?`, text: `${namesOf(users)} will be logged out everywhere and cannot log in. Nothing is deleted.`, yes: 'Suspend', suspend: true });
      if (!how) return false;
      await run(() => each(users, 'suspend', { on: true, days: how.days, why: how.why }, 'Suspended'));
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
    take: (id: number, on: boolean) => run(async () => { await api('take-report', { id, on }); return on ? 'The others can see that you are on it.' : 'You are no longer on this report.'; }),
    dismiss: (id: number) => run(async () => { await api('dismiss', { id }); return 'The report is dismissed.'; }),
  };
}
