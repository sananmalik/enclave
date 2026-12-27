// Email: code, aur password ya email badalne ki khabar. Resend se jati hai (resend.com).
// Email mein koi link nahi, kisi ka naam nahi: warna koi apna naam ishtihaar rakh kar ajnabiyon ko hamare pate se bhijwa deta.
import { readFileSync } from 'node:fs';

const API = 'https://api.resend.com/emails';
const LOGO = readFileSync(new URL('./public/icon-192.png', import.meta.url)).toString('base64');
const RETRY = [1000, 4000];

/** Saada pata. Bracket, comma aur quotes nahi: woh aik khane mein do pate likhne ke kaam aate hain. */
export const isEmail = (v) => typeof v === 'string' && v.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(v);
export const tidyEmail = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
/** s•••a@gmail.com: malik pehchan le, doosra poora pata na jaane. */
export const maskEmail = (v) => { const [a, b] = v.split('@'); return `${a[0]}•••${a.length > 2 ? a.at(-1) : ''}@${b}`; };
const safe = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const CODE = {
  signup: ['Your Enclave code', 'Confirm your email', 'Enter this code to finish creating your account.', 'If you did not ask for this, ignore this email. No account is created without the code.'],
  reset: ['Your Enclave code', 'Set a new password', 'Enter this code to choose a new password for @{who}.', 'If you did not ask for this, ignore this email. Your password has not changed. Never give this code to anyone.'],
  email: ['Your Enclave code', 'Confirm your email', 'Enter this code to use this address for @{who}.', 'If you did not ask for this, ignore this email.'],
};
const NOTE = {
  password: ['Your Enclave password was changed', 'Your password was changed', 'The password of @{who} was just changed, and other devices were logged out.', 'If this was you, there is nothing to do. If it was not, open Enclave, choose "Forgot your password?" and set a new one now.'],
  moved: ['Your Enclave email was changed', 'Your email was changed', 'Codes for @{who} now go to {to}, and no longer to this address.', 'If this was you, there is nothing to do. If it was not, change your password now and tell the people who run your Enclave server.'],
  have: ['You already have an Enclave account', 'You already have an account', 'Someone tried to create an account with this address. It already belongs to @{who}, so just log in with that username.', 'Forgot the password? Choose "Forgot your password?" on the login page. If this was not you, ignore this email.'],
};

/** Bilkul saada HTML: table aur andar likhe rang, kyunke email ki apps is se zyada nahi samajhtin. */
export function letter(kind, { who = '', to = '', code = '', site = '' } = {}) {
  const [subject, title, first, last] = (CODE[kind] ?? NOTE[kind]).map((t) => t.replace('{who}', who).replace('{to}', to));
  const digits = code && `${code.slice(0, 3)} ${code.slice(3)}`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${safe(subject)}</title>
<style>
:root { color-scheme: light dark; }
@media (max-width: 480px) { .card { padding: 28px 22px !important; } .code { font-size: 36px !important; } }
@media (prefers-color-scheme: dark) { .page { background: #10131c !important; } .card { background: #1b2030 !important; } .ink { color: #f3f4f8 !important; } .soft { color: #a9b0c3 !important; } .code { background: #2a3350 !important; color: #ffffff !important; } }
</style></head>
<body class="page" style="margin:0;padding:0;background:#eef1f8;">
<div style="display:none;max-height:0;overflow:hidden;">${safe(code ? 'It works for 10 minutes.' : first)}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f8;"><tr><td align="center" style="padding:32px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:460px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<tr><td align="center" style="padding:0 0 18px;"><img src="cid:logo" width="56" height="56" alt="" style="display:block;border-radius:14px;"><div class="ink" style="padding-top:10px;font-size:20px;font-weight:700;color:#171b2a;">Enclave</div></td></tr>
<tr><td class="card" style="padding:34px 36px;border-radius:22px;background:#ffffff;">
<h1 class="ink" style="margin:0 0 10px;font-size:23px;line-height:1.3;font-weight:700;color:#171b2a;">${safe(title)}</h1>
<p class="ink" style="margin:0;font-size:16px;line-height:1.55;color:#171b2a;">${safe(first)}</p>${code && `
<div class="code" style="margin:24px 0 12px;padding:20px 8px;border-radius:16px;background:#e8edfc;text-align:center;font-family:Consolas,Menlo,'Courier New',monospace;font-size:42px;line-height:1.1;font-weight:700;letter-spacing:4px;white-space:nowrap;color:#2445b0;">${digits}</div>
<p class="soft" style="margin:0;text-align:center;font-size:15px;color:#5d6478;">Works for 10 minutes, one time.</p>`}
<p class="soft" style="margin:24px 0 0;font-size:14px;line-height:1.55;color:#5d6478;">${safe(last)}</p>
</td></tr>
<tr><td class="soft" align="center" style="padding:18px 10px 0;font-size:13px;line-height:1.5;color:#5d6478;">Sent automatically${site && ` by ${safe(site)}`}. Replies are not read.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [title, first, ...(code ? [digits, 'Works for 10 minutes, one time.'] : []), last, `Enclave${site && ` (${site})`}`].join('\n\n');
  return { subject: code ? `${digits} is your Enclave code` : subject, html, text };
}

/** key aur from dono hon to chalu. Na hon to app email ka zikr hi nahi karti. */
export function createMailer({ key = '', from = '', daily = 100, monthly = 3000, ask = fetch, wait = RETRY } = {}, log = () => {}) {
  const site = /@([^\s<>]+)>?\s*$/.exec(from)?.[1] ?? '';
  let failed = null; // aakhri email nahi gayi: { at, why }. Pate kabhi nahi likhte
  return {
    on: !!key && !!site, daily, monthly, failed: () => failed,
    /** true: Resend ne le li. Na li to tell ko wajah. Masroof ho ya jawab na de to do dafa aur; pehchan (Idempotency-Key) wohi, is liye do nahi jatin. */
    async send(kind, to, facts, id, tell = () => {}) {
      const body = JSON.stringify({ from, to: [to], ...letter(kind, { ...facts, site }), attachments: [{ filename: 'logo.png', content: LOGO, content_type: 'image/png', content_id: 'logo' }] });
      for (let turn = 0; ; turn++) {
        let why;
        let again = true;
        try {
          const res = await ask(API, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), body, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': id } });
          if (res.ok) { failed = null; return true; }
          const { name } = await res.json().catch(() => ({}));
          why = `${res.status}${/^[a-z_]{1,60}$/.test(name) ? ` ${name}` : ''}`;
          again = res.status >= 500 || name === 'rate_limit_exceeded';
        } catch { why = 'no answer'; }
        if (again && turn < wait.length) { await new Promise((go) => { setTimeout(go, wait[turn]).unref(); }); continue; }
        // Aik ghalat pata poore nizaam ki kharabi nahi: admin ko sirf woh dikhta hai jo sab par asar kare.
        if (!why.startsWith('422')) failed = { at: Date.now(), why };
        log(`EMAIL NOT SENT: Resend said ${why}.`);
        tell(why);
        return false;
      }
    },
  };
}
