'use strict';
/* ============================== PDF export (CMYK) ============================== */
// Feature flag: simulate coated-paper black ink reflectance in the CMYK soft-proof
// (linear-light black floor calibrated to FOGRA39L Coated / Affinity Publisher, avoiding
// both crushed screen blacks and the milky midtone wash-out of uncompensated FOGRA39).
const CMYK_SOFTPROOF_PAPER_BLACK = false;
const PAPER_BLACK_Y = 0.0028; // linear sRGB black-floor lift (~L* 7 coated-paper ink)
const PAPER_BLACK_LUT = (() => {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    const lin = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const y = PAPER_BLACK_Y + (1 - PAPER_BLACK_Y) * lin;
    lut[i] = Math.round(255 * (y <= 0.0031308 ? 12.92 * y : 1.055 * Math.pow(y, 1 / 2.4) - 0.055));
  }
  return lut;
})();
// ---- colour engine: LittleCMS (WASM) with sRGB ↔ Coated FOGRA39 (perceptual + BPC to CMYK, relative colorimetric soft-proof to sRGB) ----
let cmykEnginePromise = null;
function cmykEngine() {
  return cmykEnginePromise || (cmykEnginePromise = (async () => {
    try {
      const lc = await LCMS.instantiate({wasmBinary: b64u8(LCMS_WASM_B64)});
      const open = b => lc.cmsOpenProfileFromMem(b, b.byteLength);
      const pSrgb = open(b64u8(ICC_SRGB_B64)), pCmyk = open(b64u8(ICC_FOGRA39_B64));
      const trToCmyk = lc.cmsCreateTransform(pSrgb, LCMS.TYPE_RGBA_8, pCmyk, LCMS.TYPE_CMYK_8, LCMS.INTENT_PERCEPTUAL, LCMS.cmsFLAGS_BLACKPOINTCOMPENSATION);
      const trToSrgb = lc.cmsCreateTransform(pCmyk, LCMS.TYPE_CMYK_8, pSrgb, LCMS.TYPE_RGB_8, LCMS.INTENT_RELATIVE_COLORIMETRIC, LCMS.cmsFLAGS_BLACKPOINTCOMPENSATION);
      if (!trToCmyk || !trToSrgb) throw new Error('profile transform failed');
      const lut = CMYK_SOFTPROOF_PAPER_BLACK ? PAPER_BLACK_LUT : null;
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
            res[base + i] = lut ? lut[rgb[j]] : rgb[j];
            res[base + i + 1] = lut ? lut[rgb[j + 1]] : rgb[j + 1];
            res[base + i + 2] = lut ? lut[rgb[j + 2]] : rgb[j + 2];
            res[base + i + 3] = 255;
          }
        }
        return res;
      };
      const cmykTupleToHex = c => {
        const u = new Uint8Array([Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), Math.round(c[3] * 255)]);
        const out = lc.cmsDoTransform(trToSrgb, u, 1);
        const ch = [out[0], out[1], out[2]].map(v => lut ? lut[v] : v);
        return '#' + ch.map(v => v.toString(16).padStart(2, '0')).join('');
      };
      // Round-trip through the exact export CMYK transform and back to sRGB (+ optional coated-paper black floor)
      const proofRgbaInPlace = (rgba, n) => {
        const CHUNK = 131072; // 128k px per pass keeps WASM heap low
        for (let off = 0; off < n; off += CHUNK) {
          const cnt = Math.min(CHUNK, n - off);
          const slice = new Uint8Array(rgba.buffer, rgba.byteOffset + off * 4, cnt * 4);
          const cmyk = lc.cmsDoTransform(trToCmyk, slice, cnt).subarray(0, cnt * 4);
          const rgb = lc.cmsDoTransform(trToSrgb, cmyk, cnt);
          const base = off * 4;
          if (lut) {
            for (let i = 0, j = 0; i < cnt * 4; i += 4, j += 3) {
              rgba[base + i] = lut[rgb[j]];
              rgba[base + i + 1] = lut[rgb[j + 1]];
              rgba[base + i + 2] = lut[rgb[j + 2]];
            }
          } else {
            for (let i = 0, j = 0; i < cnt * 4; i += 4, j += 3) {
              rgba[base + i] = rgb[j];
              rgba[base + i + 1] = rgb[j + 1];
              rgba[base + i + 2] = rgb[j + 2];
            }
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
  const previewNum = peekNextNumberSync('pdf');
  const saveHandle = await pickSaveHandle(`${fileBase()}_v${previewNum}.pdf`, 'PDF Document', 'application/pdf', '.pdf');
  if (saveHandle === 'ABORTED') return;
  if (SPELL) { const si = spellIssues(); if (si.words.length) { renderSpell(true); toast('Heads up: check the spelling note under “About you” before you upload.', 3800); } }
  if (typeof closeInlineEdit === 'function') closeInlineEdit();
  const btns = [$('btnSave'), $('btnExport'), $('btnExportTop'), $('btnExportPng'), $('btnExportPngTop')].filter(Boolean);
  btns.forEach(b => b.disabled = true);
  const st = $('status'); st.classList.remove('bad');
  const pdfBtn = $('btnExport');
  const say = async (t, pct) => { st.textContent = t; if (pdfBtn) pdfBtn.textContent = t; updateBusy(t, pct); await tick(); };
  try {
    showBusy('Exporting PDF', 'Building PDF…', 5);
    await say('Building PDF…', 5);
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
    // Embed Coated FOGRA39 once and reuse it for OutputIntents, DefaultCMYK (vectors), and ICCBased CMYK images
    // (many PDF viewers & digital press RIPs ignore OutputIntents on untagged DeviceCMYK and crush shadows/shift reds)
    const iccRef = doc.context.register(doc.context.flateStream(b64u8(ICC_FOGRA39_B64), {N: 4, Alternate: PDFName.of('DeviceCMYK')}));
    const cmykCS = doc.context.obj([PDFName.of('ICCBased'), iccRef]);
    page.node.normalize();
    page.node.Resources().set(PDFName.of('ColorSpace'), doc.context.obj({DefaultCMYK: cmykCS}));
    const srgbIccRef = keepRgb ? doc.context.register(doc.context.flateStream(b64u8(ICC_SRGB_B64), {N: 3, Alternate: PDFName.of('DeviceRGB')})) : null;
    const srgbCS = keepRgb ? doc.context.obj([PDFName.of('ICCBased'), srgbIccRef]) : null;
    let imgNo = 0, nImg = 0, bytesRaw = 0;
    const imageStream = (bytes, w, h, isRgb) => {
      const ch = isRgb ? 3 : 4;
      const dict = {Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: isRgb ? srgbCS : cmykCS, BitsPerComponent: 8};
      if (!lossless) return doc.context.stream(bytes, dict);
      for (let y = 0; y < h; y++) { const o = y * w * ch; for (let i = o + w * ch - 1; i >= o + ch; i--) bytes[i] = bytes[i] - bytes[i - ch]; }   // TIFF predictor 2 (lossless)
      return doc.context.flateStream(bytes, {...dict, DecodeParms: {Predictor: 2, Colors: ch, BitsPerComponent: 8, Columns: w}});
    };
    const place_ = (ref, x, y, w, h, r, rot = 0) => {
      const name = page.node.newXObject('Im', ref), deg = normRot(rot);
      const bx = X(x), by = Y(y, h);
      const ctm = deg === 90 ? [0, -h, w, 0, bx, by + h]
        : deg === 180 ? [-w, 0, 0, -h, bx + w, by + h]
        : deg === 270 ? [0, h, -w, 0, bx + w, by]
        : [w, 0, 0, h, bx, by];
      page.pushOperators(pushGraphicsState(), rectangle(X(r.x), Y(r.y, r.h), r.w, r.h), clip(), endPath(),
        concatTransformationMatrix(...ctm), drawObject(name), popGraphicsState());
    };
    const drawImg = async (im, r, zoom, fx, fy, rot = 0) => {
      imgNo++;
      const deg = normRot(rot);
      const pl = place(im, r, zoom, fx, fy, deg);
      // 1) CMYK JPEG → embedded byte-for-byte (no decode, no conversion, no resampling)
      if (im.cmyk && im.cmyk.kind === 'jpeg') {
        await say(`Image ${imgNo} of ${nImg}: CMYK JPEG, embedding original…`, Math.round(10 + (imgNo / Math.max(1, nImg)) * 75));
        const jb = new Uint8Array(await im.blob.arrayBuffer());
        const dict = {Type: 'XObject', Subtype: 'Image', Width: im.w, Height: im.h, ColorSpace: 'DeviceCMYK', BitsPerComponent: 8, Filter: 'DCTDecode'};
        if (im.cmyk.adobe) dict.Decode = [1, 0, 1, 0, 1, 0, 1, 0];
        bytesRaw += jb.length;
        return place_(doc.context.register(doc.context.stream(jb, dict)), pl.x, pl.y, pl.w, pl.h, r, deg);
      }
      // visible part of the source, snapped outward to whole pixels (cropping only: no resampling)
      const u0 = (r.x - pl.x) / pl.s, u1 = (r.x + r.w - pl.x) / pl.s;
      const v0 = (r.y - pl.y) / pl.s, v1 = (r.y + r.h - pl.y) / pl.s;
      let ix0, ix1, iy0, iy1;
      if (deg === 90) {
        ix0 = clamp(Math.floor(v0), 0, im.w - 1); ix1 = clamp(Math.ceil(v1), ix0 + 1, im.w);
        iy0 = clamp(Math.floor(im.h - u1), 0, im.h - 1); iy1 = clamp(Math.ceil(im.h - u0), iy0 + 1, im.h);
      } else if (deg === 180) {
        ix0 = clamp(Math.floor(im.w - u1), 0, im.w - 1); ix1 = clamp(Math.ceil(im.w - u0), ix0 + 1, im.w);
        iy0 = clamp(Math.floor(im.h - v1), 0, im.h - 1); iy1 = clamp(Math.ceil(im.h - v0), iy0 + 1, im.h);
      } else if (deg === 270) {
        ix0 = clamp(Math.floor(im.w - v1), 0, im.w - 1); ix1 = clamp(Math.ceil(im.w - v0), ix0 + 1, im.w);
        iy0 = clamp(Math.floor(u0), 0, im.h - 1); iy1 = clamp(Math.ceil(u1), iy0 + 1, im.h);
      } else {
        ix0 = clamp(Math.floor(u0), 0, im.w - 1); ix1 = clamp(Math.ceil(u1), ix0 + 1, im.w);
        iy0 = clamp(Math.floor(v0), 0, im.h - 1); iy1 = clamp(Math.ceil(v1), iy0 + 1, im.h);
      }
      const cw = ix1 - ix0, ch = iy1 - iy0, ppi = 72 / pl.s;
      let gx, gy, gw, gh;
      if (deg === 90) { gx = pl.x + (im.h - iy1) * pl.s; gy = pl.y + ix0 * pl.s; gw = ch * pl.s; gh = cw * pl.s; }
      else if (deg === 180) { gx = pl.x + (im.w - ix1) * pl.s; gy = pl.y + (im.h - iy1) * pl.s; gw = cw * pl.s; gh = ch * pl.s; }
      else if (deg === 270) { gx = pl.x + iy0 * pl.s; gy = pl.y + (im.w - ix1) * pl.s; gw = ch * pl.s; gh = cw * pl.s; }
      else { gx = pl.x + ix0 * pl.s; gy = pl.y + iy0 * pl.s; gw = cw * pl.s; gh = ch * pl.s; }
      // 2) CMYK TIFF → original CMYK samples, cropped (no conversion)
      if (im.cmyk && im.cmyk.kind === 'tiff') {
        await say(`Image ${imgNo} of ${nImg}: CMYK TIFF, keeping original values…`, Math.round(10 + (imgNo / Math.max(1, nImg)) * 75));
        const buf = await im.blob.arrayBuffer(), ifds = UTIF.decode(buf), ifd = ifds.find(f => f.t256 && f.t257) || ifds[0];
        UTIF.decodeImage(buf, ifd);
        const src = new Uint8Array(ifd.data.buffer, ifd.data.byteOffset, ifd.data.length), out = new Uint8Array(cw * ch * 4);
        for (let y = 0; y < ch; y++) out.set(src.subarray(((iy0 + y) * im.w + ix0) * 4, ((iy0 + y) * im.w + ix0 + cw) * 4), y * cw * 4);
        bytesRaw += out.length;
        return place_(doc.context.register(imageStream(out, cw, ch)), gx, gy, gw, gh, r, deg);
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
        const imgPct = Math.round(10 + ((imgNo - 1 + (y + hh) / oh) / Math.max(1, nImg)) * 75);
        if (keepRgb) {
          let dst = y * ow * 3;
          for (let i = 0; i < px.length; i += 4) { out[dst++] = px[i]; out[dst++] = px[i + 1]; out[dst++] = px[i + 2]; }
          await say(`Image ${imgNo} of ${nImg}: packing sRGB ${Math.round((y + hh) / oh * 100)}%…`, imgPct);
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
          await say(`Image ${imgNo} of ${nImg}: converting to CMYK (FOGRA39) ${Math.round((y + hh) / oh * 100)}%…`, imgPct);
        } else {
          out.set(T.convert(px, ow * hh), y * ow * 4);
          await say(`Image ${imgNo} of ${nImg}: converting to CMYK (FOGRA39) ${Math.round((y + hh) / oh * 100)}%…`, imgPct);
        }
      }
      cv.width = cv.height = 1;
      bytesRaw += out.length;
      return place_(doc.context.register(imageStream(out, ow, oh, keepRgb)), gx, gy, gw, gh, r, deg);
    };
    nImg = S.blocks.filter(b => b.type === 'image').length + 1;
    // tell printers which CMYK condition the file was made for (PDF/X-style output intent)
    doc.catalog.set(PDFName.of('OutputIntents'), doc.context.obj([doc.context.obj({Type: 'OutputIntent', S: 'GTS_PDFX', OutputConditionIdentifier: PDFString.of('FOGRA39'), RegistryName: PDFString.of('http://www.color.org'), Info: PDFString.of('Coated FOGRA39 (ISO 12647-2:2004)'), DestOutputProfile: iccRef})]));

    box({x: -BL, y: -BL, w: PW, h: PH}, swC(S.bg));
    for (const b of S.blocks) {
      const r = bleedRect(blockRect(b));
      if (b.type === 'color') box(r, swC(b.color));
      else await drawImg(IMGS.get(b.img), r, b.zoom, b.fx, b.fy, b.rot);
    }
    await drawImg(IMGS.get(p.photo.img), bleedRect(PHOTO()), p.photo.zoom, p.photo.fx, p.photo.fy, p.photo.rot);

    box(bleedRect(PANEL_R), swC(p.panel));
    box(TY.bar, WHITE); box(TY.rule, BLK); box(TY.look, BLK);
    text(nameText(), TY.nameX, TY.nameY, TY.nameSize, fBold, INK);
    text('LOOKING FOR', TY.lookX, TY.lookY, TY.lookSize, fBold, WHITE);
    text(lookText(), TY.valX, TY.lookY, TY.lookSize, fBold, WHITE);
    // bold runs use the bold face; x advances by the same fontkit widths the layout was measured with
    layoutBody(p.bio, p.web).lines.forEach(l => {
      if (l.rule) { ruleRects(l).forEach(rr => box(rr, INK)); return; }
      let x = TY.bodyX;
      l.runs.forEach(r => { if (r.t.trim()) text(r.t, x, l.y, TY.bodySize, r.b ? fBold : fBook, INK); x += tw(r.b ? fkBold : fkBook, r.t, TY.bodySize); });
    });
    box({x: TY.qr.x, y: TY.qr.y, w: TY.qr.s, h: TY.qr.s}, WHITE);
    const {n, runs} = qrRuns(getQR()), m = (TY.qr.s - 2 * TY.qr.pad) / n;
    runs.forEach(([c, r, len]) => box({x: TY.qr.x + TY.qr.pad + c * m, y: TY.qr.y + TY.qr.pad + r * m, w: len * m, h: m}, [0, 0, 0, 1]));
    text('Scan for an interview', TY.scanX, TY.scanY, TY.scanSize, fBook, INK);
    // programme sticker (vector, fixed CMYK colour)
    const stk = STICKERS[p.sticker], {cx, cy, d} = STICKER;
    page.drawSvgPath(stickerPath(0, 0, d, false), {x: X(cx), y: Y(cy), color: cmyk(...stk.c), borderWidth: 0});
    stk.lines.forEach(([t, by, ox]) => { const w = fBold.widthOfTextAtSize(t, STICKER_FONT); text(t, cx + ox * d - w / 2, cy + by * d, STICKER_FONT, fBold, [0, 0, 0, 1]); });

    await say(lossless ? 'Compressing (lossless)… large boards can take a minute' : 'Writing PDF…', null);
    const bytes = await doc.save({useObjectStreams: false});
    const vn = await nextNumber('pdf');
    await saveBlobToHandleOrDownload(saveHandle, new Blob([bytes], {type: 'application/pdf'}), `${fileBase()}_v${vn}.pdf`);
    addVersion('export', `Exported PDF v${vn}`);
    st.textContent = `Exported v${vn} · ${(bytes.length / 1048576).toFixed(0)} MB · ${lossless ? 'lossless compressed' : 'uncompressed'} · ${keepRgb ? 'sRGB images + CMYK vectors' : 'CMYK (FOGRA39)'} · 15.24 × 30.24 in incl. 3 mm bleed. Open it and proofread before uploading.`;
    toast(`PDF v${vn} exported. A copy of this board is in Versions.`);
  } catch (err) {
    console.error(err); st.textContent = 'Export failed: ' + err.message; st.classList.add('bad');
  } finally {
    hideBusy();
    btns.forEach(b => b.disabled = false); if (pdfBtn) pdfBtn.textContent = 'Export print PDF';
  }
}
/* ============================== PNG export ============================== */
async function exportPNG() {
  if (typeof closeInlineEdit === 'function') closeInlineEdit();
  const previewNum = peekNextNumberSync('png');
  const saveHandle = await pickSaveHandle(`${fileBase()}_v${previewNum}.png`, 'PNG Image', 'image/png', '.png');
  if (saveHandle === 'ABORTED') return;
  const btns = [$('btnSave'), $('btnExport'), $('btnExportTop'), $('btnExportPng'), $('btnExportPngTop')].filter(Boolean);
  btns.forEach(b => b.disabled = true);
  const pngBtn = $('btnExportPng'), st = $('pngStatus');
  if (st) st.classList.remove('bad');
  const say = async (t, pct) => { if (st) st.textContent = t; if (pngBtn) pngBtn.textContent = t; updateBusy(t, pct); await tick(); };
  try {
    const ppi = S.pngPpi === 300 ? 300 : 150;
    const k = ppi / 72, cw = Math.round(W * k), ch = Math.round(H * k);
    showBusy('Exporting PNG', `Rendering PNG (${cw} × ${ch} px)…`, 5);
    await say(`Rendering PNG (${cw} × ${ch} px)…`, 5);
    try {
      await Promise.all([
        document.fonts.load('400 20px "EIL Sans"'),
        document.fonts.load('700 20px "EIL Sans"'),
      ]);
      await document.fonts.ready;
    } catch (e) {}

    const keepRgb = S.colorMode === 'rgb';
    let T = null;
    if (!keepRgb) {
      try { T = await cmykEngine(); } catch (e) { console.warn('CMYK soft-proof unavailable for PNG, using sRGB', e); }
    }

    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const ctx = srgbCtx(cv);
    if (!ctx) throw new Error('Could not allocate canvas for PNG export (try 150 PPI).');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(k, k);

    const fillR = (r, col) => { ctx.fillStyle = col; ctx.fillRect(r.x, r.y, r.w, r.h); };
    const drawImageEl = (c, el, pl) => {
      if (!pl.rot) { c.drawImage(el, pl.x, pl.y, pl.w, pl.h); return; }
      const swap = pl.rot === 90 || pl.rot === 270;
      const uw = swap ? pl.h : pl.w, uh = swap ? pl.w : pl.h;
      c.save();
      c.translate(pl.x + pl.w / 2, pl.y + pl.h / 2);
      c.rotate(pl.rot * Math.PI / 180);
      c.drawImage(el, -uw / 2, -uh / 2, uw, uh);
      c.restore();
    };
    const imgCount = S.blocks.filter(b => b.type === 'image' && IMGS.get(b.img)).length + (S.profile.photo && IMGS.get(S.profile.photo.img) ? 1 : 0);
    let imgNo = 0;
    const drawRasterImg = async (im, r, zoom, fx, fy, rot = 0) => {
      imgNo++;
      const pl = place(im, r, zoom, fx, fy, rot);
      const rx0 = Math.max(0, Math.floor(r.x * k)), ry0 = Math.max(0, Math.floor(r.y * k));
      const rx1 = Math.min(cw, Math.ceil((r.x + r.w) * k)), ry1 = Math.min(ch, Math.ceil((r.y + r.h) * k));
      const rw = rx1 - rx0, rh = ry1 - ry0;
      if (rw <= 0 || rh <= 0) return;

      const imgPct = Math.round(10 + (imgNo / Math.max(1, imgCount)) * 75);
      if (T && !(im.cmyk && im.cmyk.kind === 'tiff')) {
        await say(`Image ${imgNo} of ${imgCount}: soft-proofing CMYK…`, imgPct);
        const tmp = document.createElement('canvas'); tmp.width = rw; tmp.height = rh;
        const tc = srgbCtx(tmp, {willReadFrequently: true});
        tc.imageSmoothingEnabled = true; tc.imageSmoothingQuality = 'high';
        tc.translate(-rx0, -ry0);
        tc.scale(k, k);
        drawImageEl(tc, im.el, pl);
        const imgData = tc.getImageData(0, 0, rw, rh);
        T.proofRgbaInPlace(imgData.data, rw * rh);
        tc.putImageData(imgData, 0, 0);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(tmp, rx0, ry0);
        ctx.restore();
        tmp.width = tmp.height = 1;
      } else {
        await say(`Image ${imgNo} of ${imgCount}: drawing…`, imgPct);
        ctx.save();
        ctx.beginPath();
        ctx.rect(r.x, r.y, r.w, r.h);
        ctx.clip();
        drawImageEl(ctx, im.el, pl);
        ctx.restore();
      }
    };

    const p = S.profile;
    // Background
    fillR({x: 0, y: 0, w: W, h: H}, swRGB(S.bg));

    // Shape blocks
    for (const b of S.blocks) {
      const r = bleedRect(blockRect(b));
      if (b.type === 'color') { fillR(r, swRGB(b.color)); continue; }
      const im = IMGS.get(b.img);
      if (im) await drawRasterImg(im, r, b.zoom, b.fx, b.fy, b.rot);
      else fillR(r, '#f7f6f3');
    }

    // Profile photo
    const pr = bleedRect(PHOTO()), ph = p.photo && IMGS.get(p.photo.img);
    if (ph) await drawRasterImg(ph, pr, p.photo.zoom, p.photo.fx, p.photo.fy, p.photo.rot);
    else fillR(pr, '#e9e6e0');

    // Text panel & bars
    fillR(bleedRect(PANEL_R), swRGB(p.panel));
    fillR(TY.bar, '#ffffff');
    fillR(TY.rule, BLK_RGB);
    fillR(TY.look, BLK_RGB);

    // Typography
    ctx.fontKerning = 'none';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const drawTxt = (s, x, y, size, bold, col) => {
      ctx.font = `${bold ? 700 : 400} ${size}px "EIL Sans", sans-serif`;
      ctx.fillStyle = col;
      ctx.fillText(s, x, y);
    };
    const nm = nameText();
    if (nm) drawTxt(nm, TY.nameX, TY.nameY, TY.nameSize, true, INK_RGB);
    drawTxt('LOOKING FOR', TY.lookX, TY.lookY, TY.lookSize, true, '#ffffff');
    drawTxt(lookText(), TY.valX, TY.lookY, TY.lookSize, true, '#ffffff');
    layoutBody(p.bio, p.web).lines.forEach(l => {
      if (l.rule) { ruleRects(l).forEach(rr => fillR(rr, INK_RGB)); return; }
      let x = TY.bodyX;
      l.runs.forEach(r => {
        if (r.t.trim()) drawTxt(r.t, x, l.y, TY.bodySize, r.b, INK_RGB);
        x += tw(r.b ? fkBold : fkBook, r.t, TY.bodySize);
      });
    });

    // QR code
    fillR({x: TY.qr.x, y: TY.qr.y, w: TY.qr.s, h: TY.qr.s}, '#ffffff');
    const q = getQR();
    if (q) {
      const {n, runs} = qrRuns(q), m = (TY.qr.s - 2 * TY.qr.pad) / n;
      const ox = TY.qr.x + TY.qr.pad, oy = TY.qr.y + TY.qr.pad;
      ctx.fillStyle = '#000000';
      runs.forEach(([c, r, len]) => ctx.fillRect(ox + c * m, oy + r * m, len * m, m));
    }
    drawTxt('Scan for an interview', TY.scanX, TY.scanY, TY.scanSize, false, INK_RGB);

    // Programme sticker
    const stk = STICKERS[p.sticker];
    if (stk) {
      const {cx, cy, d} = STICKER;
      ctx.fillStyle = stRGB(stk);
      ctx.fill(new Path2D(stickerPath(cx, cy, d, false)));
      ctx.textAlign = 'center';
      stk.lines.forEach(([t, by, ox]) => drawTxt(t, cx + ox * d, cy + by * d, STICKER_FONT, true, '#000000'));
      ctx.textAlign = 'left';
    }

    await say('Encoding PNG…', null);
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    cv.width = cv.height = 1;
    if (!blob) throw new Error('Could not encode PNG. Try 150 PPI if your browser ran out of memory.');

    const vn = await nextNumber('png');
    await saveBlobToHandleOrDownload(saveHandle, blob, `${fileBase()}_v${vn}.png`);
    addVersion('exportPng', `Exported PNG v${vn}`);
    const mb = blob.size < 1048576 ? `${Math.max(1, Math.round(blob.size / 1024))} KB` : `${(blob.size / 1048576).toFixed(1)} MB`;
    if (st) st.textContent = `Exported PNG v${vn} · ${mb} · ${cw} × ${ch} px (${ppi} PPI) · ${keepRgb ? 'sRGB' : 'CMYK soft-proofed'} · 15 × 30 in trimmed.`;
    toast(`PNG v${vn} exported (${cw} × ${ch} px).`);
  } catch (err) {
    console.error(err);
    if (st) { st.textContent = 'PNG export failed: ' + err.message; st.classList.add('bad'); }
    toast('PNG export failed: ' + err.message, 4000);
  } finally {
    hideBusy();
    btns.forEach(b => b.disabled = false);
    if (pngBtn) pngBtn.textContent = 'Export PNG';
  }
}
$('btnExport').onclick = exportPDF;
$('btnExportTop').onclick = exportPDF;
if ($('btnExportPng')) $('btnExportPng').onclick = exportPNG;
if ($('btnExportPngTop')) $('btnExportPngTop').onclick = exportPNG;
