// Portal ka apna rang. Kuch chuna na ho to gehra. CSS mein sirf do hi rang hain (style/tokens.css); "system" yahin khulta hai.
export type Look = 'system' | 'light' | 'dark';
const light = matchMedia('(prefers-color-scheme: light)');
let now: Look = 'dark';
export const savedLook = (): Look => {
  try { const look: unknown = JSON.parse(localStorage.getItem('enclave.admin.theme')!); if (look === 'light' || look === 'system') return look; } catch { /* kuch nahi chuna */ }
  return 'dark';
};
export const isLight = (look: Look) => look === 'light' || (look === 'system' && light.matches);
export function wear(look: Look) {
  now = look;
  document.documentElement.dataset.theme = isLight(look) ? 'light' : 'dark';
}
light.addEventListener('change', () => { if (now === 'system') wear(now); });
