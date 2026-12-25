// Message box ka camera: dabao, tasveer lo, dekh kar bhejo.
import { useEffect, useRef, useState } from 'react';
import { MOST_ZOOM, nextOf, setTorch, snap, startCamera, stopCamera, troubleOf, zoomIn, type Live, type Trouble, type Want } from '../lib/camera';
import { prepareAvatar } from '../lib/media';
import { hasMouse, move, toast } from '../lib/motion';
import { phoneCamera, photoChosen } from '../state/actions';
import { offerFiles } from '../state/outbox';
import { get, set, useApp } from '../state/store';
import { Button, Icon, IconButton } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { buzz } from '../lib/haptic';

const close = () => set({ camera: null });

export function Camera() {
  const open = useApp((s) => s.camera);
  return <Dialog id="camera" className="viewer lens" label="Camera" outside={false} open={!!open} onClose={close}>{open && <Finder target={open} />}</Dialog>;
}

const SAY: Record<Trouble, [string, string]> = {
  blocked: ['Camera access is blocked', 'Allow the camera for this site in your browser settings, then try again.'],
  missing: ['No camera found', 'Connect a camera and try again, or choose a photo you already have.'],
  busy: ['The camera did not start', 'Another app may be using it. Close that app, then try again.'],
};
let last: Want | null = null; // agli dafa wohi camera
let small = false; // bare size par camera ruk gaya tha

