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
  const dark = document.documentElement.dataset.theme === 'dark';
  const panelHex = swRGB(S.profile.panel), bgHex = swRGB(S.bg), stKey = S.profile.sticker || '';
  const key = (dark ? 'D|' : 'L|') + panelHex + '|' + bgHex + '|' + stKey;
  if (key === lastThemeKey) return;
  lastThemeKey = key;
  const root = document.documentElement.style;
  root.setProperty('--highlight', panelHex);
  if (dark) {
    root.setProperty('--accent', mixHex('#ffffff', bgHex, 0.58));
    root.setProperty('--accent-soft', mixHex('#1B1B1D', bgHex, 0.22));
    root.setProperty('--canvas', mixHex('#121214', bgHex, 0.13));
    root.setProperty('--surface', mixHex('#202024', panelHex, 0.08));
  } else {
    root.setProperty('--accent', darkenHex(bgHex, 0.56));
    root.setProperty('--accent-soft', mixHex('#ffffff', bgHex, 0.28));
    root.setProperty('--canvas', mixHex('#ECEAE5', bgHex, 0.14));
    root.setProperty('--surface', mixHex('#F4F3EF', panelHex, 0.08));
  }
  if (typeof refreshLayoutThumbs === 'function') refreshLayoutThumbs();
}
/* ============================== line icons (20px grid, matches the sidebar icons) ============================== */
const ICON_PATHS = {
  chevR: 'M8 5l5 5-5 5',
  arrowR: 'M4 10h12M11 5l5 5-5 5',
  arrowL: 'M16 10H4M9 5l-5 5 5 5',
  arrowUp: 'M10 16V4M5 9l5-5 5 5',
  arrowDown: 'M10 4v12M5 11l5 5 5-5',
  undo: 'M7.5 5L4 8.5 7.5 12M4 8.5h8.5a3.75 3.75 0 0 1 0 7.5H10',
  redo: 'M12.5 5L16 8.5 12.5 12M16 8.5H7.5a3.75 3.75 0 0 0 0 7.5H10',
  rotateCW: 'M15.5 10a5.5 5.5 0 1 1-1.6-3.9L16 8.2M16 4.5v3.7h-3.7',
  moon: 'M15.5 12.2A5.8 5.8 0 0 1 7.8 4.5a6 6 0 1 0 7.7 7.7z',
  sun: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M15.3 4.7L14 6M6 14l-1.3 1.3',
};
const icon = name => `<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[name]}"/></svg>`;
let toastT;
function toast(msg, ms = 2800) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
const tick = () => new Promise(r => setTimeout(r, 16));
function setBusyBar(pct) {
  const fill = $('busyBarFill'); if (!fill) return;
  if (typeof pct === 'number' && !isNaN(pct)) {
    fill.classList.remove('indet');
    fill.style.width = clamp(Math.round(pct), 0, 100) + '%';
  } else {
    fill.classList.add('indet');
    fill.style.width = '';
  }
}
function showBusy(title, detail = '', pct = null) {
  const dlg = $('busyDlg'); if (!dlg) return;
  if ($('busyTitle')) $('busyTitle').textContent = title || 'Working…';
  if ($('busyDetail')) $('busyDetail').textContent = detail || '';
  setBusyBar(pct);
  dlg.hidden = false;
}
function updateBusy(detail, pct = null) {
  if ($('busyDetail') && detail != null) $('busyDetail').textContent = detail;
  if (pct !== undefined) setBusyBar(pct);
}
function hideBusy() { const dlg = $('busyDlg'); if (dlg) dlg.hidden = true; }

