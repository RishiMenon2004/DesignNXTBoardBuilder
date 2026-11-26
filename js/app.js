(() => {
'use strict';
const {PDFDocument, PDFName, PDFString, cmyk, pushGraphicsState, popGraphicsState, concatTransformationMatrix, drawObject, rectangle, clip, endPath} = PDFLib;

/* =====================================================================
   TEMPLATE SPEC: measured from 202512_DesigNXTGrid.ai (all units = pt,
   origin = top-left of TRIM, y grows downward)
   ===================================================================== */
const W = 1080, H = 2160;                 // 15 × 30 in trim
const BL = 8.50394;                       // 3 mm bleed
const PW = W + 2 * BL, PH = H + 2 * BL;   // 1097.01 × 2177.01 page
const CW = 180, NC = 6;                   // 6 columns × 2.5 in
const BAND_UNITS = [1, 2, 1, 2, 1, 2, 2, 1];  // 8 bands, 12 modules of 2.5 in
const BY = [0]; BAND_UNITS.forEach(u => BY.push(BY[BY.length - 1] + u * 180));
const NB = BAND_UNITS.length;
// fixed profile column; the photo can optionally extend up into the top row (cols 1–2)
const PROF = () => ({c0: 0, c1: 1, b0: S.profile.photoTall ? 0 : 1, b1: 4});
const PHOTO = () => S.profile.photoTall ? {x: 0, y: 0, w: 360, h: 540} : {x: 0, y: 180, w: 360, h: 360};
const PANEL_R = {x: 0, y: 540, w: 360, h: 720};
const PUNCH_CELLS = [[0, 0], [5, 0]];                  // [col, band]
const PUNCH_HOLES = [{x: 54.35, y: 58.70}, {x: 1025.24, y: 58.35}];
const ZONES = [
  {id: 'top',    label: 'Top row (cols 2–5)',          color: '#f0a43a', cells: [[1,0],[2,0],[3,0],[4,0]]},
  {id: 'mid',    label: 'Column next to profile',      color: '#e5604f', cells: [[2,1],[2,2],[2,3],[2,4]]},
  {id: 'right',  label: 'Right column',                color: '#3fae6a', cells: [[5,1],[5,2],[5,3],[5,4],[5,5],[5,6],[5,7]]},
  {id: 'bottom', label: 'Bottom row (cols 1–5)',       color: '#4a8fd6', cells: [[0,7],[1,7],[2,7],[3,7],[4,7]]},
];
// EIL board palette: CMYK (0–1) goes into the PDF, hex is the on-screen preview
const SWATCHES = [
  {name: 'Lime',      city: 'Paris',     c: [.17, 0, .62, 0],  hex: '#E1E47F'},
  {name: 'Sand',      city: 'Mumbai',    c: [0, .15, .55, 0],  hex: '#FCDD88'},
  {name: 'Teal',      city: 'São Paulo', c: [.40, 0, .30, 0],  hex: '#ABDBC6'},
  {name: 'Sky',       city: 'Marseille', c: [.42, .10, 0, 0],  hex: '#9DC6E5'},
  {name: 'Salmon',    city: 'Kolkata',   c: [0, .55, .40, 0],  hex: '#F48D88'},
  {name: 'Violet',    city: 'New Delhi', c: [.45, .43, 0, 0],  hex: '#9C91D0'},
  {name: 'Tangerine', city: 'Shanghai',  c: [0, .40, .50, 0],  hex: '#F7AE83'},
  {name: 'Rose',      city: 'Bengaluru', c: [.23, .48, 0, 0],  hex: '#CC99CC'},
  {name: 'Aqua',      city: 'Dubai',     c: [.48, 0, .22, 0],  hex: '#73FCEA'},
];
const DEF_PANEL = 1, DEF_BG = 3;
const INK = [.695, .672, .637, .738];   // text colour in template
const BLK = [.75, .679, .671, .901];    // rule + LOOKING FOR bar
const WHITE = [0, 0, 0, 0];
const QR_SIZE = 113.386;                // 4 × 4 cm on print
const TY = {
  bar:  {x: 23.19, y: 560.86, w: 336.81, h: 37.5},
  rule: {x: 23.19, y: 596.12, w: 336.81, h: 4.5},
  look: {x: 23.19, y: 598.36, w: 336.81, h: 37.5},      // full-width black bar
  nameX: 33.80, nameY: 588.71, nameSize: 20, nameMaxW: 288,   // name stops before the sticker (about 20–21 capitals)
  lookX: 33.80, lookY: 623.71, lookSize: 14, valX: 154.87,
  bodyX: 33.80, bodyY: 668.71, bodySize: 15, lead: 20, paraGap: 15, bodyW: 312,
  qr: {x: 31.28, y: 1218.39 - QR_SIZE, s: QR_SIZE, pad: 3.75 * QR_SIZE / 82.5},  // grows up/right from the old bottom-left corner
  scanX: 33.68, scanY: 1241.45, scanSize: 16,
};
TY.bodyMaxBase = TY.qr.y - 23.9;
const LOOKING = {PLACEMENT: 'PLACEMENT', INTERNSHIP: '4 – 6 MONTH INTERNSHIP'};
// Programme stickers: fixed colours (sampled from the supplied artwork), position A on the photo corner
const STICKER = {cx: 380, cy: 510, d: 160};   // centred on the photo's right edge, so long names fit
const STICKERS = {
  VC:  {label: 'Visual Comm.',           hex: '#A6D8C0', c: [.43, 0, .28, 0],  lines: [['VISUAL', -.0457, -.0006], ['COMM.', .1248, 0]]},
  DPD: {label: 'Digital Product Design', hex: '#A0C9EC', c: [.44, .10, 0, 0],  lines: [['DIGITAL', -.1329, .0037], ['PRODUCT', .0402, .0043], ['DESIGN', .2132, 0]]},
  GAD: {label: 'Game Art Design',        hex: '#F0B986', c: [.05, .31, .50, 0], lines: [['GAME', -.1329, -.0216], ['ART', .0389, -.0006], ['DESIGN', .2132, -.0007]]},
  PG:  {label: 'Post Graduate',          hex: '#EEC1CD', c: [.02, .32, .05, 0], lines: [['POST', -.0464, .0037], ['GRADUATE', .1267, 0]]},
};
const STICKER_FONT = 23.15 * STICKER.d / 160;
function stickerPath(cx, cy, d, flipY) {   // 18-lobe scallop measured from the artwork
  const R = d / 2, pts = [];
  for (let i = 0; i < 360; i++) { const t = i / 360 * 2 * Math.PI, r = R * (0.9737 + 0.0306 * Math.cos(18 * t)); pts.push([cx + r * Math.cos(t), cy + (flipY ? -1 : 1) * r * Math.sin(t)]); }
  return 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z';
}
const RECRUITER_MSG = "Hi, I'm [Recruiters Name] from [Company Name]. Please share your DesigNXT portfolio link for us to review your work further.";
const MIN_BLOCKS = 4, MAX_BLOCKS = 9;
const PPI_WARN = 150, PPI_MAX = 600;   // images keep their original pixels; only sources above 600 ppi are reduced

// Layout gallery: [c0, c1, b0, b1, 'c' = solid colour block]; columns 0–5, rows (bands) 0–7
const PRESETS = [
  {name: 'Blank',          blocks: []},
  {name: 'Split Rows',     blocks: [[0,5,0,0],[2,5,1,2],[2,3,3,4],[4,5,3,4],[0,1,5,5],[2,3,5,5],[4,5,5,5],[0,3,6,7],[4,5,6,7]]},
  {name: 'Banner Stack',   blocks: [[0,5,0,0],[2,3,1,1],[4,5,1,1],[2,5,2,2],[2,3,3,4],[4,5,3,4],[0,5,5,5],[0,2,6,7],[3,5,6,7]]},
  {name: 'Gallery Strip',  blocks: [[0,5,0,0],[2,3,1,2],[4,5,1,2],[2,5,3,3],[2,3,4,5],[4,5,4,5],[0,1,5,6],[2,5,6,6],[0,5,7,7]]},
  {name: 'Grid Four',      blocks: [[0,5,0,0],[2,5,1,1],[2,3,2,3],[4,5,2,3],[2,3,4,5],[4,5,4,5],[0,1,5,7],[2,5,6,7]]},
  {name: 'Tall Portrait',  tall: true, blocks: [[2,5,0,1],[2,5,2,3],[2,5,4,5],[0,1,5,7],[2,5,6,7]]},
  {name: 'Framed Mosaic',  blocks: [[0,5,0,0],[2,3,1,1],[4,5,1,1],[2,5,2,4],[0,1,5,5],[2,5,5,5],[0,3,6,6],[4,5,6,6],[0,5,7,7]]},
  {name: 'Stacked Panels', blocks: [[0,1,0,0,'c'],[2,5,0,1],[2,5,2,3],[2,5,4,4],[0,5,5,5],[0,1,6,7],[2,5,6,7]]},
  {name: 'Halves',         blocks: [[0,5,0,0],[2,5,1,1],[2,5,2,2],[2,5,3,4],[0,2,5,5],[3,5,5,5],[0,2,6,6],[3,5,6,6],[0,5,7,7]]},
];

/* ============================== helpers ============================== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cmyk2rgb = c => { const [C,M,Y,K] = c; const f = v => Math.round(255 * (1 - v) * (1 - K)); return `rgb(${f(C)},${f(M)},${f(Y)})`; };
const swRGB = i => { const s = SWATCHES[i] || SWATCHES[0]; return s.proofHex || s.hex; };
const stRGB = st => st.proofHex || st.hex;
const swC = i => (SWATCHES[i] || SWATCHES[0]).c;
let INK_RGB = cmyk2rgb(INK), BLK_RGB = cmyk2rgb(BLK);
function srgbCtx(cv, opts) {
  try { return cv.getContext('2d', Object.assign({colorSpace: 'srgb'}, opts || {})) || cv.getContext('2d'); }
  catch (e) { return cv.getContext('2d'); }
}
function b64u8(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function hexToRgb(h) { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || ''); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [17, 17, 17]; }
function darkenHex(h, k = 0.52) { const [r, g, b] = hexToRgb(h); return '#' + [r, g, b].map(v => Math.round(v * k).toString(16).padStart(2, '0')).join(''); }
function mixHex(h1, h2, t) {
  const a = hexToRgb(h1), b = hexToRgb(h2);
  return '#' + [0, 1, 2].map(i => Math.round(a[i] * (1 - t) + b[i] * t).toString(16).padStart(2, '0')).join('');
}
let lastThemeKey = '';
function syncPageTheme() {
  const panelHex = swRGB(S.profile.panel), bgHex = swRGB(S.bg), stKey = S.profile.sticker || '';
  const key = panelHex + '|' + bgHex + '|' + stKey;
  if (key === lastThemeKey) return;
  lastThemeKey = key;
  const root = document.documentElement.style;
  root.setProperty('--highlight', panelHex);
  root.setProperty('--accent', darkenHex(bgHex, 0.56));
  root.setProperty('--accent-soft', mixHex('#ffffff', bgHex, 0.28));
  root.setProperty('--canvas', mixHex('#ECEAE5', bgHex, 0.14));
  root.setProperty('--surface', mixHex('#F4F3EF', panelHex, 0.08));
  if (typeof refreshLayoutThumbs === 'function') refreshLayoutThumbs();
}
let toastT;
function toast(msg, ms = 2800) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
const tick = () => new Promise(r => setTimeout(r, 16));

/* ============================== fonts ============================== */
const FONT_BOOK = b64u8(FONT_BOOK_B64), FONT_BOLD = b64u8(FONT_BOLD_B64);
const fkBook = fontkit.create(FONT_BOOK), fkBold = fontkit.create(FONT_BOLD);
const tw = (font, s, size) => s ? font.layout(s).advanceWidth / font.unitsPerEm * size : 0;
TY.valX = TY.lookX + tw(fkBold, 'LOOKING FOR ', TY.lookSize);   // value follows on the same line, one space after the label
try {
  document.fonts.add(new FontFace('EIL Sans', FONT_BOOK.slice().buffer, {weight: '400'}));
  document.fonts.add(new FontFace('EIL Sans', FONT_BOLD.slice().buffer, {weight: '700'}));
  document.fonts.load('15px "EIL Sans"').then(() => document.fonts.load('bold 15px "EIL Sans"')).then(() => render());
} catch (e) { console.warn(e); }

/* ============================== state ============================== */
const IMGS = new Map();   // id -> {id,name,url,w,h,blob,el,kind}
let S = {
  v: 3,
  profile: {name: '', looking: 'PLACEMENT', sticker: null, bio: '', web: '', cc: '91', phone: '', panel: DEF_PANEL, photo: null, photoTall: false},
  bg: DEF_BG, blocks: [], parked: [], library: [], nextId: 1, pdfMode: 'raw', colorMode: 'cmyk',
};
const imUrl = im => S.colorMode === 'rgb' ? (im.urlRgb || im.url) : (im.urlCmyk || im.url);
const imPrev = im => S.colorMode === 'rgb' ? (im.prevRgb || im.prev) : (im.prevCmyk || im.prev);
let sel = null;           // {kind:'block', id} | {kind:'photo'}
let drag = null;
const view = {grid: true, zones: false, trim: true};

/* ============================== geometry ============================== */
const blockRect = b => ({x: b.c0 * CW, y: BY[b.b0], w: (b.c1 - b.c0 + 1) * CW, h: BY[b.b1 + 1] - BY[b.b0]});
function bleedRect(r) {
  let {x, y, w, h} = r;
  if (x <= 0) { w += BL + x; x = -BL; }
  if (y <= 0) { h += BL + y; y = -BL; }
  if (x + w >= W) w = W + BL - x;
  if (y + h >= H) h = H + BL - y;
  return {x, y, w, h};
}
function place(img, r, zoom, fx, fy) {
  const s = Math.max(r.w / img.w, r.h / img.h) * zoom;
  const w = img.w * s, h = img.h * s;
  return {x: r.x + (r.w - w) * fx, y: r.y + (r.h - h) * fy, w, h, s};
}
function setImgZoom(obj, img, r, newZoom) {
  const p0 = place(img, r, obj.zoom, obj.fx, obj.fy);
  const ux = (r.x + r.w / 2 - p0.x) / p0.w;
  const uy = (r.y + r.h / 2 - p0.y) / p0.h;
  obj.zoom = clamp(newZoom, 1, 4);
  const s1 = Math.max(r.w / img.w, r.h / img.h) * obj.zoom;
  const w1 = img.w * s1, h1 = img.h * s1;
  if (r.w - w1 < -0.01) obj.fx = clamp((r.w / 2 - ux * w1) / (r.w - w1), 0, 1);
  if (r.h - h1 < -0.01) obj.fy = clamp((r.h / 2 - uy * h1) / (r.h - h1), 0, 1);
}
const pxAt = (r, ppi) => [Math.round(r.w / 72 * ppi), Math.round(r.h / 72 * ppi)];   // image size needed for a box (bleed included)
const ppiOf = (img, r, zoom) => 72 / (Math.max(r.w / img.w, r.h / img.h) * zoom);
const bandAt = y => { for (let b = 0; b < NB; b++) if (y < BY[b + 1]) return b; return NB - 1; };
const cellAt = p => (p.x < 0 || p.y < 0 || p.x >= W || p.y >= H) ? null : {c: clamp(Math.floor(p.x / CW), 0, NC - 1), b: bandAt(p.y)};
const inProfile = (c, b) => c >= PROF().c0 && c <= PROF().c1 && b >= PROF().b0 && b <= PROF().b1;
const inR = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
const blockById = id => S.blocks.find(b => b.id === id);
const coversPunch = b => PUNCH_CELLS.some(([c, bb]) => c >= b.c0 && c <= b.c1 && bb >= b.b0 && bb <= b.b1);
const cellsOf = b => { const o = []; for (let bb = b.b0; bb <= b.b1; bb++) for (let c = b.c0; c <= b.c1; c++) o.push([c, bb]); return o; };

function occupancy(blocks) {
  const g = Array.from({length: NB}, () => Array(NC).fill(null));
  for (let b = PROF().b0; b <= PROF().b1; b++) for (let c = PROF().c0; c <= PROF().c1; c++) g[b][c] = 'P';
  blocks.forEach(bk => cellsOf(bk).forEach(([c, b]) => { g[b][c] = bk.id; }));
  return g;
}
function fitsFree(rect, ignoreId) {
  for (let b = rect.b0; b <= rect.b1; b++) for (let c = rect.c0; c <= rect.c1; c++) {
    if (inProfile(c, b)) return false;
    if (S.blocks.some(k => k.id !== ignoreId && c >= k.c0 && c <= k.c1 && b >= k.b0 && b <= k.b1)) return false;
  }
  return true;
}
function sortBlocks() { S.blocks.sort((a, b) => a.b0 - b.b0 || a.c0 - b.c0); }
function newBlock(c0, c1, b0, b1, extra = {}) {
  const b = {id: 'b' + (S.nextId++), c0, c1, b0, b1, type: 'image', img: null, zoom: 1, fx: .5, fy: .5, color: S.profile.panel, ...extra};
  return b;
}

/* ============================== text layout ============================== */
function wrap(text, font, size, maxW) {
  const words = text.split(/\s+/).filter(Boolean), lines = [];
  let cur = '';
  const push = w => {
    if (tw(font, w, size) <= maxW) return w;
    let part = '';                                 // over-long word (e.g. URL): break by character
    for (const ch of w) { if (tw(font, part + ch, size) > maxW) { lines.push(part); part = ch; } else part += ch; }
    return part;
  };
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (tw(font, t, size) <= maxW) cur = t;
    else { if (cur) lines.push(cur); cur = push(w); }
  }
  if (cur) lines.push(cur);
  return lines;
}
const cleanWeb = s => s.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
function layoutBody(bio, web) {
  const paras = bio.split(/\n/).map(s => s.trim()).filter(Boolean);
  if (cleanWeb(web)) paras.push(cleanWeb(web));
  const out = []; let y = TY.bodyY - TY.lead - TY.paraGap;
  paras.forEach((p, i) => {
    y += TY.paraGap;
    wrap(p, fkBook, TY.bodySize, TY.bodyW).forEach(t => { y += TY.lead; out.push({t, y}); });
  });
  const lastY = out.length ? out[out.length - 1].y : TY.bodyY - TY.lead;
  return {lines: out, lastY, fits: lastY <= TY.bodyMaxBase + .01};
}
const nameText = () => S.profile.name.trim().replace(/\s+/g, ' ').toUpperCase();
const lookText = () => LOOKING[S.profile.looking] || LOOKING.PLACEMENT;

/* ============================== QR ============================== */
function phoneDigits() { return {cc: S.profile.cc.replace(/\D/g, ''), n: S.profile.phone.replace(/\D/g, '')}; }
// WhatsApp number: country code (1–3 digits) + exactly 10 digits; Indian (+91) mobiles must start with 6–9
function phoneProblem() {
  const {cc, n} = phoneDigits();
  if (!n) return 'Enter your 10-digit WhatsApp number to generate the QR.';
  if (cc.length < 1 || cc.length > 3) return 'Add a country code (e.g. 91).';
  if (n.length !== 10) return `Enter exactly 10 digits (you have ${n.length}).`;
  if (cc === '91' && !/^[6-9]/.test(n)) return 'Indian mobile numbers start with 6, 7, 8 or 9.';
  return '';
}
function phoneValid() { return !phoneProblem(); }
// keep only the 10-digit mobile number from whatever was typed or pasted (+91 98765 43210, 098765…, 91-98765…)
function cleanPhone(raw, cc) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length > 10 && cc && d.startsWith(cc) && d.length - cc.length >= 10) d = d.slice(cc.length);
  if (d.length > 10 && d.startsWith('0')) d = d.replace(/^0+/, '');
  return d.slice(0, 10);
}
let qrCache = {key: null, qr: null};
function getQR() {
  if (!phoneValid()) return null;
  const {cc, n} = phoneDigits();
  const url = `https://wa.me/${cc}${n}?text=${encodeURIComponent(RECRUITER_MSG)}`;
  if (qrCache.key === url) return qrCache.qr;
  const q = qrcode(0, 'L'); q.addData(url, 'Byte'); q.make();
  qrCache = {key: url, qr: q}; return q;
}
function qrRuns(q) {        // merge horizontal runs of dark modules
  const n = q.getModuleCount(), runs = [];
  for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (q.isDark(r, c)) { let s = c; while (c < n && q.isDark(r, c)) c++; runs.push([s, r, c - s]); } else c++; } }
  return {n, runs};
}

