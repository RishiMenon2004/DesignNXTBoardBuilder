'use strict';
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
    S.library.push(o.id); b.type = 'image'; b.img = o.id; b.zoom = 1; b.fx = .5; b.fy = .5; b.rot = 0;
    sel = {kind: 'block', id}; commit();
    toast(`Placed “${f.name}” in block ${S.blocks.indexOf(b) + 1}.`);
  } catch (err) { toast(err.message); }
}
async function setPhotoFile(f) {
  try {
    const o = await loadImage(f, f.name, 'photo');
    S.profile.photo = {img: o.id, zoom: 1, fx: .5, fy: .5, rot: 0};
    sel = {kind: 'photo'}; commit();
  } catch (err) { toast(err.message); }
}
let dropHover = null, stageFileDrag = false;
const isImgFile = f => /^image\//.test(f.type) || /\.(heic|heif|tiff?|svg|avif|webp|bmp)$/i.test(f.name);
const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
function setStageDropUI(active, target) {
  const stEl = $('stage'), ov = $('stageDropOverlay');
  stageFileDrag = !!active;
  if (stEl) stEl.classList.toggle('file-drag', stageFileDrag && !target);
  if (!ov) return;
  if (!stageFileDrag) { ov.hidden = true; return; }
  if (target && target.kind === 'photo') ov.textContent = 'Drop to set as Profile Photo';
  else if (target && target.kind === 'block') {
    const idx = S.blocks.findIndex(k => k.id === target.id) + 1;
    ov.textContent = idx ? `Drop to place in Block ${idx}` : 'Drop to place in block';
  } else {
    ov.textContent = 'Drop to add to Project Images';
  }
  ov.hidden = false;
}
window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', e => { if (hasFiles(e)) { e.preventDefault(); setStageDropUI(false, null); } });
$('stage').addEventListener('dragover', e => {
  if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
  const p = toPt(e), b = blockAtPt(p);
  const t = b && b.type === 'image' ? {kind: 'block', id: b.id} : inR(p, PHOTO()) ? {kind: 'photo'} : null;
  setStageDropUI(true, t);
  if (JSON.stringify(t) !== JSON.stringify(dropHover)) { dropHover = t; render(); }
});
$('stage').addEventListener('dragleave', e => {
  if (!$('stage').contains(e.relatedTarget)) {
    setStageDropUI(false, null);
    if (dropHover) { dropHover = null; render(); }
  }
});
$('stage').addEventListener('drop', async e => {
  if (!hasFiles(e)) return; e.preventDefault();
  const files = [...e.dataTransfer.files].filter(isImgFile), target = dropHover; dropHover = null;
  setStageDropUI(false, null);
  if (!files.length) { render(); return toast('Drop an image file (JPG, PNG, HEIC, WEBP, SVG, TIFF…).'); }
  if (target && target.kind === 'photo') { await setPhotoFile(files[0]); files.shift(); }
  else if (target && target.kind === 'block') { await placeFileInBlock(files[0], target.id); files.shift(); }
  for (const f of files) { try { const o = await loadImage(f, f.name, 'project'); S.library.push(o.id); } catch (err) { toast(err.message); } }
  if (files.length) { autofill(true); toast(`${files.length}${target ? ' more' : ''} image${files.length > 1 ? 's' : ''} added to Project Images.`); }
  commit();
});

$('photoInput').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const old = S.profile.photo && IMGS.get(S.profile.photo.img);
    const o = await loadImage(f, f.name, 'photo');
    S.profile.photo = {img: o.id, zoom: 1, fx: .5, fy: .5, rot: 0};
    sel = {kind: 'photo'};
    commit();
  } catch (err) { toast(err.message); }
};
