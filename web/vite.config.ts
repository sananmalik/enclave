import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Helpers, Rule } from 'postcss';
import { build } from 'vite';
import { defineConfig } from 'vitest/config';

const out = fileURLToPath(new URL('../public', import.meta.url));

/**
 * libsodium ki file mein do nuskhe hote hain: WebAssembly, aur 900 KB ka purana JavaScript jo sirf un browsers ke liye hai jin mein WebAssembly band ho.
 * sodium.js mein pehla nuskha harf-ba-harf wohi hai; doosre ki jagah yeh chhota tukra poori file tabhi mangwata hai jab zaroorat ho.
 * Zaroorat do halaton mein parti hai: WebAssembly chale hi na, ya chale magar ghalat jawab de (sodium shuru mein khud jaanchti hai).
 * Is liye poori file ko bhi saaf kehte hain ke JavaScript wala nuskha lagaye, warna woh dobara wohi kharab WebAssembly laga deti hai (pehli halat mein woh khud laga chuki hoti hai).
 */
const wholeLibrary = `function(){return new Promise(function(ok,no){var t=document.createElement("script");t.dataset.own="";t.src="/vendor/libsodium.js";t.onerror=no;
t.onload=function(){var whole=window.libsodium;whole.ready.then(function(){if(whole.useBackupModule)return whole.useBackupModule()}).then(function(){for(var k of Object.keys(C))if(k!=="ready")delete C[k];for(k of Object.keys(whole))if(k!=="ready")C[k]=whole[k];ok()},no)};document.head.append(t)})}`;
function smallSodium() {
  const require = createRequire(import.meta.url);
  const read = (name: string) => readFileSync(require.resolve(name), 'utf8');
  const whole = read('libsodium-sumo');
  const old = String((require('libsodium-sumo') as { useBackupModule: () => void }).useBackupModule);
  if (whole.split(old).length !== 2 || !whole.includes('var C=I;')) throw new Error('libsodium badal gayi hai: smallSodium dobara dekhein');
  return `${whole.replace(old, () => wholeLibrary)}\n${read('libsodium-wrappers-sumo')}`;
}

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * Touch par :hover chipak jata hai: dabane ke baad button uthaya hua ya rangeen reh jata hai. Har :hover sirf mouse walon ke liye,
 * aur touch par wohi asar sirf tab tak jab tak ungli lagi ho (:active). style.css mein kuch alag likhne ki zaroorat nahi.
 */
const honestHover = {
  postcssPlugin: 'honest-hover',
  Rule(rule: Rule, { AtRule }: Helpers) {
    if (!rule.selector.includes(':hover') || rule.parent?.type === 'atrule' && /hover:/.test(rule.parent.params ?? '')) return;
    const [hot, rest] = [true, false].map((want) => rule.selectors.filter((s) => s.includes(':hover') === want)) as [string[], string[]];
    const wrap = (when: string, selectors: string[]) => { const at = new AtRule({ name: 'media', params: `(hover: ${when})` }); at.append(rule.clone({ selectors })); return at; };
    const parts = [wrap('hover', hot), wrap('none', hot.map((s) => s.replaceAll(':hover', ':active')))];
    if (rest.length) parts.unshift(rule.clone({ selectors: rest }) as never);
    rule.replaceWith(...parts);
  },
};

/** jsPDF HTML ko PDF banane ke liye teen bari libraries mangwati hai. Hum HTML nahi dete, is liye khali. */
const noHtmlInPdf = {
  name: 'no-html-in-pdf',
  enforce: 'pre' as const,
  resolveId: (id: string) => (['html2canvas', 'dompurify', 'canvg'].includes(id) ? '\0nothing' : undefined),
  load: (id: string) => (id === '\0nothing' ? 'export default null;' : undefined),
};