/* ============================== fonts ============================== */
const FONT_BOOK = b64u8(FONT_BOOK_B64), FONT_BOLD = b64u8(FONT_BOLD_B64);
const fkBook = fontkit.create(FONT_BOOK), fkBold = fontkit.create(FONT_BOLD);
const tw = (font, s, size) => s ? font.layout(s).advanceWidth / font.unitsPerEm * size : 0;
TY.valX = TY.lookX + tw(fkBold, 'LOOKING FOR ', TY.lookSize);   // value follows on the same line, one space after the label
try {
  document.fonts.add(new FontFace('EIL Sans', FONT_BOOK.slice().buffer, {weight: '400'}));
  document.fonts.add(new FontFace('EIL Sans', FONT_BOLD.slice().buffer, {weight: '700'}));
  // render() lives in render.js; on a slow connection the fonts can be ready before that file has even loaded
  const fontsReady = document.fonts.load('15px "EIL Sans"').then(() => document.fonts.load('bold 15px "EIL Sans"'));
  const domReady = document.readyState === 'loading' ? new Promise(r => document.addEventListener('DOMContentLoaded', r, {once: true})) : Promise.resolve();
  Promise.all([fontsReady, domReady]).then(() => { if (typeof render === 'function') render(); }).catch(e => console.warn(e));
} catch (e) { console.warn(e); }

