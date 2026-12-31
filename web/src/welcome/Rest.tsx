// Har device, apna server, sawal, aur aakhri subah.
import { useEffect, useRef, useState } from 'react';
import { BILAL, Can, canAt, clamp, cord, Face, HINA, Icon, laugh, Logo, OMAR, SARA, still, useBlink, useGaze, useSeen, USMAN, MARYAM } from './bits';
import { motion } from 'motion/react';
import { useAndroidApp } from '../lib/androidApp';
import { Drift, Magnetic, Rise, RISE } from './motion';

const REPO = 'https://github.com/sananmalik/enclave';

// ---------- har device ----------
type System = 'android' | 'iphone' | 'computer';
const HOW: Record<System, { name: string; steps: string[] }> = {
  android: { name: 'Android', steps: ['Open your Enclave address in Chrome', 'Tap Install Enclave on the login page', 'Log in and turn notifications on'] },
  iphone: { name: 'iPhone and iPad', steps: ['Open your Enclave address in Safari', 'Tap Share, then Add to Home Screen', 'Open Enclave from there and log in'] },
  computer: { name: 'Windows, Mac and Linux', steps: ['Open your Enclave address in Chrome or Edge', 'Choose Install, or just keep it in a tab', 'Log in and turn notifications on'] },
};
const mine = (): System => (/android/i.test(navigator.userAgent) ? 'android' : /iphone|ipad/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iphone' : 'computer');

export function Get() {
  const [on, setOn] = useState<System>(mine), app = useAndroidApp(), file = on === 'android' ? app : null;
  const steps = file ? ['Download the app below and open the file', 'If Android asks, allow your browser to install apps', 'Open Enclave and log in'] : HOW[on].steps;
  return (
    <section className="get-it">
      <Drift set={[[7, '-10%', '-10%', 460, -80], [6, '78%', '30%', 380, 120]]} />
      <Rise className="glass get">
        <motion.div variants={RISE}><h2>No app store needed</h2><p className="lead">{file ? 'On Android, download the app right here. It tells you when there is a new version.' : 'Enclave installs straight from the browser. After that it opens like any other app, with its own icon and notifications.'}</p></motion.div>
        <motion.div variants={RISE}>
          <div className="tabs" role="group" aria-label="Your device">{(Object.keys(HOW) as System[]).map((id) => <button key={id} type="button" aria-pressed={on === id} onClick={() => setOn(id)}>{on === id && <motion.i layoutId="get-lit" className="tab-lit" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}<span>{HOW[id].name}</span></button>)}</div>
          <ol key={`${on}${!!file}`}>{steps.map((t) => <li key={t}>{t}</li>)}</ol>
          {file && <p className="get-file"><a className="go" href="/enclave.apk" download>Download for Android</a><span>Version {file.version}, {file.size}. For Android 8 or newer.</span></p>}
        </motion.div>
      </Rise>
    </section>
  );
}

// ---------- apna server ----------
const LINES = ['git clone https://github.com/sananmalik/enclave.git', 'cd enclave', 'npm install', 'npm start'];
export function Home() {
  const root = useRef<HTMLElement>(null), seen = useSeen(root, '-35% 0px'), [lit, setLit] = useState(false), [copied, setCopied] = useState(false);
  useEffect(() => { if (seen) setLit(true); }, [seen]);
  const copy = async () => { try { await navigator.clipboard.writeText(LINES.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* http par clipboard band: likhai khud chuni ja sakti hai */ } };
  return (
    <section className={`home ${lit ? 'lit' : ''}`} ref={root}>
      <div className="home-text">
        <h2>It lives at your place</h2>
        <p className="lead">There is no Enclave company in the middle. Your chats sit on a computer you choose, at home or rented, and one person can look after it for the whole family.</p>
        <div className="code"><pre data-lenis-prevent-horizontal="">{LINES.map((l) => <code key={l}>{l}{'\n'}</code>)}</pre><button type="button" onClick={copy} aria-label="Copy the commands"><Icon name={copied ? 'tick' : 'copy'} /><span role="status">{copied ? 'Copied' : 'Copy'}</span></button></div>
        <p className="small">You need Node.js 22.20 or later. It is free and open source under the MIT License.</p>
        <a className="plain" href={`${REPO}/blob/main/docs/server.md`}>How to run a server</a>
      </div>
      <svg className="house" viewBox="0 0 520 440" aria-hidden="true">
        <g className="smoke"><circle cx="352" cy="70" r="13" /><circle cx="352" cy="70" r="13" /><circle cx="352" cy="70" r="13" /></g>
        <ellipse className="ground" cx="250" cy="372" rx="262" ry="52" />
        <path className="chimney" d="M330 96h44v80h-44z" />
        <path className="wall" d="M124 190h272v136q0 20-20 20H144q-20 0-20-20z" />
        <path className="roof" d="M240.500 62.500q19.500-14 39 0L424 170q12 10 6 24-5 10-18 10H108q-13 0-18-10-6-14 6-24z" />
        <path className="door" d="M286 346v-78q0-16 16-16h38q16 0 16 16v78z" /><circle className="knob" cx="342" cy="302" r="5" />
        <g className="window"><path className="pane" d="M197.300 219.200q10.700-7.700 21.400 0l29.400 21.300q10.700 7.700 6.600 20.300l-11.200 34.500q-4.100 12.600-17.300 12.600h-36.400q-13.200 0-17.300-12.600l-11.200-34.500q-4.100-12.600 6.600-20.300z" /><circle className="w-eye" cx="191" cy="258" r="6" /><circle className="w-eye" cx="225" cy="258" r="6" /><path className="w-grin" d="M193 276q15 16 30 0" /></g>
        <g className="rack"><rect x="40" y="298" width="62" height="58" rx="9" /><path d="M52 317h24M52 337h24" /><circle className="led a" cx="89" cy="317" r="4" /><circle className="led b" cx="89" cy="337" r="4" /><path className="wire" d="M102 330q14 4 22-8" /></g>
      </svg>
    </section>
  );
}

// ---------- sawal ----------
const ASKED: [string, string][] = [
  ['Is it free?', 'Yes. Enclave is open source under the MIT License, with no ads and no paid plan. Whoever runs a server pays for that computer and, if they want one, a web address.'],
  ['How do I get an account?', 'Ask the person who runs your server. If it is open, you create an account on the login page. If it is invite only, they send you a link. Or start a server of your own.'],
  ['Can the person who runs the server read my messages?', 'No. Messages, calls and files are locked on your device and only open on the devices of the people they are for. The server does see who talks to whom and when, and how large files are.'],
  ['What if I forget my password?', 'A code sent to your email lets you set a new one. On a phone or browser you have used before, your old messages come back by themselves. On a completely new device the account starts with empty chats, because only your own devices hold the key.'],
  ['Are there video calls?', 'Not at the moment. Calls are voice only, one to one or with up to eight people in a group.'],
  ['How large can groups and files be?', 'Up to 64 people in a group, and up to 25 MB for each file. Large photos and videos are made smaller on your device before they are sent.'],
  ['Has the security been checked by an expert?', 'Not by an outside one yet. The code and the known limits are public, so anyone can look. Where someone’s life or freedom is at risk, use Signal.'],
];
export function Questions() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="asked" id="questions">
      <Drift set={[[5, '-8%', '18%', 440, -120], [1, '80%', '50%', 400, 160]]} />
      <h2>Good questions</h2>
      <div>{ASKED.map(([q, a], i) => (
        <div key={q} className={`glass ask ${open === i ? 'open' : ''}`}>
          <h3><button type="button" aria-expanded={open === i} aria-controls={`a${i}`} onClick={() => setOpen(open === i ? null : i)}>{q}<Icon name="down" /></button></h3>
          <motion.div className="answer" id={`a${i}`} inert={open !== i} initial={false} animate={{ height: open === i ? 'auto' : 0, opacity: open === i ? 1 : 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}><p>{a}</p></motion.div>
        </div>
      ))}</div>
    </section>
  );
}

// ---------- aakhri subah ----------
const LAST = [MARYAM, OMAR, HINA, BILAL, SARA, USMAN];
export function End() {
  const root = useRef<HTMLElement>(null), seen = useSeen(root);
  useGaze(root, seen); useBlink(root, seen);
  // Dori dost se button tak. Button par aao to hilti hai.
  const pluck = useRef<() => void>(() => {});
  useEffect(() => {
    const el = root.current!, [from, to] = [el.querySelector('[data-hold]')!, el.querySelector('.go')!], path = el.querySelector('.cord')!, can = el.querySelector('.can')!;
    let id = 0, last = 0, force = 0;
    const draw = (ms: number) => {
      const dt = Math.min(0.05, (ms - last) / 1000);
      last = ms;
      force *= Math.exp(-dt * 2.4);
      const o = el.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const end = { x: b.left - o.left + b.width / 2, y: b.bottom - o.top }, tin = { x: a.left - o.left + a.width * 0.98, y: a.top - o.top + a.height * 0.42 };
      path.setAttribute('d', cord(tin, end, 22, force * 11, ms / 1000));
      can.setAttribute('transform', canAt(tin, end, clamp(a.width / 150, 0.6, 1)));
      id = force > 0.02 ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => { if (!id) { last = performance.now(); id = requestAnimationFrame(draw); } };
    pluck.current = () => { if (!still()) force = 1; wake(); laugh(from.querySelector('.avatar')); };
    const size = new ResizeObserver(wake);
    size.observe(el);
    return () => { size.disconnect(); cancelAnimationFrame(id); };
  }, []);
  return (
    <section className="end" ref={root}>
      <div className="sun" /><div className="cloud" /><div className="cloud two" />
      <h2>Someone is holding the other end</h2>
      <p className="lead">Say good morning.</p>
      <div className="hero-do"><Magnetic><a className="go" href="/#app" onPointerEnter={() => pluck.current()}>Open Enclave</a></Magnetic><a className="glass more" href={REPO}>See the code</a></div>
      <div className="hill far" /><div className="hill nigh" />
      <svg className="ties" aria-hidden="true"><path className="cord" /></svg>
      <div className="line-up">{LAST.map((f) => <span key={f.name} data-hold={f === HINA ? '' : undefined} onPointerEnter={(e) => laugh(e.currentTarget.firstElementChild)}><Face who={f} /></span>)}</div>
      <svg className="ties cans" aria-hidden="true"><Can k={HINA.k} /></svg>
    </section>
  );
}
export const Foot = () => (
  <footer className="foot">
    <a className="brand" href="#top"><Logo />Enclave</a>
    <nav aria-label="Links"><a href={REPO}>GitHub</a><a href={`${REPO}/blob/main/docs/README.md`}>Documentation</a><a href={`${REPO}/blob/main/docs/security.md`}>Security</a><a href={`${REPO}/blob/main/LICENSE`}>License</a></nav>
    <p>A semester project by three students.</p>
  </footer>
);
