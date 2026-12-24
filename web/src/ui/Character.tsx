import { memo } from 'react';
import { born, trio, type Look } from '../lib/look';
import type { MoodId } from '../lib/mood';
import { BODY } from './shape';

// Har shakhs aur har group ka apna kirdaar: khud chuna hua, warna username se bana hua.
// Jaaga = online, soya = offline. Khuli aur band dono aankhein hamesha maujood hain: palak jhapakna sirf CSS ka kaam hai.
const both = (draw: (x: number, side: number) => React.ReactNode, gap: number) => <>{draw(95 - gap, -1)}{draw(95 + gap, 1)}</>;
const star = (x: number) => `M${x} 70l5.300 11.800 12.900 1.300-9.700 8.600 2.800 12.700-11.300-6.500-11.300 6.500 2.800-12.700-9.700-8.600 12.900-1.300z`;

const TIRED = 8; // chunne wale hisson mein nahi: sirf mood se
function Eyes({ kind }: { kind: number }) {
  const gap = [29, 31, 27, 32, 30, 29, 31, 31, 31][kind]!;
  const round = kind === 1 || kind === 3;
  return (
    <>
      <g className="open-eyes">
        {round && both((x) => <circle key={x} className="white" cx={x} cy="88" r={kind === 1 ? 19 : 17} />, gap)}
        {kind < 4 && <g className="look">
          {both((x) => (kind === 2 ? <ellipse key={x} cx={x} cy="88" rx="8.5" ry="13" /> : <circle key={x} cx={x} cy="88" r={kind === 0 ? 11 : 10} />), gap)}
          {both((x) => <circle key={x} className="white" cx={x + 3.5} cy={kind === 2 ? 82 : 84.5} r="3.4" />, gap)}
        </g>}
        {kind === 3 && <path className="pen" d={`M${95 - gap - 19} 88a19 19 0 1 0 38 0a19 19 0 1 0-38 0M${95 + gap - 19} 88a19 19 0 1 0 38 0a19 19 0 1 0-38 0M${95 - gap + 19} 87h${2 * gap - 38}`} />}
        {kind === 4 && both((x) => <path key={x} className="pen" d={`M${x - 13} 94q13-20 26 0`} />, gap)}
        {kind === 5 && <><g className="look"><circle cx={95 - gap} cy="88" r="11" /><circle className="white" cx={98.5 - gap} cy="84.5" r="3.4" /></g><path className="pen" d={`M${95 + gap - 13} 91q13-13 26 0`} /></>}
        {kind === 6 && both((x) => <path key={x} d={star(x)} />, gap)}
        {kind === 7 && <><path d="M40 74h110v5l-5 3q-2 23-21 23h-8q-15 0-18-20h-6q-3 20-18 20h-8q-19 0-21-23l-5-3z" /><path className="glint" d="M54 94l10-13M116 94l10-13" /></>}
        {kind === TIRED && both((x) => <g key={x}><path d={`M${x - 15} 87h30a15 14 0 0 1-30 0z`} /><path className="pen" d={`M${x - 17} 86h34`} /><path className="pen bags" d={`M${x - 9} 109q9 5 18 0`} /></g>, gap)}
      </g>
      <path className="shut-eyes pen" d={`M${95 - gap - 12} 88q12 11 24 0M${95 + gap - 12} 88q12 11 24 0`} />
    </>
  );
}
function Mouth({ kind }: { kind: number }) {
  if (kind === 0) return <path className="pen" d="M77 117q18 19 36 0" />;
  if (kind === 1) return <><path d="M74 114h42q-2 27-21 27t-21-27z" /><path className="tongue" d="M83 134q12-11 24 0q-5 7-12 7t-12-7z" /></>;
  if (kind === 2) return <ellipse cx="95" cy="124" rx="9" ry="10" />;
  if (kind === 3) return <><path className="white" d="M88 121h13v9q-6.500 4-13 0z" /><path className="pen" d="M75 116q20 11 40 0" /></>;
  if (kind === 5) return <><path className="tongue" d="M92 121h19v10a9.500 9.500 0 0 1-19 0z" /><path className="pen" d="M73 115q22 13 44 0" /></>;
  if (kind === 6) return <path className="pen" d="M73 116q11 14 22 0q11 14 22 0" />;
  if (kind === 7) return <><path d="M95 114q-9-9-21-3q-8 4-15-1q3 17 20 16q11-1 16-8q5 7 16 8q17 1 20-16q-7 5-15 1q-12-6-21 3z" /><path className="pen" d="M85 135q10 6 20 0" /></>;
  if (kind === TIRED) return <><ellipse cx="95" cy="128" rx="12" ry="14" /><path className="tongue" d="M87 135q8-8 16 0q-3 5-8 5t-8-5z" /></>;
  return <path className="pen" d="M80 122q16 9 32-7" />;
}
const MARKS = [
  null,
  <path key="e" className="pen" d="M54 62q12-9 24-3M112 59q12-6 24 3" />,
  <path key="e" className="blush" d="M44 112a11 8 0 1 0 22 0a11 8 0 1 0-22 0M124 112a11 8 0 1 0 22 0a11 8 0 1 0-22 0" />,
  <path key="e" className="blush jewels" d="M82 34l13-10 13 10-13 10zM70 45l9-7 9 7-9 7zM102 45l9-7 9 7-9 7z" />,
  <path key="e" className="freckles" d="M46 112h0M57 117h0M66 110h0M124 110h0M133 117h0M144 112h0" />,
];