/* ============================== rules ============================== */
function touching(a, b) {
  const ra = blockRect(a), rb = blockRect(b);
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0;
  const hx = (ra.x + ra.w === rb.x || rb.x + rb.w === ra.x) && ov(ra.y, ra.y + ra.h, rb.y, rb.y + rb.h);
  const vy = (ra.y + ra.h === rb.y || rb.y + rb.h === ra.y) && ov(ra.x, ra.x + ra.w, rb.x, rb.x + rb.w);
  return hx || vy;
}
function evaluate() {
  const R = [], blocks = S.blocks, g = occupancy(blocks), p = S.profile;
  const add = (level, title, detail, group) => R.push({level, title, detail, group});
  const num = id => blocks.findIndex(b => b.id === id) + 1;

  // Rule 01: each marked area used
  const miss = ZONES.filter(z => !z.cells.some(([c, b]) => g[b][c] && g[b][c] !== 'P'));
  add(miss.length ? 'err' : 'ok', 'Rule 01 · Every marked area is used', miss.length ? 'Missing: ' + miss.map(z => z.label).join(', ') : 'Top, beside-profile, right and bottom areas all used.', 'rules');

  // Rule 02: connected
  const nodes = [{...PROF(), id: 'P'}, ...blocks];
  const seen = new Set(['P']), q = [nodes[0]];
  while (q.length) { const a = q.shift(); nodes.forEach(n => { if (!seen.has(n.id) && touching(a, n)) { seen.add(n.id); q.push(n); } }); }
  const loose = blocks.filter(b => !seen.has(b.id));
  add(loose.length ? 'err' : 'ok', 'Rule 02 · No disconnected blocks', loose.length ? 'Not connected: block ' + loose.map(b => num(b.id)).join(', ') : 'All blocks connect to the main layout.', 'rules');

  // Rule 03: no holes (empty pockets not open to the board edge)
  const reach = Array.from({length: NB}, () => Array(NC).fill(false)), st = [];
  for (let b = 0; b < NB; b++) for (let c = 0; c < NC; c++) if (!g[b][c] && (b === 0 || b === NB - 1 || c === 0 || c === NC - 1)) { reach[b][c] = true; st.push([c, b]); }
  while (st.length) { const [c, b] = st.pop(); [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dc, db]) => { const cc = c + dc, bb = b + db; if (cc >= 0 && cc < NC && bb >= 0 && bb < NB && !g[bb][cc] && !reach[bb][cc]) { reach[bb][cc] = true; st.push([cc, bb]); } }); }
  const holes = []; for (let b = 0; b < NB; b++) for (let c = 0; c < NC; c++) if (!g[b][c] && !reach[b][c]) holes.push([c, b]);
  add(holes.length ? 'err' : 'ok', 'Rule 03 · No holes inside the layout', holes.length ? `${holes.length} enclosed empty cell${holes.length > 1 ? 's' : ''} (shown in red). Extend a block to fill.` : 'No enclosed gaps.', 'rules');

  // Rule 04: 4 to 9 blocks
  const n = blocks.length;
  add(n >= MIN_BLOCKS && n <= MAX_BLOCKS ? 'ok' : 'err', `Rule 04 · ${MIN_BLOCKS}–${MAX_BLOCKS} shape blocks`, `You have ${n} block${n === 1 ? '' : 's'}.` + (n < MIN_BLOCKS ? ` Add ${MIN_BLOCKS - n} more.` : n > MAX_BLOCKS ? ` Merge or remove ${n - MAX_BLOCKS}.` : ''), 'rules');

  // Rule 05: punch-hole corners solid colour, nothing important there
  // (advisory only: export is allowed; a hole may land on an image)
  const pb = blocks.filter(b => b.type === 'image' && coversPunch(b)).map(b => 'block ' + num(b.id));
  if (p.photoTall) pb.unshift('your photo');
  add(pb.length ? 'warn' : 'ok', 'Rule 05 · Punch-hole corners', pb.length ? `A punch hole will go through ${pb.join(' and ')} (top corner${pb.length > 1 ? 's' : ''}). Allowed, but keep faces/text away from the dot.` : 'Both top corners are solid colour with no content.', 'rules');

  // Rule 06: bleed (handled automatically)
  add('ok', 'Rule 06 · 3 mm bleed, content inside trim', 'Edge images and colours extend into the bleed automatically; no white edges, no print marks.', 'rules');

  // Content checks
  if (!p.photo || !IMGS.get(p.photo.img)) add('err', 'Profile photo', 'Upload your professional face shot.', 'content');
  else { const ppi = ppiOf(IMGS.get(p.photo.img), bleedRect(PHOTO()), p.photo.zoom); add(ppi < PPI_WARN ? 'warn' : 'ok', 'Profile photo', ppi < PPI_WARN ? `Low resolution (~${Math.round(ppi)} ppi). Use a larger photo if you can.` : `~${Math.round(Math.min(ppi, 999))} ppi`, 'content'); }
  const nameLong = tw(fkBold, nameText(), TY.nameSize) > TY.nameMaxW + .01;
  add(nameText() && !nameLong ? 'ok' : 'err', 'Name', !nameText() ? 'Add your name.' : nameLong ? 'Too long, it would run under the sticker. Use a shorter form.' : nameText(), 'content');
  add('ok', 'Looking for', lookText(), 'content');
  add(STICKERS[p.sticker] ? 'ok' : 'err', 'Programme sticker', STICKERS[p.sticker] ? STICKERS[p.sticker].label : 'Choose VC, DPD, GAD or PG.', 'content');
  add(p.bio.trim() ? 'ok' : 'err', 'About you', p.bio.trim() ? 'Proofread for typos and punctuation.' : 'Add a short description.', 'content');
  add(cleanWeb(p.web) ? 'ok' : 'warn', 'Portfolio website', cleanWeb(p.web) || 'Recommended. It appears under your text.', 'content');
  add(phoneValid() ? 'ok' : 'err', 'WhatsApp QR', phoneValid() ? `wa.me/${phoneDigits().cc}${phoneDigits().n}` : phoneProblem(), 'content');
  if (SPELL && cachedSpell.words.length) { const si = cachedSpell; add('warn', 'Spelling', `${si.words.length} possible typo${si.words.length > 1 ? 's' : ''}: ${si.words.slice(0, 4).map(x => x.w).join(', ')}. See About you.`, 'content'); }
  const empty = blocks.filter(b => b.type === 'image' && !IMGS.get(b.img));
  if (empty.length) add('err', 'Block images', `Block ${empty.map(b => num(b.id)).join(', ')} still need${empty.length === 1 ? 's' : ''} an image (or switch to colour).`, 'content');
  const low = blocks.filter(b => b.type === 'image' && IMGS.get(b.img) && ppiOf(IMGS.get(b.img), bleedRect(blockRect(b)), b.zoom) < PPI_WARN);
  if (low.length) add('warn', 'Image resolution', `Block ${low.map(b => num(b.id)).join(', ')} below ${PPI_WARN} ppi at print size, so it may look soft.`, 'content');
  return {list: R, holes, errors: R.filter(r => r.level === 'err').length, warns: R.filter(r => r.level === 'warn').length};
}

/* ============================== SVG render ============================== */
const svg = $('board');
svg.setAttribute('viewBox', `${-BL} ${-BL} ${PW} ${PH}`);
const hatch = (id, col, op = .55) => `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="${col}" fill-opacity=".10"/><line x1="0" y1="0" x2="0" y2="14" stroke="${col}" stroke-width="5" stroke-opacity="${op}"/></pattern>`;
const R = (r, fill, extra = '') => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fill}" ${extra}/>`;

function panelTextMarkup() {
  const p = S.profile, tOut = [];
  const nm = nameText();
  if (!(inlineEd && inlineEd.kind === 'name')) {
    tOut.push(`<text x="${TY.nameX}" y="${TY.nameY}" font-size="${TY.nameSize}" font-weight="700" fill="${nm ? INK_RGB : '#b5b0a8'}">${esc(nm || 'YOUR NAME')}</text>`);
  }
  tOut.push(`<text x="${TY.lookX}" y="${TY.lookY}" font-size="${TY.lookSize}" font-weight="700" fill="#fff">LOOKING FOR</text>`);
  tOut.push(`<text x="${TY.valX}" y="${TY.lookY}" font-size="${TY.lookSize}" font-weight="700" fill="#fff">${esc(lookText())}</text>`);
  const hasBio = !!p.bio.trim(), webTxt = cleanWeb(p.web);
  const phBio = 'Short descriptive text about your expertise, interests, projects in general and internship experience.\nClick here to type directly on the board.';
  if (!(inlineEd && inlineEd.kind === 'bio')) {
    const bioL = layoutBody(hasBio ? p.bio : phBio, '');
    bioL.lines.forEach(l => tOut.push(`<text x="${TY.bodyX}" y="${l.y}" font-size="${TY.bodySize}" fill="${INK_RGB}"${hasBio ? '' : ' fill-opacity=".55"'}>${esc(l.t)}</text>`));
    const showWeb = webTxt || (!hasBio ? 'yourwebsite.com' : '');
    if (showWeb) {
      let wy = bioL.lastY + TY.paraGap;
      wrap(showWeb, fkBook, TY.bodySize, TY.bodyW).forEach(t => {
        wy += TY.lead;
        if (wy <= TY.bodyMaxBase + 0.5) tOut.push(`<text x="${TY.bodyX}" y="${wy}" font-size="${TY.bodySize}" fill="${INK_RGB}"${webTxt ? '' : ' fill-opacity=".55"'}>${esc(t)}</text>`);
      });
    }
  } else if (webTxt) {
    let wy = (inlineEd.lastBioY || TY.bodyY) + TY.paraGap;
    wrap(webTxt, fkBook, TY.bodySize, TY.bodyW).forEach(t => {
      wy += TY.lead;
      if (wy <= TY.bodyMaxBase + 0.5) tOut.push(`<text x="${TY.bodyX}" y="${wy}" font-size="${TY.bodySize}" fill="${INK_RGB}">${esc(t)}</text>`);
    });
  }
  return tOut.join('');
}
function renderPanelText() {
  const layer = svg.querySelector('#panelTextLayer');
  if (layer) layer.innerHTML = panelTextMarkup();
  else render();
}

let lastEval = null;
function render() {
  const p = S.profile, out = [], pv = !!view.preview;
  const ev = lastEval = evaluate();
  svg.setAttribute('viewBox', `${-BL} ${-BL} ${PW} ${PH}`);
  const cr = pv ? {x: 0, y: 0, w: W, h: H} : {x: -BL, y: -BL, w: PW, h: PH};
  out.push('<defs>' +
    `<clipPath id="boardClip"><rect x="${cr.x}" y="${cr.y}" width="${cr.w}" height="${cr.h}"/></clipPath>` +
    '<filter id="pvShadow" x="-8%" y="-4%" width="116%" height="108%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#000000" flood-opacity="0.22"/></filter>' +
    ZONES.map(z => hatch('hz-' + z.id, z.color)).join('') + hatch('hatchErr', '#c8412f', .7) + '</defs>');
  if (pv) out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#fff" filter="url(#pvShadow)"/>`);
  out.push('<g clip-path="url(#boardClip)">');
  out.push(R({x: -BL, y: -BL, w: PW, h: PH}, swRGB(S.bg)));

  // blocks
  S.blocks.forEach((b, i) => {
    const r = bleedRect(blockRect(b));
    if (b.type === 'color') { out.push(R(r, swRGB(b.color))); return; }
    const im = IMGS.get(b.img);
    if (im) {
      const pl = place(im, r, b.zoom, b.fx, b.fy);
      out.push(imgMarkup(im, r, pl, b.id));
    } else if (pv) {
      out.push(R(r, '#f7f6f3'));
    } else {
      const ir = blockRect(b);
      out.push(R(r, '#f7f6f3'), R({x: ir.x + 10, y: ir.y + 10, w: ir.w - 20, h: ir.h - 20}, 'none', 'stroke="#c9c4ba" stroke-width="2" stroke-dasharray="10 6"'));
      out.push(sizeLabel(ir, r, '+ ADD IMAGE'));
    }
  });

  // profile photo
  const pr = bleedRect(PHOTO()), ph = p.photo && IMGS.get(p.photo.img);
  if (ph) {
    const pl = place(ph, pr, p.photo.zoom, p.photo.fx, p.photo.fy);
    out.push(imgMarkup(ph, pr, pl, 'photo'));
  } else if (pv) {
    out.push(R(pr, '#e9e6e0'));
  } else {
    out.push(R(pr, '#e9e6e0'), sizeLabel(PHOTO(), pr, '+ PROFILE PHOTO'));
  }

  // text panel
  out.push(R(bleedRect(PANEL_R), swRGB(p.panel)));
  out.push(R(TY.bar, '#fff'), R(TY.rule, BLK_RGB), R(TY.look, BLK_RGB));
  out.push(`<g id="panelTextLayer">${panelTextMarkup()}</g>`);

  // QR
  out.push(R({x: TY.qr.x, y: TY.qr.y, w: TY.qr.s, h: TY.qr.s}, '#fff'));
  const q = getQR();
  if (q) {
    const {n, runs} = qrRuns(q), m = (TY.qr.s - 2 * TY.qr.pad) / n, ox = TY.qr.x + TY.qr.pad, oy = TY.qr.y + TY.qr.pad;
    out.push(`<path fill="#000" d="${runs.map(([c, r, len]) => `M${(ox + c * m).toFixed(3)} ${(oy + r * m).toFixed(3)}h${(len * m).toFixed(3)}v${m.toFixed(3)}h${(-len * m).toFixed(3)}z`).join('')}"/>`);
  } else {
    out.push(R({x: TY.qr.x + 8, y: TY.qr.y + 8, w: TY.qr.s - 16, h: TY.qr.s - 16}, 'none', 'stroke="#cfcac1" stroke-width="2" stroke-dasharray="6 4"'), `<text class="ph-text" x="${TY.qr.x + TY.qr.s / 2}" y="${TY.qr.y + TY.qr.s / 2 + 7}" text-anchor="middle">QR</text>`);
  }
  out.push(`<text x="${TY.scanX}" y="${TY.scanY}" font-size="${TY.scanSize}" fill="${INK_RGB}">Scan for an interview</text>`);
  out.push(stickerMarkup(p.sticker, pv));
  out.push('</g>');

  // ---------- editor overlays (never exported, hidden in preview) ----------
  if (!pv) {
    out.push('<g pointer-events="none">');
    if (view.zones) ZONES.forEach(z => z.cells.forEach(([c, b]) => out.push(R({x: c * CW, y: BY[b], w: CW, h: BY[b + 1] - BY[b]}, `url(#hz-${z.id})`))));
    ev.holes.forEach(([c, b]) => out.push(`<rect class="hole" x="${c * CW + 3}" y="${BY[b] + 3}" width="${CW - 6}" height="${BY[b + 1] - BY[b] - 6}"/>`));
    if (view.grid) {
      let g = '<g class="ov-grid">';
      for (let c = 1; c < NC; c++) g += `<line x1="${c * CW}" y1="0" x2="${c * CW}" y2="${H}"/>`;
      for (let b = 1; b < NB; b++) g += `<line x1="0" y1="${BY[b]}" x2="${W}" y2="${BY[b]}"/>`;
      out.push(g + '</g>');
      S.blocks.forEach((b, i) => { const r = blockRect(b); out.push(`<rect x="${r.x + 10}" y="${r.y + 10}" width="32" height="32" fill="#111111" fill-opacity=".86"/><text x="${r.x + 26}" y="${r.y + 32.5}" text-anchor="middle" font-family="'EIL Sans',system-ui,sans-serif" font-weight="700" font-size="18" fill="#fff">${i + 1}</text>`); });
    }
    if (view.trim) {
      out.push(`<rect class="ov-trim" x="0" y="0" width="${W}" height="${H}"/>`);
      PUNCH_HOLES.forEach(h => out.push(
        `<g class="ov-punch">` +
        `<circle cx="${h.x}" cy="${h.y}" r="9.5" fill="none" stroke="#ffffff" stroke-opacity=".85" stroke-width="2.5" vector-effect="non-scaling-stroke"/>` +
        `<circle cx="${h.x}" cy="${h.y}" r="8" fill="#ECEAE5" stroke="#111111" stroke-opacity=".75" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` +
        `</g>`
      ));
    }
    if (drag && drag.mode === 'draw') {
      const d = drawRectFrom(drag), ok = fitsFree(d);
      const r = {x: d.c0 * CW, y: BY[d.b0], w: (d.c1 - d.c0 + 1) * CW, h: BY[d.b1 + 1] - BY[d.b0]};
      out.push(`<rect class="draw${ok ? '' : ' bad'}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`);
    }
    out.push('</g>');
    if (dropHover) {
      const r = dropHover.kind === 'photo' ? PHOTO() : (blockById(dropHover.id) ? blockRect(blockById(dropHover.id)) : null);
      if (r) out.push(`<rect x="${r.x + 3}" y="${r.y + 3}" width="${r.w - 6}" height="${r.h - 6}" fill="#e2604b" fill-opacity=".18" stroke="#e2604b" stroke-width="3" vector-effect="non-scaling-stroke" pointer-events="none"/>`);
    }
    if (sel) {
      if (sel.kind === 'sticker') {
        out.push(`<path class="sel" d="${stickerPath(STICKER.cx, STICKER.cy, STICKER.d + 8)}" pointer-events="none"/>`);
      } else if (sel.kind === 'panel') {
        const r = PANEL_R;
        out.push(`<rect class="sel" x="${r.x + 1.5}" y="${r.y + 1.5}" width="${r.w - 3}" height="${r.h - 3}" pointer-events="none"/>`);
      } else {
        const r = sel.kind === 'photo' ? PHOTO() : (blockById(sel.id) ? blockRect(blockById(sel.id)) : null);
        const sb = sel.kind === 'block' && blockById(sel.id);
        const isPanning = gizmoPanning || !!(drag && drag.mode === 'pan' && drag.moved);
        const isPanOrZoom = gizmoBusy || isPanning;
        if (isPanOrZoom) {
          const gt = gizmoTarget();
          if (gt) {
            const pl = place(gt.im, gt.br, gt.obj.zoom, gt.obj.fx, gt.obj.fy);
            out.push(`<g pointer-events="none">` +
              `<image href="${imUrl(gt.im)}" x="${pl.x}" y="${pl.y}" width="${pl.w}" height="${pl.h}" preserveAspectRatio="none" opacity="0.32"/>` +
              `<rect x="${pl.x}" y="${pl.y}" width="${pl.w}" height="${pl.h}" fill="none" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>` +
              imgMarkup(gt.im, gt.br, pl, 'ghost-fg') +
              (isPanning && Math.abs(gt.obj.fx - 0.5) < 1e-4 && gt.br.w - pl.w < -1 ? `<line x1="${gt.r.x + gt.r.w / 2}" y1="${Math.min(gt.r.y, pl.y)}" x2="${gt.r.x + gt.r.w / 2}" y2="${Math.max(gt.r.y + gt.r.h, pl.y + pl.h)}" stroke="#FF00FF" stroke-width="2" vector-effect="non-scaling-stroke"/>` : '') +
              (isPanning && Math.abs(gt.obj.fy - 0.5) < 1e-4 && gt.br.h - pl.h < -1 ? `<line x1="${Math.min(gt.r.x, pl.x)}" y1="${gt.r.y + gt.r.h / 2}" x2="${Math.max(gt.r.x + gt.r.w, pl.x + pl.w)}" y2="${gt.r.y + gt.r.h / 2}" stroke="#FF00FF" stroke-width="2" vector-effect="non-scaling-stroke"/>` : '') +
              `</g>`);
          }
        }
        if (r && ((sb && sb.type === 'image' && IMGS.get(sb.img)) || (sel.kind === 'photo' && S.profile.photo && IMGS.get(S.profile.photo.img)))) out.push(`<g pointer-events="none">${sizeTag(r, bleedRect(r))}</g>`);
        if (r) {
          out.push(`<rect class="sel" x="${r.x + 1.5}" y="${r.y + 1.5}" width="${r.w - 3}" height="${r.h - 3}" pointer-events="none"/>`);
          if (sel.kind === 'block') handlesOf(r).forEach(h => out.push(`<rect class="handle ${h.e === 't' || h.e === 'b' ? 'h' : 'v'}" x="${h.x - 9}" y="${h.y - 9}" width="18" height="18"/>`));
        }
      }
    }
  }
  svg.innerHTML = out.join('');
  if (IMG_MODE === 'canvas') paintCanvases();
  if ($('btnClear')) $('btnClear').disabled = !S.blocks.length;
  if ($('btnClearLayout')) $('btnClearLayout').disabled = !S.blocks.length;
  syncPageTheme();
  if (typeof updateImgGizmo === 'function') updateImgGizmo();
  renderRules(ev);
}
// On-board image: <image> with a data:/blob: URL, or: where a preview blocks image URLs: a canvas in a foreignObject
function imgMarkup(im, r, pl, key) {
  if (IMG_MODE !== 'canvas') return `<clipPath id="cp-${key}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/></clipPath><image href="${imUrl(im)}" x="${pl.x}" y="${pl.y}" width="${pl.w}" height="${pl.h}" preserveAspectRatio="none" clip-path="url(#cp-${key})"/>`;
  return `<foreignObject x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"><canvas xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;display:block" data-img="${im.id}" data-r="${[r.x, r.y, r.w, r.h].join(',')}" data-p="${[pl.x, pl.y, pl.w, pl.h].join(',')}"></canvas></foreignObject>`;
}
function paintCanvases() {
  svg.querySelectorAll('canvas[data-img]').forEach(cv => {
    const im = IMGS.get(cv.dataset.img); if (!im) return;
    const [x, y, w, h] = cv.dataset.r.split(',').map(Number), [px, py, pw, ph] = cv.dataset.p.split(',').map(Number);
    const k = 1.2; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    cv.getContext('2d').drawImage(imPrev(im), (px - x) * k, (py - y) * k, pw * k, ph * k);
  });
}
function thumbCanvas(im, size) {   // URL-free thumbnail
  const cv = document.createElement('canvas'), pr = imPrev(im); cv.width = cv.height = size;
  const s = Math.max(size / pr.width, size / pr.height), w = pr.width * s, h = pr.height * s;
  cv.getContext('2d').drawImage(pr, (size - w) / 2, (size - h) / 2, w, h);
  cv.style.cssText = 'width:100%;height:100%;display:block';
  return cv;
}
// "+ ADD IMAGE" placeholder with the pixel size to prepare: 300 ppi ideal, 150 ppi minimum
function sizeLabel(ir, r, title) {
  const [w, h] = pxAt(r, 300), [mw, mh] = pxAt(r, 150), cx = ir.x + ir.w / 2, cy = ir.y + ir.h / 2;
  const fs = clamp((ir.w - 30) / 8.6, 13, 24);
  return `<text class="ph-text" x="${cx}" y="${cy - fs * 0.9}" text-anchor="middle" style="font-size:${Math.min(20, fs)}px">${title}</text>` +
    `<text x="${cx}" y="${cy + fs * 0.55}" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="${fs}" fill="#55534f">${w} × ${h} px</text>` +
    `<text x="${cx}" y="${cy + fs * 1.75}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${fs * 0.68}" fill="#8a867f">min ${mw} × ${mh}</text>`;
}
function sizeTag(ir, r) {      // shown on a selected box that already has an image (top-right so bottom stays clear for zoom bar)
  const [w, h] = pxAt(r, 300), t = `${w} × ${h} px · 300 ppi`, fs = 16, tw_ = t.length * fs * 0.56 + 18;
  return `<rect x="${ir.x + ir.w - 12 - tw_}" y="${ir.y + 12}" width="${tw_}" height="${fs * 1.9}" fill="#111111" fill-opacity=".88"/><text x="${ir.x + ir.w - 12 - tw_ + 9}" y="${ir.y + 12 + fs * 1.28}" font-family="'EIL Sans',system-ui,sans-serif" font-weight="700" font-size="${fs}" fill="#fff">${t}</text>`;
}
function stickerMarkup(key, hidePlaceholder) {
  const st = STICKERS[key], {cx, cy, d} = STICKER;
  if (!st) return hidePlaceholder ? '' : `<path d="${stickerPath(cx, cy, d)}" fill="#ffffff" fill-opacity=".55" stroke="#8a867f" stroke-width="2" stroke-dasharray="8 6"/><text class="ph-text" x="${cx}" y="${cy + 7}" text-anchor="middle">STICKER</text>`;
  return `<path d="${stickerPath(cx, cy, d)}" fill="${stRGB(st)}"/>` + st.lines.map(([t, by, ox]) => `<text x="${cx + ox * d}" y="${cy + by * d}" text-anchor="middle" font-size="${STICKER_FONT}" font-weight="700" fill="#000">${t}</text>`).join('');
}
const handlesOf = r => [{e: 't', x: r.x + r.w / 2, y: r.y}, {e: 'b', x: r.x + r.w / 2, y: r.y + r.h}, {e: 'l', x: r.x, y: r.y + r.h / 2}, {e: 'r', x: r.x + r.w, y: r.y + r.h / 2}];

