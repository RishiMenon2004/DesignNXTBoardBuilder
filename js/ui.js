'use strict';
/* ============================== dark / light mode toggle ============================== */
(function initThemeToggle() {
  const btn = $('btnTheme'), KEY = 'eil_theme_v1';
  if (!btn) return;
  const syncBtn = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    btn.innerHTML = icon(dark ? 'sun' : 'moon');
    btn.dataset.tip = dark ? 'Switch to light mode' : 'Switch to dark mode';
    btn.setAttribute('aria-label', btn.dataset.tip);
    btn.setAttribute('aria-pressed', dark);
  };
  btn.onclick = () => {
    const nextDark = document.documentElement.dataset.theme !== 'dark';
    if (nextDark) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem(KEY, nextDark ? 'dark' : 'light'); } catch (e) {}
    syncBtn();
    syncPageTheme();
  };
  syncBtn();
})();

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
// the board centres on the browser window, so re-measure right away when a sidebar changes width
const refitStage = () => { if (typeof fitBase === 'function') { fitBase(); applySize(); } };
function openLeftTab(name) {
  if (leftDock) leftDock.classList.remove('collapsed');
  if (btnToggleLeft) btnToggleLeft.classList.remove('collapsed');
  document.querySelectorAll('[data-ltab]').forEach(b => {
    const on = b.dataset.ltab === name;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
  });
  document.querySelectorAll('[data-lpane]').forEach(p => { p.hidden = p.dataset.lpane !== name; p.classList.toggle('on', p.dataset.lpane === name); });
  refitStage();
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
    if (alreadyOn) { leftDock.classList.add('collapsed'); if (btnToggleLeft) btnToggleLeft.classList.add('collapsed');  refitStage(); }
    else openLeftTab(b.dataset.ltab);
  };
});
if (btnToggleLeft && leftDock) {
  btnToggleLeft.onclick = () => {
    const collapsed = leftDock.classList.toggle('collapsed');
    btnToggleLeft.classList.toggle('collapsed', collapsed);
    btnToggleLeft.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    refitStage();
  };
}
document.querySelectorAll('[data-rtab]').forEach(b => { b.onclick = () => openRightTab(b.dataset.rtab); });

/* ---------- Resizable right sidebar ---------- */
(function initRightResizer() {
  const dock = $('rightDock'), handle = $('rightResizer');
  if (!dock || !handle) return;
  const KEY = 'eil_right_w_v1', MIN_W = 220, MAX_W = 560, MIN_CANVAS = 320;
  const maxAllowed = () => {
    const leftW = leftDock ? leftDock.getBoundingClientRect().width : 0;
    return Math.max(MIN_W, Math.min(MAX_W, Math.floor(window.innerWidth - leftW - MIN_CANVAS)));
  };
  const applyWidth = (w, save) => {
    const cw = clamp(Math.round(w), MIN_W, maxAllowed());
    document.documentElement.style.setProperty('--right-w', cw + 'px');
    handle.setAttribute('aria-valuenow', cw);
    if (save) { try { localStorage.setItem(KEY, String(cw)); } catch (e) {} }
    refitStage();
  };
  const resetWidth = () => {
    document.documentElement.style.removeProperty('--right-w');
    handle.removeAttribute('aria-valuenow');
    try { localStorage.removeItem(KEY); } catch (e) {}
    refitStage();
  };
  try {
    const saved = parseInt(localStorage.getItem(KEY), 10);
    if (saved && !isNaN(saved)) applyWidth(saved, false);
  } catch (e) {}

  let dragW = null;
  handle.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragW = {x: e.clientX, w: dock.getBoundingClientRect().width, id: e.pointerId};
    handle.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing-right');
  });
  handle.addEventListener('pointermove', e => {
    if (!dragW) return;
    applyWidth(dragW.w + (dragW.x - e.clientX), false);
  });
  const endResize = () => {
    if (!dragW) return;
    dragW = null;
    document.body.classList.remove('resizing-right');
    const cur = parseInt(getComputedStyle(dock).width, 10);
    if (cur) { try { localStorage.setItem(KEY, String(cur)); } catch (e) {} }
  };
  handle.addEventListener('pointerup', endResize);
  handle.addEventListener('pointercancel', endResize);
  handle.addEventListener('dblclick', e => { e.preventDefault(); resetWidth(); });
  window.addEventListener('resize', () => {
    if (window.innerWidth <= 1024) return;
    const inline = document.documentElement.style.getPropertyValue('--right-w');
    if (inline) applyWidth(parseInt(inline, 10), false);
  });
})();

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
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'p' || e.key === 'P') { e.preventDefault(); setPreview(!view.preview); }
  else if (e.key === '?') { e.preventDefault(); setHelp(); }
  else if (e.key === 'Escape' && view.preview) { e.preventDefault(); setPreview(false); }
});
$('btnAutofill').onclick = () => { autofill(false); commit(); };

/* ============================== profile form ============================== */
const swatchTip = $('swatchTip');
function placeTip(el) {
  swatchTip.style.left = '0px';
  swatchTip.style.top = '0px';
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
  fName:    {key: 'name',    fits: v => tw(fkBold, v.trim().replace(/\s+/g, ' ').toUpperCase(), TY.nameSize) <= TY.nameMaxW, msg: 'Name limit reached. Keep it short enough to clear the sticker.'},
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
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
  const mod = e.ctrlKey || e.metaKey; if (!mod) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
});
function commit() { hasStarted = true; render(); renderInspector(); renderLibrary(); updateMeters(); record(); persistSoon(); }
