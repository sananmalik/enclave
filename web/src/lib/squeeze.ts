// Video ko bhejne se pehle chhota karna. Alag file: yeh tabhi utarti hai jab koi video bheji jaye.
// App ki koi file yahan import na ho (sirf types): warna yeh app.js ko doosri dafa chala deti hai.
import { BlobSource, BufferTarget, Conversion, getFirstEncodableVideoCodec, Input, MP4, Mp4OutputFormat, Output, QTFF, WEBM } from 'mediabunny';
import type { Plan, Shape } from './size';

export interface Squeezed { blob: Blob; w: number; h: number }
/**
 * Nayi video, ya null: yeh browser is video ko dobara nahi bana sakta, asal hi bhejo (us ki location strip-video.ts mitata hai).
 * Jo cheez pehle se theek ho (awaz, ya chhoti video) woh waisi hi naqal hoti hai. Phone ki likhi hui location kabhi nahi jati: tags khali.
 */
export async function squeezeVideo(source: Blob, planFor: (shape: Shape) => Plan | 'long', signal: AbortSignal, onPart: (part: number) => void): Promise<Squeezed | null | 'long'> {
  const input = new Input({ source: new BlobSource(source), formats: [MP4, QTFF, WEBM] });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const seconds = await input.computeDuration();
    const plan = planFor({ w: await track.getDisplayWidth(), h: await track.getDisplayHeight(), seconds, size: source.size });
    if (plan === 'long') return plan;
    return await convert(input, plan, signal, onPart);
  } finally { input.dispose(); }
}
async function convert(input: Input, { w, h, bitrate, same }: Plan, signal: AbortSignal, onPart: (part: number) => void): Promise<Squeezed | null> {
  const codec = same ? undefined : await getFirstEncodableVideoCodec(['avc', 'vp9'], { width: w, height: h, bitrate });
  if (codec === null) return null;
  const target = new BufferTarget();
  const job = await Conversion.init({
    input,
    output: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }),
    tracks: 'primary',
    video: same ? {} : { width: w, height: h, fit: 'fill', bitrate, codec, forceTranscode: true, frameRate: 30 },
    tags: {},
    showWarnings: false,
  });
  // Awaz ya tasveer reh jati ho to asal video behtar hai.
  if (!job.isValid || job.discardedTracks.some((t) => t.reason !== 'discarded_by_user')) return null;
  const stop = () => void job.cancel();
  signal.addEventListener('abort', stop, { once: true });
  job.onProgress = onPart;
  try {
    if (signal.aborted) return null;
    await job.execute();
    return target.buffer ? { blob: new Blob([target.buffer], { type: 'video/mp4' }), w, h } : null;
  } finally { signal.removeEventListener('abort', stop); }
}