/* ============================== rules panel ============================== */
let hasStarted = false;
function markStarted() { if (!hasStarted) { hasStarted = true; if (lastEval) renderRules(lastEval); } }
function renderRules(ev) {
  const ic = {ok: '✓', warn: '!', err: '×'};
  const errs = ev.list.filter(r => r.level === 'err');
  const warns = ev.list.filter(r => r.level === 'warn');
  const oks = ev.list.filter(r => r.level === 'ok');
  const row = r => `<li class="${r.level}"><span class="ic">${ic[r.level]}</span><div>${esc(r.title)}<small>${esc(r.detail)}</small></div></li>`;

  let html = errs.map(row).join('');
  if (errs.length && warns.length) html += '<li class="sep"></li>';
  html += warns.map(row).join('');
  if (!errs.length) {
    if (warns.length) html += '<li class="sep"></li>';
    html += `<li class="ok"><span class="ic">✓</span><div>${warns.length ? 'Ready to export' : 'All checks passed'}</div></li>`;
  }
  $('rules').innerHTML = html;

  const st = $('status');
  if (ev.errors) { st.textContent = `${ev.errors} issue${ev.errors > 1 ? 's' : ''} to fix before export.`; st.classList.add('bad'); }
  else { st.textContent = ev.warns ? `Ready to export (${ev.warns} note${ev.warns > 1 ? 's' : ''}).` : 'All good, ready to export. 15 × 30 in + 3 mm bleed, EIL fonts embedded.'; st.classList.remove('bad'); }
  const rb = $('rulesBadge');
  if (rb) {
    rb.hidden = false;
    rb.className = 'rtab-badge ' + (ev.errors ? 'err' : ev.warns ? 'warn' : 'ok');
    rb.textContent = ev.errors ? ev.errors : ev.warns ? ev.warns : '✓';
  }
  const ci = $('canvasIssues'), ciList = $('ciList'), ciTitle = $('ciTitle');
  if (ci && ciList && ciTitle) {
    const show = hasStarted && (errs.length > 0 || warns.length > 0);
    ci.hidden = !show;
    if (!show) return;
    const parts = [];
    if (errs.length) parts.push(`${errs.length} error${errs.length > 1 ? 's' : ''}`);
    if (warns.length) parts.push(`${warns.length} note${warns.length > 1 ? 's' : ''}`);
    ciTitle.textContent = parts.join(' · ');
    ciList.innerHTML = errs.map(row).join('') + (errs.length && warns.length ? '<li class="sep"></li>' : '') + warns.map(row).join('');
  }
}
if ($('btnCiToggle') && $('canvasIssues')) {
  $('btnCiToggle').onclick = () => {
    const c = $('canvasIssues').classList.toggle('collapsed');
    $('btnCiToggle').textContent = c ? '+' : '−';
    $('btnCiToggle').title = c ? 'Expand checks' : 'Minimize checks';
  };
}

/* ============================== inspector ============================== */
let imgPickerOpenFor = null;
function renderInspector() {
  const el = $('inspector');
  if (!sel) {
    el.innerHTML = `<h2>Inspector</h2><p class="hint" style="margin:0 0 12px">Click any <b>block</b>, <b>profile photo</b>, <b>profile text panel</b>, or <b>sticker</b> on the board to edit it here. Drag across empty cells to draw a new block.</p>
      <div class="sec-label">Quick edit</div>
      <div class="insp-quick">
        <button type="button" data-qsel="panel"><span>Profile text &amp; QR</span><span>→</span></button>
        <button type="button" data-qsel="photo"><span>Profile photo</span><span>→</span></button>
        <button type="button" data-qsel="sticker"><span>Programme sticker</span><span>→</span></button>
      </div>`;
    el.querySelectorAll('[data-qsel]').forEach(btn => {
      btn.onclick = () => { sel = {kind: btn.dataset.qsel}; render(); renderInspector(); };
    });
    return;
  }
  if (sel.kind === 'sticker') {
    el.innerHTML = `<h2>Programme sticker</h2><div class="dim">2.2 × 2.2 in · fixed photo corner</div>
      <div class="field"><label>Choose programme <span class="req">required</span></label>
        <div class="stickers" id="iSticker" role="radiogroup" aria-label="Programme sticker"></div>
        <div class="meta ${!STICKERS[S.profile.sticker] ? 'bad' : ''}" id="imSticker">${STICKERS[S.profile.sticker] ? `Selected: ${STICKERS[S.profile.sticker].label}` : 'Pick a programme sticker before exporting.'}</div></div>`;
    buildStickerPicker($('iSticker'));
    syncChoices();
    return;
  }
  if (sel.kind === 'panel') {
    const p = S.profile;
    el.innerHTML = `<h2>Profile block</h2><div class="dim">5 × 10 in · fixed text column</div>
      <div class="field"><label>Text panel colour</label><div class="swatches" id="ipSw"></div></div>
      <div class="field"><label for="ipName">Full name</label>
        <input id="ipName" type="text" placeholder="e.g. Aanya Mehta">
        <div class="meta" id="imName"></div></div>
      <div class="field"><label>Looking for</label>
        <div class="seg2" id="ipLooking" role="radiogroup" aria-label="Looking for"><button type="button" role="radio" data-look="PLACEMENT">Placement</button><button type="button" role="radio" data-look="INTERNSHIP">4 – 6 mo internship</button></div></div>
      <div class="field"><label for="ipBio">About you</label>
        <textarea id="ipBio" rows="7" placeholder="Short descriptive text about your expertise, interests, projects, internship experience…"></textarea>
        <div class="meter"><div class="meterbar"><i id="ipBioBar"></i></div><span id="imBio"></span></div>
        <div class="spellpop" id="ipSpellPop" role="status" aria-live="polite" hidden></div></div>
      <div class="field"><label for="ipWeb">Portfolio website</label>
        <input id="ipWeb" type="text" placeholder="yourname.com">
        <div class="meta" id="imWeb"></div></div>
      <div class="field"><label for="ipPhone">WhatsApp QR number</label>
        <div class="phone"><span>+</span><input id="ipCC" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" aria-label="Country code"><input id="ipPhone" type="tel" inputmode="numeric" pattern="[0-9]*" maxlength="16" placeholder="9876543210" aria-label="10-digit WhatsApp number"></div>
        <div class="meta" id="imPhone"></div></div>
      <div class="qrBlock">
        <div id="qrBig" class="qrBig"></div>
        <p class="hint">Recruiters who scan it get this message pre-filled:<br><em>“Hi, I'm [Recruiters Name] from [Company Name]. Please share your DesigNXT portfolio link for us to review your work further.”</em></p>
      </div>`;
    $('ipName').value = p.name; $('ipBio').value = p.bio; $('ipWeb').value = p.web;
    $('ipCC').value = p.cc; $('ipPhone').value = p.phone;
    $('ipName').addEventListener('input', () => applyFieldInput('fName', $('ipName')));
    $('ipBio').addEventListener('input', () => applyFieldInput('fBio', $('ipBio')));
    $('ipWeb').addEventListener('input', () => applyFieldInput('fWeb', $('ipWeb')));
    [$('ipCC'), $('ipPhone')].forEach(inp => inp.addEventListener('input', () => applyPhoneInput($('ipCC'), $('ipPhone'))));
    $('ipLooking').querySelectorAll('[data-look]').forEach(c => c.onclick = () => { S.profile.looking = c.dataset.look; syncChoices(); commit(); });
    makeSwatches($('ipSw'), () => S.profile.panel, i => { S.profile.panel = i; makeSwatches($('swPanel'), () => S.profile.panel, j => { S.profile.panel = j; commit(); }); commit(); });
    syncChoices(); updateMeters(); renderQRBig(); syncSpellPops(false);
    const focusMap = {name: 'ipName', bio: 'ipBio', qr: 'ipPhone'};
    if (sel.focus && focusMap[sel.focus]) {
      const target = $(focusMap[sel.focus]);
      if (target) setTimeout(() => { target.focus(); if (target.select && sel.focus === 'name') target.select(); }, 0);
      sel.focus = null;
    } else if (sel.focus === 'looking') {
      const activeLook = $('ipLooking').querySelector('[data-look].on') || $('ipLooking').querySelector('[data-look]');
      if (activeLook) setTimeout(() => activeLook.focus(), 0);
      sel.focus = null;
    }
    return;
  }
  if (sel.kind === 'photo') {
    const ph = S.profile.photo && IMGS.get(S.profile.photo.img);
    el.innerHTML = `<h2>Profile photo</h2><div class="dim">${S.profile.photoTall ? '5 × 7.5' : '5 × 5'} in · fixed column</div>
      <div class="pxline">Image size: <b>${pxAt(bleedRect(PHOTO()), 300).join(' × ')} px</b> at 300 ppi<span>Minimum ${pxAt(bleedRect(PHOTO()), 150).join(' × ')} px (150 ppi) · includes 3 mm bleed</span></div>
      <label class="row" style="margin:0 0 10px;cursor:pointer"><input type="checkbox" id="iTall" ${S.profile.photoTall ? 'checked' : ''}> Extend photo into the top row</label>` + (ph ? `
      <div class="row"><span>Zoom</span><input type="range" id="iZoom" min="1" max="4" step="0.01" value="${S.profile.photo.zoom}"></div>
      <div class="row">${ppiBadge(ppiOf(ph, bleedRect(PHOTO()), S.profile.photo.zoom))}<button class="small ghost" id="iReset">Reset crop</button></div>` : `<p class="hint">No photo yet.</p>`) +
      `<label class="btn small" for="photoInput" style="margin-top:6px">${ph ? 'Replace photo' : 'Upload photo'}</label>
      <details class="guide" style="margin-top:12px"><summary>Face-shot guidelines</summary>
        <ul>
          <li>Professional, eye contact with the camera, up to mid-chest.</li>
          <li>Appropriately dressed; you are the only person in the frame.</li>
          <li>No side angles, glare, face tattoos, or very tight crops.</li>
          <li>Background should let your face stand out.</li>
        </ul>
      </details>`;
    bindZoom(S.profile.photo);
    $('iTall').onchange = e => { if (!setPhotoTall(e.target.checked)) e.target.checked = !!S.profile.photoTall; };
    return;
  }
  const b = blockById(sel.id); if (!b) { sel = null; return renderInspector(); }
  const r = blockRect(b), idx = S.blocks.indexOf(b) + 1, im = IMGS.get(b.img);
  const punch = coversPunch(b);
  el.innerHTML = `<h2>Block ${idx}</h2><div class="dim">${b.c1 - b.c0 + 1} col × ${BAND_UNITS.slice(b.b0, b.b1 + 1).reduce((a, v) => a + v, 0)} row · ${(r.w / 72).toFixed(1)} × ${(r.h / 72).toFixed(1)} in${punch ? ' · covers a punch-hole corner' : ''}</div>
    <div class="seg"><button data-t="image" class="${b.type === 'image' ? 'on' : ''}">Image</button><button data-t="color" class="${b.type === 'color' ? 'on' : ''}">Colour</button></div>
    ${b.type === 'image' ? `<div class="pxline">Image size: <b>${pxAt(bleedRect(r), 300).join(' × ')} px</b> at 300 ppi<span>Minimum ${pxAt(bleedRect(r), 150).join(' × ')} px (150 ppi)${bleedRect(r).w !== r.w || bleedRect(r).h !== r.h ? ' · includes 3 mm bleed' : ''}</span></div>` : ''}
    <div id="iBody"></div>
    <button class="small danger" id="iDel" style="margin-top:12px">Delete block</button>`;
  const body = $('iBody');
  if (b.type === 'color') {
    body.innerHTML = `<div class="swatches" id="iSw"></div>`;
    makeSwatches($('iSw'), () => b.color, i => { b.color = i; commit(); });
  } else {
    const proj = S.library.map(id => IMGS.get(id)).filter(Boolean);
    const isOpen = imgPickerOpenFor === b.id;
    body.innerHTML = `<div class="sel-img-wrap">
        <button type="button" class="sel-img-btn${isOpen ? ' open' : ''}" id="iImgPickBtn" aria-expanded="${isOpen}">
          <span class="sel-img-th" id="iImgTh">${im ? '' : '+'}</span>
          <span class="sel-img-meta"><b>${im ? esc(im.name) : 'No image selected'}</b><span>${im ? `${im.w} × ${im.h} px` : (proj.length ? `Choose from ${proj.length} uploaded` : 'Upload an image')}</span></span>
          <span class="sel-img-chev">${isOpen ? 'Done ▴' : 'Change ▾'}</span>
        </button>
        <div class="sel-img-picker" id="iImgPicker"${isOpen ? '' : ' hidden'}>
          ${proj.length ? '<div class="sel-img-grid" id="iImgGrid"></div>' : '<p class="hint">No uploaded images yet.</p>'}
          <button type="button" class="small primary btn-up" id="iUploadNew">+ Upload new image</button>
        </div>
      </div>` + (im ? `<div class="row"><span>Zoom</span><input type="range" id="iZoom" min="1" max="4" step="0.01" value="${b.zoom}"></div>
      <div class="row">${ppiBadge(ppiOf(im, bleedRect(r), b.zoom))}<button class="small ghost" id="iReset">Reset crop</button></div>
      <div class="row"><button class="small" id="iReplace">Replace file</button><button class="small ghost" id="iRemove">Remove image</button></div>`
      : `<button class="small" id="iUpload">Upload image for this block</button>`);
    if (im) $('iImgTh').appendChild(thumbCanvas(im, 80));
    const grid = $('iImgGrid');
    if (grid) {
      proj.forEach(item => {
        const used = S.blocks.filter(k => k.type === 'image' && k.img === item.id).map(k => S.blocks.indexOf(k) + 1);
        const t = document.createElement('button');
        t.type = 'button';
        t.className = 'thumb' + (used.length ? ' used' : '') + (b.img === item.id ? ' cur' : '');
        t.appendChild(thumbCanvas(item, 100));
        const nm = document.createElement('span'); nm.className = 'thumb-name'; nm.textContent = item.name;
        t.appendChild(nm);
        if (used.length) t.dataset.used = used.join(',');
        t.onclick = () => { imgPickerOpenFor = b.id; b.type = 'image'; b.img = item.id; b.zoom = 1; b.fx = .5; b.fy = .5; commit(); };
        grid.appendChild(t);
      });
    }
    const pickBtn = $('iImgPickBtn'), picker = $('iImgPicker');
    pickBtn.onclick = () => {
      const open = picker.hidden;
      imgPickerOpenFor = open ? b.id : null;
      picker.hidden = !open;
      pickBtn.classList.toggle('open', open);
      pickBtn.setAttribute('aria-expanded', open);
      pickBtn.querySelector('.sel-img-chev').textContent = open ? 'Done ▴' : 'Change ▾';
    };
    $('iUploadNew').onclick = () => pickForBlock(b.id);
    if (im) {
      bindZoom(b);
      $('iRemove').onclick = () => { b.img = null; commit(); };
      $('iReplace').onclick = () => pickForBlock(b.id);
    } else {
      $('iUpload').onclick = () => pickForBlock(b.id);
    }
  }
  el.querySelectorAll('.seg button').forEach(bt => bt.onclick = () => { b.type = bt.dataset.t; commit(); });
  $('iDel').onclick = () => deleteSelected();
}
function ppiBadge(ppi) { const v = Math.round(Math.min(ppi, 999)); return `<span class="badge ${ppi < PPI_WARN ? 'warn' : 'ok'}">${v}${ppi >= 999 ? '+' : ''} ppi</span>`; }
function bindZoom(obj) {
  const z = $('iZoom'); if (!z || !obj) return;
  z.onpointerdown = () => { gizmoBusy = true; gizmoZooming = true; render(); };
  z.oninput = () => {
    const t = gizmoTarget();
    if (t) setImgZoom(t.obj, t.im, t.br, +z.value);
    else obj.zoom = +z.value;
    render(); updatePpiBadge();
  };
  z.onchange = () => { gizmoBusy = false; gizmoZooming = false; render(); renderInspector(); record(); persistSoon(); };
  z.onpointerup = () => { if (gizmoBusy) { gizmoBusy = false; gizmoZooming = false; render(); } };
  const rs = $('iReset'); if (rs) rs.onclick = () => { obj.zoom = 1; obj.fx = .5; obj.fy = .5; commit(); };
}
function updatePpiBadge() {
  const badge = $('inspector').querySelector('.badge'); if (!badge || !sel) return;
  let ppi;
  if (sel.kind === 'photo') ppi = ppiOf(IMGS.get(S.profile.photo.img), bleedRect(PHOTO()), S.profile.photo.zoom);
  else { const b = blockById(sel.id); ppi = ppiOf(IMGS.get(b.img), bleedRect(blockRect(b)), b.zoom); }
  badge.outerHTML = ppiBadge(ppi);
}

/* ============================== library ============================== */
function renderLibrary() {
  const lib = $('library'), proj = S.library.map(id => IMGS.get(id)).filter(Boolean);
  const badge = $('imgCountBadge');
  if (badge) { badge.textContent = proj.length; badge.hidden = !proj.length; }
  if (!proj.length) { lib.innerHTML = '<p class="hint">Upload your project photographs. Click a thumbnail to place it in the selected block, or drop files straight onto any box.</p>'; return; }
  const curImg = sel && sel.kind === 'block' && blockById(sel.id) ? blockById(sel.id).img : null;
  lib.innerHTML = '';
  proj.forEach(im => {
    const used = S.blocks.filter(b => b.type === 'image' && b.img === im.id).map(b => S.blocks.indexOf(b) + 1);
    const t = document.createElement('button');
    t.className = 'thumb' + (used.length ? ' used' : '') + (curImg === im.id ? ' cur' : '');
    t.appendChild(thumbCanvas(im, 140));
    const nm = document.createElement('span'); nm.className = 'thumb-name'; nm.textContent = im.name;
    t.appendChild(nm);
    if (used.length) t.dataset.used = used.join(',');
    t.onclick = () => assignImage(im.id);
    const x = document.createElement('span'); x.className = 'x'; x.textContent = '×'; x.title = 'Remove from project';
    x.onclick = e => { e.stopPropagation(); S.blocks.forEach(b => { if (b.img === im.id) b.img = null; }); S.library = S.library.filter(id => id !== im.id); commit(); };
    t.appendChild(x); lib.appendChild(t);
  });
}
function assignImage(id) {
  let b = sel && sel.kind === 'block' ? blockById(sel.id) : null;
  if (!b) b = S.blocks.find(k => k.type === 'image' && !IMGS.get(k.img));
  if (!b) { toast('Select an image block first (or draw one on the board).'); return; }
  b.type = 'image'; b.img = id; b.zoom = 1; b.fx = .5; b.fy = .5;
  sel = {kind: 'block', id: b.id};
  commit();
}
function autofill(silent) {
  const libImgs = S.library.map(id => IMGS.get(id)).filter(Boolean);
  const unused = libImgs.filter(i => !S.blocks.some(b => b.img === i.id));
  const pool = unused.length ? unused : libImgs;
  let k = 0, n = 0;
  S.blocks.forEach(b => { if (b.type === 'image' && !IMGS.get(b.img) && k < pool.length && (unused.length || !silent)) { b.img = pool[k++].id; b.zoom = 1; b.fx = .5; b.fy = .5; n++; } });
  if (!silent) toast(n ? `Placed ${n} image${n > 1 ? 's' : ''}.` : 'No empty image blocks to fill.');
  return n;
}

/* ============================== images ============================== */
let imgSeq = 1;
const blobToDataURLp = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
function imgFromURL(url) { return new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = url; }); }
// ---- how can this page show images? (some previews/sandboxes block blob: and/or data: URLs) ----
let IMG_MODE = 'data';
function canShow(url) { return new Promise(r => { const i = new Image(), t = setTimeout(() => r(false), 2500); i.onload = () => { clearTimeout(t); r(i.naturalWidth > 0); }; i.onerror = () => { clearTimeout(t); r(false); }; i.src = url; }); }
const GIF1 = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const imgModeReady = (async () => {
  if (await canShow('data:image/gif;base64,' + GIF1)) return (IMG_MODE = 'data');
  try { if (await canShow(URL.createObjectURL(new Blob([b64u8(GIF1)], {type: 'image/gif'})))) return (IMG_MODE = 'blob'); } catch (e) {}
  return (IMG_MODE = 'canvas');
})();