const flower = (x: number, y: number, fill: string, heart: string) => (
  <g key={x}>{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={x + 9 * Math.sin(i * 1.2566)} cy={y - 9 * Math.cos(i * 1.2566)} r="7.500" fill={fill} />)}<circle cx={x} cy={y} r="6" fill={heart} /></g>
);
const HATS = [
  null,
  <><path d="M40 43C40 3 64-16 95-16s55 19 55 59z" fill="#3056d3" /><path d="M95-16q-15 24-15 57h30q0-33-15-57z" fill="#4a70ec" /><circle cx="95" cy="-16" r="5.500" fill="#ffc83d" /><path d="M36 41q58-15 116-1 32 4 40 18-76-13-156-3-8-9 0-14z" fill="#223f9f" /></>,
  <><circle cx="95" cy="-18" r="14" fill="#fff" /><path d="M32 42C32-2 58-16 95-16s63 14 63 58z" fill="#dd4457" /><path d="M66-9l-9 42M95-14v46M124-9l9 42" fill="none" stroke="#b92f42" strokeWidth="6" strokeLinecap="round" /><rect x="22" y="29" width="146" height="24" rx="12" fill="#fff" /></>,
  <g transform="rotate(-7 95 30)"><path d="M46 28C38-10 66-22 98-21s54 14 46 49z" fill="#c19a6b" /><path d="M64-3q30-12 62 1" fill="none" stroke="#a98254" strokeWidth="5" strokeLinecap="round" /><path d="M40 22q55-15 110 0c17 5 17 27 0 26q-55-11-110 0c-17 1-17-21 0-26z" fill="#8f6a43" /><path d="M42 33q53-13 106 0" fill="none" stroke="#b08a5e" strokeWidth="5" strokeLinecap="round" /></g>,
  <><path fillRule="evenodd" d={`${BODY}M27 100a68 55 0 1 0 136 0a68 55 0 1 0-136 0z`} fill="#c9447a" stroke="#c9447a" strokeWidth="9" strokeLinejoin="round" /><path d="M34 148q42 30 92 16M60 20q36-16 72 4" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" /></>,
  <><path d="M42 48L32-2l31 19L95-18l32 35 31-19-10 50q-53-11-106 0z" fill="#ffc83d" /><circle cx="95" cy="25" r="8" fill="#dd4457" /><circle cx="65" cy="31" r="5.500" fill="#3056d3" /><circle cx="125" cy="31" r="5.500" fill="#3056d3" /></>,
  <><path d="M95-32L138 41q-43 13-86 0z" fill="#7b52d6" /><path d="M78-2l33 0 11 20H67z" fill="#ffc83d" /><circle cx="95" cy="-26" r="10" fill="#ff8f8a" /><path d="M78 32h0M95 30h0M112 32h0" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" /></>,
  <><path d="M22 47Q95-22 168 47" fill="none" stroke="#2f8f5b" strokeWidth="9" strokeLinecap="round" />{flower(30, 41, '#ff8f8a', '#ffc83d')}{flower(60, 20, '#fff', '#ffc83d')}{flower(95, 11, '#dd4457', '#ffe29a')}{flower(130, 20, '#fff', '#ffc83d')}{flower(160, 41, '#ff8f8a', '#ffc83d')}</>,
  <><path d="M14 84C2-34 188-34 176 84" fill="none" stroke="#46528a" strokeWidth="13" strokeLinecap="round" /><rect x="-5" y="66" width="30" height="52" rx="14" fill="#46528a" /><rect x="165" y="66" width="30" height="52" rx="14" fill="#46528a" /><path d="M6 82v20M184 82v20" fill="none" stroke="#ffc83d" strokeWidth="6" strokeLinecap="round" /></>,
  <><path d="M50 12v32q45 16 90 0V12z" fill="#33407a" /><path d="M95-26L176 5 95 35 14 5z" fill="#4d5a98" /><path d="M95 5L156 15v26" fill="none" stroke="#ffc83d" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="156" cy="45" r="7" fill="#ffc83d" /></>,
];

