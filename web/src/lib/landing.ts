// App khul gayi: beech wala logo ur kar apni jagah ja baithta hai. Kisi ko intezar nahi karata: app us ke neeche pehle se chal rahi hoti hai.
import { calm } from './motion';

const DRAWN = 600; // itni der mein logo ban chuka hota hai. Is se pehle app aa jaye to seedha gayab

export function land(boot: HTMLElement, plain: boolean) {
  if (boot.hidden || boot.classList.contains('off')) return;
  const root = document.documentElement;
  const logo = boot.querySelector('.logo');
  const place = document.querySelector('#root .logo');
  place?.closest('.auth-card')?.getAnimations().forEach((a) => a.finish()); // hilti hui jagah ka naap ghalat aata
  const to = place?.getBoundingClientRect();
  const drawn = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? Infinity;
  if (plain || 'swap' in root.dataset || !logo || !to?.width || calm() || document.hidden || performance.now() - drawn < DRAWN) { boot.hidden = true; return; }
  const from = logo.getBoundingClientRect();
  const x = to.x + to.width / 2 - from.x - from.width / 2;
  const y = to.y + to.height / 2 - from.y - from.height / 2;
  boot.classList.add('off');
  root.dataset.landing = ''; // do logo aik sath nazar na aayein
  const done = () => { boot.hidden = true; boot.classList.remove('off'); delete root.dataset.landing; };
  logo.animate([{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${to.width / from.width})` }], { duration: 460, easing: 'cubic-bezier(.3, .9, .25, 1)', fill: 'forwards' }).finished.then(done, done);
}