function Finder({ target }: { target: 'chat' | 'face' }) {
  const video = useRef<HTMLVideoElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const [want, setWant] = useState<Want>(() => (target === 'chat' && last) || { facing: target === 'face' || hasMouse() ? 'user' : 'environment' });
  const [live, setLive] = useState<Live | null>(null);
  const [shape, setShape] = useState<[number, number] | null>(null); // null: pehla frame abhi nahi aaya
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [cameras, setCameras] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const [light, setLight] = useState(false);
  const [tries, setTries] = useState(0);
  const [away, setAway] = useState(document.hidden);
  const taking = useRef(false);
  const shutter = useRef<HTMLButtonElement>(null);
  useEffect(() => shutter.current!.focus({ preventScroll: true }), []); // Space ya Enter se bhi tasveer
  // Dabba band hote waqt bhi yeh kuch lamhe zinda rehta hai: camera us se pehle hi band ho.
  const on = useApp((s) => !!s.camera && !s.locked) && !away;

  useEffect(() => {
    const seen = () => setAway(document.hidden);
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, []);

  useEffect(() => {
    if (!on) return;
    const el = video.current!;
    let off = false;
    let stream: MediaStream | null = null;
    let late: ReturnType<typeof setTimeout> | undefined;
    setTrouble(null);
    /** Pehli nakami par chhote size se khud dobara. */
    const failed = (why: Trouble) => {
      if (why !== 'busy' || small) return setTrouble(why);
      small = true;
      setTries((n) => n + 1);
    };
    startCamera(want, small).then((got) => {
      if (off) return stopCamera(got.stream); // ijazat milne se pehle hi band kar diya
      stream = got.stream;
      if (target === 'chat') last = want;
      const dead = () => {
        if (off) return;
        stopCamera(got.stream);
        setLive(null);
        setShape(null);
        failed('busy');
      };
      stream.getVideoTracks()[0]!.addEventListener('ended', dead);
      late = setTimeout(() => { if (!el.videoWidth) dead(); }, 5000); // chalu to hua magar tasveer nahi aayi
      el.srcObject = stream;
      el.play().catch(() => {});
      setLive(got);
      navigator.mediaDevices.enumerateDevices().then((all) => { if (!off) setCameras(all.filter((d) => d.kind === 'videoinput').map((d) => d.deviceId)); }, () => {});
    }).catch((e) => {
      if (off) return;
      if (want.device) { last = null; setWant({ facing: want.facing }); } // woh webcam nikal diya gaya
      else failed(troubleOf(e));
    });
    return () => {
      off = true;
      clearTimeout(late);
      if (stream) stopCamera(stream);
      el.srcObject = null;
      setLive(null);
      setShape(null);
      setLight(false);
    };
  }, [on, want, tries]);

  // Pehla frame, aur phone ghumane par nayi shakal
  useEffect(() => {
    const el = video.current!;
    const sized = () => { if (el.srcObject && el.videoWidth) setShape([el.videoWidth, el.videoHeight]); };
    for (const e of ['loadeddata', 'resize']) el.addEventListener(e, sized);
    return () => { for (const e of ['loadeddata', 'resize']) el.removeEventListener(e, sized); };
  }, []);

  const flip = () => {
    setZoom(1);
    const now = live?.stream.getVideoTracks()[0]?.getSettings();
    if (now?.facingMode) setWant({ facing: now.facingMode === 'environment' ? 'user' : 'environment' });
    else setWant({ facing: want.facing, device: nextOf(cameras, now?.deviceId) });
  };
  const lamp = () => {
    if (!live) return;
    setTorch(live.stream, !light).then(() => setLight(!light), () => toast('The light could not be turned on.'));
  };
  const take = async () => {
    const el = video.current!;
    if (!shape || taking.current) return;
    taking.current = true;
    const job = snap(el, zoom);
    el.pause(); // wohi lamha screen par ruk jata hai
    buzz('tick');
    move(flash.current, [{ opacity: 0.85 }, { opacity: 0 }], { duration: 260 });
    try {
      const photo = await job;
      if (!get().camera) return; // is dauran radd kar diya
      close();
      if (target === 'chat') offerFiles([photo]); else photoChosen(await prepareAvatar(photo));
    } catch {
      toast('The photo could not be taken. Try again.');
      el.play().catch(() => {});
    } finally { taking.current = false; }
  };

  // Do ungliyon se zoom
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ far: number; zoom: number } | null>(null);
  const apart = () => { const [a, b] = [...fingers.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const lift = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); pinch.current = null; };

  return (
    <>
      <div className="bar">
        <IconButton icon="close" label="Close camera" onClick={close} />
        <span className="grow" />
        {live?.torch && <IconButton icon="bolt" label="Light" title="Light" aria-pressed={light} onClick={lamp} />}
      </div>
      <div className="stage lens-stage"
        onWheel={(e) => { if (shape) setZoom(zoomIn(zoom * Math.exp(-e.deltaY / 500))); }}
        onPointerDown={(e) => { fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.current.size === 2) pinch.current = { far: apart(), zoom }; }}
        onPointerMove={(e) => {
          if (!fingers.current.has(e.pointerId)) return;
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const p = pinch.current;
          if (p?.far) setZoom(zoomIn(p.zoom * apart() / p.far));
        }}
        onPointerUp={lift} onPointerCancel={lift} onPointerLeave={lift}>
        <div className={`lens-frame${shape ? ' on' : ''}`} style={{ '--wide': shape ? shape[0] / shape[1] : 1 } as React.CSSProperties}>
          <video ref={video} muted playsInline autoPlay aria-label="Camera view" style={{ transform: `scale(${live?.mirror ? -zoom : zoom}, ${zoom})` }} />
          <div ref={flash} className="lens-flash" />
        </div>
        {trouble ? (
          <div className="lens-note" role="alert">
            <Icon name="camera" /><strong>{SAY[trouble][0]}</strong><span>{SAY[trouble][1]}</span>
            <Button className="primary" onClick={() => setTries(tries + 1)}>Try again</Button>
            <Button className="quiet" onClick={() => { close(); if (hasMouse()) document.getElementById(target === 'chat' ? 'pick-media' : 'pick-avatar')?.click(); else phoneCamera(target); }}>{hasMouse() ? 'Choose a photo' : 'Use the phone\'s camera app'}</Button>
          </div>
        ) : !shape && <p className="lens-wait" role="status">Starting the camera…</p>}
      </div>
      <footer className="lens-foot">
        <Button className="lens-zoom" disabled={!shape} aria-label={`Zoom, now ${zoom.toFixed(1)} times`} title="Zoom" onClick={() => setZoom(zoom >= MOST_ZOOM ? 1 : Math.min(MOST_ZOOM, Math.floor(zoom) + 1))}>{Number(zoom.toFixed(1))}×</Button>
        <Button id="shutter" className="shutter" aria-label="Take photo" ref={shutter} aria-disabled={!shape} onClick={() => void take()} />
        {cameras.length > 1 ? <IconButton id="camera-flip" icon="flip" label="Switch camera" title="Switch camera" onClick={flip} /> : <span />}
      </footer>
    </>
  );
}