// ---- file-type sniffing (by content, not just the extension) ----
async function sniff(blob, name) {
  const u = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
  const asc = String.fromCharCode(...u), ext = (name.split('.').pop() || '').toLowerCase();
  if (u[0] === 0x89 && asc.slice(1, 4) === 'PNG') return 'png';
  if (u[0] === 0xFF && u[1] === 0xD8) return 'jpeg';
  if (asc.startsWith('GIF8')) return 'gif';
  if (asc.startsWith('RIFF') && asc.slice(8, 12) === 'WEBP') return 'webp';
  if (asc.startsWith('BM')) return 'bmp';
  if (asc.startsWith('II*\0') || asc.startsWith('MM\0*')) return 'tiff';
  if (asc.slice(4, 8) === 'ftyp') { const br = asc.slice(8, 12); return /avif|avis/.test(br) ? 'avif' : 'heic'; }
  if (/^\s*(﻿)?\s*</.test(asc) || ext === 'svg' || blob.type === 'image/svg+xml') return 'svg';
  return ext === 'jpg' ? 'jpeg' : ext;
}
const SVG_LONG_EDGE = 4500;   // vector art is rasterised at print resolution (≥300 ppi on a 15 in block)
async function decodeSVG(blob) {
  const txt = await blob.text();
  const doc = new DOMParser().parseFromString(txt, 'image/svg+xml'), el = doc.documentElement;
  if (!el || el.nodeName.toLowerCase() !== 'svg') throw new Error('not a valid SVG');
  const unit = v => { const m = /^\s*([\d.]+)\s*(px|pt|mm|cm|in)?\s*$/.exec(v || ''); if (!m) return 0; const f = {pt: 4 / 3, mm: 96 / 25.4, cm: 96 / 2.54, in: 96}[m[2]] || 1; return +m[1] * f; };
  let w = unit(el.getAttribute('width')), h = unit(el.getAttribute('height'));
  const vb = (el.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { if (!w || !h) { w = vb[2]; h = vb[3]; } }
  else if (w && h) el.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (!w || !h) { w = h = 1000; el.setAttribute('viewBox', '0 0 1000 1000'); }
  const k = SVG_LONG_EDGE / Math.max(w, h), W2 = Math.round(w * k), H2 = Math.round(h * k);
  el.setAttribute('width', W2); el.setAttribute('height', H2); el.setAttribute('preserveAspectRatio', el.getAttribute('preserveAspectRatio') || 'xMidYMid meet');
  const src = new XMLSerializer().serializeToString(el);
  let img = null;
  const urls = ['data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src)];
  try { urls.push(URL.createObjectURL(new Blob([src], {type: 'image/svg+xml'}))); } catch (e) {}
  for (const u of urls) { try { img = await imgFromURL(u); break; } catch (e) {} }
  if (!img) throw new Error('this page blocks SVG rendering. Open the site directly in Chrome');
  const cv = document.createElement('canvas'); cv.width = W2; cv.height = H2;
  const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, W2, H2);
  return await createImageBitmap(cv);
}
// ---- CMYK sources: detected so they're embedded as-is (never converted again) ----
function jpegInfo(b) {
  if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
  let i = 2; const info = {adobe: false, orient: 1};
  const str = (s, n) => String.fromCharCode(...b.subarray(s, s + n));
  while (i < b.length - 4) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1]; if (m === 0xD8 || m === 0x01 || m === 0xFF || (m >= 0xD0 && m <= 0xD7)) { i += m === 0xFF ? 1 : 2; continue; }
    const len = (b[i + 2] << 8) | b[i + 3], s = i + 4;
    if (m === 0xEE && str(s, 5) === 'Adobe') info.adobe = true;
    if (m === 0xE1 && str(s, 4) === 'Exif') {
      const t = s + 6, le = b[t] === 0x49;
      const r16 = o => le ? (b[o] | (b[o + 1] << 8)) : ((b[o] << 8) | b[o + 1]);
      const r32 = o => (le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3])) >>> 0;
      const ifd = t + r32(t + 4), n = r16(ifd);
      for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (r16(e) === 0x0112) info.orient = r16(e + 8); }
    }
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { info.h = (b[s + 1] << 8) | b[s + 2]; info.w = (b[s + 3] << 8) | b[s + 4]; info.comps = b[s + 5]; info.bits = b[s]; return info; }
    i = s + len - 2;
  }
  return null;
}
const tiffIsCmyk = ifd => ifd && ifd.t262 && ifd.t262[0] === 5 && ifd.t277 && ifd.t277[0] === 4 && (!ifd.t258 || ifd.t258[0] === 8) && (!ifd.t284 || ifd.t284[0] === 1);
async function detectCmyk(blob, name, w, h) {
  try {
    const kind = await sniff(blob, name);
    if (kind === 'jpeg') {
      const inf = jpegInfo(new Uint8Array(await blob.arrayBuffer()));
      if (inf && inf.comps === 4 && inf.bits === 8 && inf.orient === 1 && inf.w === w && inf.h === h) return {kind: 'jpeg', adobe: inf.adobe};
    } else if (kind === 'tiff' || kind === 'tif') {
      const buf = await blob.arrayBuffer(), ifds = UTIF.decode(buf), ifd = ifds.find(f => f.t256 && f.t257) || ifds[0];
      if (tiffIsCmyk(ifd) && ifd.t256[0] === w && ifd.t257[0] === h) return {kind: 'tiff'};
    }
  } catch (e) { console.warn('cmyk detect', e); }
  return null;
}
async function decodeImage(blob, name) {
  const kind = await sniff(blob, name);
  if (kind === 'svg') return decodeSVG(blob);
  if (kind === 'heic') {
    try { return await createImageBitmap(blob); } catch (e) {}           // Safari decodes HEIC natively
    const out = await heic2any({blob, toType: 'image/jpeg', quality: 0.95});
    return await createImageBitmap(Array.isArray(out) ? out[0] : out);
  }
  if (kind === 'tiff' || kind === 'tif') {
    const buf = await blob.arrayBuffer(), ifds = UTIF.decode(buf);
    const ifd = ifds.find(f => f.t256 && f.t257) || ifds[0];
    UTIF.decodeImage(buf, ifd);
    let rgba;
    if (tiffIsCmyk(ifd)) {
      try {
        const T = await cmykEngine(), n = ifd.width * ifd.height;
        const src = new Uint8Array(ifd.data.buffer, ifd.data.byteOffset, n * 4);
        rgba = T.cmykToRgba(src, n);
      } catch (e) { rgba = UTIF.toRGBA8(ifd); }
    } else {
      rgba = UTIF.toRGBA8(ifd);
    }
    return await createImageBitmap(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), ifd.width, ifd.height));
  }
  const bmpOpts = {colorSpaceConversion: 'default'};
  try { return await createImageBitmap(blob, bmpOpts); } catch (e) {}
  try { return await createImageBitmap(new Blob([blob], {type: 'image/' + kind}), bmpOpts); } catch (e) {}
  try { return await createImageBitmap(blob); } catch (e) {}
  try { return await imgFromURL(await blobToDataURLp(blob)); } catch (e) {}
  return await imgFromURL(URL.createObjectURL(blob));
}
async function softProofCanvas(cv, isCmykTiff) {
  if (isCmykTiff) return;   // CMYK TIFF already converted via FOGRA39 -> sRGB in decodeImage
  try {
    const T = await cmykEngine();
    const cx = srgbCtx(cv, {willReadFrequently: true});
    const imgData = cx.getImageData(0, 0, cv.width, cv.height);
    T.proofRgbaInPlace(imgData.data, cv.width * cv.height);
    cx.putImageData(imgData, 0, 0);
  } catch (e) { console.warn('soft proof skipped', e); }
}
async function loadImage(blob, name, kind, id, fromDB) {
  let src;
  try { src = await decodeImage(blob, name); }
  catch (e) {
    console.warn('decode failed', name, e);
    const why = e && e.message && !/^\[object/.test(e.message) ? ` (${e.message})` : '';
    throw new Error(`Couldn’t read “${name}”${why}. Supported: JPG, PNG, HEIC, WEBP, SVG, TIFF, GIF, BMP, AVIF.`);
  }
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const cmykInfo = await detectCmyk(blob, name, w, h);
  // build both sRGB preview and FOGRA39 CMYK soft-proof preview so switching colour modes is instant
  const k = Math.min(1, 1800 / Math.max(w, h));
  const pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
  const cvRgb = document.createElement('canvas'); cvRgb.width = pw; cvRgb.height = ph;
  const cxRgb = srgbCtx(cvRgb, {willReadFrequently: true});
  cxRgb.imageSmoothingQuality = 'high'; cxRgb.drawImage(src, 0, 0, pw, ph);
  const pxRgb = cxRgb.getImageData(0, 0, pw, ph).data;
  let hasAlpha = false;
  for (let i = 3; i < pxRgb.length; i += 4) { if (pxRgb[i] < 255) { hasAlpha = true; break; } }

  const cvCmyk = document.createElement('canvas'); cvCmyk.width = pw; cvCmyk.height = ph;
  srgbCtx(cvCmyk, {willReadFrequently: true}).drawImage(cvRgb, 0, 0);
  await softProofCanvas(cvCmyk, cmykInfo && cmykInfo.kind === 'tiff');

  await imgModeReady;
  const mime = hasAlpha ? 'image/png' : 'image/jpeg';
  const toUrl = async c => IMG_MODE === 'data' ? (hasAlpha ? c.toDataURL(mime) : c.toDataURL(mime, 0.9))
    : IMG_MODE === 'blob' ? URL.createObjectURL(await new Promise(r => c.toBlob(r, mime, hasAlpha ? undefined : 0.9))) : '';
  const [urlRgb, urlCmyk] = await Promise.all([toUrl(cvRgb), toUrl(cvCmyk)]);
  const o = {id: id || ('i' + (imgSeq++) + '_' + Date.now().toString(36)), name, url: urlCmyk, urlRgb, urlCmyk, w, h, blob, el: src, prev: cvCmyk, prevRgb: cvRgb, prevCmyk: cvCmyk, kind, cmyk: cmykInfo, hasAlpha};
  IMGS.set(o.id, o);
  if (!fromDB) putImage(o);
  return o;
}
$('imgInput').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  let ok = 0;
  for (const f of files) { try { const o = await loadImage(f, f.name, 'project'); S.library.push(o.id); ok++; } catch (err) { toast(err.message); } }
  const placed = autofill(true);
  commit();
  if (ok) toast(`${ok} image${ok > 1 ? 's' : ''} added${placed ? `, ${placed} placed in empty blocks` : ''}.`);
};
// ---- upload straight into a specific box: click an empty box, use the inspector, or drop files on the board ----
const blockInput = Object.assign(document.createElement('input'), {type: 'file', accept: $('imgInput').accept, hidden: true});
document.body.appendChild(blockInput);
let pickTarget = null;
function pickForBlock(id) { pickTarget = id; blockInput.value = ''; blockInput.click(); }
blockInput.onchange = () => { const f = blockInput.files[0]; if (f && pickTarget) placeFileInBlock(f, pickTarget); };
async function placeFileInBlock(f, id) {
  const b = blockById(id); if (!b) return;
  try {
    const o = await loadImage(f, f.name, 'project');
    S.library.push(o.id); b.type = 'image'; b.img = o.id; b.zoom = 1; b.fx = .5; b.fy = .5;
    sel = {kind: 'block', id}; commit();
    toast(`Placed “${f.name}” in block ${S.blocks.indexOf(b) + 1}.`);
  } catch (err) { toast(err.message); }
}
async function setPhotoFile(f) {
  try {
    const o = await loadImage(f, f.name, 'photo');
    S.profile.photo = {img: o.id, zoom: 1, fx: .5, fy: .5};
    sel = {kind: 'photo'}; commit();
  } catch (err) { toast(err.message); }
}
let dropHover = null;
const isImgFile = f => /^image\//.test(f.type) || /\.(heic|heif|tiff?|svg|avif|webp|bmp)$/i.test(f.name);
const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', e => { if (hasFiles(e)) e.preventDefault(); });
$('stage').addEventListener('dragover', e => {
  if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
  const p = toPt(e), b = blockAtPt(p);
  const t = b && b.type === 'image' ? {kind: 'block', id: b.id} : inR(p, PHOTO()) ? {kind: 'photo'} : null;
  if (JSON.stringify(t) !== JSON.stringify(dropHover)) { dropHover = t; render(); }
});
$('stage').addEventListener('dragleave', e => { if (!$('stage').contains(e.relatedTarget) && dropHover) { dropHover = null; render(); } });
$('stage').addEventListener('drop', async e => {
  if (!hasFiles(e)) return; e.preventDefault();
  const files = [...e.dataTransfer.files].filter(isImgFile), target = dropHover; dropHover = null;
  if (!files.length) { render(); return toast('Drop an image file (JPG, PNG, HEIC, WEBP, SVG, TIFF…).'); }
  if (target && target.kind === 'photo') { await setPhotoFile(files[0]); files.shift(); }
  else if (target && target.kind === 'block') { await placeFileInBlock(files[0], target.id); files.shift(); }
  for (const f of files) { try { const o = await loadImage(f, f.name, 'project'); S.library.push(o.id); } catch (err) { toast(err.message); } }
  if (files.length) { autofill(true); toast(`${files.length} more image${files.length > 1 ? 's' : ''} added to Project images.`); }
  commit();
});

$('photoInput').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const old = S.profile.photo && IMGS.get(S.profile.photo.img);
    const o = await loadImage(f, f.name, 'photo');
    S.profile.photo = {img: o.id, zoom: 1, fx: .5, fy: .5};
    sel = {kind: 'photo'};
    commit();
  } catch (err) { toast(err.message); }
};

/* ============================== board interaction ============================== */
function toPt(e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const m = svg.getScreenCTM().inverse(); const r = pt.matrixTransform(m); return {x: r.x, y: r.y}; }
const blockAtPt = p => S.blocks.find(b => inR(p, blockRect(b)));
function drawRectFrom(d) { return {c0: Math.min(d.a.c, d.z.c), c1: Math.max(d.a.c, d.z.c), b0: Math.min(d.a.b, d.z.b), b1: Math.max(d.a.b, d.z.b)}; }
function panTarget() {
  if (!sel) return null;
  if (sel.kind === 'photo') { const im = S.profile.photo && IMGS.get(S.profile.photo.img); return im ? {obj: S.profile.photo, im, r: bleedRect(PHOTO())} : null; }
  const b = blockById(sel.id); if (!b || b.type !== 'image') return null;
  const im = IMGS.get(b.img); return im ? {obj: b, im, r: bleedRect(blockRect(b))} : null;
}

function inSticker(p) { return Math.hypot(p.x - STICKER.cx, p.y - STICKER.cy) <= STICKER.d / 2; }
function panelFocusAt(p) {
  if (inR(p, TY.bar)) return 'name';
  if (inR(p, TY.look)) return 'looking';
  if (p.y >= TY.qr.y - 10) return 'qr';
  return 'bio';
}

/* ============================== inline canvas text editing ============================== */
let inlineEd = null;   // {kind: 'name' | 'bio', el}
function closeInlineEdit() {
  if (!inlineEd) return;
  const cur = inlineEd; inlineEd = null;
  if (cur.el && cur.el.parentNode) cur.el.remove();
  render();
}
function positionInlineEdit() {
  if (!inlineEd) return;
  const scale = svg.clientWidth / PW;
  const {kind, el} = inlineEd;
  if (kind === 'name') {
    const asc = fkBold.ascent / fkBold.unitsPerEm, desc = -fkBold.descent / fkBold.unitsPerEm;
    const h = TY.nameSize * (asc + desc);
    const topY = TY.nameY - TY.nameSize * asc;
    el.style.left = ((TY.nameX + BL) * scale) + 'px';
    el.style.top = ((topY + BL) * scale) + 'px';
    el.style.width = ((TY.bar.x + TY.bar.w - TY.nameX) * scale) + 'px';
    el.style.height = (h * scale) + 'px';
    el.style.padding = '0';
    el.style.fontSize = (TY.nameSize * scale) + 'px';
    el.style.lineHeight = (h * scale) + 'px';
  } else if (kind === 'bio') {
    const asc = fkBook.ascent / fkBook.unitsPerEm, desc = -fkBook.descent / fkBook.unitsPerEm;
    const halfLead = (TY.lead - TY.bodySize * (asc + desc)) / 2;
    const topY = TY.bodyY - TY.bodySize * asc - halfLead;
    const linePx = TY.lead * scale;
    const maxH = (TY.bodyMaxBase - topY + TY.lead * 0.6) * scale;
    el.style.left = ((TY.bodyX + BL) * scale) + 'px';
    el.style.top = ((topY + BL) * scale) + 'px';
    el.style.width = (TY.bodyW * scale) + 'px';
    el.style.padding = '0';
    el.style.fontSize = (TY.bodySize * scale) + 'px';
    el.style.lineHeight = linePx + 'px';
    el.style.height = linePx + 'px';
    const sh = Math.min(maxH, Math.max(linePx, el.scrollHeight));
    el.style.height = sh + 'px';
    const nLines = Math.max(1, Math.round(sh / linePx));
    inlineEd.lastBioY = TY.bodyY + (nLines - 1) * TY.lead;
  }
}
function startInlineEdit(kind) {
  closeInlineEdit();
  const layer = $('inlineLayer'); if (!layer) return;
  const el = document.createElement(kind === 'name' ? 'input' : 'textarea');
  if (kind === 'name') el.type = 'text';
  else el.rows = 1;
  el.className = 'inline-ed ' + kind;
  el.value = kind === 'name' ? S.profile.name : S.profile.bio;
  el.placeholder = kind === 'name' ? 'YOUR NAME' : 'Type about yourself…';
  layer.appendChild(el);
  inlineEd = {kind, el};
  positionInlineEdit();
  render();
  el.addEventListener('input', () => {
    applyFieldInput(kind === 'name' ? 'fName' : 'fBio', el);
    if (kind === 'bio') { positionInlineEdit(); renderPanelText(); }
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape' || (kind === 'name' && e.key === 'Enter')) { e.preventDefault(); el.blur(); }
  });
  el.addEventListener('blur', () => closeInlineEdit());
  setTimeout(() => { el.focus(); const len = el.value.length; try { el.setSelectionRange(len, len); } catch (e) {} }, 0);
}

const SNAP_PT = 10;
function applyPanWithSnap(t, st, p) {
  const pl = place(t.im, t.br || t.r, t.obj.zoom, st.rawFx, st.rawFy);
  const r = t.br || t.r;
  const dx = p.x - st.last.x, dy = p.y - st.last.y; st.last = p;
  if (r.w - pl.w < -0.01) {
    st.rawFx = clamp(st.rawFx + dx / (r.w - pl.w), 0, 1);
    t.obj.fx = Math.abs((st.rawFx - 0.5) * (pl.w - r.w)) < SNAP_PT ? 0.5 : st.rawFx;
  }
  if (r.h - pl.h < -0.01) {
    st.rawFy = clamp(st.rawFy + dy / (r.h - pl.h), 0, 1);
    t.obj.fy = Math.abs((st.rawFy - 0.5) * (pl.h - r.h)) < SNAP_PT ? 0.5 : st.rawFy;
  }
}

/* ============================== Affinity-style selected image gizmo ============================== */
let gizmoBusy = false, gizmoPanning = false, gizmoZooming = false, gizmoHover = false, gizmoEl = null;
function gizmoTarget() {
  if (!sel) return null;
  if (sel.kind === 'photo') {
    const im = S.profile.photo && IMGS.get(S.profile.photo.img);
    return im ? {obj: S.profile.photo, im, r: PHOTO(), br: bleedRect(PHOTO())} : null;
  }
  if (sel.kind !== 'block') return null;
  const b = blockById(sel.id); if (!b || b.type !== 'image') return null;
  const im = IMGS.get(b.img); return im ? {obj: b, im, r: blockRect(b), br: bleedRect(blockRect(b))} : null;
}
function ensureGizmo() {
  if (gizmoEl) return gizmoEl;
  const layer = $('inlineLayer'); if (!layer) return null;
  const g = document.createElement('div');
  g.className = 'img-gizmo'; g.hidden = true;
  g.innerHTML = `<button type="button" class="gizmo-move" id="gMove" title="Drag to reposition image inside frame">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">
        <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>
      </svg>
    </button>
    <div class="gizmo-zoombar" id="gZoomBar">
      <input type="range" id="gZoom" min="1" max="4" step="0.01" value="1" aria-label="Zoom image">
      <button type="button" class="gizmo-zval" id="gReset" title="Click to reset zoom &amp; crop">100%</button>
    </div>`;
  layer.appendChild(g);
  const mv = g.querySelector('#gMove'), zIn = g.querySelector('#gZoom'), rst = g.querySelector('#gReset');
  let gDrag = null;
  mv.addEventListener('pointerdown', e => {
    if (e.button !== 0 || view.preview) return;
    const t = gizmoTarget(); if (!t) return;
    e.preventDefault(); e.stopPropagation();
    mv.classList.add('grabbing');
    gDrag = {startX: e.clientX, startY: e.clientY, last: toPt(e), rawFx: t.obj.fx, rawFy: t.obj.fy, active: false, id: e.pointerId};
    mv.setPointerCapture(e.pointerId);
  });
  mv.addEventListener('pointermove', e => {
    if (!gDrag) return;
    const t = gizmoTarget(); if (!t) return;
    if (!gDrag.active) {
      if (Math.hypot(e.clientX - gDrag.startX, e.clientY - gDrag.startY) < 6) return;
      gDrag.active = true; gDrag.last = toPt(e); gizmoBusy = true; gizmoPanning = true;
    }
    applyPanWithSnap(t, gDrag, toPt(e));
    render();
  });
  const endG = () => {
    if (!gDrag) return;
    const wasActive = gDrag.active;
    gDrag = null; gizmoBusy = false; gizmoPanning = false; mv.classList.remove('grabbing');
    if (wasActive) { render(); record(); persistSoon(); }
  };
  mv.addEventListener('pointerup', endG); mv.addEventListener('pointercancel', endG);

  zIn.addEventListener('pointerdown', e => { e.stopPropagation(); gizmoBusy = true; gizmoZooming = true; render(); });
  zIn.addEventListener('input', () => {
    const t = gizmoTarget(); if (!t) return;
    setImgZoom(t.obj, t.im, t.br, +zIn.value);
    rst.textContent = Math.round(t.obj.zoom * 100) + '%';
    const iz = $('iZoom'); if (iz) iz.value = t.obj.zoom;
    render(); updatePpiBadge();
  });
  const endZ = () => { gizmoBusy = false; gizmoZooming = false; render(); renderInspector(); record(); persistSoon(); };
  zIn.addEventListener('change', endZ);
  zIn.addEventListener('pointerup', () => { if (gizmoBusy) { gizmoBusy = false; gizmoZooming = false; render(); } });

  rst.addEventListener('click', e => {
    e.stopPropagation();
    const t = gizmoTarget(); if (!t) return;
    t.obj.zoom = 1; t.obj.fx = .5; t.obj.fy = .5;
    commit();
  });
  gizmoEl = g;
  return g;
}
function hideImgGizmo() { gizmoBusy = false; gizmoHover = false; if (gizmoEl) gizmoEl.hidden = true; }
function updateImgGizmo() {
  const g = ensureGizmo(); if (!g) return;
  if (view.preview || (drag && drag.mode !== 'pan') || inlineEd) { g.hidden = true; return; }
  const t = gizmoTarget();
  if (!t) { g.hidden = true; return; }
  const scale = svg.clientWidth / PW;
  g.style.left = ((t.r.x + BL) * scale) + 'px';
  g.style.top = ((t.r.y + BL) * scale) + 'px';
  g.style.width = (t.r.w * scale) + 'px';
  g.style.height = (t.r.h * scale) + 'px';
  const zIn = g.querySelector('#gZoom'), rst = g.querySelector('#gReset');
  if (zIn && !gizmoBusy) zIn.value = t.obj.zoom;
  if (rst) rst.textContent = Math.round(t.obj.zoom * 100) + '%';
  g.querySelector('#gZoomBar').hidden = false;
  const panning = gizmoPanning || !!(drag && drag.mode === 'pan' && drag.moved);
  g.classList.toggle('panning', panning);
  g.classList.toggle('idle', !gizmoHover || gizmoZooming);
  g.hidden = false;
}
$('boardWrap').addEventListener('pointerleave', () => {
  if (!gizmoBusy && gizmoHover) { gizmoHover = false; updateImgGizmo(); }
});

