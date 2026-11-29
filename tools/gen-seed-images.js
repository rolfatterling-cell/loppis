// Ritar demobilder (skyltfönster och produktbilder) som PNG med Playwright.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '../app/assets/seed');
fs.mkdirSync(out, { recursive: true });

const items = {
  tomte: (s=1) => `<g transform="scale(${s})"><ellipse cx="0" cy="95" rx="55" ry="10" fill="#0003"/><path d="M-45 90 Q-50 20 0 15 Q50 20 45 90Z" fill="#c62828"/><circle cx="0" cy="0" r="30" fill="#f1c7a3"/><path d="M-32 5 Q0 75 32 5 Q20 30 0 32 Q-20 30 -32 5Z" fill="#fafafa"/><path d="M-34 -8 L0 -95 L34 -8Z" fill="#d32f2f"/><circle cx="0" cy="-95" r="9" fill="#fff"/><rect x="-36" y="-14" width="72" height="12" rx="6" fill="#fff"/><circle cx="-10" cy="-2" r="3" fill="#333"/><circle cx="10" cy="-2" r="3" fill="#333"/></g>`,
  angel: (s=1) => `<g transform="scale(${s})"><ellipse cx="0" cy="95" rx="50" ry="9" fill="#0003"/><ellipse cx="-38" cy="10" rx="30" ry="45" fill="#e3f2fd" stroke="#bbdefb" stroke-width="3"/><ellipse cx="38" cy="10" rx="30" ry="45" fill="#e3f2fd" stroke="#bbdefb" stroke-width="3"/><path d="M-35 92 L0 -10 L35 92Z" fill="#fff" stroke="#ddd" stroke-width="2"/><circle cx="0" cy="-30" r="22" fill="#f6d2b0"/><path d="M-22 -35 Q0 -62 22 -35 Q22 -20 18 -15 L-18 -15 Q-22 -20 -22 -35Z" fill="#f9a825"/><ellipse cx="0" cy="-62" rx="22" ry="6" fill="none" stroke="#fbc02d" stroke-width="5"/></g>`,
  lucia: (s=1) => `<g transform="scale(${s})"><ellipse cx="0" cy="95" rx="45" ry="9" fill="#0003"/><path d="M-32 92 L-14 -8 L14 -8 L32 92Z" fill="#fff" stroke="#ddd" stroke-width="2"/><rect x="-16" y="20" width="32" height="8" fill="#c62828"/><circle cx="0" cy="-25" r="20" fill="#f6d2b0"/><path d="M-20 -30 Q0 -50 20 -30 L22 0 L-22 0Z" fill="#fdd835" opacity=".9"/><circle cx="0" cy="-25" r="20" fill="#f6d2b0" opacity=".95"/><rect x="-24" y="-48" width="48" height="7" rx="3" fill="#388e3c"/>${[-18,-6,6,18].map(x=>`<rect x="${x-3}" y="-66" width="6" height="18" fill="#fff"/><ellipse cx="${x}" cy="-71" rx="4" ry="6" fill="#ffb300"/>`).join('')}</g>`,
  lampglas: (s=1) => `<g transform="scale(${s})"><ellipse cx="0" cy="80" rx="60" ry="10" fill="#0003"/><path d="M-20 -70 L20 -70 L25 -55 Q70 -20 70 60 Q70 78 0 80 Q-70 78 -70 60 Q-70 -20 -25 -55Z" fill="#b3e5fc" opacity=".75" stroke="#4fc3f7" stroke-width="3"/><path d="M-45 0 Q-40 -30 -15 -45" stroke="#fff" stroke-width="8" fill="none" opacity=".8" stroke-linecap="round"/><path d="M-70 55 Q0 70 70 55" stroke="#4fc3f7" stroke-width="3" fill="none"/></g>`,
  vinkelslip: (s=1) => `<g transform="scale(${s})"><ellipse cx="0" cy="55" rx="85" ry="10" fill="#0003"/><rect x="-80" y="-10" width="120" height="40" rx="18" fill="#1565c0"/><rect x="-80" y="-4" width="40" height="28" rx="10" fill="#263238"/><circle cx="55" cy="10" r="42" fill="#90a4ae" stroke="#455a64" stroke-width="5"/><circle cx="55" cy="10" r="8" fill="#37474f"/><rect x="10" y="-40" width="12" height="35" rx="5" fill="#263238"/><path d="M30 -32 A45 45 0 0 1 98 10" stroke="#ff7043" stroke-width="7" fill="none"/></g>`,
  palm: (s=1) => `<g transform="scale(${s})"><ellipse cx="0" cy="98" rx="50" ry="9" fill="#0003"/><path d="M-38 40 L38 40 L28 98 L-28 98Z" fill="#a1683a"/><rect x="-42" y="32" width="84" height="12" rx="4" fill="#8d5524"/><path d="M0 35 Q-4 -10 2 -40" stroke="#6d4c41" stroke-width="8" fill="none"/>${[[-80,-50],[80,-45],[-60,-95],[55,-95],[0,-110],[-90,0],[90,5]].map(([x,y])=>`<path d="M2 -40 Q${x/2} ${y-20} ${x} ${y}" stroke="#2e7d32" stroke-width="14" fill="none" stroke-linecap="round"/>`).join('')}</g>`,
};

