// Admin ka portal (/admin). Chat app se alag: koi library nahi, sirf yeh file, admin.html aur admin.css.
// Yahan dikhne wali har cheez text ki tarah lagti hai (kabhi HTML ki tarah nahi): naam aur shikayat kisi ki bhi likhi ho sakti hai.
'use strict';
const $ = (id) => document.getElementById(id);
const DAY = 86_400_000;
const IDLE = 10 * 60_000; // itni der haath na lage to khud band
const PER_PAGE = 50;

const theme = localStorage.getItem('baithak.theme'); // chat app mein chuna hua
document.documentElement.dataset.look = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';

// ---------- server ----------
const SAY = {
  offline: 'Cannot reach the server. Check your connection and try again.', bad_password: 'Incorrect password.', too_many: 'Too many attempts. Try again in a few minutes.',
  no_user: 'This account no longer exists.', admin_stays: 'The admin account cannot be changed here.',
};
class Problem extends Error { constructor(code) { super(SAY[code] ?? 'Something went wrong. Please try again.'); this.code = code; } }
async function api(path, body) {
  let res, data;
  try {
    res = await fetch(`/api/${path}`, { signal: AbortSignal.timeout(20_000), ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    data = await res.json();
  } catch { throw new Problem('offline'); }
  if (!res.ok) throw new Problem(data.error);
  return data;
}

// ---------- chhoti cheezein ----------
/** el('td', { class: 'x', onclick }, 'likhai', doosra element) */
function el(tag, props = {}, ...inside) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'indeterminate' || k === 'value' || k === 'disabled') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...inside.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const button = (label, onclick, props = {}) => el('button', { type: 'button', onclick, ...props }, label);
const dateText = (ts) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const timeText = (ts) => `${dateText(ts)}, ${new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
const count = (n, one) => `${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`;
const GB = 1000 * 1_048_576; // MAX_STORAGE_MB=5000 yahan 5 GB
function sizeText(n) {
  if (!n) return '0 MB';
  if (n < 1_048_576) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return n < GB ? `${(n / 1_048_576).toFixed(1)} MB` : `${(n / GB).toFixed(1).replace('.0', '')} GB`;
}
const ACTIVE = { week: 'This week', month: 'This month', old: 'Over a month ago', hidden: 'Hidden by them' };
const ORDER = ['week', 'month', 'old', null, 'hidden'];

// ---------- haalat ----------
let me = null;     // { username }
let data = null;   // null: band hai
let loadedAt = 0;
const list = { word: '', show: 'all', sort: 'name', down: false, page: 0, picked: new Set() };

function notice(text, bad = false) {
  const box = $('notice');
  box.hidden = !text;
  box.className = bad ? 'error' : '';
  box.textContent = text;
}
let turn = 0; // kitni dafa band hua: us se pehle maangi hui cheez baad mein aaye to phenk do
async function load() {
  const now = turn;
  const got = await api('admin');
  if (now !== turn) return;
  data = got;
  loadedAt = Date.now();
  const here = new Set(data.accounts.map((a) => a.username));
  for (const u of list.picked) if (!here.has(u)) list.picked.delete(u);
  $('fresh').textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
  $('count').hidden = !data.reports.length;
  $('count').textContent = data.reports.length;
}
/** Koi bhi ghalti: band ho gaya to password, login hi nahi to bata do, warna upar likh do. */
function trouble(e) {
  if (!(e instanceof Problem)) { console.error(e); return notice('Something went wrong. Please try again.', true); }
  if (e.code === 'admin_locked') return shut('The page locked itself. Enter your password to continue.');
  if (e.code === 'signed_out' || e.code === 'not_admin') return start();
  notice(e.message, true);
}
let working = false;
/** Kaam karo, taaza haal lao, nateeja likho. Aik waqt mein aik. */
async function run(work) {
  if (working) return;
  working = true;
  document.body.style.cursor = 'progress';
  let said = '', wrong = null;
  try { said = await work() ?? ''; } catch (e) { wrong = e; }
  try { await load(); draw(); } catch (e) { wrong ??= e; }
  working = false;
  document.body.style.cursor = '';
  if (!data) return; // is dauran band ho gaya
  if (wrong) trouble(wrong); else notice(said);
}

// ---------- poochna ----------
/** word: yeh likhe baghair haan nahi ho sakti. */
function ask({ title, text, yes, danger, word }) {
  const box = $('ask');
  $('ask-title').textContent = title;
  $('ask-text').textContent = text;
  $('ask-yes').textContent = yes;
  $('ask-yes').className = `main${danger ? ' danger' : ''}`;
  $('ask-label').textContent = word ? `Type ${word} to confirm` : '';
  for (const id of ['ask-label', 'ask-word']) $(id).hidden = !word;
  const input = $('ask-word');
  input.value = '';
  const check = () => { $('ask-yes').disabled = !!word && input.value.trim() !== word; };
  check();
  return new Promise((done) => {
    const off = new AbortController();
    const end = (answer) => { off.abort(); if (box.open) box.close(); done(answer); };
    const on = (id, event, fn) => $(id).addEventListener(event, fn, { signal: off.signal });
    on('ask-word', 'input', check);
    on('ask-form', 'submit', (e) => { e.preventDefault(); if (!$('ask-yes').disabled) end(true); });
    on('ask-no', 'click', () => end(false));
    on('ask', 'close', () => end(false));
    box.showModal();
    (word ? input : $('ask-no')).focus();
  });
}

// ---------- accounts par kaam ----------
const namesOf = (users) => (users.length > 4 ? `${users.slice(0, 4).join(', ')} and ${users.length - 4} more` : users.join(', '));
/** Aik aik kar ke. Beech mein kuch ghalat ho to jitne ho gaye woh bata do. */
async function each(users, path, body, done) {
  let n = 0;
  try { for (const username of users) { await api(path, { username, ...body }); n++; } } catch (e) {
    if (e instanceof Problem && n && e.code !== 'admin_locked') e.message = `${e.message} ${n} of ${users.length} were done.`;
    throw e;
  }
  for (const u of users) list.picked.delete(u);
  return `${done}: ${namesOf(users)}.`;
}
async function suspend(users) {
  if (await ask({ title: `Suspend ${count(users.length, 'account')}?`, text: `${namesOf(users)} will be logged out everywhere and cannot log in until you allow it again. Nothing is deleted.`, yes: 'Suspend' })) await run(() => each(users, 'suspend', { on: true }, 'Suspended'));
}
const allow = (users) => run(() => each(users, 'suspend', { on: false }, 'Allowed again'));
async function logOut(users) {
  if (await ask({ title: `Log out ${count(users.length, 'account')}?`, text: `${namesOf(users)} will be logged out on every device. They can log in again with their password.`, yes: 'Log out' })) await run(() => each(users, 'log-out-user', {}, 'Logged out everywhere'));
}
async function remove(username) {
  if (await ask({ title: `Delete ${username}?`, text: 'This deletes the account, its messages and its files for everyone. It cannot be undone.', yes: 'Delete account', danger: true, word: username })) await run(() => each([username], 'remove', {}, 'Deleted'));
}

// ---------- safhe ----------
const facts = (...rows) => el('table', { class: 'facts' }, el('tbody', {}, rows.filter(Boolean).map(([name, value, more]) => el('tr', {}, el('th', { scope: 'row' }, name), el('td', { class: 'number' }, value, more)))));
const lateBackup = () => data.backup !== null && data.backup < Date.now() - 2 * DAY;
const lowDisk = () => data.free !== null && data.free < GB;
const backupText = () => (data.backup === null ? 'Off' : data.backup ? timeText(data.backup) : 'None yet');

function overview() {
  const { accounts, reports } = data;
  const suspended = accounts.filter((a) => a.suspended).length;
  const todo = [
    reports.length && el('li', {}, el('a', { href: '#reports' }, `${count(reports.length, 'report')} to review`)),
    lowDisk() && el('li', { class: 'bad' }, `Only ${sizeText(data.free)} is free on the disk.`),
    (data.files > data.most * 0.9 || data.text > data.most * 0.9) && el('li', { class: 'bad' }, 'The space for files or messages is almost full. ', el('a', { href: '#server' }, 'See Server')),
    lateBackup() && el('li', { class: 'late' }, data.backup ? `The last backup is from ${timeText(data.backup)}.` : 'No backup has been made yet.'),
  ].filter(Boolean);
  return [
    el('h1', {}, 'Overview'),
    todo.length ? el('ul', { class: 'todo' }, todo) : el('p', { class: 'soft' }, 'Nothing needs your attention.'),
    facts(
      ['Accounts', `${accounts.length.toLocaleString('en')} of ${data.maxUsers.toLocaleString('en')}`],
      ['Active this week', accounts.filter((a) => a.activity === 'week').length],
      ['New in the last 30 days', accounts.filter((a) => a.joined > Date.now() - 30 * DAY).length],
      ['Suspended', suspended],
      ['Who can join', data.join === 'open' ? 'Anyone' : 'Invite only'],
      ['Files', `${sizeText(data.files)} of ${sizeText(data.most)}`],
      ['Last backup', backupText()],
      ['Version', data.version],
    ),
  ];
}

const COLUMNS = [['name', 'Name'], ['username', 'Username'], ['joined', 'Created'], ['activity', 'Last active'], ['bytes', 'Files', 'number'], ['status', 'Status']];
const statusOf = (a) => (a.suspended ? 'Suspended' : a.isAdmin ? 'Admin' : 'Active');
const FILTERS = { all: 'All accounts', quiet: 'Not active for a month', suspended: 'Suspended' };
function found() {
  const w = list.word.trim().toLowerCase().replace(/^@/, '');
  const way = list.down ? -1 : 1;
  const key = { joined: (a) => a.joined ?? 0, bytes: (a) => a.bytes, activity: (a) => ORDER.indexOf(a.activity), status: statusOf, username: (a) => a.username, name: (a) => a.name }[list.sort];
  return data.accounts
    .filter((a) => (!w || a.username.includes(w) || a.name.toLowerCase().includes(w)) && (list.show === 'quiet' ? a.activity === 'old' : list.show === 'suspended' ? a.suspended : true))
    .sort((a, b) => { const [x, y] = [key(a), key(b)]; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * way || (a.username < b.username ? -1 : 1); });
}
const fixed = (a) => a.isAdmin || a.username === me.username;
function accounts() {
  const find = el('input', { type: 'search', id: 'find', placeholder: 'Search name or username', 'aria-label': 'Search accounts', autocomplete: 'off', value: list.word, oninput: (e) => { list.word = e.target.value; list.page = 0; fill(); } });
  const show = el('select', { id: 'show', 'aria-label': 'Which accounts', onchange: (e) => { list.show = e.target.value; list.page = 0; fill(); } }, Object.entries(FILTERS).map(([v, label]) => el('option', { value: v }, label)));
  show.value = list.show;
  const table = el('div', {});
  /** Khana likhte waqt sirf table badalti hai, warna likhne ki jagah hil jati. */
  const fill = () => {
    const all = found();
    const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
    list.page = Math.min(list.page, pages - 1);
    const from = list.page * PER_PAGE;
    const page = all.slice(from, from + PER_PAGE);
    const open = page.filter((a) => !fixed(a));
    const seen = new Set(all.map((a) => a.username)); // chhupe hue par kabhi kaam na ho
    for (const u of list.picked) if (!seen.has(u)) list.picked.delete(u);
    const picked = data.accounts.filter((a) => list.picked.has(a.username));
    const users = picked.map((a) => a.username);
    const pick = (a, on) => { if (on) list.picked.add(a.username); else list.picked.delete(a.username); };
    const again = (id) => { fill(); document.getElementById(id)?.focus(); };
    table.replaceChildren(
      el('div', { class: 'bar', role: 'group', 'aria-label': 'Selected accounts' },
        button('Log out', () => void logOut(users), { id: 'do-logout', disabled: !users.length }),
        button('Suspend', () => void suspend(picked.filter((a) => !a.suspended).map((a) => a.username)), { id: 'do-suspend', disabled: !picked.some((a) => !a.suspended) }),
        button('Allow again', () => void allow(picked.filter((a) => a.suspended).map((a) => a.username)), { id: 'do-allow', disabled: !picked.some((a) => a.suspended) }),
        button('Delete', () => void remove(users[0]), { id: 'do-delete', class: 'danger', disabled: users.length !== 1, title: users.length > 1 ? 'Accounts are deleted one at a time' : null }),
        el('span', { class: 'end', role: 'status' }, users.length ? `${users.length} selected` : count(all.length, 'account'))),
      el('table', { id: 'accounts' },
        el('thead', {}, el('tr', {},
          el('th', {}, el('input', { type: 'checkbox', id: 'pick-all', 'aria-label': 'Select every account on this page', disabled: !open.length, checked: open.length > 0 && open.every((a) => list.picked.has(a.username)), indeterminate: open.some((a) => list.picked.has(a.username)) && !open.every((a) => list.picked.has(a.username)),
            onchange: (e) => { for (const a of open) pick(a, e.target.checked); again('pick-all'); } })),
          COLUMNS.map(([id, label, kind]) => el('th', { scope: 'col', class: kind, 'aria-sort': list.sort === id ? (list.down ? 'descending' : 'ascending') : null },
            button(`${label}${list.sort === id ? (list.down ? ' ▼' : ' ▲') : ''}`, () => { list.down = list.sort === id ? !list.down : id === 'joined' || id === 'bytes'; list.sort = id; list.page = 0; again(`by-${id}`); }, { id: `by-${id}` }))))),
        el('tbody', {}, page.map((a) => {
          const on = list.picked.has(a.username);
          return el('tr', { class: `${on ? 'on' : ''}${fixed(a) ? ' fixed' : ''}`, 'data-account': a.username, onclick: (e) => { if (fixed(a) || e.target.tagName === 'INPUT' || String(getSelection())) return; pick(a, !on); fill(); } },
            el('td', {}, el('input', { type: 'checkbox', id: `pick-${a.username}`, 'aria-label': `Select ${a.username}`, checked: on, disabled: fixed(a), onchange: (e) => { pick(a, e.target.checked); again(`pick-${a.username}`); } })),
            el('td', { dir: 'auto' }, a.name),
            el('td', { class: 'keep' }, a.username),
            el('td', { class: `date${a.joined ? '' : ' soft'}` }, a.joined ? dateText(a.joined) : 'Not recorded'),
            el('td', { class: `keep${a.activity === 'week' || a.activity === 'month' ? '' : ' soft'}` }, ACTIVE[a.activity] ?? 'Not known'),
            el('td', { class: 'number' }, sizeText(a.bytes)),
            el('td', { class: `keep${a.suspended ? ' bad' : ''}` }, statusOf(a)));
        }))),
      all.length ? '' : el('p', { class: 'soft' }, el('br'), 'No accounts match.'),
      pages > 1 ? el('div', { class: 'bar' }, el('span', { class: 'end' }, `${from + 1} to ${from + page.length} of ${all.length.toLocaleString('en')}`),
        button('Previous', () => { list.page--; fill(); }, { id: 'before', disabled: !list.page }), button('Next', () => { list.page++; fill(); }, { id: 'after', disabled: list.page >= pages - 1 })) : '',
    );
  };
  fill();
  return [
    el('h1', {}, 'Accounts'), el('div', { class: 'bar' }, find, show), table,
    el('p', { class: 'soft' }, el('br'), 'Messages, contacts, groups and devices are not shown to the admin.'),
  ];
}

function reports() {
  const who = new Map(data.accounts.map((a) => [a.username, a]));
  return [
    el('h1', {}, 'Reports'),
    data.reports.length ? el('table', { id: 'reports' },
      el('thead', {}, el('tr', {}, ['Account', 'Reason', 'Reported by', 'Date', ''].map((t) => el('th', { scope: 'col' }, t)))),
      el('tbody', {}, data.reports.map((r) => {
        const a = who.get(r.username);
        return el('tr', { 'data-report': r.id },
          el('td', { class: 'keep' }, r.username, a?.suspended ? el('span', { class: 'bad' }, ' (suspended)') : null),
          el('td', { dir: 'auto' }, r.reason),
          el('td', { class: 'keep' }, r.reporter),
          el('td', { class: 'date' }, dateText(r.ts)),
          el('td', { class: 'actions' },
            button('Dismiss', () => void run(async () => { await api('dismiss', { id: r.id }); return 'The report is dismissed.'; }), { class: 'link' }),
            a && !fixed(a) && !a.suspended && button('Suspend', () => void suspend([r.username]), { class: 'link' }),
            a && !fixed(a) && button('Delete account', () => void remove(r.username), { class: 'link danger' })));
      }))) : el('p', { class: 'soft' }, 'There are no reports.'),
  ];
}

function server() {
  const used = (name, n) => [name, `${sizeText(n)} of ${sizeText(data.most)}`, el('progress', { max: data.most, value: Math.min(n, data.most), 'aria-label': `${name} used` })];
  const join = (value, label) => el('label', { class: 'choice' }, el('input', { type: 'radio', name: 'join', value, checked: data.join === value, onchange: () => void run(async () => { await api('join-mode', { join: value }); return value === 'open' ? 'Anyone can create an account now.' : 'New accounts need an invite link now.'; }) }), label);
  const cancel = async () => {
    if (await ask({ title: `Cancel ${count(data.invites, 'invite link')}?`, text: 'Every invite link that has not been used yet stops working at once.', yes: 'Cancel the links' })) await run(async () => { await api('cancel-invites', {}); return 'The unused invite links are cancelled.'; });
  };
  return [
    el('h1', {}, 'Server'),
    el('h2', {}, 'Who can create an account'),
    el('div', { role: 'radiogroup', 'aria-label': 'Who can create an account' }, join('open', 'Anyone'), join('invite', 'Only people with an invite link')),
    el('h2', {}, 'Invite links'),
    el('p', {}, data.invites ? `${count(data.invites, 'link')} not used yet. ` : 'No unused links.', data.invites ? button('Cancel all', () => void cancel(), { id: 'cancel-invites' }) : null),
    el('h2', {}, 'Space'),
    facts(used('Files', data.files), used('Messages', data.text), data.free !== null && ['Free on the disk', el('span', { class: lowDisk() ? 'bad' : null }, sizeText(data.free))]),
    el('h2', {}, 'System'),
    facts(['Last backup', el('span', { class: lateBackup() ? 'late' : null }, backupText())], ['Version', data.version]),
  ];
}

const PAGES = [{ id: 'overview', show: overview }, { id: 'accounts', show: accounts }, { id: 'reports', show: reports }, { id: 'server', show: server }];
let at = '';
function draw() {
  if (!data) return;
  const { id, show } = PAGES.find((p) => `#${p.id}` === location.hash) ?? PAGES[0]; // address mein kuch bhi likha ho, safha isi list se
  const held = document.activeElement?.id;
  $('view').replaceChildren(...show());
  for (const a of document.querySelectorAll('nav a')) if (a.hash === `#${id}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  document.title = `${id[0].toUpperCase()}${id.slice(1)} - Enclave Admin`;
  if (at !== id) { at = id; $('main').scrollTop = 0; } else if (held && document.activeElement?.id !== held) document.getElementById(held)?.focus();
}
addEventListener('hashchange', () => { notice(''); draw(); });

// ---------- taala ----------
function gate(text, open) {
  turn++;
  data = null;
  at = '';
  list.picked.clear();
  $('view').replaceChildren(); // band hone ke baad safhe mein kuch na bache
  $('count').hidden = true;
  if ($('ask').open) $('ask').close();
  notice('');
  $('portal').hidden = true;
  $('gate').hidden = false;
  $('gate-text').textContent = text;
  $('unlock').hidden = !open;
  document.title = 'Enclave Admin';
  if (open) { $('password').value = ''; $('password').focus(); }
}
function shut(text) {
  api('admin-close', {}).catch(() => {}); // server khud bhi 15 minute mein band kar deta hai
  $('wrong').textContent = '';
  gate(text, true);
}
async function start() {
  gate('Loading…', false);
  try {
    const got = await api('me?brief=1');
    if (!got.me.isAdmin) return gate('This page is only for the admin of this server.', false);
    me = got.me;
    $('user').value = me.username;
    $('who').textContent = me.username;
    gate(`Enter the password of ${me.username} to continue.`, true);
  } catch (e) {
    gate(e.code === 'signed_out' ? 'Log in to Enclave with the admin account first, then open this page again.' : e.message, false);
  }
}
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** Password server ko nahi jata: login ki tarah yahin us se key banti hai (web/src/lib/crypto.ts, derive). */
async function keyOf(password) {
  const { salt } = await api('salt', { username: me.username });
  const s = globalThis.sodium;
  await s.ready;
  const master = s.crypto_pwhash(32, password.normalize('NFKC'), unb64(salt), 3, 64 * 1024 * 1024, s.crypto_pwhash_ALG_ARGON2ID13);
  return b64(s.crypto_generichash(32, 'baithak-auth-v1', master));
}
$('unlock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const go = e.target.querySelector('button');
  const { value } = $('password');
  if (!value || go.disabled) return;
  go.disabled = true;
  go.textContent = 'Opening…';
  $('wrong').textContent = '';
  await new Promise((r) => { setTimeout(r, 30); }); // key banane se pehle button badla hua dikhe
  try {
    await api('admin-open', { authKey: await keyOf(value) });
    await load();
    $('password').value = '';
    touched = Date.now();
    $('gate').hidden = true;
    $('portal').hidden = false;
    draw();
    $('main').focus();
  } catch (err) {
    if (err.code === 'signed_out') void start();
    else { $('wrong').textContent = err instanceof Problem ? err.message : SAY.offline; $('password').select(); }
  }
  go.disabled = false;
  go.textContent = 'Open';
});
$('lock').addEventListener('click', () => shut('Locked. Enter your password to continue.'));
$('refresh').addEventListener('click', () => void run(() => 'Up to date.'));

let touched = Date.now();
for (const event of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(event, () => { if (!idle()) touched = Date.now(); }, { passive: true, capture: true });
/** Ghari se dekhte hain, timer se nahi: so kar jaage hue computer par timer peeche reh jata hai. */
function idle() {
  if (!data || Date.now() - touched < IDLE) return false;
  shut('Locked after 10 minutes without use. Enter your password to continue.');
  return true;
}
setInterval(idle, 5000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || idle() || !data || working || $('ask').open || Date.now() - loadedAt < 30_000) return;
  load().then(draw, trouble); // chat wali tab se wapas aaye: taaza haal
});
void start();
