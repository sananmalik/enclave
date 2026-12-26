// Aayi hui photo ya video bari kar ke dekhna.
// Phone: ungli se agli pichhli, do ungliyon ya do dafa dabane se zoom, neeche khench kar band. Computer: teer, aur click se zoom.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { fileBlob, hasFile, photoName, photoUrl } from '../lib/media';
import { move, toast, zoom } from '../lib/motion';
import { codeOf, errorText } from '../lib/net';
import { useTransfers } from '../lib/transfers';
import { MOST, REST, within, zoomAt, type Point, type View } from '../lib/zoom';
import { whenText } from '../screens/Message';
import { replyTo, saveFile } from '../state/actions';
import { offerFiles } from '../state/outbox';
import { blockedBy, mediaOf, onlyAdmins, personName } from '../state/select';
import { get, set, useApp, type Ui } from '../state/store';
import { rows } from '../state/sync';
import type { Item } from '../types';
import { Button, Icon, IconButton, Ring, type IconName } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { autoOn } from '../lib/auto';

const GAP = 16; // do photos ke beech
const isVideo = (item: Item) => item.content!.kind === 'video';

export function Viewer() {
  const shown = useApp((s) => s.viewer);
  return (
    <Dialog id="viewer" className="viewer" label="Photos and videos" outside={false} open={!!shown} onClose={() => set({ viewer: null })}>
      {shown && <Media {...shown} />}
    </Dialog>
  );
}

