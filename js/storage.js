'use strict';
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
  const img = (im, r, o) => {
    const pl = place(im, r, o.zoom, o.fx, o.fy, o.rot);
    c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
    if (!pl.rot) c.drawImage(im.prev, pl.x, pl.y, pl.w, pl.h);
    else {
      const swap = pl.rot === 90 || pl.rot === 270, uw = swap ? pl.h : pl.w, uh = swap ? pl.w : pl.h;
      c.translate(pl.x + pl.w / 2, pl.y + pl.h / 2); c.rotate(pl.rot * Math.PI / 180);
      c.drawImage(im.prev, -uw / 2, -uh / 2, uw, uh);
    }
    c.restore();
  };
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
  st.parked = st.parked || []; st.library = st.library || []; st.pdfMode = st.pdfMode === 'lossless' ? 'lossless' : 'raw'; st.colorMode = st.colorMode === 'rgb' ? 'rgb' : 'cmyk'; st.pngPpi = st.pngPpi === 300 ? 300 : 150; st.v = 3; st.profile = p;
  return st;
}
async function loadState(st) {
  await ensureImages(refIds(st));
  S = migrate(st);
  S.library = S.library.filter(id => IMGS.has(id));
  sel = null; hydrateForm(); render(); renderInspector(); renderLibrary(); updateMeters(); renderQRBig(); persistSoon(); preloadCounters();
}

/* ---------- Versions panel ---------- */
const fmtTime = t => new Date(t).toLocaleString(undefined, {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const KIND = {export: 'Exported PDF', exportPng: 'Exported PNG', named: 'Saved', auto: 'Autosave'};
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
function peekNextNumberSync(kind) {
  const key = 'count:' + kind + ':' + fileBase();
  return (memCounters[key] ?? 0) + 1;
}
function preloadCounters() {
  ['pdf', 'png', 'project'].forEach(kind => {
    const key = 'count:' + kind + ':' + fileBase();
    kvGet(key).then(v => { if (v != null && memCounters[key] == null) memCounters[key] = v; });
  });
}
async function nextNumber(kind) {
  const key = 'count:' + kind + ':' + fileBase();
  const cur = (await kvGet(key)) ?? memCounters[key] ?? 0, n = cur + 1;
  memCounters[key] = n; await kvSet(key, n);
  return n;
}
function pickSaveHandle(suggestedName, description, mime, ext) {
  if (typeof window.showSaveFilePicker !== 'function') return Promise.resolve(null);
  // Must be invoked synchronously inside the click handler (before any await) to keep transient user activation
  return window.showSaveFilePicker({
    suggestedName,
    types: [{description, accept: {[mime]: [ext]}}],
  }).catch(e => {
    if (e && e.name === 'AbortError') return 'ABORTED';
    console.warn('showSaveFilePicker fallback:', e);
    return null;
  });
}
async function saveBlobToHandleOrDownload(handle, blob, fallbackName) {
  if (handle && handle !== 'ABORTED') {
    const w = await handle.createWritable();
    await w.write(blob);
    await w.close();
    return handle.name || fallbackName;
  }
  download(blob, fallbackName);
  return fallbackName;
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
  document.querySelectorAll('input[name=pngppi]').forEach(r => { r.checked = Number(r.value) === (S.pngPpi === 300 ? 300 : 150); });
  syncColorModeUI();
}
document.querySelectorAll('input[name=pdfmode]').forEach(r => r.onchange = () => { S.pdfMode = r.value; record(); persistSoon(); });
document.querySelectorAll('input[name=pngppi]').forEach(r => r.onchange = () => { S.pngPpi = Number(r.value) === 300 ? 300 : 150; record(); persistSoon(); });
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
  const badChars = typeof unsupportedBoardChars === 'function' ? unsupportedBoardChars() : [];
  const sig = JSON.stringify({w: iss.words.map(x => x.w), c: badChars});
  if ((!iss.words.length && !badChars.length) || (!force && sig === spellDismissed)) {
    pops.forEach(p => { p.hidden = true; });
    return;
  }
  const items = [];
  iss.words.slice(0, 5).forEach(x => {
    items.push(`<li><span class="w">${esc(x.w)}</span>${x.sug && x.sug.length ? ' → ' + x.sug.map(s => `<button class="s" data-w="${esc(x.w)}" data-s="${esc(s)}">${esc(s)}</button>`).join('') : ' <span class="lite">no suggestions</span>'}<button class="ig" data-ig="${esc(x.w)}">Ignore</button></li>`);
  });
  if (iss.words.length > 5) items.push(`<li class="lite">+${iss.words.length - 5} more</li>`);
  if (badChars.length) {
    const sample = badChars.slice(0, 6).map(c => `<span class="w">${esc(c)}</span>`).join(' ');
    items.push(`<li>${sample}${badChars.length > 6 ? ' <span class="lite">…</span>' : ''} <span class="lite">not in EIL Sans (boxes in PDF)</span></li>`);
  }
  const html = `<button class="x" aria-label="Dismiss">×</button><b>Check before printing</b><ul>${items.join('')}</ul>`;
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
  const vn = peekNextNumberSync('project');
  const handle = await pickSaveHandle(`${fileBase()}_project_v${vn}.json`, 'Board Builder Project', 'application/json', '.json');
  if (handle === 'ABORTED') return;
  const btns = [$('btnSave'), $('btnExport'), $('btnExportTop'), $('btnExportPng'), $('btnExportPngTop')].filter(Boolean);
  btns.forEach(b => b.disabled = true);
  try {
    showBusy('Saving project', 'Preparing project file…', 5);
    await tick();
    const ids = [...new Set(refIds(S))], images = [];
    for (let i = 0; i < ids.length; i++) {
      const im = IMGS.get(ids[i]);
      if (im) {
        updateBusy(`Packing image ${i + 1} of ${ids.length}…`, Math.round(10 + ((i + 1) / Math.max(1, ids.length)) * 75));
        await tick();
        images.push({id: im.id, name: im.name, kind: im.kind, data: await blobToDataURL(im.blob)});
      }
    }
    updateBusy('Writing project file…', null);
    await tick();
    const n = await nextNumber('project');
    const blob = new Blob([JSON.stringify({app: 'designxt-board-builder', v: 3, state: S, images})], {type: 'application/json'});
    await saveBlobToHandleOrDownload(handle, blob, `${fileBase()}_project_v${n}.json`);
    lastProjectSave = Date.now(); editsSinceSave = false; kvSet('lastProjectSave', lastProjectSave);
    toast(`Project saved as v${n}. Use “Open project” to continue on any computer.`);
  } catch (err) {
    console.error(err);
    toast('Could not save project: ' + err.message, 4000);
  } finally {
    hideBusy();
    btns.forEach(b => b.disabled = false);
  }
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
