// The moving pictures in the README: hero.svg and message.svg.
// Run it with:  node docs/images/source/make.mjs
// Everything is inside the file (font and screens too), because GitHub shows an SVG without loading anything else.
import { readFileSync, writeFileSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url), b64 = (p) => readFileSync(here(p)).toString('base64');
const CAST = JSON.parse(readFileSync(here('cast.json'), 'utf8'));
const shot = (name) => `data:image/webp;base64,${b64(`screens/${name}.webp`)}`;
const FONT = `@font-face{font-family:Baloo;src:url(data:font/woff2;base64,${b64('../../../web/public/baloo.woff2')}) format("woff2");font-weight:400 800}`;
const FACE = `.dark,.face{fill:#1e2547}.white{fill:#fff}.tongue{fill:#ff8f8a}.blush{fill:#fff;fill-opacity:.42}.pen{fill:none;stroke:#1e2547;stroke-width:6;stroke-linecap:round;stroke-linejoin:round}.hatted{transform:translate(9.5px,17px) scale(.9)}.hatted .jewels{transform:translateY(20px)}.shut-eyes,.nap-mouth{opacity:0}.asleep .open-eyes,.asleep .mouth{opacity:0}.asleep .shut-eyes,.asleep .nap-mouth{opacity:1}.glint{fill:none;stroke:#fff;stroke-opacity:.55;stroke-width:5;stroke-linecap:round}.freckles{fill:none;stroke:#1e2547;stroke-opacity:.5;stroke-width:6.5;stroke-linecap:round}
.open-eyes{animation:blink 4.6s infinite;transform-box:fill-box;transform-origin:50% 50%}@keyframes blink{0%,95%,100%{transform:none}97.5%{transform:scaleY(.08)}}
.bob{animation:bob 3.4s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}@keyframes bob{50%{transform:translateY(-5px) rotate(-1.5deg)}}`;
const CALM = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';
/** A character. x, y: the middle of the feet. */
const face = (name, x, y, size, late = 0) => `<g transform="translate(${x - size / 2} ${y - size * 0.951}) scale(${size / 190.2})"><g class="bob" style="animation-delay:-${late}s"><g class="face" style="--b:${CAST[name].body}">${CAST[name].svg.replaceAll('class="body"', `fill="${CAST[name].body}"`)}</g></g></g>`;
const can = (x, y, turn, colour, size = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><path fill="${colour}" d="M-15-19h30l-3.500 32q-.6 5-5.500 5h-12q-4.900 0-5.500-5z"/><path fill="none" stroke="#1e2547" stroke-opacity=".28" stroke-width="2.600" d="M-12.500-5h25M-11.300 5h22.600"/><rect fill="#fff" x="-18" y="-24" width="36" height="8" rx="4"/></g>`;
const ICON = {
  chats: '<path d="M6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11.500L7 20v-4h-.5A2.500 2.500 0 0 1 4 13.500v-7A2.500 2.500 0 0 1 6.500 4zM8.500 10h.01M12 10h.01M15.500 10h.01"/>',
  ring: '<path d="M10.300 3.700q1.700-1.200 3.400 0l5.300 3.900q1.700 1.200 1 3.200l-2 6.300q-.7 2-2.700 2H8.700q-2 0-2.700-2l-2-6.300q-.7-2 1-3.200z"/><circle cx="12" cy="11.600" r="2.700"/>',
  board: '<path d="M6.500 4h11A2.500 2.500 0 0 1 20 6.500V14l-6 6H6.500A2.500 2.500 0 0 1 4 17.500v-11A2.500 2.500 0 0 1 6.500 4zM14 20v-3.500a2.500 2.500 0 0 1 2.500-2.500H20"/>',
  call: '<path d="M5.200 3.800h3.100l1.800 4.400-2.100 1.700a12.500 12.500 0 006.100 6.100l1.700-2.100 4.400 1.800v3.100a1.700 1.700 0 01-1.900 1.700A16.300 16.300 0 013.500 5.700a1.700 1.700 0 011.700-1.900z"/>',
  lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2"/><path d="M8 10.500V8a4 4 0 018 0v2.500"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  letter: '<rect x="3.500" y="5.500" width="17" height="13.500" rx="2.500"/><path d="M4.500 7.500l7.500 6 7.500-6"/>',
  open: '<rect x="5" y="10.500" width="14" height="9.500" rx="2"/><path d="M8 10.500V8a4 4 0 017.600-1.700"/>',
};
const icon = (name, x, y, size, extra = '') => `<g class="icon" transform="translate(${x} ${y}) scale(${size / 24})" ${extra}>${ICON[name]}</g>`;

// ---------- hero.svg: one day in 24 seconds ----------
{
  const T = 24, PART = T / 4, NOW = 2.2; // the picture starts a little into the morning
  const late = (n) => `animation-delay:${(PART * n - T - NOW).toFixed(2)}s`;
  // Part 0 is always there. 1 and 2 fade in over it and stay until the next covers them; 3 fades out and shows 0 again.
  const over = (n) => (n === 0 ? '' : `class="${n === 3 ? 'last' : 'mid'}" style="${late(n)}"`);
  const sky = [['#86c5f3', '#ddf1fc'], ['#9fc6f5', '#fff0cf'], ['#b6a6ea', '#ffd6bd'], ['#141d49', '#3b4c98']];
  const far = ['#a9d9a0', '#c3dc98', '#c79fca', '#33438a'], near = ['#7fc48c', '#93c67f', '#8d78bd', '#232f68'];
  const P = { w: 262, h: 262 * 1.3693 + 172, x: 0, y: 0 }; P.h = 540; const IN = 9, sw = P.w - IN * 2, sh = P.h - IN * 2, u = sw / 390, top = 29 * u;
  const pane = (body, tone, ink, time) => `<rect width="${sw}" height="${sh}" fill="${tone}"/><g transform="translate(0 ${top})">${body}</g><text class="clock" x="22" y="17" fill="${ink}">${time}</text>`;
  const img = (name) => `<image href="${shot(name)}" width="${sw}" height="${sw * 1369 / 660}" preserveAspectRatio="xMidYMin slice"/>`;
  const tall = sw * 1789 / 660;
  const screens = [
    pane(`${img('p-chat-empty-light')}<svg x="0" y="${62 * u}" width="${sw}" height="${sh - top - 146 * u}"><g class="lines"><image href="${shot('p-lines-light')}" width="${sw}" height="${tall}"/></g></svg>`, '#edf7ec', '#1e2547', '08:16'),
    pane(img('p-story'), '#000', '#fff', '13:30'), pane(img('p-wall-light'), '#eef3fa', '#1e2547', '18:05'), pane(img('p-call-light'), '#6a5cb0', '#fff', '21:04'),
  ];
  const chip = (n, x, y, w, name, text) => `<g class="chip c${n}" style="${late(n)}"><g transform="translate(${x} ${y})"><rect class="glass" style="fill-opacity:.88" width="${w}" height="48" rx="17"/>${icon(name, 15, 12, 24)}<text x="49" y="31" class="tag">${text}</text></g></g>`;
  const tabs = [['chats', 'Chats'], ['ring', 'Stories'], ['board', 'Wall'], ['call', 'Calls']];
  const view = (sh - top - 146 * u);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640" width="1280" height="640" role="img" aria-labelledby="t d">
<title id="t">Enclave: what you say stays with your people</title>
<desc id="d">One day in Enclave, from morning to night. A phone between two friends shows a chat, a story, a shared wall and a voice call.</desc>
<style>${FONT}
text{font-family:Baloo,system-ui,sans-serif;font-weight:500}.big{font-size:66px;font-weight:800;letter-spacing:-1.5px}.name{font-size:33px;font-weight:800;letter-spacing:-.6px}.sub{font-size:23px}.tag{font-size:18px;font-weight:700}.tab{font-size:16px;font-weight:700;text-anchor:middle}.clock{font-size:11.500px;font-weight:700}
.icon{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.glass{fill:#fff;fill-opacity:.62;stroke:#fff;stroke-opacity:.9}
.mid,.last{opacity:0;animation:mid ${T}s linear infinite}.last{animation-name:last}@keyframes mid{0%{opacity:0}5%,30%{opacity:1}30.010%,100%{opacity:0}}@keyframes last{0%{opacity:0}5%,25%{opacity:1}30%,100%{opacity:0}}
.ink{color:#1e2547;fill:#1e2547;animation:ink ${T}s linear infinite;animation-delay:${(-T - NOW).toFixed(2)}s}@keyframes ink{0%{color:#fff;fill:#fff}4%,75%{color:#1e2547;fill:#1e2547}79%,100%{color:#fff;fill:#fff}}
.ink .icon{fill:none}.pane-glass{animation:pane ${T}s linear infinite;animation-delay:${(-T - NOW).toFixed(2)}s}@keyframes pane{4%,75%{fill:#fff;fill-opacity:.5;stroke-opacity:.9}0%,79%,100%{fill:#8094e8;fill-opacity:.24;stroke-opacity:.3}}
.lit{animation:lit ${T}s cubic-bezier(.4,0,.2,1) infinite;animation-delay:${(-T - NOW).toFixed(2)}s}@keyframes lit{0%,23.500%{transform:none}27%,48.500%{transform:translateX(104px)}52%,73.500%{transform:translateX(208px)}77%,98%{transform:translateX(312px)}100%{transform:none}}
.on{fill:#1e2547;color:#1e2547;opacity:0;animation:on ${T}s linear infinite}@keyframes on{0%,1%{opacity:0}3%,24%{opacity:1}26%,100%{opacity:0}}.on0{opacity:1}
.sun{transform:translate(560px,120px);animation:sun ${T}s ease-in-out infinite;animation-delay:${(-T - NOW).toFixed(2)}s}@keyframes sun{0%{transform:translate(520px,640px)}7%,20%{transform:translate(560px,120px)}32%,45%{transform:translate(620px,150px)}58%,70%{transform:translate(590px,400px)}80%,100%{transform:translate(590px,640px)}}
.moon{transform:translate(590px,640px);animation:moon ${T}s ease-in-out infinite;animation-delay:${(-T - NOW).toFixed(2)}s}@keyframes moon{0%{transform:translate(570px,120px)}5%{transform:translate(600px,-90px)}5.010%,74%{transform:translate(570px,640px)}85%,100%{transform:translate(570px,120px)}}
.cloud{animation:cloud 26s ease-in-out infinite alternate}@keyframes cloud{to{transform:translateX(-70px)}}.day{animation:day ${T}s linear infinite;animation-delay:${(-T - NOW).toFixed(2)}s}@keyframes day{5%,55%{opacity:.9}0%,70%,100%{opacity:0}}
.lines{transform:translateY(${(view - 640 * u).toFixed(1)}px);animation:lines ${T}s cubic-bezier(.3,1.200,.4,1) infinite;animation-delay:${(-T - NOW).toFixed(2)}s}@keyframes lines{0%,8%{transform:translateY(${(view - 640 * u).toFixed(1)}px)}10%,14%{transform:translateY(${(view - 830 * u).toFixed(1)}px)}16%,19%{transform:translateY(${(view - 930 * u).toFixed(1)}px)}21%,60%{transform:translateY(${(view - 1040 * u).toFixed(1)}px)}60.010%,100%{transform:translateY(${(view - 640 * u).toFixed(1)}px)}}
.chip{opacity:0;transform-box:fill-box;transform-origin:50% 50%;animation:chip ${T}s linear infinite}.c0{opacity:1}@keyframes chip{0%,3%{opacity:0;transform:scale(.6)}5%{opacity:1;transform:scale(1.050)}6%,22.500%{opacity:1;transform:none}24.500%,100%{opacity:0;transform:scale(.7)}}
.phone{animation:phone 7s ease-in-out infinite}@keyframes phone{50%{transform:translateY(-8px)}}
.cord{fill:none;stroke-width:4;stroke-linecap:round;stroke:#1e2547;animation:cord ${T}s linear infinite;animation-delay:${(-T - NOW).toFixed(2)}s}@keyframes cord{4%,75%{stroke:#1e2547}0%,79%,100%{stroke:#f3ead2}}
${FACE}${CALM}</style>
<defs><clipPath id="all"><rect width="1280" height="640" rx="30"/></clipPath><clipPath id="glass"><rect width="${sw}" height="${sh}" rx="31"/></clipPath>
${sky.map(([a, b], i) => `<linearGradient id="s${i}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset=".8" stop-color="${b}"/></linearGradient>`).join('')}</defs>
<g clip-path="url(#all)">
${sky.map((_, i) => `<g ${over(i)}><rect width="1280" height="640" fill="url(#s${i})"/>${i === 3 ? '<g fill="#fff">' + [[90, 60], [250, 38], [430, 84], [520, 40], [700, 52], [810, 30], [1040, 70], [1180, 46], [1235, 180], [1130, 150], [470, 210], [680, 250], [40, 230], [330, 24]].map(([x, y], j) => `<circle cx="${x}" cy="${y}" r="${j % 3 ? 1.6 : 2.3}" opacity=".8"/>`).join('') + '</g>' : ''}</g>`).join('\n')}
<g class="sun"><circle r="92" fill="#fff3c4" opacity=".16"/><circle r="66" fill="#fff3c4" opacity=".32"/><circle r="42" fill="#fff3c4"/></g>
<g class="moon"><circle r="62" fill="#ffe9b0" opacity=".12"/><circle r="40" fill="#f3d487"/><path d="M0-40a40 40 0 1 0 30 66.500A44 44 0 0 1 0-40z" fill="#ffe9b0"/></g>
<g class="day" fill="#fff"><g class="cloud"><rect x="1110" y="104" width="112" height="36" rx="18"/><circle cx="1158" cy="102" r="25"/></g><g class="cloud" style="animation-delay:-11s"><rect x="626" y="250" width="92" height="30" rx="15"/><circle cx="664" cy="248" r="21"/></g></g>
${far.map((c, i) => `<g ${over(i)}><ellipse cx="960" cy="800" rx="660" ry="370" fill="${c}"/></g>`).join('')}
${near.map((c, i) => `<g ${over(i)}><ellipse cx="600" cy="1010" rx="1240" ry="500" fill="${c}"/></g>`).join('')}
<g class="ink">
<g transform="translate(70 66) scale(.098)"><path fill="#3056d3" d="M203.6 98.1Q256 60 308.4 98.1L409 171.2Q461.4 209.3 441.4 270.9L403 389.1Q383 450.7 318.2 450.7L193.8 450.7Q129 450.7 109 389.1L70.6 270.9Q50.6 209.3 103 171.2z" transform="translate(-60 -70)"/><path fill="#ffc83d" transform="translate(-60 -70)" d="M221.1 154.5Q256 129.1 290.9 154.5L360.7 205.2Q395.7 230.6 382.3 271.7L355.7 353.7Q342.3 394.8 299.1 394.8L212.9 394.8Q169.7 394.8 156.3 353.7L129.7 271.7Q116.3 230.6 151.3 205.2z"/><g transform="translate(-60 -70)"><circle cx="210.6" cy="267.4" r="15" fill="#1e2547"/><circle cx="301.4" cy="267.4" r="15" fill="#1e2547"/><path d="M223.6 310.6Q256 349.4 288.4 310.6" fill="none" stroke="#1e2547" stroke-width="14" stroke-linecap="round"/></g></g>
<text class="name" x="122" y="95">Enclave</text>
<text class="big" x="68" y="196">What you say</text><text class="big" x="68" y="264">stays with</text><text class="big" x="68" y="332">your people.</text>
<text class="sub" x="70" y="382">End-to-end encrypted chat for families, friends</text><text class="sub" x="70" y="412">and small teams, on a server you run yourself.</text>
</g>
<g transform="translate(66 450)"><rect class="glass pane-glass" width="432" height="82" rx="26"/><g class="lit"><rect x="8" y="8" width="104" height="66" rx="19" fill="#ffc83d"/></g>
<g class="ink">${tabs.map(([i, t], n) => `${icon(i, 8 + 104 * n + 39, 15, 27)}<text class="tab" x="${60 + 104 * n}" y="64">${t}</text>`).join('')}</g>
${tabs.map(([i, t], n) => `<g class="on on${n}" style="${late(n)}"><rect x="${22 + 104 * n}" y="13" width="76" height="56" fill="#ffc83d"/>${icon(i, 8 + 104 * n + 39, 15, 27)}<text class="tab" x="${60 + 104 * n}" y="64">${t}</text></g>`).join('')}</g>
<path class="cord" d="M744 528Q788 634 904 608"/><path class="cord" d="M1068 530Q1022 634 904 608"/><path class="cord" d="M904 580V608" style="stroke-width:7"/>
${face('Hina', 664, 580, 132)}${face('Bilal', 1148, 582, 132, 1.4)}
${can(742, 516, 152, '#fbd9e6')}${can(1070, 518, -152, '#fde3c8')}
<g class="phone"><g transform="rotate(2.500 912 320) translate(${912 - P.w / 2} 44)">
<rect x="-1" y="6" width="${P.w + 2}" height="${P.h + 4}" rx="42" fill="#0a1230" opacity=".18" transform="translate(0 14)"/><rect width="${P.w}" height="${P.h}" rx="40" fill="#10162f"/><rect x="${P.w - 1}" y="120" width="4" height="56" rx="2" fill="#10162f"/>
<g transform="translate(${IN} ${IN})" clip-path="url(#glass)">${screens.map((s, i) => `<g ${over(i)}>${s}</g>`).join('\n')}<path d="M0 0H${sw * 0.62}L${sw * 0.12} ${sh}H0z" fill="#fff" opacity=".06"/></g><circle cx="${P.w / 2}" cy="21" r="6" fill="#10162f"/></g></g>
<g color="#1e2547" fill="#1e2547">${chip(0, 584, 176, 246, 'lock', 'End-to-end encrypted')}${chip(0, 1002, 300, 194, 'chats', '1,849 reactions')}${chip(1, 998, 176, 240, 'clock', 'Gone after 24 hours')}${chip(2, 998, 236, 262, 'letter', 'Letters that open later')}${chip(3, 566, 236, 256, 'lock', 'Locked on your device')}</g>
</g></svg>`;
  writeFileSync(here('../hero.svg'), svg.replace(/>\n+</g, '><'));
}

// ---------- message.svg: a message on its way ----------
{
  const T = 9, W = 1280, H = 560;
  // The locked parcel follows the string: Ali to the server, a pause inside, then the server to Sara.
  const col = [230, 640, 1050], line = 232;
  const caption = (n, title, rows) => `<text class="step" x="${col[n]}" y="426">${n + 1}. ${title}</text>${rows.map((r, i) => `<text class="body" x="${col[n]}" y="${458 + i * 27}">${r}</text>`).join('')}`;
  const bubble = (x, colour, text, name) => `<g class="${name}"><rect x="${x - 122}" y="318" width="244" height="56" rx="19" fill="${colour}"/><text class="said" x="${x}" y="354">${text}</text></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t d">
<title id="t">A message on its way</title>
<desc id="d">Ali's device locks the message, the server passes it on without being able to open it, and only Sara's device opens it.</desc>
<style>${FONT}
text{font-family:Baloo,system-ui,sans-serif;font-weight:500;text-anchor:middle;fill:#fff}.step{font-size:25px;font-weight:700}.body{font-size:19px;fill:#c3cbea}.said{font-size:21px;font-weight:600;fill:#1e2547}.code{font:600 19px ui-monospace,Consolas,Menlo,monospace;fill:#ffd05c}.small{font-size:16px;font-weight:600;fill:#c3cbea}
.cord{fill:none;stroke:#f3ead2;stroke-width:4;stroke-linecap:round}
.go{animation:go ${T}s cubic-bezier(.45,.05,.4,1) infinite;opacity:0}@keyframes go{0%,10%{transform:translate(330px,236px) scale(.3);opacity:0}14%{transform:translate(352px,240px);opacity:1}24%{transform:translate(420px,248px) rotate(4deg)}38%{transform:translate(520px,226px);opacity:1}42%,56%{transform:translate(600px,220px) scale(.4);opacity:0}58%{transform:translate(690px,220px) scale(.4);opacity:0}62%{transform:translate(760px,226px);opacity:1}74%{transform:translate(860px,248px) rotate(-4deg)}84%{transform:translate(928px,240px);opacity:1}88%,100%{transform:translate(950px,236px) scale(.3);opacity:0}}
.from{animation:from ${T}s infinite;transform-box:fill-box;transform-origin:50% 50%}@keyframes from{0%,100%{transform:none}6%{transform:scale(1.070)}12%{transform:none}}
.to{animation:to ${T}s infinite;transform-box:fill-box;transform-origin:50% 50%}@keyframes to{0%,85%,100%{transform:none}90%{transform:scale(1.090)}95%{transform:none}}
.server{animation:server ${T}s infinite;transform-box:fill-box;transform-origin:50% 100%}@keyframes server{0%,41%,60%,100%{transform:none}46%{transform:scale(1.030,.97)}52%{transform:scale(.985,1.020)}}
.led{animation:led 1.200s steps(2) infinite}@keyframes led{50%{fill:#2f7d5a}}
${FACE}${CALM}</style>
<defs><clipPath id="all"><rect width="${W}" height="${H}" rx="30"/></clipPath><linearGradient id="n" x2="0" y2="1"><stop stop-color="#18225a"/><stop offset="1" stop-color="#131b42"/></linearGradient></defs>
<g clip-path="url(#all)"><rect width="${W}" height="${H}" fill="url(#n)"/>
<g fill="#fff">${[[70, 50], [180, 96], [390, 44], [470, 118], [820, 60], [900, 130], [1210, 70], [1130, 34], [560, 36], [730, 34]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.6 : 2.2}" opacity=".6"/>`).join('')}</g>
<path class="cord" d="M334 ${line}Q430 270 540 222"/><path class="cord" d="M740 222Q850 270 946 ${line}"/>
<g class="go"><g transform="translate(-34 -26)"><rect width="68" height="52" rx="16" fill="#ffc83d"/><g fill="none" stroke="#1e2547" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" transform="translate(18 9) scale(1.340)">${ICON.lock}</g></g></g>
${face('You', col[0], 286, 176)}${face('Sara', col[2], 286, 176, 1.7)}
${can(326, 226, 100, '#cfe9f8')}${can(954, 226, -100, '#fbd5d1')}
<g class="server"><rect x="540" y="104" width="200" height="190" rx="30" fill="#3056d3"/><rect x="560" y="124" width="160" height="42" rx="13" fill="#2546b4"/><circle class="led" cx="582" cy="145" r="6" fill="#6fe0a4"/><circle cx="602" cy="145" r="6" fill="#ffc83d"/><path d="M640 145h58" stroke="#5f7fe6" stroke-width="6" stroke-linecap="round"/>
<g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"><path d="M598 214q12 10 24 0M658 214q12 10 24 0"/><path d="M630 244h20"/></g></g>
${bubble(col[0], '#cfe6fb', 'See you on Saturday', 'from')}<rect x="${col[1] - 122}" y="318" width="244" height="56" rx="19" fill="#0b1130" stroke="#46528a"/><text class="code" x="${col[1]}" y="352">q7Jx 0fKe 2vRm</text>${bubble(col[2], '#fbdbe7', 'See you on Saturday', 'to')}
${caption(0, 'Locked on Ali&#8217;s device', ['With a new random key for each', 'message. That key is locked again', 'for each person in the chat.'])}
${caption(1, 'Passed on by the server', ['It sees who writes to whom,', 'and when, but it cannot', 'open the message.'])}
${caption(2, 'Opened on Sara&#8217;s device', ['Only with her own key.', 'A message that was changed', 'on the way does not open.'])}
</g></svg>`;
  writeFileSync(here('../message.svg'), svg.replace(/>\n+</g, '><'));
}