type Mode = 'swipe' | 'close' | 'pan' | 'pinch' | 'done' | null;
function Media({ item, url, from, among }: NonNullable<Ui['viewer']>) {
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const name = useApp((s) => personName(s, item.from));
  const chat = useApp((s) => s.chats.get(item.chat));
  const shut = useApp((s) => !s.viewer); // band dialog ka mawad thori der rehta hai: video khamosh
  const all = useMemo(() => { const list = among ?? (chat ? mediaOf(chat) : []); return list.some((i) => i.cid === item.cid) ? list : [item]; }, [among, chat?.items, item.cid]);
  const at = all.findIndex((i) => i.cid === item.cid);
  const [opened] = useState({ cid: item.cid, url });
  const [clean, setClean] = useState(false); // sirf photo: naam aur buttons chhupe hue
  const foot = useRef<HTMLElement>(null);
  const canSend = useApp((s) => { const c = s.chats.get(item.chat); return !!c && !!item.id && !blockedBy(s, c); });
  const canWrite = useApp((s) => { const c = s.chats.get(item.chat); return !!c && s.current === item.chat && !onlyAdmins(s, c); });
  const g = useRef({ points: new Map<number, Point>(), mode: null as Mode, view: REST, base: REST, from: { x: 0, y: 0 }, apart: 1, since: 0, tap: { x: 0, y: 0, at: 0 }, wait: 0, touch: false, going: null as Animation | null, busy: false }).current;

  const picture = () => stage.current!.querySelector<HTMLImageElement>('.slide.now img.full');
  const place = () => (from?.isConnected ? from.getBoundingClientRect() : null);
  const dim = (n: number) => stage.current!.closest<HTMLElement>('dialog')!.style.setProperty('--dim', String(n));
  const size = () => ({ w: stage.current!.clientWidth, h: stage.current!.clientHeight });
  const middle = (p: Point): Point => { const r = stage.current!.getBoundingClientRect(); return { x: p.x - r.left - r.width / 2, y: p.y - r.top - r.height / 2 }; };
  const held = (on: boolean) => stage.current!.classList.toggle('held', on); // ungli lagi ho to CSS transition peeche na rahe
  const paint = (v: View) => {
    g.view = v;
    const el = picture();
    if (el) el.style.transform = v === REST ? '' : `translate(${v.x}px, ${v.y}px) scale(${v.s})`;
    stage.current!.classList.toggle('near', v.s > 1);
  };
  const inside = (v: View) => { const el = picture(); return el?.naturalWidth ? within(v, size(), { w: el.naturalWidth, h: el.naturalHeight }) : REST; };

  useLayoutEffect(() => {
    dim(1);
    // Dialog is effect ke baad khulta hai: agle lamhe photo ki asli jagah maloom hoti hai.
    const el = picture();
    if (el) void el.decode().catch(() => {}).then(() => zoom(el, place()));
  }, []);
  // Video ke apne buttons naam aur neeche ki qataar ke beech rahein.
  useLayoutEffect(() => {
    const el = foot.current!;
    const size = () => el.closest('dialog')!.style.setProperty('--foot', `${el.offsetHeight}px`);
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    return () => { watch.disconnect(); clearTimeout(g.wait); };
  }, []);
  useLayoutEffect(() => {
    held(true);
    g.going?.cancel();
    g.going = null;
    g.busy = false;
    g.mode = g.points.size ? 'done' : null;
    track.current!.style.transform = '';
    for (const el of stage.current!.querySelectorAll('img')) el.style.transform = '';
    g.view = REST;
    stage.current!.classList.remove('near');
    void track.current!.offsetWidth; // transition ke baghair apni jagah
    held(false);
    strip.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [item.cid]);

  const show = (next: Item) => {
    const row = among ? document.querySelector(`#info [data-file="${CSS.escape(next.cid)}"]`) : rows.get(next.cid);
    row?.scrollIntoView({ block: 'center' }); // band karne par photo apni jagah wapas jaye
    set({ viewer: { item: next, url: '', from: among ? row ?? null : row?.querySelector('.picture') ?? null, ...(among && { among }) } });
  };
  /** by: ungli ne kitna khiska diya tha. */
  const go = (i: number, by = 0) => {
    const next = all[i];
    if (!next || i === at || g.busy) return;
    const step = i - at;
    const slide = Math.abs(step) === 1 ? move(track.current, [{ transform: `translateX(${by}px)` }, { transform: `translateX(${-step * (size().w + GAP)}px)` }], { duration: 240, fill: 'forwards' }) : null;
    if (!slide) return show(next);
    g.busy = true;
    g.going = slide;
    slide.finished.then(() => { if (get().viewer?.item.cid === item.cid) show(next); }, () => {});
  };
  const close = (start?: Keyframe) => {
    const el = picture();
    held(true);
    paint(REST);
    if (!el) return set({ viewer: null });
    dim(start ? 0 : 1);
    void zoom(el, place(), true, start).then(() => { el.style.opacity = '0'; set({ viewer: null }); });
  };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!get().viewer || (e.target as Element).matches('video')) return; // video mein teer aage peeche karte hain
      if (e.key === 'ArrowLeft') go(at - 1); else if (e.key === 'ArrowRight') go(at + 1); else return;
      e.preventDefault();
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  });

  // ---------- ungliyan ----------
  const two = () => { const [a, b] = [...g.points.values()] as [Point, Point]; return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  const begin = () => {
    g.base = g.view;
    if (g.points.size === 2) {
      const { mid, apart } = two();
      [g.from, g.apart, g.mode] = [mid, apart, 'pinch'];
    } else {
      g.from = [...g.points.values()][0]!;
      g.mode = g.view.s > 1 ? 'pan' : null;
    }
  };
  const down = (e: PointerEvent) => {
    g.touch = e.pointerType !== 'mouse';
    const target = e.target as Element;
    clearTimeout(g.wait);
    if (!g.touch || g.busy || target.closest('button')) return;
    const video = target.closest('video');
    if (video && e.clientY > video.getBoundingClientRect().bottom - 90) return; // video ke apne buttons
    if (g.points.size === 2 || (g.points.size === 1 && (!picture() || g.mode === 'close' || g.mode === 'swipe'))) return;
    g.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    g.since = e.timeStamp;
    held(true);
    begin();
  };
  const slip = (e: PointerEvent) => {
    if (!g.touch) { // mouse: zoom ki hui photo mouse ke sath khiskti hai
      if (g.view.s > 1) paint(aim(e.clientX, e.clientY, g.view.s));
      return;
    }
    if (!g.points.has(e.pointerId)) return;
    g.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.mode === 'pinch') {
      const { mid, apart } = two();
      const v = zoomAt(g.base, middle(g.from), Math.max(0.75, Math.min(MOST, (g.base.s * apart) / g.apart)));
      return paint({ s: v.s, x: v.x + mid.x - g.from.x, y: v.y + mid.y - g.from.y });
    }
    const [dx, dy] = [e.clientX - g.from.x, e.clientY - g.from.y];
    if (g.mode === null && Math.hypot(dx, dy) > 8) g.mode = Math.abs(dx) > Math.abs(dy) ? 'swipe' : dy > 0 ? 'close' : 'done';
    if (g.mode === 'pan') paint(inside({ s: g.base.s, x: g.base.x + dx, y: g.base.y + dy }));
    else if (g.mode === 'swipe') track.current!.style.transform = `translateX(${pull(dx)}px)`;
    else if (g.mode === 'close') { track.current!.style.transform = drop(dx, dy); dim(Math.max(0, 1 - Math.max(0, dy) / 420)); }
  };
  const pull = (dx: number) => (all[at + (dx < 0 ? 1 : -1)] ? dx : dx * 0.3); // aage kuch na ho to thora hi khinchta hai
  const drop = (dx: number, dy: number) => `translate(${dx}px, ${Math.max(0, dy)}px) scale(${1 - Math.min(0.35, Math.max(0, dy) / 1100)})`;
  const lift = (e: PointerEvent) => {
    if (!g.points.delete(e.pointerId)) return;
    if (g.mode === 'pinch') {
      paint(inside(g.view));
      if (g.view.s > 1) begin(); else g.mode = 'done';
    }
    if (g.points.size) return;
    held(false);
    const { mode } = g;
    g.mode = null;
    const [dx, dy] = [e.clientX - g.from.x, e.clientY - g.from.y];
    const time = Math.max(1, e.timeStamp - g.since);
    const cancelled = e.type === 'pointercancel';
    if (mode === 'swipe') {
      const to = at + (dx < 0 ? 1 : -1);
      if (!cancelled && all[to] && (Math.abs(dx) > size().w * 0.22 || (Math.abs(dx) > 24 && Math.abs(dx) / time > 0.45))) return go(to, dx);
      track.current!.style.transform = '';
    } else if (mode === 'close') {
      if (!cancelled && (dy > 110 || (dy > 36 && dy / time > 0.6))) { track.current!.style.transform = ''; return close({ transform: drop(dx, dy), opacity: 1 }); }
      track.current!.style.transform = '';
      dim(1);
    } else if (mode !== 'pinch' && mode !== 'done' && !cancelled && Math.hypot(dx, dy) < 9 && time < 350) {
      const again = e.timeStamp - g.tap.at < 320 && Math.hypot(e.clientX - g.tap.x, e.clientY - g.tap.y) < 40;
      g.tap = { x: e.clientX, y: e.clientY, at: again ? 0 : e.timeStamp };
      if (!again) { g.wait = window.setTimeout(() => setClean((c) => !c), picture() ? 240 : 0); return; } // doosra dabana zoom hai, is liye zara thehar kar
      if (picture()) paint(g.view.s > 1 ? REST : inside(zoomAt(REST, middle({ x: e.clientX, y: e.clientY }), 2.5)));
    }
  };
  const aim = (x: number, y: number, s: number): View => { const p = middle({ x, y }); return inside({ s, x: -p.x * (s - 1), y: -p.y * (s - 1) }); };
  const wheel = (e: WheelEvent) => { e.preventDefault(); if (picture() && !g.busy) paint(aim(e.clientX, e.clientY, Math.max(1, Math.min(MOST, g.view.s * Math.exp(-e.deltaY / (e.ctrlKey ? 100 : 400)))))); };

  useEffect(() => { // React ka apna onWheel browser ko poora safha zoom karne se nahi rokta
    const el = stage.current!;
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  const { file, text } = item.content!;
  const save = () => void saveFile(isVideo(item) ? file! : { ...file!, name: photoName(file!.name, file!.type) });
  // Jawab ya edit chat mein hota hai: us ke upar khule safhe bhi band.
  const leave = (then: () => void) => { set({ viewer: null, ...(document.querySelector('#info:modal') && { info: null, settings: null }) }); then(); };
  /** Aayi hui photo par nishan laga kar wapas bhejna: asal message waisa hi rehta hai. */
  const mark = async () => {
    try {
      const { blob } = await fileBlob(file!);
      if (get().viewer?.item.cid === item.cid) leave(() => offerFiles([new File([blob], photoName(file!.name, file!.type), { type: blob.type })]));
    } catch (e) { if (codeOf(e) !== 'stopped') toast(codeOf(e) === 'no_file' ? 'This photo is no longer on the server.' : errorText(e)); }
  };
  const act = (id: string, icon: IconName, name: string, onClick: () => void) => <Button id={`viewer-${id}`} onClick={onClick}><Icon name={icon} /><span>{name}</span></Button>;
  return (
    <>
      <div className={`bar${clean ? ' away' : ''}`}>
        <IconButton icon="close" label="Close" onClick={() => close()} />
        <span className="grow who-when"><strong className="cut" dir="auto">{name}</strong><small className="cut">{whenText(item.ts)}</small></span>
        {all.length > 1 && <span id="photo-count" className="photo-count" role="status">{at + 1} of {all.length}</span>}
      </div>
      <div ref={stage} className={`stage${isVideo(item) ? ' film' : ''}`} onPointerDown={down} onPointerMove={slip} onPointerUp={lift} onPointerCancel={lift}
        onClick={(e) => { if (!g.touch && picture() && !(e.target as Element).closest('button')) paint(g.view.s > 1 ? REST : aim(e.clientX, e.clientY, 2.5)); }}>
        <div ref={track} className="track">
          {[-1, 0, 1].map((n) => { const i = all[at + n]; return i && <Slide key={i.cid} item={i} side={n} given={i.cid === opened.cid ? opened.url : ''} shut={shut} />; })}
        </div>
        {at > 0 && <IconButton icon="back" className="turn-left" label="Previous" onClick={() => go(at - 1)} />}
        {at < all.length - 1 && <IconButton icon="back" className="turn-right" label="Next" onClick={() => go(at + 1)} />}
      </div>
      <footer ref={foot} className={clean ? 'away' : ''}>
        {text && <p dir="auto">{text}</p>}
        {all.length > 1 && (
          <ul ref={strip} className="strip">
            {all.map((i, n) => <li key={i.cid}><Button aria-label={`${isVideo(i) ? 'Video' : 'Photo'} ${n + 1}`} aria-current={n === at || undefined} onClick={() => go(n)}>{i.content!.file!.thumb && <img src={photoUrl(i.content!.file!.thumb)} alt="" />}</Button></li>)}
          </ul>
        )}
        <div className="viewer-acts" role="toolbar" aria-label="Photo actions">
          {canSend && canWrite && act('reply', 'reply', 'Reply', () => leave(() => replyTo(item)))}
          {canSend && act('forward', 'forward', 'Forward', () => leave(() => set({ info: { view: 'forward', item } })))}
          {canSend && canWrite && !isVideo(item) && file!.type !== 'image/gif' && act('edit', 'edit', 'Edit', () => void mark())}
          {act('save', 'save', 'Save', save)}
        </div>
      </footer>
    </>
  );
}

/** Aik photo ya video. Sath wali pehle se tayar hoti hain, taake ungli ke sath foran nazar aayein; video sirf dabane par utarti hai. */
function Slide({ item, side, given, shut }: { item: Item; side: number; given: string; shut: boolean }) {
  const file = item.content!.file!;
  const video = isVideo(item);
  const [url, setUrl] = useState(given);
  const [asked, setAsked] = useState(() => hasFile(file.id!));
  const [broken, setBroken] = useState(false);
  const moving = useTransfers((s) => s[file.id!]);
  const now = side === 0;
  const wanted = video ? asked : now || autoOn(get(), 'photos');
  useEffect(() => {
    if (url || !wanted) return;
    let gone = false;
    setBroken(false);
    fileBlob(file).then((f) => { if (!gone) setUrl(f.url); }, (e: unknown) => {
      if (gone) return;
      setAsked(false);
      setBroken(true);
      if (now && codeOf(e) !== 'stopped') toast(codeOf(e) === 'no_file' ? `This ${video ? 'video' : 'photo'} is no longer on the server.` : errorText(e));
    });
    return () => { gone = true; };
  }, [url, wanted]);
  const thumb = file.thumb ? photoUrl(file.thumb) : undefined;
  const part = moving?.stage === 'moving' ? moving.got / (moving.total || 1) : 0;
  const waiting = !url && wanted && !broken;
  return (
    <div className={`slide${now ? ' now' : ''}`} style={{ left: `calc(${side} * (100% + ${GAP}px))` }} aria-hidden={!now}>
      {video ? (url && now && !shut
        ? <video src={url} poster={thumb} controls autoPlay playsInline onError={() => toast('This video cannot be played here. You can save it instead.')} />
        : <img src={thumb} alt="Video" draggable={false} />)
        : <img className={`full${url ? '' : ' haze'}`} src={url || thumb} alt="Photo" draggable={false} />}
      {now && waiting && <span className="cover soon"><Ring part={part}>{`${Math.floor(part * 100)}%`}</Ring></span>}
      {now && video && !url && !waiting && <Button className="slide-play" aria-label="Play video" onClick={() => setAsked(true)}><Icon name="play" /></Button>}
    </div>
  );
}