const scene = (bg, placed) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient>
<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b07a4a"/><stop offset="1" stop-color="#7a4f2a"/></linearGradient></defs>
<rect width="1200" height="800" fill="url(#w)"/>
${Array.from({length:12},(_,i)=>`<rect x="${i*100}" y="0" width="2" height="520" fill="#0000000d"/>`).join('')}
<rect x="80" y="70" width="260" height="170" fill="#fff8" stroke="#8d6e63" stroke-width="8"/><path d="M95 225 L170 150 L230 200 L280 160 L325 225Z" fill="#81c784"/>
<rect x="0" y="520" width="1200" height="280" fill="url(#t)"/><rect x="0" y="515" width="1200" height="14" fill="#5d3a1a"/>
${Array.from({length:8},(_,i)=>`<path d="M0 ${560+i*30} Q600 ${550+i*30} 1200 ${565+i*30}" stroke="#0000001a" stroke-width="2" fill="none"/>`).join('')}
${placed.map(([k,x,y,s])=>`<g transform="translate(${x},${y})">${items[k](s)}</g>`).join('')}
</svg>`;

const product = (k, bg) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="-200 -200 400 400"><rect x="-200" y="-200" width="400" height="400" fill="${bg}"/><g transform="translate(0,0)">${items[k](1.5)}</g></svg>`;

const scenes = {
  'table-julbordet': scene(['#f3e5d0','#e8d4b8'], [['tomte',220,470,1.6],['angel',480,480,1.5],['lucia',720,480,1.5],['lampglas',980,520,1.4]]),
  'table-kiruna': scene(['#dfe9f2','#c9d8e6'], [['tomte',350,470,1.6],['vinkelslip',800,560,1.6]]),
  'table-kumla': scene(['#e6efe3','#d3e2cf'], [['palm',260,430,1.6],['tomte',620,470,1.5],['vinkelslip',940,560,1.5]]),
};
const prods = { tomte:'#fff3e0', angel:'#e3f2fd', lucia:'#fce4ec', lampglas:'#e0f7fa', vinkelslip:'#eceff1', palm:'#e8f5e9' };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, svg] of Object.entries(scenes)) {
    await p.setViewportSize({ width: 1200, height: 800 });
    await p.setContent(`<body style="margin:0">${svg}</body>`);
    await p.screenshot({ path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 82 });
  }
  for (const [k, bg] of Object.entries(prods)) {
    await p.setViewportSize({ width: 480, height: 480 });
    await p.setContent(`<body style="margin:0">${product(k, bg)}</body>`);
    await p.screenshot({ path: path.join(out, 'p-' + k + '.jpg'), type: 'jpeg', quality: 82 });
  }
  await b.close();
  console.log('ok');
})();
