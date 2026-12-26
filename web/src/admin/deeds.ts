import type { Role } from '../types';
import { count, ROLES } from './facts';
import { api, keyOf, Problem } from './server';
import { useDesk } from './ui';

const namesOf = (users: string[]) => (users.length > 4 ? `${users.slice(0, 4).join(', ')} and ${users.length - 4} more` : users.join(', '));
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
      if (!await ask({ title: `Suspend ${count(users.length, 'account')}?`, text: `${namesOf(users)} will be logged out everywhere and cannot log in until you allow it again. Nothing is deleted.`, yes: 'Suspend' })) return false;
      await run(() => each(users, 'suspend', { on: true }, 'Suspended'));
      return true;
    },
    async allow(users: string[]) { await run(() => each(users, 'suspend', { on: false }, 'Allowed again')); return true; },
    async logOut(users: string[]) {
      if (!await ask({ title: `Log out ${count(users.length, 'account')}?`, text: `${namesOf(users)} will be logged out on every device. They can log in again with their password.`, yes: 'Log out' })) return false;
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
        : role ? `${username} will be able to see every account, review reports, and suspend or log out accounts.` : `${username} will no longer be able to open this page.`;
      if (!await ask({ title: role ? `Give ${username} the ${ROLES[role]} role?` : `Take away the role of ${username}?`, text, yes: role ? 'Give role' : 'Take away' })) return false;
      await run(async () => { await api('role', { username, role }); return role ? `${username} is now ${role === 'admin' ? 'an admin' : 'a moderator'}.` : `${username} no longer has a role.`; });
      return true;
    },
    async handOver(username: string) {
      const password = await ask({ title: `Make ${username} the owner?`, text: `${username} will control this server and every role on it. You become an admin, and only ${username} can change that back.`, yes: 'Hand over', danger: true, password: true });
      if (!password) return false;
      await run(async () => { await api('hand-over', { username, authKey: await keyOf(me, password) }); return `${username} is now the owner.`; });
      return true;
    },
    dismiss: (id: number) => run(async () => { await api('dismiss', { id }); return 'The report is dismissed.'; }),
  };
}
