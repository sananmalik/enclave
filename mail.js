// Email: code, aur password ya email badalne ki khabar. Resend se jati hai (resend.com).
// Email mein koi link nahi, kisi ka naam nahi: warna koi apna naam ishtihaar rakh kar ajnabiyon ko hamare pate se bhijwa deta.
import { readFileSync } from 'node:fs';

const API = 'https://api.resend.com/emails';
// Khat ke upar ki tasveer: naam aur kirdaar. Email ke andar hi jati hai, is liye kholne par kahin se kuch mangwana nahi parta.
const TOP = { signup: 'people', have: 'people', reset: 'key', password: 'lock', email: 'letter', moved: 'letter' };
const SKY = { people: '#c3e0fb', key: '#f9bdb1', lock: '#f9bdb1', letter: '#334480' }; // tasveer band ho to yeh rang
const ART = Object.fromEntries(Object.keys(SKY).map((name) => [name, readFileSync(new URL(`./mail/${name}.png`, import.meta.url)).toString('base64')]));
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
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const top = TOP[kind];
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${safe(subject)}</title>
<style>
:root { color-scheme: light dark; }
@media (max-width: 480px) { .in { padding: 25px 22px 26px !important; } .code { font-size: 38px !important; } }
@media (prefers-color-scheme: dark) { .page { background: #0e1429 !important; } .card { background: #1c2444 !important; } .ink { color: #eff2fb !important; } .soft { color: #a5afd0 !important; } .box { background: #3b3016 !important; } .code { color: #ffd05c !important; } .note { background: #232c4e !important; } }
</style></head>
<body class="page" style="margin:0;padding:0;background:#eef3fa;">
<div style="display:none;max-height:0;overflow:hidden;">${safe(code ? 'It works for 10 minutes.' : first)}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3fa;"><tr><td align="center" style="padding:28px 14px;">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:26px;overflow:hidden;${font}">
<tr><td style="padding:0;border-radius:26px 26px 0 0;background:${SKY[top]};font-size:26px;font-weight:800;color:${top === 'letter' ? '#ffffff' : '#1e2547'};"><img src="cid:top" width="480" alt="Enclave" style="display:block;width:100%;height:auto;border:0;border-radius:26px 26px 0 0;"></td></tr>
<tr><td class="in" style="padding:30px 36px 32px;">
<h1 class="ink" style="margin:0 0 8px;font-size:25px;line-height:1.25;font-weight:800;color:#1e2547;">${safe(title)}</h1>
<p class="ink" style="margin:0;font-size:16px;line-height:1.55;color:#1e2547;">${safe(first)}</p>${code && `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;"><tr><td class="box" align="center" style="padding:19px 8px 16px;border-radius:20px;background:#ffefc2;">
<div class="code" style="font-family:Consolas,Menlo,'Courier New',monospace;font-size:44px;line-height:1.1;font-weight:700;letter-spacing:4px;white-space:nowrap;color:#1e2547;">${digits}</div>
<div class="soft" style="padding-top:7px;font-size:14px;color:#555f82;">Works for 10 minutes, one time.</div></td></tr></table>`}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0;"><tr><td class="note soft" style="padding:13px 16px;border-radius:16px;background:#eef3fa;font-size:14px;line-height:1.5;color:#555f82;">${safe(last)}</td></tr></table>
</td></tr></table>
<div class="soft" style="padding:16px 10px 0;font-size:13px;line-height:1.5;color:#555f82;${font}">Sent automatically${site && ` by ${safe(site)}`}. Replies are not read.</div>
</td></tr></table></body></html>`;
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
      const body = JSON.stringify({ from, to: [to], ...letter(kind, { ...facts, site }), attachments: [{ filename: 'enclave.png', content: ART[TOP[kind]], content_type: 'image/png', content_id: 'top' }] });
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
