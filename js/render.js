'use strict';
/* ============================== SVG render ============================== */
const svg = $('board');
svg.setAttribute('viewBox', `${-BL} ${-BL} ${PW} ${PH}`);
const hatch = (id, col, op = .55) => `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="${col}" fill-opacity=".10"/><line x1="0" y1="0" x2="0" y2="14" stroke="${col}" stroke-width="5" stroke-opacity="${op}"/></pattern>`;
const R = (r, fill, extra = '') => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fill}" shape-rendering="crispEdges" ${extra}/>`;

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
    bioL.lines.forEach(l => {
      if (l.rule) ruleRects(l).forEach(rr => tOut.push(R(rr, INK_RGB)));
      else tOut.push(`<text x="${TY.bodyX}" y="${l.y}" font-size="${TY.bodySize}" fill="${INK_RGB}"${hasBio ? '' : ' fill-opacity=".55"'} xml:space="preserve">${runsMarkup(l)}</text>`);
    });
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
// a laid-out bio line as SVG text content, bold runs as 700-weight tspans
const runsMarkup = l => (l.runs || [{t: l.t, b: false}]).map(r => r.b ? `<tspan font-weight="700">${esc(r.t)}</tspan>` : esc(r.t)).join('');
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
      const pl = place(im, r, b.zoom, b.fx, b.fy, b.rot);
      out.push(imgMarkup(im, r, pl, b.id));
    } else if (pv) {
      out.push(R(r, '#f7f6f3'));
    } else {
      const ir = blockRect(b);
      out.push(R(r, '#f7f6f3'), R(ir, 'none', 'stroke="#c9c4ba" stroke-width="1.2" vector-effect="non-scaling-stroke"'));
      out.push(sizeLabel(ir, r, 'CLICK TO ADD IMAGE'));
    }
  });

  // profile photo
  const pr = bleedRect(PHOTO()), ph = p.photo && IMGS.get(p.photo.img);
  if (ph) {
    const pl = place(ph, pr, p.photo.zoom, p.photo.fx, p.photo.fy, p.photo.rot);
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
      S.blocks.forEach((b, i) => { const r = blockRect(b), q = badgePos(r); out.push(`<rect x="${q.x}" y="${q.y}" width="32" height="32" fill="#111111" fill-opacity=".86"/><text x="${q.x + 16}" y="${q.y + 22.5}" text-anchor="middle" font-family="'EIL Sans',system-ui,sans-serif" font-weight="700" font-size="18" fill="#fff">${i + 1}</text>`); });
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
            const pl = place(gt.im, gt.br, gt.obj.zoom, gt.obj.fx, gt.obj.fy, gt.obj.rot);
            out.push(`<g pointer-events="none">` +
              `${rotImgEl(imUrl(gt.im), pl, ' opacity="0.32"')}` +
              `<rect x="${pl.x}" y="${pl.y}" width="${pl.w}" height="${pl.h}" fill="none" stroke="var(--board-accent,var(--accent))" stroke-width="1.5" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>` +
              imgMarkup(gt.im, gt.br, pl, 'ghost-fg') +
              (isPanning && !snapDisabled && Math.abs(gt.obj.fx - 0.5) < 1e-4 && gt.br.w - pl.w < -1 ? `<line x1="${gt.r.x + gt.r.w / 2}" y1="${Math.min(gt.r.y, pl.y)}" x2="${gt.r.x + gt.r.w / 2}" y2="${Math.max(gt.r.y + gt.r.h, pl.y + pl.h)}" stroke="#FF00FF" stroke-width="2" vector-effect="non-scaling-stroke"/>` : '') +
              (isPanning && !snapDisabled && Math.abs(gt.obj.fy - 0.5) < 1e-4 && gt.br.h - pl.h < -1 ? `<line x1="${Math.min(gt.r.x, pl.x)}" y1="${gt.r.y + gt.r.h / 2}" x2="${Math.max(gt.r.x + gt.r.w, pl.x + pl.w)}" y2="${gt.r.y + gt.r.h / 2}" stroke="#FF00FF" stroke-width="2" vector-effect="non-scaling-stroke"/>` : '') +
              `</g>`);
          }
        }
        if (r) {
          out.push(`<rect class="sel" x="${r.x + 1.5}" y="${r.y + 1.5}" width="${r.w - 3}" height="${r.h - 3}" pointer-events="none"/>`);
          if (sel.kind === 'block') handlesOf(r).forEach(h => out.push(`<rect class="handle ${h.e === 't' || h.e === 'b' ? 'h' : 'v'}" x="${h.x - 9}" y="${h.y - 9}" width="18" height="18"/>`));
        }
      }
    }
    if (view.trim) {
      out.push('<g pointer-events="none">');
      out.push(`<rect class="ov-trim" x="0" y="0" width="${W}" height="${H}"/>`);
      PUNCH_HOLES.forEach(h => out.push(
        `<g class="ov-punch">` +
        `<circle cx="${h.x}" cy="${h.y}" r="9.5" fill="none" stroke="#ffffff" stroke-opacity=".85" stroke-width="2.5" vector-effect="non-scaling-stroke"/>` +
        `<circle cx="${h.x}" cy="${h.y}" r="8" fill="#ECEAE5" stroke="#111111" stroke-opacity=".75" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` +
        `</g>`
      ));
      out.push('</g>');
    }
  }
  svg.innerHTML = out.join('');
  if (IMG_MODE === 'canvas') paintCanvases();
  if ($('btnClear')) $('btnClear').disabled = !S.blocks.length;
  if ($('btnClearLayout')) $('btnClearLayout').disabled = !S.blocks.length;
  syncPageTheme();
  if (typeof updateImgGizmo === 'function') updateImgGizmo();
  if (typeof quickPopFor !== 'undefined' && quickPopFor && !/^(sticker|looking|phone)$/.test(quickPopFor) && !blockById(quickPopFor)) closeQuickImgPop();
  renderRules(ev);
}
function rotImgEl(href, pl, extra = '') {
  const deg = pl.rot || 0;
  if (!deg) return `<image href="${href}" x="${pl.x}" y="${pl.y}" width="${pl.w}" height="${pl.h}" preserveAspectRatio="none"${extra}/>`;
  const cx = pl.x + pl.w / 2, cy = pl.y + pl.h / 2;
  const swap = deg === 90 || deg === 270, uw = swap ? pl.h : pl.w, uh = swap ? pl.w : pl.h;
  return `<image href="${href}" x="${cx - uw / 2}" y="${cy - uh / 2}" width="${uw}" height="${uh}" transform="rotate(${deg} ${cx} ${cy})" preserveAspectRatio="none"${extra}/>`;
}
// On-board image: <image> with a data:/blob: URL, or: where a preview blocks image URLs: a canvas in a foreignObject
function imgMarkup(im, r, pl, key) {
  if (IMG_MODE !== 'canvas') {
    const clip = `<clipPath id="cp-${key}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" shape-rendering="crispEdges"/></clipPath>`;
    if (!pl.rot) return clip + `<image href="${imUrl(im)}" x="${pl.x}" y="${pl.y}" width="${pl.w}" height="${pl.h}" preserveAspectRatio="none" clip-path="url(#cp-${key})"/>`;
    return clip + `<g clip-path="url(#cp-${key})">${rotImgEl(imUrl(im), pl)}</g>`;
  }
  return `<foreignObject x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"><canvas xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;display:block" data-img="${im.id}" data-r="${[r.x, r.y, r.w, r.h].join(',')}" data-p="${[pl.x, pl.y, pl.w, pl.h].join(',')}" data-rot="${pl.rot || 0}"></canvas></foreignObject>`;
}
function paintCanvases() {
  svg.querySelectorAll('canvas[data-img]').forEach(cv => {
    const im = IMGS.get(cv.dataset.img); if (!im) return;
    const [x, y, w, h] = cv.dataset.r.split(',').map(Number), [px, py, pw, ph] = cv.dataset.p.split(',').map(Number);
    const deg = normRot(cv.dataset.rot);
    const k = 1.2; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const ctx = cv.getContext('2d');
    if (!deg) { ctx.drawImage(imPrev(im), (px - x) * k, (py - y) * k, pw * k, ph * k); return; }
    const cx = (px - x + pw / 2) * k, cy = (py - y + ph / 2) * k;
    const swap = deg === 90 || deg === 270, uw = (swap ? ph : pw) * k, uh = (swap ? pw : ph) * k;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(deg * Math.PI / 180);
    ctx.drawImage(imPrev(im), -uw / 2, -uh / 2, uw, uh); ctx.restore();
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
  const tfs = Math.min(20, fs, (ir.w - 28) / (title.length * 0.8));   // shrink long prompts to fit narrow blocks
  return `<text class="ph-text" x="${cx}" y="${cy - fs * 0.9}" text-anchor="middle" style="font-size:${tfs}px">${title}</text>` +
    `<text x="${cx}" y="${cy + fs * 0.55}" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="${fs}" fill="#55534f">${w} × ${h} px</text>` +
    `<text x="${cx}" y="${cy + fs * 1.75}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${fs * 0.68}" fill="#8a867f">min ${mw} × ${mh}</text>`;
}
function sizeTag(ir, r) {      // shown on a selected box that already has an image (top-right so bottom stays clear for zoom bar)
  const [w, h] = pxAt(r, 300), t = `${w} × ${h} px · 300 ppi`, fs = 16, tw_ = t.length * fs * 0.56 + 18;
  return `<rect x="${ir.x + ir.w - 12 - tw_}" y="${ir.y + 12}" width="${tw_}" height="${fs * 1.9}" fill="#111111" fill-opacity=".88"/><text x="${ir.x + ir.w - 12 - tw_ + 9}" y="${ir.y + 12 + fs * 1.28}" font-family="'EIL Sans',system-ui,sans-serif" font-weight="700" font-size="${fs}" fill="#fff">${t}</text>`;
}
// block number badge sits top-left, or in the top-right corner when the programme sticker would cover it
function badgePos(r) {
  const S_ = 32, R_ = STICKER.d / 2 + 6, {cx, cy} = STICKER;
  const hits = (x, y) => Math.hypot(clamp(cx, x, x + S_) - cx, clamp(cy, y, y + S_) - cy) < R_;
  const def = {x: r.x + 10, y: r.y + 10};
  return hits(def.x, def.y) ? {x: r.x + r.w - 10 - S_, y: r.y + 10} : def;
}
function stickerMarkup(key, hidePlaceholder) {
  const st = STICKERS[key], {cx, cy, d} = STICKER;
  if (!st) return hidePlaceholder ? '' : `<path d="${stickerPath(cx, cy, d)}" fill="#ffffff" fill-opacity=".55" stroke="#8a867f" stroke-width="2" stroke-dasharray="8 6"/><text class="ph-text" x="${cx}" y="${cy + 7}" text-anchor="middle">STICKER</text>`;
  return `<path d="${stickerPath(cx, cy, d)}" fill="${stRGB(st)}"/>` + st.lines.map(([t, by, ox]) => `<text x="${cx + ox * d}" y="${cy + by * d}" text-anchor="middle" font-size="${STICKER_FONT}" font-weight="700" fill="#000">${t}</text>`).join('');
}
const handlesOf = r => [{e: 't', x: r.x + r.w / 2, y: r.y}, {e: 'b', x: r.x + r.w / 2, y: r.y + r.h}, {e: 'l', x: r.x, y: r.y + r.h / 2}, {e: 'r', x: r.x + r.w, y: r.y + r.h / 2}];

/* ============================== rules panel ============================== */
function updatePdfSizeEstimate() {
  const rawEl = $('pdfEstRaw'), lossEl = $('pdfEstLossless');
  if (!rawEl || !lossEl) return;
  const keepRgb = S.colorMode === 'rgb';
  let rawBytes = 260000, lossBytes = 260000; // embedded EIL fonts + FOGRA39 ICC + vector page
  const addImg = (im, r, z, fx, fy, rot = 0) => {
    if (!im) return;
    if (im.cmyk && im.cmyk.kind === 'jpeg') {
      const sz = im.blob ? im.blob.size : 0;
      rawBytes += sz; lossBytes += sz;
      return;
    }
    const deg = normRot(rot), swap = deg === 90 || deg === 270;
    const iw = swap ? im.h : im.w, ih = swap ? im.w : im.h;
    const pl = place(im, r, z, fx, fy, deg);
    const ix0 = clamp(Math.floor((r.x - pl.x) / pl.s), 0, iw - 1), iy0 = clamp(Math.floor((r.y - pl.y) / pl.s), 0, ih - 1);
    const ix1 = clamp(Math.ceil((r.x + r.w - pl.x) / pl.s), ix0 + 1, iw), iy1 = clamp(Math.ceil((r.y + r.h - pl.y) / pl.s), iy0 + 1, ih);
    let ow = ix1 - ix0, oh = iy1 - iy0;
    const ppi = 72 / pl.s;
    if (ppi > PPI_MAX) { const k = PPI_MAX / ppi; ow = Math.max(1, Math.round(ow * k)); oh = Math.max(1, Math.round(oh * k)); }
    const nc = (keepRgb && !(im.cmyk && im.cmyk.kind === 'tiff')) ? 3 : 4;
    const bytes = ow * oh * nc;
    rawBytes += bytes;
    lossBytes += bytes * 0.45;
  };
  if (S.profile.photo) addImg(IMGS.get(S.profile.photo.img), bleedRect(PHOTO()), S.profile.photo.zoom, S.profile.photo.fx, S.profile.photo.fy, S.profile.photo.rot);
  S.blocks.forEach(b => { if (b.type === 'image') addImg(IMGS.get(b.img), bleedRect(blockRect(b)), b.zoom, b.fx, b.fy, b.rot); });
  const fmt = b => b < 1048576 ? `~${Math.max(1, Math.round(b / 1024))} KB` : `~${b >= 10485760 ? Math.round(b / 1048576) : (b / 1048576).toFixed(1)} MB`;
  rawEl.textContent = `Largest File Size · ${fmt(rawBytes)}`;
  lossEl.textContent = `Smaller File Size · ${fmt(lossBytes)}`;
}
let hasStarted = false;
function markStarted() { if (!hasStarted) { hasStarted = true; if (lastEval) renderRules(lastEval); } }
function renderRules(ev) {
  updatePdfSizeEstimate();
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