let hoverCell = null, hoverHintEl = null, hoverBox = null, hoverRingEl = null;
function updateBoxHover(target) {
  hoverBox = target || null;
  if (!hoverRingEl) {
    const layer = $('inlineLayer'); if (!layer) return;
    hoverRingEl = document.createElement('div');
    hoverRingEl.className = 'box-hover-ring';
    hoverRingEl.hidden = true;
    hoverRingEl.innerHTML = '<span></span>';
    layer.appendChild(hoverRingEl);
  }
  if (!hoverBox || view.preview || drag || gizmoBusy || panDrag || spaceDown || inlineEd) {
    hoverRingEl.hidden = true;
    return;
  }
  if (sel && sel.kind === hoverBox.kind && (hoverBox.kind !== 'block' || sel.id === hoverBox.id)) {
    hoverRingEl.hidden = true;
    return;
  }
  const rect = svg.getBoundingClientRect();
  if (!rect.width) { hoverRingEl.hidden = true; return; }
  const sx = rect.width / PW, sy = rect.height / PH;
  let r = null, label = '';
  if (hoverBox.kind === 'photo') { r = PHOTO(); label = 'Profile photo'; }
  else if (hoverBox.kind === 'panel') { r = PANEL_R; label = 'Profile block'; }
  else if (hoverBox.kind === 'block') {
    const b = blockById(hoverBox.id);
    if (b) { r = blockRect(b); label = `Block ${S.blocks.indexOf(b) + 1}`; }
  }
  if (!r) { hoverRingEl.hidden = true; return; }
  hoverRingEl.style.left = ((r.x + BL) * sx) + 'px';
  hoverRingEl.style.top = ((r.y + BL) * sy) + 'px';
  hoverRingEl.style.width = (r.w * sx) + 'px';
  hoverRingEl.style.height = (r.h * sy) + 'px';
  hoverRingEl.firstElementChild.textContent = label;
  hoverRingEl.hidden = false;
}
function updateGridHover(cell) {
  hoverCell = cell || null;
  if (!hoverHintEl) {
    const layer = $('inlineLayer'); if (!layer) return;
    hoverHintEl = document.createElement('div');
    hoverHintEl.className = 'grid-hover-hint';
    hoverHintEl.hidden = true;
    hoverHintEl.innerHTML = '<span class="gh-plus">+</span><span class="gh-tip"></span>';
    layer.appendChild(hoverHintEl);
  }
  if (!hoverCell || view.preview || drag || gizmoBusy || panDrag || spaceDown || inlineEd) {
    hoverHintEl.hidden = true;
    return;
  }
  const rect = svg.getBoundingClientRect();
  if (!rect.width) { hoverHintEl.hidden = true; return; }
  const sx = rect.width / PW, sy = rect.height / PH;
  const x = hoverCell.c * CW, y = BY[hoverCell.b], w = CW, h = BY[hoverCell.b + 1] - BY[hoverCell.b];
  hoverHintEl.style.left = ((x + BL) * sx) + 'px';
  hoverHintEl.style.top = ((y + BL) * sy) + 'px';
  hoverHintEl.style.width = (w * sx) + 'px';
  hoverHintEl.style.height = (h * sy) + 'px';
  hoverHintEl.classList.toggle('top-row', hoverCell.b === 0);
  hoverHintEl.querySelector('.gh-tip').textContent = sel ? 'Drag to add box' : 'Click or drag to add box';
  hoverHintEl.hidden = false;
}
svg.addEventListener('pointerleave', () => { if (hoverCell) updateGridHover(null); if (hoverBox) updateBoxHover(null); });
svg.addEventListener('pointerdown', e => {
  if (e.button !== 0 || view.preview) return;
  updateGridHover(null); updateBoxHover(null);
  closeInlineEdit();
  const p = toPt(e);
  // resize handles
  if (sel && sel.kind === 'block') {
    const b = blockById(sel.id);
    if (b) { const h = handlesOf(blockRect(b)).find(h => Math.abs(h.x - p.x) < 20 && Math.abs(h.y - p.y) < 20); if (h) { drag = {mode: 'resize', id: b.id, e: h.e}; svg.setPointerCapture(e.pointerId); return; } }
  }
  // programme sticker sits on top of photo / name bar / neighbouring block
  if (inSticker(p)) {
    sel = {kind: 'sticker'};
    openRightTab('design'); render(); renderInspector(); renderLibrary();
    return;
  }
  if (inR(p, PHOTO())) {
    const changed = !(sel && sel.kind === 'photo');
    sel = {kind: 'photo'}; gizmoHover = true;
    if (!changed) { drag = {mode: 'pan', last: p, startX: e.clientX, startY: e.clientY, moved: false}; svg.setPointerCapture(e.pointerId); }
    openRightTab('design'); render(); renderInspector(); renderLibrary();
    return;
  }
  if (inR(p, PANEL_R)) {
    const target = panelFocusAt(p);
    sel = {kind: 'panel', focus: (target === 'qr' || target === 'looking') ? target : null};
    openRightTab('design'); render(); renderInspector(); renderLibrary();
    if (target === 'name' || target === 'bio') startInlineEdit(target);
    return;
  }
  const b = blockAtPt(p);
  if (b) {
    const changed = !(sel && sel.kind === 'block' && sel.id === b.id);
    sel = {kind: 'block', id: b.id}; gizmoHover = true;
    if (!changed) { drag = {mode: 'pan', last: p, startX: e.clientX, startY: e.clientY, moved: false, blockId: b.id, start: p}; svg.setPointerCapture(e.pointerId); }
    if (changed) { openRightTab('design'); render(); renderInspector(); renderLibrary(); }
    return;
  }
  const c = cellAt(p);
  if (c && !inProfile(c.c, c.b)) {
    drag = {mode: 'draw', a: c, z: c, hadSel: !!sel, moved: false};
    sel = null; svg.setPointerCapture(e.pointerId); render(); renderInspector(); renderLibrary();
    return;
  }
  if (sel) { sel = null; render(); renderInspector(); renderLibrary(); }
});
svg.addEventListener('pointermove', e => {
  if (!drag) {
    if (view.preview) { svg.style.cursor = 'default'; updateGridHover(null); updateBoxHover(null); return; }
    const p = toPt(e);
    const gt = gizmoTarget();
    const overSel = !!(gt && !inSticker(p) && inR(p, gt.r));
    if (overSel !== gizmoHover && !gizmoBusy) { gizmoHover = overSel; updateImgGizmo(); }
    if (inSticker(p)) { svg.style.cursor = 'pointer'; updateGridHover(null); updateBoxHover(null); }
    else if (inR(p, PHOTO())) { svg.style.cursor = 'pointer'; updateGridHover(null); updateBoxHover({kind: 'photo'}); }
    else if (inR(p, PANEL_R)) { const t = panelFocusAt(p); svg.style.cursor = (t === 'name' || t === 'bio') ? 'text' : 'pointer'; updateGridHover(null); updateBoxHover({kind: 'panel'}); }
    else {
      const hb = blockAtPt(p);
      if (hb) {
        svg.style.cursor = 'pointer'; updateGridHover(null);
        if (!hoverBox || hoverBox.kind !== 'block' || hoverBox.id !== hb.id) updateBoxHover({kind: 'block', id: hb.id});
      } else {
        updateBoxHover(null);
        const c = cellAt(p);
        const empty = !!(c && !inProfile(c.c, c.b));
        svg.style.cursor = empty ? 'crosshair' : 'default';
        if (!empty) updateGridHover(null);
        else if (!hoverCell || hoverCell.c !== c.c || hoverCell.b !== c.b) updateGridHover(c);
      }
    }
    return;
  }
  const p = toPt(e);
  if (drag.mode === 'draw') {
    const c = {c: clamp(Math.floor(p.x / CW), 0, NC - 1), b: bandAt(clamp(p.y, 0, H - 1))};
    if (c.c !== drag.z.c || c.b !== drag.z.b) { drag.z = c; drag.moved = true; render(); }
  } else if (drag.mode === 'pan') {
    const t = panTarget(); if (!t) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
      drag.moved = true; drag.last = p; drag.rawFx = t.obj.fx; drag.rawFy = t.obj.fy;
    }
    applyPanWithSnap(t, drag, p);
    render();
  } else if (drag.mode === 'resize') {
    const b = blockById(drag.id); if (!b) return;
    const n = {c0: b.c0, c1: b.c1, b0: b.b0, b1: b.b1};
    const nearestBand = y => { let k = 0, d = 1e9; BY.forEach((v, i) => { if (Math.abs(v - y) < d) { d = Math.abs(v - y); k = i; } }); return k; };
    if (drag.e === 'r') n.c1 = clamp(Math.round(p.x / CW) - 1, b.c0, NC - 1);
    if (drag.e === 'l') n.c0 = clamp(Math.round(p.x / CW), 0, b.c1);
    if (drag.e === 'b') n.b1 = clamp(nearestBand(p.y) - 1, b.b0, NB - 1);
    if (drag.e === 't') n.b0 = clamp(nearestBand(p.y), 0, b.b1);
    if ((n.c0 !== b.c0 || n.c1 !== b.c1 || n.b0 !== b.b0 || n.b1 !== b.b1) && fitsFree(n, b.id)) {
      Object.assign(b, n);
      render(); renderInspector();
    }
  }
});
function endDrag() {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.mode === 'draw') {
    const r = drawRectFrom(d);
    if (!d.moved && d.hadSel) { render(); return; }          // click on empty space just deselects
    if (fitsFree(r)) {
      const b = newBlock(r.c0, r.c1, r.b0, r.b1);
      S.blocks.push(b); sortBlocks(); sel = {kind: 'block', id: b.id};
      if (coversPunch(b)) toast('Note: a punch hole will go through this block’s top corner. That’s allowed, just keep important content away from the dot.', 4000);
      autofill(true);
      if (S.blocks.length > MAX_BLOCKS) toast(`That's ${S.blocks.length} blocks. The template allows ${MAX_BLOCKS} at most.`);
      commit();
    } else { toast('Blocks can’t overlap the profile or other blocks.'); render(); }
  } else {
    sortBlocks(); commit();
  }
}
let quickPopEl = null, quickPopFor = null;
function closeQuickImgPop() {
  quickPopFor = null;
  if (quickPopEl) quickPopEl.hidden = true;
}
function openQuickImgPop(blockId, cx, cy) {
  const b = blockById(blockId); if (!b || b.type !== 'image') return;
  if (!quickPopEl) {
    quickPopEl = document.createElement('div');
    quickPopEl.className = 'quick-img-pop';
    quickPopEl.hidden = true;
    document.body.appendChild(quickPopEl);
  }
  quickPopFor = blockId;
  const idx = S.blocks.indexOf(b) + 1;
  const proj = S.library.map(id => IMGS.get(id)).filter(Boolean);
  quickPopEl.innerHTML = `<div class="quick-img-head"><b>Block ${idx} · Image</b><button type="button" id="qpClose" aria-label="Close">×</button></div>` +
    `<div class="quick-img-body">${proj.length ? '<div class="quick-img-grid" id="qpGrid"></div>' : '<p class="hint" style="margin:0">No uploaded images yet.</p>'}</div>` +
    `<div class="quick-img-actions"><button type="button" class="small primary" id="qpUpload">+ Upload new</button>${IMGS.get(b.img) ? '<button type="button" class="small ghost" id="qpRemove">Remove</button>' : ''}</div>`;
  const grid = quickPopEl.querySelector('#qpGrid');
  if (grid) {
    proj.forEach(item => {
      const used = S.blocks.filter(k => k.type === 'image' && k.img === item.id).map(k => S.blocks.indexOf(k) + 1);
      const t = document.createElement('button');
      t.type = 'button';
      t.className = 'thumb' + (used.length ? ' used' : '') + (b.img === item.id ? ' cur' : '');
      t.appendChild(thumbCanvas(item, 110));
      const nm = document.createElement('span'); nm.className = 'thumb-name'; nm.textContent = item.name;
      t.appendChild(nm);
      if (used.length) t.dataset.used = used.join(',');
      t.onclick = () => {
        b.type = 'image'; b.img = item.id; b.zoom = 1; b.fx = .5; b.fy = .5;
        commit();
        openQuickImgPop(blockId, cx, cy);
      };
      grid.appendChild(t);
    });
  }
  quickPopEl.querySelector('#qpClose').onclick = closeQuickImgPop;
  quickPopEl.querySelector('#qpUpload').onclick = () => { closeQuickImgPop(); pickForBlock(blockId); };
  const rm = quickPopEl.querySelector('#qpRemove');
  if (rm) rm.onclick = () => { b.img = null; commit(); closeQuickImgPop(); };
  quickPopEl.hidden = false;
  const pw = quickPopEl.offsetWidth || 272, ph = quickPopEl.offsetHeight || 220;
  const left = clamp(cx + 12, 12, window.innerWidth - pw - 12);
  const top = clamp(cy - 24, 56, window.innerHeight - ph - 12);
  quickPopEl.style.left = left + 'px';
  quickPopEl.style.top = top + 'px';
}
document.addEventListener('pointerdown', e => {
  if (quickPopEl && !quickPopEl.hidden && !quickPopEl.contains(e.target)) closeQuickImgPop();
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && quickPopEl && !quickPopEl.hidden) { e.preventDefault(); closeQuickImgPop(); }
});
svg.addEventListener('dblclick', e => {
  if (view.preview) return;
  const p = toPt(e);
  if (inSticker(p)) return;
  if (inR(p, PHOTO())) { $('photoInput').click(); return; }
  const b = blockAtPt(p);
  if (b && b.type === 'image') {
    sel = {kind: 'block', id: b.id};
    render(); renderInspector(); renderLibrary();
    if (S.library.some(id => IMGS.has(id))) openQuickImgPop(b.id, e.clientX, e.clientY);
    else pickForBlock(b.id);
  }
});
svg.addEventListener('pointerup', e => { if (drag) drag.lastUp = toPt(e); endDrag(); });
svg.addEventListener('pointercancel', endDrag);
function deleteSelected() {
  if (!sel || sel.kind !== 'block') return;
  S.blocks = S.blocks.filter(b => b.id !== sel.id); sel = null; commit();
}
document.addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel && sel.kind === 'block') { e.preventDefault(); deleteSelected(); }
  if (e.key === 'Escape' && sel) { sel = null; render(); renderInspector(); renderLibrary(); }
});

/* ============================== board zoom & free pan (Figma-style) ============================== */
const stage = $('stage'), boardWrap = $('boardWrap');
const ZMIN = 0.5, ZMAX = 8, MIN_VIS = 80;
let zoom = 1, baseW = 0, baseH = 0, panX = 0, panY = 0;
function fitBase() {
  const cs = getComputedStyle(stage), padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const aw = Math.max(50, stage.clientWidth - padX), ah = Math.max(80, stage.clientHeight - padY);
  baseH = Math.min(ah, aw * PH / PW); baseW = baseH * PW / PH;
}
function clampPan() {
  const bw = baseW * zoom, bh = baseH * zoom, sw = stage.clientWidth, sh = stage.clientHeight;
  const maxX = Math.max(0, (sw + bw) / 2 - MIN_VIS);
  const maxY = Math.max(0, (sh + bh) / 2 - MIN_VIS);
  panX = clamp(panX, -maxX, maxX);
  panY = clamp(panY, -maxY, maxY);
}
function applyPan() { clampPan(); boardWrap.style.transform = `translate3d(${panX}px, ${panY}px, 0)`; }
let panVelX = 0, panVelY = 0, panRaf = 0, panLastRaf = 0;
function stopPanInertia() {
  if (panRaf) { cancelAnimationFrame(panRaf); panRaf = 0; }
  panVelX = 0; panVelY = 0;
}
function startPanInertia(vx, vy) {
  stopPanInertia();
  if (Math.hypot(vx, vy) < 0.08) return;
  panVelX = vx; panVelY = vy;
  panLastRaf = performance.now();
  const step = now => {
    const dt = Math.min(48, Math.max(1, now - panLastRaf));
    panLastRaf = now;
    const prevX = panX, prevY = panY;
    panX += panVelX * dt;
    panY += panVelY * dt;
    applyPan();
    if (panX === prevX) panVelX = 0;
    if (panY === prevY) panVelY = 0;
    const decay = Math.pow(0.91, dt / 16.67);
    panVelX *= decay; panVelY *= decay;
    if (Math.hypot(panVelX, panVelY) > 0.02) panRaf = requestAnimationFrame(step);
    else { panRaf = 0; panVelX = 0; panVelY = 0; }
  };
  panRaf = requestAnimationFrame(step);
}
function applySize() {
  svg.style.width = (baseW * zoom) + 'px';
  svg.style.height = (baseH * zoom) + 'px';
  $('zFit').textContent = Math.round(zoom * 100) + '%';
  applyPan();
  positionInlineEdit(); updateImgGizmo(); updateGridHover(hoverCell); updateBoxHover(hoverBox);
}
function setZoom(z, cx, cy) {                          // cx, cy = screen point to keep fixed (defaults to stage centre)
  stopPanInertia();
  z = clamp(z, ZMIN, ZMAX); if (Math.abs(z - zoom) < 1e-4) return;
  const sr = stage.getBoundingClientRect();
  if (cx == null) { cx = sr.left + sr.width / 2; cy = sr.top + sr.height / 2; }
  const r0 = svg.getBoundingClientRect(), fx = (cx - r0.left) / r0.width, fy = (cy - r0.top) / r0.height;
  zoom = z;
  svg.style.width = (baseW * zoom) + 'px'; svg.style.height = (baseH * zoom) + 'px';
  const r1 = svg.getBoundingClientRect();
  panX += cx - (r1.left + fx * r1.width);
  panY += cy - (r1.top + fy * r1.height);
  applySize();
  if (IMG_MODE === 'canvas') paintCanvases();
}
function resetView() { stopPanInertia(); zoom = 1; panX = 0; panY = 0; applySize(); if (IMG_MODE === 'canvas') paintCanvases(); }
const zoomBy = (f, cx, cy) => setZoom(zoom * f, cx, cy);
$('zIn').onclick = () => zoomBy(1.25); $('zOut').onclick = () => zoomBy(1 / 1.25); $('zFit').onclick = resetView;
stage.addEventListener('wheel', e => {
  e.preventDefault();
  stopPanInertia();
  if (e.ctrlKey || e.metaKey) {
    zoomBy(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025)), e.clientX, e.clientY);
  } else {
    const mult = e.deltaMode === 1 ? 24 : 1;
    panX -= e.deltaX * mult; panY -= e.deltaY * mult;
    applyPan();
  }
}, {passive: false});
let gScale = 1;                                         // Safari trackpad pinch
stage.addEventListener('gesturestart', e => { e.preventDefault(); gScale = 1; });
stage.addEventListener('gesturechange', e => { e.preventDefault(); zoomBy(e.scale / gScale, e.clientX, e.clientY); gScale = e.scale; });
stage.addEventListener('gestureend', e => e.preventDefault());
document.addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key === '=' || e.key === '+') { e.preventDefault(); zoomBy(1.25); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(1 / 1.25); }
    else if (e.key === '0') { e.preventDefault(); resetView(); }
  }
});
// Space + drag (or middle-mouse drag) pans the board at any zoom
let spaceDown = false, panDrag = null;
let overStage = false;
stage.addEventListener('pointerenter', () => { overStage = true; }); stage.addEventListener('pointerleave', () => { overStage = false; });
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  if (!overStage && !spaceDown) return;               // Space keeps its normal meaning elsewhere
  e.preventDefault();
  if (document.activeElement.tagName === 'BUTTON') document.activeElement.blur();   // don't "press" a focused button
  if (!spaceDown) { spaceDown = true; stage.classList.add('panmode'); }
});
document.addEventListener('keyup', e => { if (e.code === 'Space' && spaceDown) { e.preventDefault(); spaceDown = false; stage.classList.remove('panmode'); } });
stage.addEventListener('pointerdown', e => {
  if (e.button === 0 && !spaceDown && e.target === stage) {
    closeInlineEdit();
    if (sel) { sel = null; render(); renderInspector(); renderLibrary(); }
  }
});
stage.addEventListener('pointerdown', e => {
  stopPanInertia();
  if (!(spaceDown || e.button === 1)) return;
  e.preventDefault(); e.stopPropagation();
  const now = performance.now();
  panDrag = {x: e.clientX, y: e.clientY, px: panX, py: panY, lx: e.clientX, ly: e.clientY, lt: now, vx: 0, vy: 0, id: e.pointerId};
  stage.setPointerCapture(e.pointerId); stage.classList.add('panning');
}, true);
stage.addEventListener('pointermove', e => {
  if (!panDrag) return;
  const now = performance.now(), dt = now - panDrag.lt;
  if (dt > 0) {
    const ivx = (e.clientX - panDrag.lx) / dt, ivy = (e.clientY - panDrag.ly) / dt;
    panDrag.vx = panDrag.vx * 0.6 + ivx * 0.4;
    panDrag.vy = panDrag.vy * 0.6 + ivy * 0.4;
    panDrag.lx = e.clientX; panDrag.ly = e.clientY; panDrag.lt = now;
  }
  panX = panDrag.px + (e.clientX - panDrag.x);
  panY = panDrag.py + (e.clientY - panDrag.y);
  applyPan();
});
const endPan = () => {
  if (!panDrag) return;
  const {vx, vy, lt} = panDrag;
  panDrag = null; stage.classList.remove('panning');
  if (performance.now() - lt < 60) startPanInertia(vx, vy);
};
stage.addEventListener('pointerup', endPan); stage.addEventListener('pointercancel', endPan);
new ResizeObserver(() => { fitBase(); applySize(); }).observe(stage);
fitBase(); applySize();