const target = ['chrome111', 'safari16.4', 'firefox114'];
/** Admin ka portal (admin.html, src/admin) alag banta hai: us ka React aur code apni file mein rehta hai, chat app ka aik harf bhi nahi badalta. */
const buildPortal = () => build({
  configFile: false,
  root: fileURLToPath(new URL('.', import.meta.url)),
  logLevel: 'warn',
  plugins: [react(), noHtmlInPdf],
  build: {
    outDir: out, emptyOutDir: false, copyPublicDir: false, target, modulePreload: { polyfill: false }, assetsInlineLimit: 0,
    rollupOptions: { input: { admin: fileURLToPath(new URL('admin.html', import.meta.url)) }, output: { entryFileNames: 'admin.js', chunkFileNames: 'admin-[name].js', assetFileNames: 'admin[extname]',
      // admin.js ka pata ?v= ke sath hota hai. Koi tukra usi se kuch mangwaye to browser use naya samajh kar poora portal dobara chala deta hai.
      // Is liye admin.js mein sirf shuruat, aur mushtarka code apni file mein.
      codeSplitting: { groups: [{ name: 'portal', test: (id: string) => !/[\\/]admin[\\/](main\.tsx|pdf\.ts|xlsx\.ts)|[\\/](jspdf|jspdf-autotable|write-excel-file|fflate|fast-png|iobuffer|pako)[\\/]|nothing|admin\.html/.test(id) }] } } },
  },
});

/** Taaruf ka safha (welcome.html, src/welcome): login se pehle ka, is liye app ke code se bilkul alag aur halka. */
const buildWelcome = () => build({
  configFile: false,
  root: fileURLToPath(new URL('.', import.meta.url)),
  logLevel: 'warn',
  css: { postcss: { plugins: [honestHover] } },
  plugins: [react(), tailwind()],
  build: {
    outDir: out, emptyOutDir: false, copyPublicDir: false, target, modulePreload: { polyfill: false }, assetsInlineLimit: 0,
    rollupOptions: { input: { welcome: fileURLToPath(new URL('welcome.html', import.meta.url)) }, output: { entryFileNames: 'welcome.js', chunkFileNames: (c) => `welcome-${c.name.replace(/\W.*/, '')}.js`,
      // Portal wali hi wajah: welcome.js se koi tukra kuch na mangwaye. Lottie ka player aur us ki files alag, zaroorat par.
      codeSplitting: { groups: [{ name: 'page', test: (id: string) => !/welcome[\\/]main\.tsx|welcome\.html|[\\/]lottie(-web)?[\\/]/.test(id) }] },
      assetFileNames: (f) => (f.names[0]?.endsWith('.webp') ? 'welcome-[name][extname]' : 'welcome[extname]') } },
  },
});

export default defineConfig({
  css: { postcss: { plugins: [honestHover] } },
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [react(), {
    name: 'sodium',
    config() { writeFileSync(fileURLToPath(new URL('public/sodium.js', import.meta.url)), smallSodium()); },
  }, {
    // mediabunny ka Node wala tukra browser mein khali hota hai. Khali file saaf ESM ho, warna app.js se pehle ek aur chhoti file mangwani parti hai.
    name: 'video-node',
    enforce: 'pre' as const,
    resolveId: (id: string, from?: string) => (/\/node\.js$/.test(id) && from?.includes('mediabunny') ? '\0video-node' : undefined),
    load: (id: string) => (id === '\0video-node' ? 'export {};' : undefined),
  }, {
    // Purani files hatao, magar APK ko na chhero: woh alag banti hai.
    name: 'clean',
    apply: 'build',
    buildStart() {
      if (existsSync(out)) for (const f of readdirSync(out)) if (!f.endsWith('.apk')) rmSync(`${out}/${f}`, { recursive: true });
    },
    async closeBundle() { await Promise.all([buildPortal(), buildWelcome()]); },
  }],
  build: {
    outDir: out,
    emptyOutDir: false,
    target,
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0, // CSP data: ki ijazat nahi deta
    // Naam saada aur aik hi folder mein: server aur Android app dono inhein seedha dete hain (ETag se taaza rehti hain).
    rollupOptions: { output: { entryFileNames: 'app.js', chunkFileNames: '[name].js', assetFileNames: '[name][extname]' } },
  },
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: '[name].js' } } },
  server: {
    // changeOrigin band: server sirf apne hi pate se aayi request maanta hai.
    proxy: Object.fromEntries(['/api', '/vendor', '/ws'].map((path) => [path, { target: 'http://localhost:3000', changeOrigin: false, ws: path === '/ws' }])),
  },
  test: { setupFiles: ['./test/setup.ts'], include: ['test/*.test.ts'] },
});