/** Mood chehra badalta hai ya haath mein kuch de deta hai. Baarish mein topi ki jagah chhatri. */
const PROPS: Partial<Record<MoodId, React.ReactNode>> = {
  busy: <><rect x="45" y="136" width="100" height="42" rx="9" fill="#5b6bc0" /><path d="M95 146l10 7-4 12H89l-4-12z" fill="#e8ecff" /><path d="M32 179h126" fill="none" stroke="#8f9ce0" strokeWidth="9" strokeLinecap="round" /></>,
  chai: <><path d="M174 138q21-3 18 12t-21 13" fill="none" stroke="#1e2547" strokeWidth="17" strokeLinecap="round" /><path d="M174 138q21-3 18 12t-21 13" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><path d="M120 128h58l-6 46q-1 9-10 9h-26q-9 0-10-9z" fill="#fff" stroke="#1e2547" strokeWidth="6" strokeLinejoin="round" /><path d="M126 138h46l-2 14h-42z" fill="#b5703c" /><path className="steam" d="M144 120q-5-6 0-11t0-10M162 120q-5-6 0-11t0-10" /></>,
  rain: <><g transform="translate(12.5 9) scale(.87)"><path d="M172 24v112q0 14 11 14t11-11" fill="none" stroke="#8f6a43" strokeWidth="7" strokeLinecap="round" /><path d="M-14 36C-10-20 40-44 95-44s105 24 109 80q-18-15-36 0-18-15-36.500 0-18-15-36.500 0-18-15-36.500 0-18-15-36.500 0-18-15-36 0z" fill="#dd4457" /><path d="M95-44C62-26 58 4 58.500 36q18-15 36.500 0 18-15 36.500 0C132 4 128-26 95-44z" fill="#ff8f8a" /><path d="M95-52v8" stroke="#8f6a43" strokeWidth="7" strokeLinecap="round" /></g><path className="drops" d="M-12 62v13M-4 108v13M-16 146v13M203 66v13M208 112v13" /></>,
};
const SCARF = 4; // dupatta kabhi nahi utarta: party hat us ke upar, chhatri us ke sath
const PARTY = 6;
const dressed = (look: Look, mood?: MoodId | null, birthday?: boolean): Look => ({
  ...look,
  ...(mood === 'happy' && { eyes: 4, mouth: 1, mark: look.mark || 2 }),
  ...(mood === 'tired' && { eyes: TIRED, mouth: TIRED }),
  ...(look.hat !== SCARF && (birthday ? { hat: PARTY } : mood === 'rain' && { hat: 0 })),
});
/** Hansi ka chehra hamesha maujood hai, chhupa hua: dikhana sirf CSS ka kaam hai, palak ki tarah. */
const Laughing = () => (
  <g className="laugh-face"><path className="pen" d="M50 80l24 9-24 9M140 80l-24 9 24 9" /><path d="M68 109h54q-3 36-27 36t-27-36z" /><path className="tongue" d="M79 134q16-13 32 0q-6 11-16 11t-16-11z" /><path className="tears" d="M42 101q-13 14-4 21t13-4zM148 101q13 14 4 21t-13-4z" /></g>
);
interface Today { mood?: MoodId | null; birthday?: boolean; eid?: boolean }
const One = ({ look, mood, birthday, alone, className = '' }: { look: Look; mood?: MoodId | null; birthday?: boolean; alone?: boolean; className?: string }) => (
  <g className={`${className}${look.hat || mood === 'rain' ? ' hatted' : ''}`}>
    <path className="body" d={BODY} />
    {MARKS[look.mark]}
    <Eyes kind={look.eyes} />
    <g className="mouth"><Mouth kind={look.mouth} /></g>
    <path className="nap-mouth pen" d="M88 120h14" />
    {alone && <Laughing />}
    {HATS[look.hat]}
    {birthday && look.hat === SCARF && HATS[PARTY]}
    {mood && PROPS[mood]}
  </g>
);
/** group: teen saathi aik sath. */
export const Character = memo(function Character({ seed, group, look, mood, birthday, eid }: { seed: string; group?: boolean; look?: Look | null } & Today) {
  const [left, right, lead] = trio(seed);
  return (
    <svg viewBox="0 0 190.2 180.9" aria-hidden="true">
      {group ? <><One look={left} className="pal left" /><One look={right} className="pal right" /><One look={lead} className="lead" /></> : <One look={dressed(look ?? born(seed), mood, birthday)} mood={mood} birthday={birthday} alone />}
      {eid && <g className="moon" transform="translate(-4 12)"><path d="M27-24a25 25 0 1 0 13 41a20 20 0 1 1-13-41z" /><path d="M43-14l3 7 8 .7-6 5 2 7.600-7-4-7 4 2-7.600-6-5 8-.7z" /></g>}
      <path className="zzz" d="M136 30h15l-15 17h15M161 6h12l-12 13h12" />
    </svg>
  );
});
