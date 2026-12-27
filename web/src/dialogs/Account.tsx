// Password, email aur account mitana: teenon apne chhote dabbe mein, Settings ke upar.
import { useState } from 'react';
import * as crypt from '../lib/crypto';
import { toast } from '../lib/motion';
import { api, codeOf, failure } from '../lib/net';
import { session } from '../lib/session';
import { get, set, useApp, useMe } from '../state/store';
import { resync, signOut } from '../state/sync';
import { Button, Doing } from '../ui/basics';
import { CodeStep } from '../ui/Code';
import { Dialog } from '../ui/Dialog';
import { Row } from '../ui/fields';
import { useForm } from '../ui/form';
import { Recover } from '../ui/Recover';

export function ChangePassword() {
  const open = useApp((s) => s.password);
  return (
    <Dialog id="password-dialog" className="bottom" labelledby="password-title" open={open} onClose={() => set({ password: false })}>{open && <PasswordForm />}</Dialog>
  );
}
function PasswordForm() {
  const [forgot, setForgot] = useState(false);
  const mail = useMe().email;
  const open = session.get();
  if (forgot && open) return <div className="recover-in"><Recover open={open} onBack={() => setForgot(false)} onDone={() => { set({ password: false }); toast('Password changed. Other devices were logged out.'); }} /></div>;
  return <CurrentPassword onForgot={mail ? () => setForgot(true) : undefined} />;
}
function CurrentPassword({ onForgot }: { onForgot?: () => void }) {
  const { busy, error, onSubmit } = useForm(async ({ current = '', next = '', again = '' }) => {
    if (next.length < 10) throw failure('local', 'Use a new password of at least 10 characters.');
    if (next !== again) throw failure('local', 'The new passwords do not match.');
    if (next === current) throw failure('local', 'Choose a password different from the current one.');
    const me = get().me!;
    const { salt } = await api<{ salt: string }>('salt', { username: me.username });
    const fresh = crypt.rewrap(next, me.secretKey);
    try {
      const { loggedOut } = await api<{ loggedOut: number }>('password', { authKey: crypt.loginKeys(current, salt).authKey, salt: fresh.salt, newAuthKey: fresh.authKey, wrappedKey: fresh.wrappedKey });
      set({ password: false });
      toast(loggedOut ? `Password changed. ${loggedOut === 1 ? 'Your other device was' : `${loggedOut} other devices were`} logged out.` : 'Password changed.');
    } catch (e) {
      if (codeOf(e) === 'bad_password') throw failure('local', 'The current password is not correct.');
      throw e;
    }
  });
  return (
    <form id="password-form" noValidate onSubmit={onSubmit}>
      <h2 id="password-title">Change password</h2>
      <p className="hint">Your messages stay readable. Other devices are logged out and need the new password.</p>
      <label>Current password <input name="current" type="password" autoComplete="current-password" /></label>
      {onForgot && <Button id="password-forgot" className="link" onClick={onForgot}>I forgot it</Button>}
      <label>New password <input name="next" type="password" autoComplete="new-password" /></label>
      <label>New password again <input name="again" type="password" autoComplete="new-password" /></label>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? <Doing>Saving</Doing> : 'Change password'}</button><Button className="quiet" data-close onClick={() => set({ password: false })}>Cancel</Button></div>
    </form>
  );
}

/** Email lagana ya badalna. Password dobara, phir naye pate par aaya hua code. */
export function EmailAddress() {
  const open = useApp((s) => s.email);
  return (
    <Dialog id="email-dialog" className="bottom" labelledby="email-title" open={open} onClose={() => set({ email: false })}>{open && <EmailForm />}</Dialog>
  );
}
function EmailForm() {
  const now = useMe().email;
  const [sent, setSent] = useState<{ email: string; authKey: string; ticket: string } | null>(null);
  const [email, setEmail] = useState('');
  const send = async (to: string, authKey: string) => { const { ticket } = await api<{ ticket: string }>('email-code', { email: to, authKey }); setSent({ email: to, authKey, ticket }); };
  const { busy, error, onSubmit } = useForm(async ({ password = '' }) => {
    const to = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(to)) throw failure('bad_email');
    const { salt } = await api<{ salt: string }>('salt', { username: get().me!.username });
    await send(to, crypt.loginKeys(password, salt).authKey);
  });
  if (sent) return (
    <CodeStep title="Check your email" onBack={() => setSent(null)} onAgain={() => send(sent.email, sent.authKey)}
      onCode={async (code) => {
        await api('email-set', { ticket: sent.ticket, code });
        await resync();
        set({ email: false });
        toast(now ? 'Email changed.' : 'Email added. You can now set a new password if you forget yours.');
      }}>
      We sent a 6-digit code to <b dir="ltr">{sent.email}</b>
    </CodeStep>
  );
  return (
    <form id="email-form" noValidate onSubmit={onSubmit}>
      <h2 id="email-title">{now ? 'Change email' : 'Add your email'}</h2>
      <p className="hint">{now ? <>Now it is <b dir="ltr">{now}</b>. We tell that address about the change.</> : 'If you forget your password, we send a code to it. Your contacts do not see it. Admins see only a hint, like n•••d@gmail.com, and only the owner of this server can open the whole address.'}</p>
      <Row name="email" label={now ? 'New email' : 'Email'} type="email" inputMode="email" autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
      <Row name="password" label="Your password" type="password" autoComplete="current-password" />
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? <Doing>Sending</Doing> : 'Send code'}</button><Button className="quiet" data-close onClick={() => set({ email: false })}>Cancel</Button></div>
    </form>
  );
}

export function DeleteAccount() {
  const open = useApp((s) => s.deleting);
  return (
    <Dialog id="delete-dialog" className="bottom" labelledby="delete-title" open={open} onClose={() => set({ deleting: false })}>{open && <DeleteForm />}</Dialog>
  );
}
function DeleteForm() {
  const { busy, error, onSubmit } = useForm(async ({ password = '' }) => {
    const { salt } = await api<{ salt: string }>('salt', { username: get().me!.username });
    await api('delete-account', { authKey: crypt.loginKeys(password, salt).authKey });
    signOut(true);
  });
  return (
    <form id="delete-form" noValidate onSubmit={onSubmit}>
      <h2 id="delete-title">Delete my account</h2>
      <p className="hint">Your account, your messages and your files are removed from the server for good. A group you own passes to one of its admins, or to its oldest member. This cannot be undone.</p>
      <label>Password <input name="password" type="password" autoComplete="current-password" /></label>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? <Doing>Deleting</Doing> : 'Delete account'}</button><Button className="quiet" data-close onClick={() => set({ deleting: false })}>Cancel</Button></div>
    </form>
  );
}
