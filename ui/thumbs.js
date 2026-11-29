// Premade artwork. One number always draws the same picture: scene, palette and detail come from it.
const PALETTES = [ // [sky top, sky bottom, far, mid, near, light]
  ['#2b1055', '#f76b8a', '#7b3f8c', '#4b2571', '#241047', '#ffd9a0'],
  ['#0b3d63', '#7fd8e8', '#2f86a6', '#17607f', '#0a3147', '#fff3c9'],
  ['#ff9a56', '#ffe3a3', '#d9653b', '#a03d3a', '#5a2232', '#fffbe8'],
  ['#0d1b3e', '#3e5ba9', '#2b3f80', '#1a2a5e', '#0b1433', '#cfe6ff'],
  ['#14532d', '#c7e8a1', '#4f9a5b', '#2c6e45', '#12402b', '#fff6b8'],
  ['#3a0f2e', '#ff7043', '#a12a4e', '#6d1a45', '#350c2a', '#ffe0b5'],
  ['#1f2a44', '#e8a0bf', '#80648f', '#504a75', '#272b4b', '#fff0f5'],
  ['#004d4d', '#f2d388', '#2f8f83', '#14665f', '#053b3b', '#fffbe0']
];
const SCENES = 10;
let uid = 0;
function thumb(n) {
  n = Math.abs(Math.trunc(n)) || 1;
  let s = n * 2654435761 >>> 0;
  const R = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const r = (a, b) => +(a + R() * (b - a)).toFixed(1), p = PALETTES[Math.floor(n / SCENES) % PALETTES.length], id = 'g' + ++uid;
  const [A, B, far, mid, near, lit] = p;
  const rep = (k, f) => Array.from({ length: k }, (_, i) => f(i)).join('');
  const circ = (x, y, q, c, o = 1) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${c}" opacity="${o}"/>`;
  const path = (d, c, o = 1) => `<path d="${d}" fill="${c}" opacity="${o}"/>`;
  const rect = (x, y, w, h, c, o = 1, q = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${c}" opacity="${o}"/>`;
  const stars = k => rep(k, () => circ(r(0, 320), r(0, 120), r(.5, 1.5), lit, r(.4, 1)));
  const ridge = (y, h, steps, c) => { let d = `M0 200V${y}`; for (let i = 1; i <= steps; i++) d += `L${(i - .5) * 320 / steps + r(-12, 12)} ${y - r(h * .5, h)}L${i * 320 / steps} ${y + r(-6, 6)}`; return path(d + 'V200Z', c); };
  const hill = (y, h, c, o) => `<path d="M0 ${y}C${r(50, 90)} ${y - h} ${r(110, 150)} ${y + h} ${r(170, 190)} ${y}S${r(260, 290)} ${y - h} 320 ${y + r(-8, 8)}V200H0Z" fill="${c}" opacity="${o || 1}"/>`;
  const sun = (x, y, q) => circ(x, y, q * 1.7, lit, .16) + circ(x, y, q * 1.3, lit, .2) + circ(x, y, q, lit);
  const art = [
    () => stars(14) + sun(r(80, 240), r(60, 85), r(18, 28)) + ridge(135, 70, 4, far) + ridge(155, 55, 5, mid) + ridge(180, 40, 6, near),
    () => { const x = r(130, 200), y = r(80, 105), q = r(38, 52), t = r(-24, 24); return stars(45) + circ(r(20, 60), r(30, 60), r(6, 11), far) + `<g transform="rotate(${t} ${x} ${y})">` + circ(x, y, q, mid) + rep(3, i => `<ellipse cx="${x}" cy="${y - 14 + i * 14}" rx="${q * .9}" ry="4" fill="${far}" opacity=".7"/>`) + circ(x - q * .3, y - q * .3, q * .55, lit, .12) + `<ellipse cx="${x}" cy="${y}" rx="${q * 1.75}" ry="${q * .34}" fill="none" stroke="${lit}" stroke-width="5" opacity=".8"/><path d="M${x - q} ${y}A${q} ${q} 0 0 1 ${x + q} ${y}Z" fill="${mid}"/></g>`; },
    () => { const x = 160, q = r(44, 56); return stars(20) + circ(x, 104, q, lit) + rep(5, i => { const y = 92 + i * 10, w = Math.sqrt(Math.max(0, q * q - (y - 104) ** 2)); return rect(x - w, y, w * 2, 2 + i * 1.3, B); }) + rect(0, 130, 320, 70, near) + rep(13, i => `<path d="M160 130L${-320 + i * 80} 200" stroke="${B}" stroke-width="1.2" opacity=".8"/>`) + rep(6, i => `<path d="M0 ${131 + i * i * 2.6}H320" stroke="${B}" stroke-width="1.2" opacity=".8"/>`) + ridge(130, 34, 7, mid).replace('V200Z', 'V130Z').replace('M0 200', 'M0 130'); },
    () => sun(r(70, 250), r(62, 84), 24) + hill(118, 9, far, .9) + hill(138, 13, mid, .95) + hill(158, 16, near) + rep(9, () => `<path d="M${r(0, 290)} ${r(125, 190)}h${r(10, 34)}" stroke="${lit}" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>`),
    () => { const tree = (x, y, h, c) => rep(3, i => path(`M${x} ${y - h + i * h * .22}L${x - h * (.16 + i * .06)} ${y - h * .5 + i * h * .22}H${x + h * (.16 + i * .06)}Z`, c)) + rect(x - 1.5, y - h * .12, 3, h * .2, c); return sun(r(90, 230), 70, 22) + hill(140, 16, far) + rep(13, i => tree(i * 27 + r(-8, 8), 162, r(45, 70), mid)) + rect(0, 158, 320, 42, mid) + rep(8, i => tree(i * 46 + r(-12, 12), 200, r(70, 105), near)); },
    () => { const row = (y, c, w, lights) => rep(Math.ceil(320 / w) + 1, i => { const h = r(30, 85), x = i * w, W = w - 2; return rect(x, y - h, W, h + 90, c) + (lights ? rep(7, () => R() > .4 ? rect(x + r(3, W - 6), y - h + r(6, h + 20), 3, 4, lit, .9) : '') : ''); }); return stars(22) + circ(r(50, 270), r(36, 60), 17, lit) + row(140, far, 26) + row(162, mid, 32) + row(188, near, 38, 1); },
    () => circ(r(60, 260), r(45, 70), r(18, 26), lit) + hill(125, 18, far) + hill(148, 20, mid) + hill(174, 14, near) + (x => `<g fill="none" stroke="${near}" stroke-linecap="round" stroke-width="8"><path d="M${x} 176V108"/><path d="M${x} 150h-15v-20M${x} 138h15v-22" stroke-width="6"/></g>`)(r(60, 260)),
    () => { const c = [A, B, far, mid, near, lit]; return rep(40, i => { const x = i % 8 * 40, y = Math.floor(i / 8) * 40, a = c[Math.floor(R() * 6)], b = c[Math.floor(R() * 6)], k = Math.floor(R() * 5); return rect(x, y, 40.4, 40.4, a) + [path(`M${x} ${y}h40v40a40 40 0 0 1-40-40`, b), circ(x + 20, y + 20, 14, b), path(`M${x} ${y}L${x + 40} ${y + 40}H${x}Z`, b), path(`M${x} ${y + 20}a20 20 0 0 1 40 0Z`, b), circ(x + 20, y + 20, 18, b) + circ(x + 20, y + 20, 8, a)][k]; }); },
    () => stars(40) + rep(3, i => { const y = r(28, 62), k = r(18, 34), w = r(30, 55); return `<path d="M-10 ${y}C60 ${y - k} 110 ${y + k} 170 ${y}S280 ${y - k} 330 ${y + 8}V${y + w}C270 ${y + w - k} 220 ${y + w + k} 160 ${y + w}S50 ${y + w - k} -10 ${y + w + 14}Z" fill="${[B, lit, far][i]}" opacity="${[.5, .26, .5][i]}"/>`; }) + ridge(160, 46, 5, mid) + ridge(184, 26, 7, near),
    () => { const bal = (x, y, q) => `<g><path d="M${x - q * .55} ${y + q * .8}L${x - q * .22} ${y + q * 1.6}H${x + q * .22}L${x + q * .55} ${y + q * .8}" fill="none" stroke="${near}" stroke-width="1"/><path d="M${x} ${y - q}C${x + q * 1.35} ${y - q} ${x + q} ${y + q * .5} ${x + q * .4} ${y + q}H${x - q * .4}C${x - q} ${y + q * .5} ${x - q * 1.35} ${y - q} ${x} ${y - q}" fill="${mid}"/><path d="M${x} ${y - q}C${x + q * .6} ${y - q} ${x + q * .4} ${y + q * .6} ${x + q * .16} ${y + q}H${x - q * .16}C${x - q * .4} ${y + q * .6} ${x - q * .6} ${y - q} ${x} ${y - q}" fill="${lit}"/><rect x="${x - q * .22}" y="${y + q * 1.55}" width="${q * .44}" height="${q * .32}" rx="2" fill="${near}"/></g>`; const cloud = () => { const x = r(0, 270), y = r(20, 110); return `<g fill="${lit}" opacity=".5"><ellipse cx="${x + 20}" cy="${y}" rx="30" ry="8"/><circle cx="${x + 12}" cy="${y - 5}" r="10"/><circle cx="${x + 28}" cy="${y - 7}" r="13"/></g>`; }; return rep(4, cloud) + hill(160, 14, far) + hill(178, 10, mid) + bal(r(40, 90), r(84, 100), 16) + bal(r(160, 200), r(58, 74), 34) + bal(r(255, 285), r(44, 80), 12); }
  ][n % SCENES]();
  return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${A}"/><stop offset="1" stop-color="${B}"/></linearGradient></defs><rect width="320" height="200" fill="url(#${id})"/>${art}</svg>`;
}
const randomThumb = () => Math.floor(Math.random() * 999998) + 1;
// A spread that shows every scene once before repeating.
const thumbChoices = k => { const off = Math.floor(Math.random() * SCENES); return Array.from({ length: k }, (_, i) => (Math.floor(Math.random() * 99998) + 1) * SCENES + (off + i) % SCENES); };
if (typeof module !== 'undefined') module.exports = { thumb, thumbChoices, randomThumb };