/* ============================== state ============================== */
const IMGS = new Map();   // id -> {id,name,url,w,h,blob,el,kind}
let S = {
  v: 3,
  profile: {name: '', looking: 'PLACEMENT', sticker: null, bio: '', web: '', cc: '91', phone: '', panel: DEF_PANEL, photo: null, photoTall: false},
  bg: DEF_BG, blocks: [], parked: [], library: [], nextId: 1, pdfMode: 'raw', colorMode: 'cmyk', pngPpi: 150,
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
const normRot = r => (((Math.round((Number(r) || 0) / 90) * 90) % 360) + 360) % 360;
function place(img, r, zoom, fx, fy, rot = 0) {
  const deg = normRot(rot), swap = deg === 90 || deg === 270;
  const iw = swap ? img.h : img.w, ih = swap ? img.w : img.h;
  const s = Math.max(r.w / iw, r.h / ih) * zoom;
  const w = iw * s, h = ih * s;
  return {x: r.x + (r.w - w) * fx, y: r.y + (r.h - h) * fy, w, h, s, rot: deg};
}
function setImgZoom(obj, img, r, newZoom) {
  const deg = normRot(obj.rot), swap = deg === 90 || deg === 270;
  const iw = swap ? img.h : img.w, ih = swap ? img.w : img.h;
  const p0 = place(img, r, obj.zoom, obj.fx, obj.fy, deg);
  const ux = (r.x + r.w / 2 - p0.x) / p0.w;
  const uy = (r.y + r.h / 2 - p0.y) / p0.h;
  obj.zoom = clamp(newZoom, 1, 4);
  const s1 = Math.max(r.w / iw, r.h / ih) * obj.zoom;
  const w1 = iw * s1, h1 = ih * s1;
  if (r.w - w1 < -0.01) obj.fx = clamp((r.w / 2 - ux * w1) / (r.w - w1), 0, 1);
  if (r.h - h1 < -0.01) obj.fy = clamp((r.h / 2 - uy * h1) / (r.h - h1), 0, 1);
}
const pxAt = (r, ppi) => [Math.round(r.w / 72 * ppi), Math.round(r.h / 72 * ppi)];   // image size needed for a box (bleed included)
const ppiOf = (img, r, zoom, rot = 0) => {
  const deg = normRot(rot), swap = deg === 90 || deg === 270;
  const iw = swap ? img.h : img.w, ih = swap ? img.w : img.h;
  return 72 / (Math.max(r.w / iw, r.h / ih) * zoom);
};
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
  const b = {id: 'b' + (S.nextId++), c0, c1, b0, b1, type: 'image', img: null, zoom: 1, fx: .5, fy: .5, rot: 0, color: S.profile.panel, ...extra};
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
/* ---------- bold in the bio: stored as **markers** in the text, never printed ---------- */
const stripMarks = s => String(s || '').split('**').join('');
// split one paragraph into {t, b} runs; `bold` is the state carried in from the previous paragraph
function bioRuns(s, bold = false) {
  const runs = [];
  s.split('**').forEach((t, i) => { if (i) bold = !bold; if (t) runs.push({t, b: bold}); });
  return {runs, bold};
}
function mergeRuns(segs) {
  const out = [];
  segs.forEach(x => { const l = out[out.length - 1]; if (l && l.b === x.b) l.t += x.t; else out.push({t: x.t, b: x.b}); });
  return out;
}
// same rules as wrap(), but bold words are measured with the bold font. Plain text gives identical lines.
function wrapRuns(runs, size, maxW) {
  const words = []; let cur = null;
  runs.forEach(r => r.t.split(/(\s+)/).forEach(part => {
    if (!part) return;
    if (/^\s+$/.test(part)) { cur = null; return; }
    if (!cur) { cur = []; words.push(cur); }
    const l = cur[cur.length - 1];
    if (l && l.b === r.b) l.t += part; else cur.push({t: part, b: r.b});
  }));
  const width = segs => mergeRuns(segs).reduce((a, x) => a + tw(x.b ? fkBold : fkBook, x.t, size), 0);
  const join = (line, w) => line.length ? [...line, {t: ' ', b: line[line.length - 1].b && w[0].b}, ...w] : w.map(x => ({...x}));
  const lines = []; let line = [];
  for (const w of words) {
    const t = join(line, w);
    if (width(t) <= maxW) { line = t; continue; }
    if (line.length) lines.push(line);
    if (width(w) <= maxW) { line = w.map(x => ({...x})); continue; }
    let part = [];                                 // over-long word (e.g. URL): break by character
    for (const sg of w) for (const ch of sg.t) {
      const t2 = mergeRuns([...part, {t: ch, b: sg.b}]);
      if (part.length && width(t2) > maxW) { lines.push(part); part = [{t: ch, b: sg.b}]; } else part = t2;
    }
    line = part;
  }
  if (line.length) lines.push(line);
  return lines.map(l => { const r = mergeRuns(l); return {runs: r, t: r.map(x => x.t).join('')}; });
}
const cleanWeb = s => s.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
const RULE_LINE_RE = /^[\u2500\u2501\u2504\u2505\u2508\u2509\u254C\u254D\u2550\u2574\u2576\u2578\u257A\u25AC\u2581-\u2584\u2015\u23AF\u23BA-\u23BD\u2E3A\u2E3B\u2796\uFE58\uFE63\uFF0D\uFF3F]+$/;
const RULE_HEAVY_RE = /[\u2501\u2505\u2509\u254D\u2578\u257A\u25AC\u2582-\u2584\u2796]/;
function detectRuleLine(plain, runs) {
  const compact = plain.replace(/[\s\u200B-\u200D\uFEFF]+/g, '');
  if (compact.length < 2 || !RULE_LINE_RE.test(compact)) return null;
  const dbl = compact.includes('\u2550');
  const heavy = !dbl && (RULE_HEAVY_RE.test(compact) || runs.some(x => x.b && x.t.trim()));
  return {heavy, double: dbl};
}
function ruleRects(l) {
  const cy = l.y - TY.bodySize * 0.33;
  if (l.rule.double) {
    return [
      {x: TY.bodyX, y: cy - 2, w: TY.bodyW, h: 1},
      {x: TY.bodyX, y: cy + 1, w: TY.bodyW, h: 1},
    ];
  }
  const h = l.rule.heavy ? 2.2 : 1.2;
  return [{x: TY.bodyX, y: cy - h / 2, w: TY.bodyW, h}];
}
function layoutBody(bio, web) {
  const paras = []; let bold = false;
  bio.split(/\n/).forEach(raw => {
    const r = bioRuns(raw.trim(), bold); bold = r.bold;
    const plain = stripMarks(raw).trim();
    if (plain) paras.push({runs: r.runs, rule: detectRuleLine(plain, r.runs), plain});
  });
  if (cleanWeb(web)) paras.push({runs: [{t: cleanWeb(web), b: false}], rule: null, plain: cleanWeb(web)});
  const out = []; let y = TY.bodyY - TY.lead - TY.paraGap;
  paras.forEach(p => {
    y += TY.paraGap;
    if (p.rule) {
      y += TY.lead;
      out.push({t: p.plain, runs: p.runs, y, rule: p.rule});
    } else {
      wrapRuns(p.runs, TY.bodySize, TY.bodyW).forEach(l => { y += TY.lead; out.push({t: l.t, runs: l.runs, y}); });
    }
  });
  const lastY = out.length ? out[out.length - 1].y : TY.bodyY - TY.lead;
  return {lines: out, lastY, fits: lastY <= TY.bodyMaxBase + .01};
}
function unsupportedBoardChars() {
  const bad = new Set();
  const scan = (str, font) => {
    for (const ch of String(str || '')) {
      if (/\s/.test(ch)) continue;
      if (!font.hasGlyphForCodePoint(ch.codePointAt(0))) bad.add(ch);
    }
  };
  scan(nameText(), fkBold);
  layoutBody(S.profile.bio, S.profile.web).lines.forEach(l => {
    if (l.rule) return;
    l.runs.forEach(r => scan(r.t, r.b ? fkBold : fkBook));
  });
  return [...bad];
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
  else { const ppi = ppiOf(IMGS.get(p.photo.img), bleedRect(PHOTO()), p.photo.zoom, p.photo.rot); add(ppi < PPI_WARN ? 'warn' : 'ok', 'Profile photo', ppi < PPI_WARN ? `Low resolution (~${Math.round(ppi)} ppi). Use a larger photo if you can.` : `~${Math.round(Math.min(ppi, 999))} ppi`, 'content'); }
  const nameLong = tw(fkBold, nameText(), TY.nameSize) > TY.nameMaxW + .01;
  add(nameText() && !nameLong ? 'ok' : 'err', 'Name', !nameText() ? 'Add your name.' : nameLong ? 'Too long, it would run under the sticker. Use a shorter form.' : nameText(), 'content');
  add('ok', 'Looking for', lookText(), 'content');
  add(STICKERS[p.sticker] ? 'ok' : 'err', 'Programme sticker', STICKERS[p.sticker] ? STICKERS[p.sticker].label : 'Choose VC, DPD, GAD or PG.', 'content');
  add(p.bio.trim() ? 'ok' : 'err', 'About you', p.bio.trim() ? 'Proofread for typos and punctuation.' : 'Add a short description.', 'content');
  add(cleanWeb(p.web) ? 'ok' : 'warn', 'Portfolio website', cleanWeb(p.web) || 'Recommended. It appears under your text.', 'content');
  add(phoneValid() ? 'ok' : 'err', 'WhatsApp QR', phoneValid() ? `wa.me/${phoneDigits().cc}${phoneDigits().n}` : phoneProblem(), 'content');
  if (SPELL && cachedSpell.words.length) { const si = cachedSpell; add('warn', 'Spelling', `${si.words.length} possible typo${si.words.length > 1 ? 's' : ''}: ${si.words.slice(0, 4).map(x => x.w).join(', ')}. See About you.`, 'content'); }
  const badChars = unsupportedBoardChars();
  if (badChars.length) {
    const sample = badChars.slice(0, 6).join(' ');
    add('warn', 'Unsupported characters', `${badChars.length === 1 ? 'Character' : 'Characters'} not in EIL Sans (${sample}${badChars.length > 6 ? ' …' : ''}) will appear as boxes in the exported PDF. Replace or remove them.`, 'content');
  }
  const empty = blocks.filter(b => b.type === 'image' && !IMGS.get(b.img));
  if (empty.length) add('err', 'Block images', `Block ${empty.map(b => num(b.id)).join(', ')} still need${empty.length === 1 ? 's' : ''} an image (or switch to colour).`, 'content');
  const low = blocks.filter(b => b.type === 'image' && IMGS.get(b.img) && ppiOf(IMGS.get(b.img), bleedRect(blockRect(b)), b.zoom, b.rot) < PPI_WARN);
  if (low.length) add('warn', 'Image resolution', `Block ${low.map(b => num(b.id)).join(', ')} below ${PPI_WARN} ppi at print size, so it may look soft.`, 'content');
  return {list: R, holes, errors: R.filter(r => r.level === 'err').length, warns: R.filter(r => r.level === 'warn').length};
}