/* ============================== presets & toolbar ============================== */
function layoutThumb(L) {
  const sh = ['#9C9A92', '#B4B2A9', '#888780', '#C2C0B6', '#A3A198'];
  const panelHex = swRGB(S.profile.panel), bgHex = swRGB(S.bg);
  const stHex = STICKERS[S.profile.sticker] ? stRGB(STICKERS[S.profile.sticker]) : stRGB(STICKERS.VC);
  let o = `<svg viewBox="-6 -6 1092 2172" aria-hidden="true"><rect x="0" y="0" width="1080" height="2160" fill="${bgHex}"/>`;
  if (!L.blocks.length) {
    for (let c = 1; c < NC; c++) o += `<line x1="${c * CW}" y1="0" x2="${c * CW}" y2="${H}" stroke="#00000033" stroke-width="10" stroke-dasharray="28 18"/>`;
    for (let b = 1; b < NB; b++) o += `<line x1="0" y1="${BY[b]}" x2="${W}" y2="${BY[b]}" stroke="#00000033" stroke-width="10" stroke-dasharray="28 18"/>`;
  }
  L.blocks.forEach((b, k) => { const x = b[0] * CW, y = BY[b[2]], w = (b[1] - b[0] + 1) * CW, h = BY[b[3] + 1] - BY[b[2]]; o += `<rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 16}" fill="${b[4] === 'c' ? panelHex : sh[k % 5]}"/>`; });
  const py = L.tall ? 8 : 188, ph = 532 - py;
  const headY = L.tall ? 248 : 322, headR = L.tall ? 56 : 52;
  const bodyD = L.tall
    ? 'M64 532 C64 384 114 332 180 332 C246 332 296 384 296 532 Z'
    : 'M76 532 C76 432 122 396 180 396 C238 396 284 432 284 532 Z';
  o += `<rect x="8" y="${py}" width="344" height="${ph}" fill="#2A2927"/>` +
    `<circle cx="180" cy="${headY}" r="${headR}" fill="#706D67"/>` +
    `<path d="${bodyD}" fill="#706D67"/>` +
    `<rect x="8" y="548" width="344" height="704" fill="${panelHex}"/><rect x="28" y="562" width="326" height="36" fill="#fff"/><rect x="28" y="598" width="326" height="38" fill="#1B1B1A"/><circle cx="380" cy="510" r="80" fill="${stHex}"/></svg>`;
  return o;
}
function refreshLayoutThumbs() {
  const g = $('galgrid');
  if (g) g.querySelectorAll('.lay').forEach((btn, i) => { if (PRESETS[i]) btn.innerHTML = layoutThumb(PRESETS[i]) + `<span>${PRESETS[i].name}</span>`; });
  const ob = $('obLayouts');
  if (ob) ob.querySelectorAll('.lay').forEach((btn, i) => { if (PRESETS[i]) btn.innerHTML = layoutThumb(PRESETS[i]) + `<span>${PRESETS[i].name}</span>`; });
}
(function buildGallery() {
  const g = $('galgrid');
  PRESETS.forEach((L, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lay';
    b.innerHTML = layoutThumb(L) + `<span>${L.name}</span>`;
    b.onclick = () => applyLayout(i);
    g.appendChild(b);
  });
})();
/* ============================== Figma-style sidebar tabs ============================== */
const leftDock = $('leftDock'), btnToggleLeft = $('btnToggleLeft');
function openLeftTab(name) {
  if (leftDock) leftDock.classList.remove('collapsed');
  if (btnToggleLeft) btnToggleLeft.classList.remove('collapsed');
  document.querySelectorAll('[data-ltab]').forEach(b => {
    const on = b.dataset.ltab === name;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
  });
  document.querySelectorAll('[data-lpane]').forEach(p => { p.hidden = p.dataset.lpane !== name; p.classList.toggle('on', p.dataset.lpane === name); });
}
function openRightTab(name) {
  document.querySelectorAll('[data-rtab]').forEach(b => {
    const on = b.dataset.rtab === name;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
  });
  document.querySelectorAll('[data-rpane]').forEach(p => { p.hidden = p.dataset.rpane !== name; p.classList.toggle('on', p.dataset.rpane === name); });
}
document.querySelectorAll('[data-ltab]').forEach(b => {
  b.onclick = () => {
    const alreadyOn = b.classList.contains('on') && leftDock && !leftDock.classList.contains('collapsed');
    if (alreadyOn) { leftDock.classList.add('collapsed'); if (btnToggleLeft) btnToggleLeft.classList.add('collapsed'); }
    else openLeftTab(b.dataset.ltab);
  };
});
if (btnToggleLeft && leftDock) {
  btnToggleLeft.onclick = () => {
    const collapsed = leftDock.classList.toggle('collapsed');
    btnToggleLeft.classList.toggle('collapsed', collapsed);
    btnToggleLeft.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  };
}
document.querySelectorAll('[data-rtab]').forEach(b => { b.onclick = () => openRightTab(b.dataset.rtab); });

function toggleGallery(open) { if (open) openLeftTab('layouts'); }
function applyLayout(i) {
  const L = PRESETS[i];
  const imgs = S.blocks.filter(b => b.type === 'image' && IMGS.get(b.img)).map(b => b.img);
  S.parked = [];
  S.blocks = L.blocks.map(([c0, c1, b0, b1, t]) => newBlock(c0, c1, b0, b1, t === 'c' ? {type: 'color', color: S.profile.panel} : {}));
  S.profile.photoTall = !!L.tall;                 // each layout sets its own photo size; students can still change it after
  if (S.profile.photoTall) trimForTall();
  sortBlocks();
  S.blocks.forEach(b => { if (b.type === 'image' && imgs.length) b.img = imgs.shift(); });
  autofill(true); sel = null; toggleGallery(false); syncChoices(); commit();
  toast(`“${L.name}” applied · Ctrl+Z to undo`);
}
/* ============================== in-theme confirm dialog ============================== */
let confirmRes = null;
function askConfirm({title = 'Confirm', body = '', okText = 'Confirm', danger = false}) {
  return new Promise(resolve => {
    const wrap = $('confirmDlg'), okBtn = $('cfOk'), cancelBtn = $('cfCancel');
    $('cfTitle').textContent = title;
    $('cfBody').textContent = body;
    okBtn.textContent = okText;
    okBtn.className = danger ? 'danger-solid' : 'primary';
    wrap.hidden = false;
    const finish = val => {
      wrap.hidden = true;
      confirmRes = null;
      resolve(val);
    };
    confirmRes = finish;
    okBtn.onclick = () => finish(true);
    cancelBtn.onclick = () => finish(false);
    wrap.onclick = e => { if (e.target === wrap) finish(false); };
    setTimeout(() => okBtn.focus(), 0);
  });
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && confirmRes) { e.preventDefault(); confirmRes(false); }
});

async function askClearBlocks() {
  if (!S.blocks.length) return;
  const ok = await askConfirm({
    title: 'Clear all blocks?',
    body: `This will remove all ${S.blocks.length} shape block${S.blocks.length === 1 ? '' : 's'} from the board. Your uploaded images stay in the Images tab, and you can undo anytime with Ctrl+Z.`,
    okText: 'Clear blocks',
    danger: true,
  });
  if (!ok) return;
  S.blocks = []; sel = null; commit();
  toast('All blocks cleared · Ctrl+Z to undo');
}
$('btnClear').onclick = askClearBlocks;
if ($('btnClearLayout')) $('btnClearLayout').onclick = askClearBlocks;
$('tGrid').onchange = e => { view.grid = e.target.checked; render(); };
$('tZones').onchange = e => { view.zones = e.target.checked; render(); };
$('tTrim').onchange = e => { view.trim = e.target.checked; render(); };
function setPreview(on) {
  if (on) { closeInlineEdit(); hideImgGizmo(); }
  view.preview = !!on;
  const btn = $('btnPreview'), pills = $('viewPills'), banner = $('previewBanner');
  if (btn) { btn.classList.toggle('on', view.preview); btn.setAttribute('aria-pressed', view.preview); }
  if (pills) pills.classList.toggle('dimmed', view.preview);
  if (banner) banner.hidden = !view.preview;
  document.body.classList.toggle('preview-mode', view.preview);
  fitBase(); applySize(); render();
}
if ($('btnPreview')) $('btnPreview').onclick = () => setPreview(!view.preview);
if ($('btnExitPreview')) $('btnExitPreview').onclick = () => setPreview(false);

function setHelp(open) {
  const pop = $('helpPop'), fab = $('btnHelp');
  if (!pop || !fab) return;
  const on = open == null ? pop.hidden : !!open;
  pop.hidden = !on; fab.hidden = on; fab.setAttribute('aria-expanded', on);
}
if ($('btnHelp')) $('btnHelp').onclick = () => setHelp(true);
if ($('btnHelpClose')) $('btnHelpClose').onclick = () => setHelp(false);
document.addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'p' || e.key === 'P') { e.preventDefault(); setPreview(!view.preview); }
  else if (e.key === '?') { e.preventDefault(); setHelp(); }
  else if (e.key === 'Escape' && view.preview) { e.preventDefault(); setPreview(false); }
});
$('btnAutofill').onclick = () => { autofill(false); commit(); };

/* ============================== profile form ============================== */
const swatchTip = $('swatchTip');
function placeTip(el) {
  const r = el.getBoundingClientRect(), tw_ = swatchTip.offsetWidth, th_ = swatchTip.offsetHeight;
  const cx = clamp(r.left + r.width / 2, tw_ / 2 + 8, window.innerWidth - tw_ / 2 - 8);
  const below = r.top - th_ - 10 < 6;
  swatchTip.classList.toggle('below', below);
  swatchTip.style.left = cx + 'px';
  swatchTip.style.top = (below ? r.bottom + 8 : r.top - 8) + 'px';
}
function showSwatchTip(btn, s) {
  if (!swatchTip) return;
  const cmykTxt = `C${Math.round(s.c[0] * 100)} M${Math.round(s.c[1] * 100)} Y${Math.round(s.c[2] * 100)} K${Math.round(s.c[3] * 100)}`;
  swatchTip.classList.remove('text-only');
  swatchTip.innerHTML = `<span class="st-chip" style="background:${s.proofHex || s.hex}"></span><span class="st-txt"><b>${esc(s.name)} · ${esc(s.city)}</b><span>${cmykTxt} · FOGRA39</span></span>`;
  swatchTip.hidden = false;
  placeTip(btn);
}
function showTextTip(el, txt) {
  if (!swatchTip || !txt) return;
  swatchTip.classList.add('text-only');
  swatchTip.textContent = txt;
  swatchTip.hidden = false;
  placeTip(el);
}
function hideSwatchTip() { if (swatchTip) swatchTip.hidden = true; }
// Universal in-theme tooltip for all [title] / [data-tip] controls
let tipOwner = null;
function claimTip(target) {
  const el = target && target.closest ? target.closest('[title],[data-tip]') : null;
  if (!el) return null;
  if (el.hasAttribute('title')) {
    const t = el.getAttribute('title');
    if (t) el.dataset.tip = t;
    el.removeAttribute('title');
  }
  return el.dataset.tip ? el : null;
}
document.addEventListener('pointerover', e => {
  if (e.buttons || gizmoBusy || panDrag) { tipOwner = null; hideSwatchTip(); return; }
  const el = claimTip(e.target);
  if (el === tipOwner) return;
  tipOwner = el;
  if (el) showTextTip(el, el.dataset.tip);
  else if (!e.target.closest || !e.target.closest('.sw')) hideSwatchTip();
});
document.addEventListener('pointerout', e => {
  if (tipOwner && (!e.relatedTarget || !tipOwner.contains(e.relatedTarget))) { tipOwner = null; hideSwatchTip(); }
});
document.addEventListener('focusin', e => {
  if (!e.target || !e.target.matches || !e.target.matches(':focus-visible')) return;
  const el = claimTip(e.target);
  if (el) { tipOwner = el; showTextTip(el, el.dataset.tip); }
});
document.addEventListener('focusout', () => { if (tipOwner) { tipOwner = null; hideSwatchTip(); } });
document.addEventListener('pointerdown', () => { tipOwner = null; hideSwatchTip(); }, true);
document.addEventListener('wheel', () => { if (tipOwner) { tipOwner = null; hideSwatchTip(); } }, {passive: true, capture: true});

function makeSwatches(host, get, set) {
  host.innerHTML = '';
  SWATCHES.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sw' + (get() === i ? ' on' : ''); b.style.background = swRGB(i);
    b.setAttribute('aria-label', `${s.name} (${s.city})`);
    b.onmouseenter = () => showSwatchTip(b, s);
    b.onfocus = () => showSwatchTip(b, s);
    b.onmouseleave = hideSwatchTip;
    b.onblur = hideSwatchTip;
    b.onclick = () => { set(i); host.querySelectorAll('.sw').forEach((x, j) => x.classList.toggle('on', j === i)); };
    host.appendChild(b);
  });
}
const fields = {
  fName:    {key: 'name',    fits: v => tw(fkBold, v.trim().replace(/\s+/g, ' ').toUpperCase(), TY.nameSize) <= TY.nameMaxW, msg: 'Your name has to fit on the name bar, before the sticker. Try a shorter form (e.g. drop a middle name).'},
  fBio:     {key: 'bio',     fits: v => layoutBody(v, S.profile.web).fits, msg: 'Text limit reached. The template’s font size and spacing are fixed, so keep it concise.'},
  fWeb:     {key: 'web',     fits: v => layoutBody(S.profile.bio, v).fits, msg: 'No room left for the website line. Shorten your text above.'},
};
const lastGood = {};
let evalT = null;
function scheduleEval() { clearTimeout(evalT); evalT = setTimeout(() => { lastEval = evaluate(); renderRules(lastEval); }, 180); }

function applyFieldInput(id, srcEl) {
  const f = fields[id], el = srcEl || $(id);
  if (f.fits(el.value)) { lastGood[id] = el.value; S.profile[f.key] = el.value; }
  else {
    // keep as much of the inserted text as fits (cut at a word boundary), drop the rest
    const old = lastGood[id] || '', v = el.value;
    let i = 0; while (i < old.length && i < v.length && old[i] === v[i]) i++;
    let j = 0; while (j < old.length - i && j < v.length - i && old[old.length - 1 - j] === v[v.length - 1 - j]) j++;
    const before = v.slice(0, i), ins = v.slice(i, v.length - j), after = v.slice(v.length - j);
    let lo = 0, hi = ins.length;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (f.fits(before + ins.slice(0, m) + after)) lo = m; else hi = m - 1; }
    let k = lo;
    if (ins.length > 1 && k < ins.length) { const sp = ins.lastIndexOf(' ', k); if (sp > 0) k = sp; }
    const nv = before + ins.slice(0, k) + after;
    const ok = f.fits(nv);
    el.value = ok ? nv : old;
    const pos = ok ? i + k : i;
    try { el.setSelectionRange(pos, pos); } catch (e) {}
    if (ok) { lastGood[id] = nv; S.profile[f.key] = nv; }
    toast(k > 0 && ins.length > 1 ? f.msg + ' The rest was not added.' : f.msg);
  }
  // sync inspector input when edited inline on the board or in setup modal
  const mirrorMap = {fName: 'ipName', fBio: 'ipBio', fWeb: 'ipWeb'};
  const rightEl = $(mirrorMap[id]); if (rightEl && rightEl !== el) rightEl.value = S.profile[f.key];
  updateMeters(); markStarted(); renderPanelText(); scheduleEval(); persistSoon();
  if (id === 'fBio' || id === 'fWeb') { clearTimeout(spellT); spellT = setTimeout(() => renderSpell(false), 900); }
}
function syncChoices() {
  document.querySelectorAll('[data-look]').forEach(c => { const on = c.dataset.look === S.profile.looking; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); });
  document.querySelectorAll('[data-sticker]').forEach(c => { const on = c.dataset.sticker === S.profile.sticker; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); });
  const imSt = $('imSticker');
  if (imSt) {
    imSt.classList.toggle('bad', !STICKERS[S.profile.sticker]);
    imSt.textContent = STICKERS[S.profile.sticker] ? `Selected: ${STICKERS[S.profile.sticker].label}` : 'Pick a programme sticker before exporting.';
  }
  if ($('iTall')) $('iTall').checked = !!S.profile.photoTall;
}
function buildStickerPicker(host) {
  if (!host) return;
  host.innerHTML = '';
  Object.entries(STICKERS).forEach(([k, st]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.sticker = k; b.setAttribute('role', 'radio'); b.title = st.label;
    b.innerHTML = `<svg viewBox="-82 -82 164 164" aria-hidden="true"><path d="${stickerPath(0, 0, 160)}" fill="${stRGB(st)}"/>${st.lines.map(([t, by, ox]) => `<text x="${ox * 160}" y="${by * 160}" text-anchor="middle" font-size="23" font-weight="700" fill="#000" style="font-family:'EIL Sans',sans-serif">${t}</text>`).join('')}</svg><span>${k}</span>`;
    b.onclick = () => { S.profile.sticker = k; syncChoices(); commit(); };
    host.appendChild(b);
  });
}
function applyPhoneInput(ccEl, phEl) {
  const cc = ccEl.value.replace(/\D/g, '').slice(0, 3); if (ccEl.value !== cc) ccEl.value = cc;
  const ph = cleanPhone(phEl.value, cc);
  if (phEl.value !== ph) { const typedExtra = phEl.value.replace(/\D/g, '').length > 10; phEl.value = ph; if (typedExtra) toast('WhatsApp numbers are 10 digits. Extra digits were removed.'); }
  S.profile.cc = cc; S.profile.phone = ph;
  if ($('ipCC') && $('ipCC') !== ccEl) $('ipCC').value = cc;
  if ($('ipPhone') && $('ipPhone') !== phEl) $('ipPhone').value = ph;
  updateMeters(); markStarted(); render(); renderQRBig(); persistSoon();
}
function updateMeters() {
  const p = S.profile;
  const nw = tw(fkBold, nameText(), TY.nameSize);
  const nameMsg = nameText() ? `${Math.round(nw / TY.nameMaxW * 100)}% of name bar used` : '';
  if ($('imName')) $('imName').textContent = nameMsg;
  const L = layoutBody(p.bio, p.web);
  const used = L.lines.length ? (L.lastY - TY.bodyY + TY.lead) / (TY.bodyMaxBase - TY.bodyY + TY.lead) : 0;
  const left = Math.floor((TY.bodyMaxBase - L.lastY) / TY.lead + 1e-6);
  const barCls = left <= 0 ? 'full' : left <= 3 ? 'near' : '';
  const bioMsg = `${L.lines.length} lines · ${left <= 0 ? 'full' : `room for ~${left} more`}`;
  const bar = $('ipBioBar'); if (bar) { bar.style.width = Math.min(100, used * 100) + '%'; bar.className = barCls; }
  if ($('imBio')) $('imBio').textContent = bioMsg;
  const cw = cleanWeb(p.web), webMsg = (cw && cw !== p.web.trim()) ? `Prints as: ${cw}` : '';
  if ($('imWeb')) $('imWeb').textContent = webMsg;
  const ph = $('imPhone');
  if (ph) {
    if (!p.phone.trim()) { ph.textContent = '10-digit mobile number, digits only.'; ph.classList.remove('bad'); }
    else if (phoneValid()) { ph.textContent = `QR opens WhatsApp chat with +${phoneDigits().cc} ${phoneDigits().n}`; ph.classList.remove('bad'); }
    else { ph.textContent = phoneProblem(); ph.classList.add('bad'); }
  }
}
function renderQRBig() {
  const host = $('qrBig'); if (!host) return;
  const q = getQR();
  if (!q) { host.textContent = 'QR appears here'; return; }
  const {n, runs} = qrRuns(q);
  host.innerHTML = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${runs.map(([c, r, l]) => `M${c} ${r}h${l}v1h-${l}z`).join('')}"/></svg>`;
}

// Extended photo takes the two top-left cells: blocks there are trimmed (and restored when the photo is shortened again)
function trimForTall() {
  const keep = [];
  S.blocks.forEach(b => {
    if (b.b0 === 0 && b.c0 <= 1) {
      if (b.c1 >= 2) { b.trim0 = b.c0; b.c0 = 2; keep.push(b); }
      else S.parked.push(b);
    } else keep.push(b);
  });
  S.blocks = keep;
}
function untrimForTall() {
  S.blocks.forEach(b => { if (b.trim0 != null) { const n = {c0: b.trim0, c1: b.c1, b0: b.b0, b1: b.b1}; if (fitsFree(n, b.id)) b.c0 = b.trim0; delete b.trim0; } });
  (S.parked || []).forEach(b => { if (fitsFree(b)) S.blocks.push(b); });
  S.parked = [];
}
function setPhotoTall(on) {
  on = !!on;
  if (on === !!S.profile.photoTall) return true;
  S.profile.photoTall = on;
  if (on) trimForTall(); else untrimForTall();
  sortBlocks(); sel = {kind: 'photo'}; syncChoices(); commit();
  return true;
}

/* ============================== commit / history (undo-redo) ============================== */
const TEXT_KEYS = ['name', 'bio', 'web', 'cc', 'phone'];   // typed text keeps the browser's own undo
const hist = {undo: [], redo: [], cur: null};
function histSnap() { const c = JSON.parse(JSON.stringify(S)); TEXT_KEYS.forEach(k => delete c.profile[k]); return JSON.stringify(c); }
function record() {
  const snap = histSnap();
  if (hist.cur === null) { hist.cur = snap; return updUndo(); }
  if (snap === hist.cur) return;
  hist.undo.push(hist.cur); if (hist.undo.length > 100) hist.undo.shift();
  hist.cur = snap; hist.redo = []; updUndo();
}
function resetHistory() { hist.undo = []; hist.redo = []; hist.cur = histSnap(); updUndo(); }
function applySnap(str) {
  const keep = {}; TEXT_KEYS.forEach(k => keep[k] = S.profile[k]);
  S = JSON.parse(str); Object.assign(S.profile, keep);
  if (sel && sel.kind === 'block' && !blockById(sel.id)) sel = null;
  hydrateForm(); render(); renderInspector(); renderLibrary(); updateMeters(); persistSoon();
}
function undo() { if (!hist.undo.length) return; hist.redo.push(hist.cur); hist.cur = hist.undo.pop(); applySnap(hist.cur); updUndo(); }
function redo() { if (!hist.redo.length) return; hist.undo.push(hist.cur); hist.cur = hist.redo.pop(); applySnap(hist.cur); updUndo(); }
function updUndo() { $('btnUndo').disabled = !hist.undo.length; $('btnRedo').disabled = !hist.redo.length; }
$('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
document.addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  const mod = e.ctrlKey || e.metaKey; if (!mod) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
});
function commit() { hasStarted = true; render(); renderInspector(); renderLibrary(); updateMeters(); record(); persistSoon(); }

/* ============================== browser storage (IndexedDB): autosave + versions ============================== */
function openDB() {
  return new Promise((res, rej) => {
    let r; try { r = indexedDB.open('eil-board-builder', 1); } catch (e) { return rej(e); }
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('images', {keyPath: 'id'}); d.createObjectStore('versions', {keyPath: 'id'}); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
  });
}
const dbReady = openDB().catch(e => { console.warn('Browser storage unavailable:', e); return null; });
function tx(store, mode, fn) {
  return dbReady.then(d => d && new Promise((res, rej) => {
    const t = d.transaction(store, mode), st = t.objectStore(store); let out;
    const r = fn(st); if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  })).catch(e => { console.warn('storage', e); return null; });
}
const kvGet = k => tx('kv', 'readonly', st => st.get(k));
const kvSet = (k, v) => tx('kv', 'readwrite', st => st.put(v, k));
const putImage = im => tx('images', 'readwrite', st => st.put({id: im.id, name: im.name, kind: im.kind, blob: im.blob}));
const getImage = id => tx('images', 'readonly', st => st.get(id));
const allVersions = () => tx('versions', 'readonly', st => st.getAll()).then(v => (v || []).sort((a, b) => b.time - a.time));
const putVersion = v => tx('versions', 'readwrite', st => st.put(v));
const delVersion = id => tx('versions', 'readwrite', st => st.delete(id));

