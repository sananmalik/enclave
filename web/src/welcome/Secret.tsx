// "Server kya dekhta hai": jo likho woh yahin, isi safhe par, aik dafa wali chaabi se sach mein taala lagta hai. Kahin bheja nahi jata.
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Lottie } from './Lottie';
import { Rise, RISE } from './motion';
import { Can, canAt, cord, Face, HINA, laugh, still, useBlink, useGaze, useSeen, YOU } from './bits';

const FIRST = 'The surprise party is at six. Do not tell Bilal!';
const SHOWN = 72;
function seal(text: string) {
  const plain = new TextEncoder().encode(text), key = crypto.getRandomValues(new Uint8Array(plain.length));
  const locked = plain.map((b, i) => b ^ key[i]!);
  return { locked, opened: new TextDecoder().decode(locked.map((b, i) => b ^ key[i]!)) };
}
const pairs = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));

/** Dono doriyan: likho to lehar mujh se server, aur server se dost tak jati hai. */
function useCords(on: boolean) {
  const box = useRef<HTMLDivElement>(null), wave = useRef<() => void>(() => {});
  useEffect(() => {
    if (!on) return;
    const el = box.current!, paths = [...el.querySelectorAll<SVGPathElement>('.cord')], cans = [...el.querySelectorAll<SVGGElement>('.can')];
    const [me, server, them] = ['me', 'server', 'them'].map((n) => el.querySelector<HTMLElement>(`[data-end=${n}]`)!) as [HTMLElement, HTMLElement, HTMLElement];
    let id = 0, last = 0, until = 0, level = 0;
    const draw = (ms: number) => {
      const dt = Math.min(0.05, (ms - last) / 1000);
      last = ms;
      level += ((ms < until ? 1 : 0) - level) * (1 - Math.exp(-dt * 9));
      const o = el.getBoundingClientRect();
      const at = (n: HTMLElement) => { const r = n.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
      const a = at(me), s = at(server), b = at(them);
      const beside = b.x > s.x + s.w * 0.8;
      const can1 = beside ? { x: a.x + a.w + 24, y: a.y + a.h * 0.6 } : { x: a.x + a.w + 24, y: a.y + a.h * 0.62 };
      const in1 = beside ? { x: s.x, y: s.y + s.h * 0.44 } : { x: s.x + s.w * 0.74, y: s.y };
      const out = beside ? { x: s.x + s.w, y: s.y + s.h * 0.44 } : { x: s.x + s.w * 0.74, y: s.y + s.h };
      const can2 = beside ? { x: b.x - 24, y: b.y + b.h * 0.6 } : { x: b.x + b.w + 24, y: b.y + b.h * 0.5 };
      const sag = beside ? 14 : 12;
      paths[0]!.setAttribute('d', cord(can1, in1, sag, level * 8, ms / 1000));
      paths[1]!.setAttribute('d', cord(out, can2, sag, level * 8, ms / 1000));
      cans[0]!.setAttribute('transform', canAt(can1, { x: in1.x, y: in1.y + sag * 2 }, 0.95));
      cans[1]!.setAttribute('transform', canAt(can2, { x: out.x, y: out.y + sag * 2 }, 0.95));
      id = level > 0.01 || ms < until ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => { if (!id) { last = performance.now(); id = requestAnimationFrame(draw); } };
    wave.current = () => { if (!still()) until = performance.now() + 420; wake(); };
    const size = new ResizeObserver(wake);
    size.observe(el); size.observe(server);
    return () => { size.disconnect(); cancelAnimationFrame(id); };
  }, [on]);
  return [box, wave] as const;
}

export function Secret() {
  const root = useRef<HTMLElement>(null), seen = useSeen(root, '-20% 0px');
  const [text, setText] = useState(''), touched = useRef(false), them = useRef<HTMLDivElement>(null);
  const [box, wave] = useCords(true);
  useGaze(root, seen); useBlink(root, seen);
  // Pehli dafa khud likh kar dikhata hai. Koi likhna shuru kare to foran hat jata hai.
  useEffect(() => {
    if (!seen || touched.current) return;
    if (still()) { setText(FIRST); return; }
    let n = 0;
    const id = setInterval(() => {
      if (touched.current || n >= FIRST.length) { clearInterval(id); return; }
      setText(FIRST.slice(0, ++n)); wave.current();
    }, 55);
    return () => clearInterval(id);
  }, [seen, wave]);
  const { locked, opened } = useMemo(() => seal(text), [text]);
  return (
    <section className="secret" id="privacy" ref={root}>
      <h2>The server carries it. It cannot open it.</h2>
      <p className="lead">Write something to Hina. In the middle is all the server ever gets.</p>
      <div className="lab" ref={box}>
        <div className="side">
          <div data-end="me"><Face who={YOU} /></div>
          <label className="say">You write<textarea rows={3} maxLength={120} spellCheck={false} value={text} onFocus={() => { touched.current = true; }} onChange={(e) => { touched.current = true; setText(e.target.value); wave.current(); }} /></label>
        </div>
        <div className="glass box" data-end="server"><Lottie name="lock" className="box-lock" />
          <h3>The server sees</h3>
          <dl><div><dt>From</dt><dd>you</dd></div><div><dt>To</dt><dd>hina</dd></div><div><dt>When</dt><dd>now</dd></div><div><dt>Size</dt><dd>{locked.length} bytes</dd></div></dl>
          <p className="bytes" aria-label="Scrambled bytes">{pairs(locked.slice(0, SHOWN)).map((b, i) => <span key={i}>{b}</span>)}{locked.length > SHOWN && <span>…</span>}{!locked.length && <em>Nothing yet</em>}</p>
        </div>
        <div className="side" ref={them}>
          <div data-end="them" onClick={(e) => laugh(e.currentTarget.firstElementChild)}><Face who={HINA} /></div>
          <div className="reads"><span>Hina reads</span><p>{opened || '…'}</p></div>
        </div>
        <svg className="ties" aria-hidden="true"><path className="cord" /><path className="cord" /><Can k={YOU.k} /><Can k={HINA.k} /></svg>
      </div>
      <p className="small">This runs on this page only, with a key that is used once. Nothing you write here is sent. In the app, X25519 and XSalsa20-Poly1305 do the work.</p>
      <Rise className="knows">
        <motion.div variants={RISE} className="glass"><h3>Nobody but your people can open</h3><p>Messages, calls, photos, videos, files, stories, walls, games, group names and your profile photo.</p></motion.div>
        <motion.div variants={RISE} className="glass"><h3>The server can see</h3><p>Who talks to whom and when, who is in which group, names, usernames, email addresses and file sizes.</p></motion.div>
        <motion.div variants={RISE} className="glass"><h3>It never leaves your device</h3><p>Your password, your unlocked key, your reminders and which contacts you verified.</p></motion.div>
      </Rise>
      <a className="plain" href="https://github.com/sananmalik/enclave/blob/main/docs/security.md">Read exactly how it is protected</a>
    </section>
  );
}
