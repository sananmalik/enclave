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
// Internet kamzor ho aur app ki koi file raste mein gir jaye to safha "Loading" par hamesha ke liye na atke: khud dobara koshish.
{
  const KEY = 'baithak.boot';
  const tries = Number(sessionStorage.getItem(KEY)) || 0;
  const ready = () => 'ready' in document.documentElement.dataset; // App.tsx lagata hai
  let waiting = 0;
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
    if (waiting || (ready() && !always)) return;
    if (tries >= 6) { waiting = 1; return say('Enclave could not load. Check your internet connection.', true); }
    say(navigator.onLine ? 'The connection dropped. Trying again…' : 'You are offline. Waiting for a connection…', true);
    const go = () => {
      sessionStorage.setItem(KEY, tries + 1);
      void restart(tries === 2);
    };
    if (!navigator.onLine) { waiting = 1; addEventListener('online', go, { once: true }); return; }
    waiting = setTimeout(go, Math.min(8000, 600 * 2 ** tries));
  };
  addEventListener('error', (e) => {
    const t = e.target;
    if (t === window) return failed();
    if (t.tagName === 'SCRIPT' && !('own' in t.dataset)) failed();
    if (t.tagName === 'LINK' && t.rel === 'stylesheet') failed(true);
  }, true);
  addEventListener('unhandledrejection', () => failed());
  setTimeout(() => { if (!ready() && !waiting) say('The connection is slow. Still loading…', false); }, 7000);
  setTimeout(() => { if (!ready() && !waiting) say('The connection is slow. Still loading…', true); }, 25_000);
}