const AUTO_EVERY = 5 * 60 * 1000, AUTO_KEEP = 20;
let persistT, lastAuto = {time: Date.now(), json: null};
function persistSoon() { clearTimeout(persistT); persistT = setTimeout(persist, 700); }
async function persist() {
  const json = JSON.stringify(S);
  editsSinceSave = true;
  await kvSet('current', {state: JSON.parse(json), time: Date.now()});
  if (Date.now() - lastAuto.time > AUTO_EVERY && json !== lastAuto.json) {
    lastAuto = {time: Date.now(), json};
    await addVersion('auto', 'Autosave');
  }
}
const refIds = st => [...(st.library || []), ...(st.blocks || []).map(b => b.img), ...(st.parked || []).map(b => b.img), st.profile && st.profile.photo && st.profile.photo.img].filter(Boolean);
async function ensureImages(ids) {
  for (const id of new Set(ids)) {
    if (IMGS.has(id)) continue;
    const rec = await getImage(id);
    if (rec && rec.blob) { try { await loadImage(rec.blob, rec.name, rec.kind, rec.id, true); } catch (e) { console.warn(e); } }
  }
}
async function gcImages() {
  const keep = new Set(refIds(S)); (await allVersions()).forEach(v => refIds(v.state).forEach(id => keep.add(id)));
  const ids = await tx('images', 'readonly', st => st.getAllKeys()) || [];
  for (const id of ids) if (!keep.has(id)) await tx('images', 'readwrite', st => st.delete(id));
}
function boardThumb() {
  const k = 96 / 1080, cv = document.createElement('canvas'); cv.width = 96; cv.height = 192;
  const c = cv.getContext('2d'); c.scale(k, k);
  const fill = (r, col) => { c.fillStyle = col; c.fillRect(r.x, r.y, r.w, r.h); };
  const img = (im, r, o) => { const pl = place(im, r, o.zoom, o.fx, o.fy); c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); c.drawImage(im.prev, pl.x, pl.y, pl.w, pl.h); c.restore(); };
  fill({x: 0, y: 0, w: W, h: H}, swRGB(S.bg));
  S.blocks.forEach(b => { const r = blockRect(b); if (b.type === 'color') fill(r, swRGB(b.color)); else if (IMGS.get(b.img)) img(IMGS.get(b.img), r, b); else fill(r, '#e4e1da'); });
  const ph = S.profile.photo && IMGS.get(S.profile.photo.img); if (ph) img(ph, PHOTO(), S.profile.photo); else fill(PHOTO(), '#cfcac1');
  fill(PANEL_R, swRGB(S.profile.panel)); fill(TY.bar, '#fff'); fill(TY.look, '#111');
  fill({x: TY.qr.x, y: TY.qr.y, w: TY.qr.s, h: TY.qr.s}, '#fff');
  if (STICKERS[S.profile.sticker]) { c.fillStyle = STICKERS[S.profile.sticker].hex; c.beginPath(); c.arc(STICKER.cx, STICKER.cy, STICKER.d / 2, 0, 7); c.fill(); }
  try { return cv.toDataURL('image/jpeg', 0.75); } catch (e) { return ''; }
}
async function addVersion(kind, label) {
  const v = {id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind, label, time: Date.now(), state: JSON.parse(JSON.stringify(S)), thumb: boardThumb()};
  await putVersion(v);
  if (kind === 'auto') { const autos = (await allVersions()).filter(x => x.kind === 'auto'); for (const x of autos.slice(AUTO_KEEP)) await delVersion(x.id); }
  if (!$('versions').hidden) renderVersions();
  return v;
}
function migrate(st) {
  st = JSON.parse(JSON.stringify(st));
  const p = st.profile || {};
  if (!LOOKING[p.looking]) p.looking = /intern/i.test(p.looking || '') ? 'INTERNSHIP' : 'PLACEMENT';
  if (!STICKERS[p.sticker]) p.sticker = null;
  const fix = i => (i >= 0 && i < SWATCHES.length) ? i : 0;
  p.panel = p.panel == null ? DEF_PANEL : fix(p.panel); st.bg = st.bg == null ? DEF_BG : fix(st.bg);
  (st.blocks || []).forEach(b => { if (b.color != null) b.color = fix(b.color); });
  st.parked = st.parked || []; st.library = st.library || []; st.pdfMode = st.pdfMode === 'lossless' ? 'lossless' : 'raw'; st.colorMode = st.colorMode === 'rgb' ? 'rgb' : 'cmyk'; st.v = 3; st.profile = p;
  return st;
}
async function loadState(st) {
  await ensureImages(refIds(st));
  S = migrate(st);
  S.library = S.library.filter(id => IMGS.has(id));
  sel = null; hydrateForm(); render(); renderInspector(); renderLibrary(); updateMeters(); renderQRBig(); persistSoon();
}

/* ---------- Versions panel ---------- */
const fmtTime = t => new Date(t).toLocaleString(undefined, {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const KIND = {export: 'Exported PDF', named: 'Saved', auto: 'Autosave'};
async function renderVersions() {
  const list = $('vList'), d = await dbReady;
  if (!d) { $('vNote').innerHTML = 'Versions aren’t available in this browser mode (for example a private window or an embedded preview). Use <b>Save project</b> to keep your work.'; list.innerHTML = ''; return; }
  const vs = await allVersions();
  if (!vs.length) { list.innerHTML = '<p class="hint">No versions yet. They’re created when you export a PDF, save a named version, or every few minutes while you work.</p>'; return; }
  list.innerHTML = '';
  vs.forEach(v => {
    const row = document.createElement('div'); row.className = 'vrow';
    row.innerHTML = `${v.thumb ? `<img src="${v.thumb}" alt="">` : '<div class="vth"></div>'}<div class="vmeta"><b>${esc(v.label)}</b><span><i class="vk ${v.kind}">${KIND[v.kind] || ''}</i> ${fmtTime(v.time)}</span></div><div class="vact"><button class="small" data-a="restore">Restore</button><button class="small ghost" data-a="dup">Duplicate</button><button class="small ghost danger" data-a="del" aria-label="Delete version">Delete</button></div>`;
    row.querySelector('[data-a=restore]').onclick = async () => {
      await addVersion('auto', `Before restoring “${v.label}”`);
      await loadState(v.state); record(); toast(`Restored “${v.label}”. Your previous board was saved as a version.`, 3800);
      closeVersions();
    };
    row.querySelector('[data-a=dup]').onclick = async () => { await putVersion({...v, id: 'v' + Date.now().toString(36), kind: 'named', label: 'Copy of ' + v.label, time: Date.now()}); renderVersions(); };
    row.querySelector('[data-a=del]').onclick = async () => {
      const ok = await askConfirm({title: 'Delete version?', body: `Permanently delete “${v.label}” from this browser?`, okText: 'Delete', danger: true});
      if (!ok) return;
      await delVersion(v.id); await gcImages(); renderVersions();
    };
    list.appendChild(row);
  });
}
function openVersions() { $('versions').hidden = false; renderVersions(); setTimeout(() => $('vName').focus(), 30); }
function closeVersions() { $('versions').hidden = true; }
$('btnVersions').onclick = openVersions; $('vClose').onclick = closeVersions;
$('versions').addEventListener('click', e => { if (e.target === $('versions')) closeVersions(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('versions').hidden) closeVersions(); });
$('vSaveBtn').onclick = async () => {
  if (!(await dbReady)) return toast('Versions aren’t available here. Use Save project instead.');
  const name = $('vName').value.trim() || `Version ${fmtTime(Date.now())}`;
  await addVersion('named', name); $('vName').value = ''; toast(`Saved “${name}”.`);
};
$('vName').addEventListener('keydown', e => { if (e.key === 'Enter') $('vSaveBtn').click(); });

/* ---------- numbered downloads ---------- */
const memCounters = {};
// File names follow the upload folders: LAB4_<VC|DPD|GAD>_<Name>_v<N>, or LabProX_<Name>_v<N> for the PG sticker
function fileBase() {
  const n = (S.profile.name.trim() || 'Student').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('_').replace(/[^A-Za-z0-9_]/g, '') || 'Student';
  const st = S.profile.sticker;
  return st === 'PG' ? `LabProX_${n}` : st ? `LAB4_${st}_${n}` : `Board_${n}`;
}
async function nextNumber(kind) {
  const key = 'count:' + kind + ':' + fileBase();
  const cur = (await kvGet(key)) ?? memCounters[key] ?? 0, n = cur + 1;
  memCounters[key] = n; await kvSet(key, n);
  return n;
}

/* ---------- form hydrate ---------- */
function syncColorModeUI() {
  const rgb = S.colorMode === 'rgb';
  document.querySelectorAll('input[name=colormode]').forEach(r => { r.checked = r.value === (rgb ? 'rgb' : 'cmyk'); });
  document.querySelectorAll('[data-cmode]').forEach(b => {
    const on = b.dataset.cmode === (rgb ? 'rgb' : 'cmyk');
    b.classList.toggle('on', on); b.setAttribute('aria-checked', on);
  });
  const badge = $('boardSpecBadge');
  if (badge) badge.textContent = rgb ? '15 × 30 in · RGB IMAGES' : '15 × 30 in · CMYK FOGRA39';
  const info = $('expInfo');
  if (info) info.textContent = rgb
    ? 'Photos kept in sRGB (ICC-tagged) for wider digital-print gamut · template vectors & stickers in CMYK · up to 600 ppi'
    : 'CMYK only · FOGRA39 print profile · photos at original resolution (up to 600 ppi) · CMYK JPEG/TIFF kept as-is';
}
function hydrateForm() {
  const p = S.profile;
  p.cc = String(p.cc || '91').replace(/\D/g, '').slice(0, 3); p.phone = cleanPhone(p.phone, p.cc);
  Object.entries(fields).forEach(([id, f]) => { lastGood[id] = p[f.key] || ''; });
  makeSwatches($('swPanel'), () => S.profile.panel, i => { S.profile.panel = i; commit(); });
  makeSwatches($('swBg'), () => S.bg, i => { S.bg = i; commit(); });
  syncChoices();
  document.querySelectorAll('input[name=pdfmode]').forEach(r => { r.checked = r.value === (S.pdfMode || 'raw'); });
  syncColorModeUI();
}
document.querySelectorAll('input[name=pdfmode]').forEach(r => r.onchange = () => { S.pdfMode = r.value; record(); persistSoon(); });
document.querySelectorAll('input[name=colormode]').forEach(r => r.onchange = () => { S.colorMode = r.value === 'rgb' ? 'rgb' : 'cmyk'; syncColorModeUI(); commit(); });
document.querySelectorAll('[data-cmode]').forEach(b => b.onclick = () => {
  const next = b.dataset.cmode === 'rgb' ? 'rgb' : 'cmyk';
  if (S.colorMode === next) return;
  S.colorMode = next; syncColorModeUI(); commit();
});

/* ---------- Safari: remind students to keep a backup file ---------- */
const UA = navigator.userAgent;
const IS_SAFARI = /iP(hone|ad|od)/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
  (/Safari\//.test(UA) && /Version\//.test(UA) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS|Android/.test(UA));
let lastProjectSave = 0, editsSinceSave = false, safariNext = 0;
const REMIND_EVERY = 30 * 60 * 1000;
function showSafari() { $('safariDlg').hidden = false; setTimeout(() => $('sfSave').focus(), 30); }
function hideSafari() { $('safariDlg').hidden = true; safariNext = Date.now() + REMIND_EVERY; }
$('sfLater').onclick = hideSafari;
$('sfSave').onclick = () => { hideSafari(); $('btnSave').click(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('safariDlg').hidden) hideSafari(); });
if (IS_SAFARI) {
  kvGet('lastProjectSave').then(v => {
    lastProjectSave = v || 0; safariNext = Date.now() + REMIND_EVERY;
    if (Date.now() - lastProjectSave > 24 * 3600 * 1000) setTimeout(showSafari, 1500);   // on open, unless backed up in the last day
  });
  setInterval(() => {   // and again after 30 minutes of edits without a backup
    if (editsSinceSave && Date.now() > safariNext && Date.now() - lastProjectSave > REMIND_EVERY && $('safariDlg').hidden && $('versions').hidden) { showSafari(); safariNext = Date.now() + REMIND_EVERY; }
  }, 60 * 1000);
}

/* ---------- spelling check (offline: British/Indian and American English) ---------- */
const DESIGN_WORDS = 'figma figjam framer webflow behance dribbble procreate photoshop indesign illustrator lightroom aftereffects premiere davinci blender zbrush maya houdini unreal unity substance nuke krita canva miro notion spline midjourney protopie adobe wireframe wireframes wireframing moodboard moodboards storyboard storyboards storyboarding typeface typefaces kerning microinteraction microinteractions ui ux uiux gamification iconography infographic infographics signage keyframe keyframes rigging texturing retopology lowpoly sculpting worldbuilding lookdev previs devlog zine zines instagram linkedin whatsapp youtube pinterest freelancing upskilling multidisciplinary designxt eil ecole intuit packaging branding rebranding ideation ideating usability prototyping prototype prototypes typographic collateral collaterals mockup mockups ebook ebooks app apps startup startups ecommerce skillset skillsets portfolio portfolios hci uxui figmas reels skillshare gameplay playtesting playtest leveldesign concept concepts'.split(' ');
// Indian English: British spelling is already accepted; these are everyday Indian words, places, food, festivals, art forms and usage
const INDIAN_WORDS = ('mumbai bombay pune bengaluru bangalore chennai madras kolkata calcutta hyderabad ahmedabad delhi noida gurgaon gurugram jaipur lucknow kochi cochin goa nagpur indore bhopal surat vadodara baroda nashik thane navi chandigarh dehradun guwahati shillong varanasi banaras kanpur patna ranchi bhubaneswar mysuru mysore mangaluru mangalore udaipur jodhpur amritsar ludhiana coimbatore madurai trivandrum thiruvananthapuram vizag visakhapatnam vijayawada srinagar leh ladakh rishikesh pondicherry puducherry hampi kutch rann bandra andheri juhu colaba dadar powai worli kurla borivali ' +
  'maharashtra gujarat kerala karnataka rajasthan punjab haryana bihar odisha orissa assam telangana tamil nadu andhra pradesh uttar uttarakhand himachal kashmir bengal jharkhand chhattisgarh manipur mizoram nagaland meghalaya tripura sikkim marathi hindi gujarati bengali kannada telugu malayalam punjabi urdu konkani odia sanskrit hinglish ' +
  'chai chaiwala jugaad desi yaar ji haan accha namaste dhanyavaad timepass prepone lakh lakhs crore crores rupee rupees paise kirana dabba dabbawala tiffin tapri adda mela melas haveli havelis ghat ghats chowk bazaar bazaars galli gully mohalla rickshaw rickshaws autorickshaw jhola kurta kurtas saree sarees sari saris dupatta lehenga sherwani bindi mehndi mehendi jhumka jhumkas kolhapuri ' +
  'masala biryani dosa dosas idli idlis vada pav vadapav samosa samosas pakora pakoras poha upma chapati chapatis roti rotis naan paratha parathas khichdi rajma chole bhaji bhajis panipuri golgappa bhel bhelpuri sev kulfi rasgulla jamun halwa jalebi jalebis ladoo laddoo laddu mithai lassi paneer thali thalis dal daal chaat chutney achaar papad ghee nimbu sabzi sabji tandoori tikka korma ' +
  'diwali deepavali holi navratri navaratri ganpati ganesh ganeshotsav durga puja pujo onam pongal lohri baisakhi eid ramzan ramadan raksha bandhan rakhi janmashtami dussehra dasara garba dandiya bhangra kathak bharatanatyam odissi kuchipudi kathakali mohiniyattam sitar tabla raga ragas carnatic hindustani bollywood tollywood kollywood mollywood desi ' +
  'rangoli kolam madhubani warli kalamkari pattachitra gond ikat bandhani bandhej khadi handloom handlooms chikankari phulkari kantha dhokra bidri pichwai tanjore thanjavur kalighat sozni zardozi ajrakh dabu chanderi banarasi kanjeevaram kanjivaram paithani patola sanganeri bagru jamdani ' +
  'srishti nift nid symbiosis ecole intuit').split(' ');
let SPELL = null, spellT = null, IGN = new Set();
kvGet('spellIgnore').then(v => { if (Array.isArray(v)) IGN = new Set(v); });
function getSpeller() {
  if (SPELL) return SPELL;
  try { SPELL = [NSpell(DIC_GB_AFF, DIC_GB_DIC), NSpell(DIC_US_AFF, DIC_US_DIC)]; DESIGN_WORDS.concat(INDIAN_WORDS).forEach(w => w && SPELL[0].add(w)); }
  catch (e) { console.warn('spell', e); SPELL = []; }
  return SPELL;
}
const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function spellIssues() {
  const sp = getSpeller(), text = S.profile.bio || '';
  if (!sp.length) return {words: []};
  const clean = text.replace(/\b(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|\S+\.(?:com|in|net|org|io|co|design|art|me|studio)\b\S*/gi, m => ' '.repeat(m.length));
  const ok = x => sp.some(d => d.correct(x)), seen = new Map(), re = /[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'’]*/g;
  let m;
  while ((m = re.exec(clean))) {
    const w = m[0].replace(/’/g, "'").replace(/'s$|'$/i, '');
    if (w.length < 2 || w === w.toUpperCase()) continue;              // skip single letters and acronyms (UI, UX, DPD)
    const lw = w.toLowerCase();
    if (IGN.has(lw) || seen.has(lw) || ok(w) || ok(lw)) continue;
    const before = clean.slice(0, m.index).trimEnd();
    if (/^[A-Z]/.test(w) && before && !/[.!?:\n]$/.test(before)) continue;   // capitalised mid-sentence: probably a name
    seen.set(lw, {w, sug: null});
  }
  const words = [...seen.values()];
  words.slice(0, 5).forEach(x => { x.sug = sp[0].suggest(x.w).concat(sp[1] ? sp[1].suggest(x.w) : []).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3); });
  return {words};
}
let spellDismissed = '', cachedSpell = {words: []};
function syncSpellPops(force) {
  const pops = [$('spellPop'), $('ipSpellPop')].filter(Boolean);
  if (!pops.length) return;
  const iss = cachedSpell;
  const sig = JSON.stringify(iss.words.map(x => x.w));
  if (!iss.words.length || (!force && sig === spellDismissed)) {
    pops.forEach(p => { p.hidden = true; });
    return;
  }
  const html = `<button class="x" aria-label="Dismiss">×</button><b>Check before printing</b><ul>` +
    iss.words.slice(0, 5).map(x => `<li><span class="w">${esc(x.w)}</span>${x.sug && x.sug.length ? ' → ' + x.sug.map(s => `<button class="s" data-w="${esc(x.w)}" data-s="${esc(s)}">${esc(s)}</button>`).join('') : ' <span class="lite">no suggestions</span>'}<button class="ig" data-ig="${esc(x.w)}">Ignore</button></li>`).join('') +
    (iss.words.length > 5 ? `<li class="lite">+${iss.words.length - 5} more</li>` : '') + '</ul>';
  pops.forEach(pop => {
    pop.hidden = false;
    pop.innerHTML = html;
    pop.querySelector('.x').onclick = () => { spellDismissed = sig; pops.forEach(p => { p.hidden = true; }); };
    pop.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
      const w = b.dataset.w, sug = b.dataset.s, el = $('ipBio');
      const re = new RegExp(`(^|[^A-Za-z\u00C0-\u024F'’])(${reEsc(w)})(?=[^A-Za-z\u00C0-\u024F'’]|$)`, 'g');
      const rep = (m0, pre, word) => pre + (word[0] === word[0].toUpperCase() ? sug[0].toUpperCase() + sug.slice(1) : sug);
      if (el) { el.value = el.value.replace(re, rep); el.dispatchEvent(new Event('input')); }
      else { S.profile.bio = S.profile.bio.replace(re, rep); lastGood.fBio = S.profile.bio; renderPanelText(); persistSoon(); }
      renderSpell(true); render();
    });
    pop.querySelectorAll('[data-ig]').forEach(b => b.onclick = () => { IGN.add(b.dataset.ig.toLowerCase()); kvSet('spellIgnore', [...IGN]); renderSpell(true); render(); });
  });
}
function renderSpell(force) {
  if (!SPELL) return;
  const prevSig = JSON.stringify(cachedSpell.words.map(x => x.w));
  cachedSpell = spellIssues();
  const sig = JSON.stringify(cachedSpell.words.map(x => x.w));
  if (sig !== prevSig) scheduleEval();
  syncSpellPops(force);
}
setTimeout(() => { getSpeller(); renderSpell(false); render(); }, 1200);

/* ---------- project files ---------- */
const blobToDataURL = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
$('btnSave').onclick = async () => {
  const ids = new Set(refIds(S)), images = [];
  for (const id of ids) { const im = IMGS.get(id); if (im) images.push({id: im.id, name: im.name, kind: im.kind, data: await blobToDataURL(im.blob)}); }
  const n = await nextNumber('project');
  const blob = new Blob([JSON.stringify({app: 'designxt-board-builder', v: 3, state: S, images})], {type: 'application/json'});
  download(blob, `${fileBase()}_project_v${n}.json`);
  lastProjectSave = Date.now(); editsSinceSave = false; kvSet('lastProjectSave', lastProjectSave);
  toast(`Project saved as v${n}. Use “Open project” to continue on any computer.`);
};
$('btnOpen').onclick = () => $('openInput').click();
$('openInput').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'designxt-board-builder') throw new Error('Not a Board Builder project file.');
    await addVersion('auto', 'Before opening ' + f.name);
    for (const im of d.images) { if (IMGS.has(im.id)) continue; const [hd, b64] = im.data.split(','); const blob = new Blob([b64u8(b64)], {type: (hd.match(/data:([^;]+)/) || [])[1] || ''}); await loadImage(blob, im.name, im.kind, im.id); }
    const st = d.state; if (!st.library) st.library = d.images.filter(i => i.kind === 'project').map(i => i.id);
    await loadState(st); record();
    toast('Project opened.');
  } catch (err) { toast('Could not open: ' + err.message); }
};
function slug() { return (nameText() || 'Student').replace(/[^A-Z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'Student'; }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }

/* ============================== PDF export (CMYK) ============================== */
// ---- colour engine: LittleCMS (WASM) with sRGB ↔ Coated FOGRA39 (perceptual + BPC to CMYK, relative colorimetric + BPC soft-proof to sRGB) ----
let cmykEnginePromise = null;
function cmykEngine() {
  return cmykEnginePromise || (cmykEnginePromise = (async () => {
    try {
      const lc = await LCMS.instantiate({wasmBinary: b64u8(LCMS_WASM_B64)});
      const open = b => lc.cmsOpenProfileFromMem(b, b.byteLength);
      const pSrgb = open(b64u8(ICC_SRGB_B64)), pCmyk = open(b64u8(ICC_FOGRA39_B64));
      const trToCmyk = lc.cmsCreateTransform(pSrgb, LCMS.TYPE_RGBA_8, pCmyk, LCMS.TYPE_CMYK_8, LCMS.INTENT_PERCEPTUAL, LCMS.cmsFLAGS_BLACKPOINTCOMPENSATION);
      const trToSrgb = lc.cmsCreateTransform(pCmyk, LCMS.TYPE_CMYK_8, pSrgb, LCMS.TYPE_RGB_8, LCMS.INTENT_RELATIVE_COLORIMETRIC, LCMS.cmsFLAGS_BLACKPOINTCOMPENSATION);
      const trProof = lc.cmsCreateProofingTransform(pSrgb, LCMS.TYPE_RGBA_8, pSrgb, LCMS.TYPE_RGBA_8, pCmyk, LCMS.INTENT_PERCEPTUAL, LCMS.INTENT_RELATIVE_COLORIMETRIC, LCMS.cmsFLAGS_SOFTPROOFING | LCMS.cmsFLAGS_BLACKPOINTCOMPENSATION);
      if (!trToCmyk || !trToSrgb || !trProof) throw new Error('profile transform failed');
      const convert = (px, n) => lc.cmsDoTransform(trToCmyk, px, n).subarray(0, n * 4);
      const cmykToRgba = (cmykBytes, n) => {
        const res = new Uint8ClampedArray(n * 4);
        const CHUNK = 131072;
        for (let off = 0; off < n; off += CHUNK) {
          const cnt = Math.min(CHUNK, n - off);
          const slice = new Uint8Array(cmykBytes.buffer, cmykBytes.byteOffset + off * 4, cnt * 4);
          const rgb = lc.cmsDoTransform(trToSrgb, slice, cnt);
          const base = off * 4;
          for (let i = 0, j = 0; i < cnt * 4; i += 4, j += 3) {
            res[base + i] = rgb[j]; res[base + i + 1] = rgb[j + 1]; res[base + i + 2] = rgb[j + 2]; res[base + i + 3] = 255;
          }
        }
        return res;
      };
      const cmykTupleToHex = c => {
        const u = new Uint8Array([Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), Math.round(c[3] * 255)]);
        const out = lc.cmsDoTransform(trToSrgb, u, 1);
        return '#' + [out[0], out[1], out[2]].map(v => v.toString(16).padStart(2, '0')).join('');
      };
      const proofRgbaInPlace = (rgba, n) => {
        const CHUNK = 131072; // 128k px per pass keeps WASM heap low
        for (let off = 0; off < n; off += CHUNK) {
          const cnt = Math.min(CHUNK, n - off);
          const slice = new Uint8Array(rgba.buffer, rgba.byteOffset + off * 4, cnt * 4);
          const proof = lc.cmsDoTransform(trProof, slice, cnt);
          const base = off * 4;
          for (let i = 0; i < cnt * 4; i += 4) {
            rgba[base + i] = proof[i];
            rgba[base + i + 1] = proof[i + 1];
            rgba[base + i + 2] = proof[i + 2];
          }
        }
      };
      return {icc: true, convert, cmykToRgba, cmykTupleToHex, proofRgbaInPlace};
    } catch (e) {
      cmykEnginePromise = null; console.error('colour engine', e);
      throw new Error('The colour engine could not start in this browser. Open the site directly in Chrome, Edge or Safari and try again.');
    }
  })());
}
async function initCmykSoftProof() {
  try {
    const T = await cmykEngine();
    SWATCHES.forEach(s => { s.proofHex = T.cmykTupleToHex(s.c); });
    Object.values(STICKERS).forEach(st => { st.proofHex = T.cmykTupleToHex(st.c); });
    INK_RGB = T.cmykTupleToHex(INK);
    BLK_RGB = T.cmykTupleToHex(BLK);
    makeSwatches($('swPanel'), () => S.profile.panel, i => { S.profile.panel = i; commit(); });
    makeSwatches($('swBg'), () => S.bg, i => { S.bg = i; commit(); });
    if ($('obSticker')) buildStickerPicker($('obSticker'));
    syncChoices(); syncObSwatches(); render(); renderInspector();
  } catch (e) { console.warn('soft-proof init failed', e); }
}
async function exportPDF() {
  const ev = evaluate();
  if (ev.errors) { openRightTab('export'); renderRules(ev); toast(`Fix ${ev.errors} issue${ev.errors > 1 ? 's' : ''} in Checks & Export first.`); $('rules').scrollIntoView({behavior: 'smooth', block: 'center'}); return; }
  if (SPELL) { const si = spellIssues(); if (si.words.length) { renderSpell(true); toast('Heads up: check the spelling note under “About you” before you upload.', 3800); } }
  const btns = [$('btnExport'), $('btnExportTop')]; btns.forEach(b => b.disabled = true);
  const st = $('status'); st.classList.remove('bad');
  const say = async t => { st.textContent = t; btns[0].textContent = t; await tick(); };
  try {
    await say('Building PDF…');
    const p = S.profile;
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setTitle(`${nameText()}, DesigNXT board`); doc.setAuthor(nameText()); doc.setCreator('DesigNXT Board Builder'); doc.setProducer('DesigNXT Board Builder');
    const fBook = await doc.embedFont(FONT_BOOK, {subset: true}), fBold = await doc.embedFont(FONT_BOLD, {subset: true});
    const page = doc.addPage([PW, PH]);
    page.setBleedBox(0, 0, PW, PH); page.setTrimBox(BL, BL, W, H); page.setCropBox(0, 0, PW, PH);
    const X = x => x + BL, Y = (y, h = 0) => PH - (y + BL) - h;
    const box = (r, c) => page.drawRectangle({x: X(r.x), y: Y(r.y, r.h), width: r.w, height: r.h, color: cmyk(...c)});
    const text = (s, x, y, size, font, c) => page.drawText(s, {x: X(x), y: Y(y), size, font, color: cmyk(...c)});

    const lossless = S.pdfMode === 'lossless', keepRgb = S.colorMode === 'rgb';
    const T = keepRgb ? null : await cmykEngine();
    const srgbIccRef = keepRgb ? doc.context.register(doc.context.flateStream(b64u8(ICC_SRGB_B64), {N: 3, Alternate: PDFName.of('DeviceRGB')})) : null;
    const srgbCS = keepRgb ? doc.context.obj([PDFName.of('ICCBased'), srgbIccRef]) : null;
    let imgNo = 0, nImg = 0, bytesRaw = 0;
    const imageStream = (bytes, w, h, isRgb) => {
      const ch = isRgb ? 3 : 4;
      const dict = {Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: isRgb ? srgbCS : 'DeviceCMYK', BitsPerComponent: 8};
      if (!lossless) return doc.context.stream(bytes, dict);
      for (let y = 0; y < h; y++) { const o = y * w * ch; for (let i = o + w * ch - 1; i >= o + ch; i--) bytes[i] = bytes[i] - bytes[i - ch]; }   // TIFF predictor 2 (lossless)
      return doc.context.flateStream(bytes, {...dict, DecodeParms: {Predictor: 2, Colors: ch, BitsPerComponent: 8, Columns: w}});
    };
    const place_ = (ref, x, y, w, h, r) => {
      const name = page.node.newXObject('Im', ref);
      page.pushOperators(pushGraphicsState(), rectangle(X(r.x), Y(r.y, r.h), r.w, r.h), clip(), endPath(),
        concatTransformationMatrix(w, 0, 0, h, X(x), Y(y, h)), drawObject(name), popGraphicsState());
    };
    const drawImg = async (im, r, zoom, fx, fy) => {
      imgNo++;
      const pl = place(im, r, zoom, fx, fy);
      // 1) CMYK JPEG → embedded byte-for-byte (no decode, no conversion, no resampling)
      if (im.cmyk && im.cmyk.kind === 'jpeg') {
        await say(`Image ${imgNo} of ${nImg}: CMYK JPEG, embedding original…`);
        const jb = new Uint8Array(await im.blob.arrayBuffer());
        const dict = {Type: 'XObject', Subtype: 'Image', Width: im.w, Height: im.h, ColorSpace: 'DeviceCMYK', BitsPerComponent: 8, Filter: 'DCTDecode'};
        if (im.cmyk.adobe) dict.Decode = [1, 0, 1, 0, 1, 0, 1, 0];
        bytesRaw += jb.length;
        return place_(doc.context.register(doc.context.stream(jb, dict)), pl.x, pl.y, pl.w, pl.h, r);
      }
      // visible part of the source, snapped outward to whole pixels (cropping only: no resampling)
      const ix0 = clamp(Math.floor((r.x - pl.x) / pl.s), 0, im.w - 1), iy0 = clamp(Math.floor((r.y - pl.y) / pl.s), 0, im.h - 1);
      const ix1 = clamp(Math.ceil((r.x + r.w - pl.x) / pl.s), ix0 + 1, im.w), iy1 = clamp(Math.ceil((r.y + r.h - pl.y) / pl.s), iy0 + 1, im.h);
      const cw = ix1 - ix0, ch = iy1 - iy0, ppi = 72 / pl.s;
      const gx = pl.x + ix0 * pl.s, gy = pl.y + iy0 * pl.s, gw = cw * pl.s, gh = ch * pl.s;
      // 2) CMYK TIFF → original CMYK samples, cropped (no conversion)
      if (im.cmyk && im.cmyk.kind === 'tiff') {
        await say(`Image ${imgNo} of ${nImg}: CMYK TIFF, keeping original values…`);
        const buf = await im.blob.arrayBuffer(), ifds = UTIF.decode(buf), ifd = ifds.find(f => f.t256 && f.t257) || ifds[0];
        UTIF.decodeImage(buf, ifd);
        const src = new Uint8Array(ifd.data.buffer, ifd.data.byteOffset, ifd.data.length), out = new Uint8Array(cw * ch * 4);
        for (let y = 0; y < ch; y++) out.set(src.subarray(((iy0 + y) * im.w + ix0) * 4, ((iy0 + y) * im.w + ix0 + cw) * 4), y * cw * 4);
        bytesRaw += out.length;
        return place_(doc.context.register(imageStream(out, cw, ch)), gx, gy, gw, gh, r);
      }
      // 3) RGB image: either keep ICC-tagged sRGB (wider digital-print gamut) or convert to CMYK (FOGRA39), at native resolution (up to 600 ppi)
      let ow = cw, oh = ch;
      if (ppi > PPI_MAX) { const k = PPI_MAX / ppi; ow = Math.max(1, Math.round(cw * k)); oh = Math.max(1, Math.round(ch * k)); }
      const nc = keepRgb ? 3 : 4;
      const out = new Uint8Array(ow * oh * nc);
      const rows = Math.max(1, Math.min(oh, Math.floor(6e6 / ow))), ky = ch / oh;
      const cv = document.createElement('canvas'); cv.width = ow; cv.height = rows;
      const cx = srgbCtx(cv, {willReadFrequently: true});
      const bgHex = SWATCHES[S.bg].hex, bgCmyk = SWATCHES[S.bg].c.map(v => Math.round(v * 255));
      for (let y = 0; y < oh; y += rows) {
        const hh = Math.min(rows, oh - y); if (cv.height !== hh) cv.height = hh;
        cx.setTransform(1, 0, 0, 1, 0, 0);
        if (im.hasAlpha && !keepRgb) { cx.clearRect(0, 0, ow, hh); }
        else { cx.fillStyle = im.hasAlpha ? bgHex : '#fff'; cx.fillRect(0, 0, ow, hh); }
        cx.imageSmoothingEnabled = ow !== cw; cx.imageSmoothingQuality = 'high';
        cx.drawImage(im.el, ix0, iy0 + y * ky, cw, hh * ky, 0, 0, ow, hh);
        const px = cx.getImageData(0, 0, ow, hh).data;
        if (keepRgb) {
          let dst = y * ow * 3;
          for (let i = 0; i < px.length; i += 4) { out[dst++] = px[i]; out[dst++] = px[i + 1]; out[dst++] = px[i + 2]; }
          await say(`Image ${imgNo} of ${nImg}: packing sRGB ${Math.round((y + hh) / oh * 100)}%…`);
        } else if (im.hasAlpha) {
          const conv = T.convert(px, ow * hh);
          let dst = y * ow * 4;
          for (let i = 0; i < px.length; i += 4, dst += 4) {
            const a = px[i + 3];
            if (a === 255) { out[dst] = conv[i]; out[dst + 1] = conv[i + 1]; out[dst + 2] = conv[i + 2]; out[dst + 3] = conv[i + 3]; }
            else if (a === 0) { out[dst] = bgCmyk[0]; out[dst + 1] = bgCmyk[1]; out[dst + 2] = bgCmyk[2]; out[dst + 3] = bgCmyk[3]; }
            else {
              const f = a / 255, inv = 1 - f;
              out[dst] = Math.round(conv[i] * f + bgCmyk[0] * inv);
              out[dst + 1] = Math.round(conv[i + 1] * f + bgCmyk[1] * inv);
              out[dst + 2] = Math.round(conv[i + 2] * f + bgCmyk[2] * inv);
              out[dst + 3] = Math.round(conv[i + 3] * f + bgCmyk[3] * inv);
            }
          }
          await say(`Image ${imgNo} of ${nImg}: converting to CMYK (FOGRA39) ${Math.round((y + hh) / oh * 100)}%…`);
        } else {
          out.set(T.convert(px, ow * hh), y * ow * 4);
          await say(`Image ${imgNo} of ${nImg}: converting to CMYK (FOGRA39) ${Math.round((y + hh) / oh * 100)}%…`);
        }
      }
      cv.width = cv.height = 1;
      bytesRaw += out.length;
      return place_(doc.context.register(imageStream(out, ow, oh, keepRgb)), gx, gy, gw, gh, r);
    };
    nImg = S.blocks.filter(b => b.type === 'image').length + 1;
    // tell printers which CMYK condition the file was made for (PDF/X-style output intent)
    const iccRef = doc.context.register(doc.context.flateStream(b64u8(ICC_FOGRA39_B64), {N: 4}));
    doc.catalog.set(PDFName.of('OutputIntents'), doc.context.obj([doc.context.obj({Type: 'OutputIntent', S: 'GTS_PDFX', OutputConditionIdentifier: PDFString.of('FOGRA39'), RegistryName: PDFString.of('http://www.color.org'), Info: PDFString.of('Coated FOGRA39 (ISO 12647-2:2004)'), DestOutputProfile: iccRef})]));

    box({x: -BL, y: -BL, w: PW, h: PH}, swC(S.bg));
    for (const b of S.blocks) {
      const r = bleedRect(blockRect(b));
      if (b.type === 'color') box(r, swC(b.color));
      else await drawImg(IMGS.get(b.img), r, b.zoom, b.fx, b.fy);
    }
    await drawImg(IMGS.get(p.photo.img), bleedRect(PHOTO()), p.photo.zoom, p.photo.fx, p.photo.fy);

    box(bleedRect(PANEL_R), swC(p.panel));
    box(TY.bar, WHITE); box(TY.rule, BLK); box(TY.look, BLK);
    text(nameText(), TY.nameX, TY.nameY, TY.nameSize, fBold, INK);
    text('LOOKING FOR', TY.lookX, TY.lookY, TY.lookSize, fBold, WHITE);
    text(lookText(), TY.valX, TY.lookY, TY.lookSize, fBold, WHITE);
    layoutBody(p.bio, p.web).lines.forEach(l => text(l.t, TY.bodyX, l.y, TY.bodySize, fBook, INK));
    box({x: TY.qr.x, y: TY.qr.y, w: TY.qr.s, h: TY.qr.s}, WHITE);
    const {n, runs} = qrRuns(getQR()), m = (TY.qr.s - 2 * TY.qr.pad) / n;
    runs.forEach(([c, r, len]) => box({x: TY.qr.x + TY.qr.pad + c * m, y: TY.qr.y + TY.qr.pad + r * m, w: len * m, h: m}, [0, 0, 0, 1]));
    text('Scan for an interview', TY.scanX, TY.scanY, TY.scanSize, fBook, INK);
    // programme sticker (vector, fixed CMYK colour)
    const stk = STICKERS[p.sticker], {cx, cy, d} = STICKER;
    page.drawSvgPath(stickerPath(0, 0, d, false), {x: X(cx), y: Y(cy), color: cmyk(...stk.c), borderWidth: 0});
    stk.lines.forEach(([t, by, ox]) => { const w = fBold.widthOfTextAtSize(t, STICKER_FONT); text(t, cx + ox * d - w / 2, cy + by * d, STICKER_FONT, fBold, [0, 0, 0, 1]); });

    await say(lossless ? 'Compressing (lossless)… large boards can take a minute' : 'Writing PDF…');
    const bytes = await doc.save({useObjectStreams: false});
    const vn = await nextNumber('pdf');
    download(new Blob([bytes], {type: 'application/pdf'}), `${fileBase()}_v${vn}.pdf`);
    addVersion('export', `Exported PDF v${vn}`);
    st.textContent = `Exported v${vn} · ${(bytes.length / 1048576).toFixed(0)} MB · ${lossless ? 'lossless compressed' : 'uncompressed'} · ${keepRgb ? 'sRGB images + CMYK vectors' : 'CMYK (FOGRA39)'} · 15.24 × 30.24 in incl. 3 mm bleed. Open it and proofread before uploading.`;
    toast(`PDF v${vn} exported. A copy of this board is in Versions.`);
  } catch (err) {
    console.error(err); st.textContent = 'Export failed: ' + err.message; st.classList.add('bad');
  } finally {
    btns.forEach(b => b.disabled = false); btns[0].textContent = 'Export print PDF';
  }
}
$('btnExport').onclick = exportPDF;
$('btnExportTop').onclick = exportPDF;

