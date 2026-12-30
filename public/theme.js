// Bilkul naya mehman pehle taaruf ka safha (/welcome) dekhta hai. Jis ne yahan kabhi app kholi ho, jo kisi link (#invite, #open, #app) se aaya ho,
// ya jis ne app install ki ho, woh seedha app mein. Yeh yahan hai, server par nahi: # ke baad wala hissa server tak jata hi nahi.
if (location.pathname === '/') {
  const SEEN = 'baithak.seen';
  const known = [localStorage, sessionStorage].some((box) => Object.keys(box).some((key) => key.startsWith('baithak.')))
    || !!navigator.serviceWorker?.controller || !matchMedia('(display-mode: browser)').matches || navigator.standalone === true;
  if (known || location.hash) { if (!localStorage.getItem(SEEN)) localStorage.setItem(SEEN, '1'); }
  else { document.documentElement.hidden = true; location.replace('/welcome'); }
}
// Style se pehle chalta hai, taake dark theme walon ko safed jhalak na mile.
{
  const t = localStorage.getItem('baithak.theme');
  const root = document.documentElement;
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.toggleAttribute('data-dark', dark);
  root.toggleAttribute('data-black', dark && localStorage.getItem('baithak.black') === 'true');
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  for (const k of ['paint', 'text']) { const v = localStorage.getItem(`baithak.${k}`); if (v) root.dataset[k] = v; } // state/theme.ts
}
// Safhe se safhe ka manzar (version badalte waqt) yahan se on hota hai, index.css se nahi: phone par Chrome us file se pehle faisla kar leta hai.
try {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync('@view-transition { navigation: auto; } @media (prefers-reduced-motion: reduce) { @view-transition { navigation: none; } }');
  document.adoptedStyleSheets = [sheet];
} catch { /* purana browser: seedha badalta hai */ }
// Naya version lag raha hai: purane safhe ki tasveer tab tak upar rehti hai jab tak app chal na pare (App.tsx, data-ready). Der ho to intezar nahi.
addEventListener('pagereveal', ({ viewTransition: v }) => {
  if (!v) return;
  const { dataset } = document.documentElement;
  dataset.swap = '';
  const late = setTimeout(() => v.skipTransition(), 2500);
  const done = () => { clearTimeout(late); delete dataset.swap; };
  v.finished.then(done, done);
});
// Internet kamzor ho aur app ki koi file raste mein gir jaye to safha "Loading" par hamesha ke liye na atke: khud dobara koshish.
{
  const KEY = 'baithak.boot';
  const tries = Number(sessionStorage.getItem(KEY)) || 0;
  const ready = () => 'ready' in document.documentElement.dataset; // App.tsx lagata hai
  let waiting = 0;
  let must = false; // app chal bhi pari ho to dobara load zaroori hai
  const say = (text, button) => {
    const boot = document.getElementById('boot');
    if (!boot) return;
    const line = boot.querySelector('p');
    line.textContent = text;
    line.className = ''; // ab tak sirf parh kar sunane walon ke liye tha
    const again = boot.querySelector('button');
    again.hidden = !button;
    again.onclick = () => { sessionStorage.removeItem(KEY); void restart(true); };
  };
  // Jo files aa chuki hain woh browser ke paas rehti hain, is liye har koshish wahin se aage barhti hai.
  const restart = async (clean) => {
    if (clean) {
      try {
        for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
        for (const name of await caches.keys()) if (name.startsWith('shell-')) await caches.delete(name);
      } catch { /* is browser mein yeh cheezein nahi */ }
    }
    location.reload();
  };
  const failed = (always) => {
    must ||= !!always;
    if (waiting || (ready() && !always)) return;
    if (tries >= 6) { waiting = 1; return say('Enclave could not load. Check your internet connection.', true); }
    say(navigator.onLine ? 'The connection dropped. Trying again…' : 'You are offline. Waiting for a connection…', true);
    const go = () => {
      if (ready() && !must) { waiting = 0; return; } // is beech app chal pari: khula hua safha na hilao
      sessionStorage.setItem(KEY, tries + 1);
      void restart(tries === 2);
    };
    if (!navigator.onLine) { waiting = 1; addEventListener('online', go, { once: true }); return; }
    waiting = setTimeout(go, Math.min(8000, 600 * 2 ** tries));
  };
  // Sirf hamari apni files. Cloudflare safhe mein apni ginti wali script daal deta hai (hamari CSP use rokti hai), aur browser ke extension apni: un ka girna hamari kharabi nahi.
  const ours = (url) => !url || new URL(url, location.href).origin === location.origin;
  addEventListener('error', (e) => {
    const t = e.target;
    if (t === window) return ours(e.filename) && failed();
    if (!ours(t.src || t.href)) return;
    if (t.tagName === 'SCRIPT' && !('own' in t.dataset)) failed();
    if (t.tagName === 'LINK' && t.rel === 'stylesheet') failed(true);
  }, true);
  addEventListener('unhandledrejection', (e) => { if (!/transition/i.test(e.reason?.message) && !/-extension:\/\//.test(e.reason?.stack)) failed(); }); // badalne ka manzar na chala to app phir bhi theek hai
  setTimeout(() => { if (!ready() && !waiting) say('The connection is slow. Still loading…', false); }, 7000);
  setTimeout(() => { if (!ready() && !waiting) say('The connection is slow. Still loading…', true); }, 25_000);
}