/* ============================== guided onboarding ============================== */
const ONBOARD_KEY = 'eil_onboard_done_v1';
let obStep = 0, obPresetIdx = 0;

function syncObSwatches() {
  if ($('obSwPanel')) makeSwatches($('obSwPanel'), () => S.profile.panel, i => {
    S.profile.panel = i;
    makeSwatches($('swPanel'), () => S.profile.panel, j => { S.profile.panel = j; commit(); });
    commit();
  });
  if ($('obSwBg')) makeSwatches($('obSwBg'), () => S.bg, i => {
    S.bg = i;
    makeSwatches($('swBg'), () => S.bg, j => { S.bg = j; commit(); });
    commit();
  });
}
function buildObLayouts() {
  const host = $('obLayouts'); if (!host) return;
  host.innerHTML = '';
  PRESETS.forEach((L, i) => {
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'lay' + (i === obPresetIdx ? ' on' : '');
    b.innerHTML = layoutThumb(L) + `<span>${L.name}</span>`;
    b.onclick = () => {
      obPresetIdx = i;
      host.querySelectorAll('.lay').forEach((x, j) => x.classList.toggle('on', j === i));
      applyLayout(i);
    };
    host.appendChild(b);
  });
}
function renderObStep(n) {
  obStep = clamp(n, 0, 2);
  document.querySelectorAll('[data-obstep]').forEach(b => b.classList.toggle('on', +b.dataset.obstep === obStep));
  document.querySelectorAll('[data-obpane]').forEach(p => { p.hidden = +p.dataset.obpane !== obStep; });
  const back = $('obBack'), next = $('obNext');
  if (obStep === 0) { back.textContent = 'Skip to editor'; next.textContent = 'Start setup →'; }
  else if (obStep === 1) {
    back.textContent = '← Back'; next.textContent = 'Colours & layout →';
    if ($('obName')) { $('obName').value = S.profile.name; setTimeout(() => $('obName').focus(), 20); }
    buildStickerPicker($('obSticker')); syncChoices();
  } else {
    back.textContent = '← Back'; next.textContent = 'Start building →';
    syncObSwatches(); buildObLayouts();
  }
}
function openOnboard(step = 0) {
  const wrap = $('onboardDlg'); if (!wrap) return;
  wrap.hidden = false;
  renderObStep(step);
}
function closeOnboard() {
  const wrap = $('onboardDlg'); if (!wrap) return;
  wrap.hidden = true;
  try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (e) {}
}
function validateObDetails() {
  if (!nameText()) {
    const m = $('obNameMeta');
    if (m) { m.textContent = 'Please enter your full name to continue.'; m.classList.add('bad'); }
    if ($('obName')) $('obName').focus();
    return false;
  }
  return true;
}
if ($('btnGuide')) $('btnGuide').onclick = () => openOnboard(0);
if ($('obBack')) $('obBack').onclick = () => { if (obStep === 0) closeOnboard(); else renderObStep(obStep - 1); };
if ($('obNext')) $('obNext').onclick = () => {
  if (obStep === 1 && !validateObDetails()) return;
  if (obStep < 2) renderObStep(obStep + 1); else closeOnboard();
};
document.querySelectorAll('[data-obstep]').forEach(b => {
  b.onclick = () => {
    const target = +b.dataset.obstep;
    if (target > 1 && obStep === 1 && !validateObDetails()) return;
    renderObStep(target);
  };
});
if ($('obName')) $('obName').addEventListener('input', () => {
  applyFieldInput('fName', $('obName'));
  const m = $('obNameMeta');
  if (m) {
    const nw = tw(fkBold, nameText(), TY.nameSize);
    m.textContent = nameText() ? `${Math.round(nw / TY.nameMaxW * 100)}% of name bar used` : '';
    m.classList.remove('bad');
  }
});
if ($('obLooking')) $('obLooking').querySelectorAll('[data-look]').forEach(c => {
  c.onclick = () => { S.profile.looking = c.dataset.look; syncChoices(); commit(); };
});
if ($('onboardDlg')) $('onboardDlg').addEventListener('click', e => { if (e.target === $('onboardDlg')) closeOnboard(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('onboardDlg') && !$('onboardDlg').hidden) { e.preventDefault(); closeOnboard(); }
});

/* ============================== boot ============================== */
hydrateForm();
initCmykSoftProof();
imgModeReady.then(m => { if (m !== 'data') { console.info('image display mode:', m); render(); } });
(async () => {
  const saved = await kvGet('current');
  if (saved && saved.state) {
    toast('Restoring your board…', 30000);
    await loadState(saved.state);
    const p = S.profile;
    if (p.name.trim() || p.bio.trim() || p.photo || S.blocks.some(b => b.img)) markStarted();
    toast('Welcome back, your board was restored.', 2600);
  } else {
    S.blocks = PRESETS[0].blocks.map(([c0, c1, b0, b1, t]) => newBlock(c0, c1, b0, b1, t === 'c' ? {type: 'color', color: S.profile.panel} : {}));
    sortBlocks(); render(); renderInspector(); renderLibrary(); updateMeters();
  }
  renderQRBig(); resetHistory(); lastAuto.json = JSON.stringify(S);
  gcImages();
  let seen = false;
  try { seen = !!localStorage.getItem(ONBOARD_KEY); } catch (e) {}
  if (!seen) openOnboard(0);
})();
render(); renderInspector(); renderLibrary(); updateMeters();
window.__boardBuilder = {setZoom, getZoom: () => zoom, S: () => S, IMGS, evaluate, exportPDF, loadImage, commit, layoutBody, PRESETS, applyLayout, setPhotoTall, undo, redo, addVersion, allVersions, persist};
})();
