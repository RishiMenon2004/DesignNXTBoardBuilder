'use strict';
/* ============================== board interaction ============================== */
function toPt(e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const m = svg.getScreenCTM().inverse(); const r = pt.matrixTransform(m); return {x: r.x, y: r.y}; }
const blockAtPt = p => S.blocks.find(b => inR(p, blockRect(b)));
const gridCellAt = p => ({c: clamp(Math.floor(p.x / CW), 0, NC - 1), b: bandAt(clamp(p.y, 0, H - 1))});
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
  if (cur.bar && cur.bar.parentNode) cur.bar.remove();
  renderPanelText();
}
function getBioCE(el) {
  const kids = [...el.childNodes];
  if (!kids.length) return '';
  const hasBlocks = kids.some(n => n.nodeType === 1 && /^(P|DIV)$/.test(n.nodeName));
  if (!hasBlocks) return (el.innerText || '').replace(/\r\n/g, '\n').replace(/\n$/, '');
  const out = [];
  kids.forEach(n => {
    if (n.nodeType === 3) { if (n.nodeValue) out.push(n.nodeValue); }
    else if (n.nodeType === 1) out.push(serializeParaCE(n));
  });
  return out.join('\n');
}
// Walk DOM directly for <b>/<strong> or inline fontWeight >= 600 (avoids getComputedStyle reflows)
function serializeParaCE(p) {
  const segs = [];
  const walk = (n, bold) => {
    if (n.nodeType === 3) {
      if (n.nodeValue) segs.push({t: n.nodeValue.replace(/\u00a0/g, ' '), b: bold});
    } else if (n.nodeType === 1 && n.nodeName !== 'BR') {
      const fw = n.style && n.style.fontWeight;
      const b = n.nodeName === 'B' || n.nodeName === 'STRONG' || (fw ? (fw === 'bold' || parseInt(fw, 10) >= 600) : bold);
      for (let c = n.firstChild; c; c = c.nextSibling) walk(c, b);
    }
  };
  walk(p, false);
  return mergeRuns(segs).map(r => {
    if (!r.b || !r.t.trim()) return r.t;
    const m = r.t.match(/^(\s*)([\s\S]*?)(\s*)$/);   // keep spaces outside the markers
    return m[1] + '**' + m[2] + '**' + m[3];
  }).join('');
}
const textNodesIn = n => { const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) out.push(w.currentNode); return out; };
// print drops blank paragraphs, so the editor hides them too, except the one holding the caret; returns true if visibility changed
function markBlankParas(el) {
  const s = window.getSelection(), at = s && s.rangeCount ? s.getRangeAt(0).startContainer : null;
  let changed = false;
  for (let p = el.firstElementChild; p; p = p.nextElementSibling) {
    const isBlank = !p.textContent.trim();
    const isCur = !!at && (p === at || p.contains(at));
    const wasHidden = p.classList.contains('blank') && !p.classList.contains('cur');
    const nowHidden = isBlank && !isCur;
    p.classList.toggle('blank', isBlank);
    p.classList.toggle('cur', isCur);
    if (wasHidden !== nowHidden) changed = true;
  }
  return changed;
}
let selRaf = 0;
document.addEventListener('selectionchange', () => {
  if (!inlineEd || inlineEd.kind !== 'bio' || !inlineEd.el.isConnected) return;
  if (selRaf) return;
  selRaf = requestAnimationFrame(() => {
    selRaf = 0;
    if (!inlineEd || inlineEd.kind !== 'bio' || !inlineEd.el.isConnected) return;
    if (markBlankParas(inlineEd.el)) {
      positionInlineEdit();
      renderPanelText();
    } else {
      syncFmtBar();
    }
  });
});
function syncFmtBar() {
  const bar = inlineEd && inlineEd.bar, btn = bar && bar.querySelector('button'); if (!btn) return;
  const s = window.getSelection(), range = s && s.rangeCount ? s.getRangeAt(0) : null;
  const inside = range && !range.collapsed && inlineEd.el.contains(range.commonAncestorContainer);
  const rects = inside ? [...range.getClientRects()].filter(r => r.width > 0) : [];
  if (!rects.length) { bar.hidden = true; return; }
  let on = false; try { on = document.queryCommandState('bold'); } catch (e) {}
  btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on);
  // centre over the first line of the selection, just above it
  const first = rects[0], lr = $('inlineLayer').getBoundingClientRect();
  bar.hidden = false;
  const bw = bar.offsetWidth, bh = bar.offsetHeight;
  bar.style.left = (first.left + first.width / 2 - lr.left - bw / 2) + 'px';
  bar.style.top = (first.top - lr.top - bh - 6) + 'px';
}
function toggleBoldIn(el) {
  if (!el) return;
  el.focus();
  document.execCommand('styleWithCSS', false, false);
  document.execCommand('bold');
  el.dispatchEvent(new Event('input'));
}
function toggleBoldCE() {
  if (!inlineEd || inlineEd.kind !== 'bio') return;
  toggleBoldIn(inlineEd.el);
  syncFmtBar();
}
// sidebar "About you": a contenteditable that shows bold as bold, but still behaves like the old textarea
// (.value reads/writes the **marker** text, setSelectionRange works) so the rest of the app is unchanged
function makeBioField(el) {
  if (!el || el.__bio) return el;
  el.__bio = true;
  Object.defineProperty(el, 'value', {
    get() { return getBioCE(el); },
    set(v) { if (v !== getBioCE(el)) setBioCE(el, v); el.classList.toggle('is-empty', !stripMarks(v)); },
  });
  el.setSelectionRange = s => setCaretCE(el, stripMarks(getBioCE(el).slice(0, s)).length);
  el.addEventListener('input', () => {
    const txt = getBioCE(el);
    el.classList.toggle('is-empty', !stripMarks(txt));
    if (!el.querySelector('p')) { setBioCE(el, txt); setCaretCE(el, stripMarks(txt).length); }
  });
  el.addEventListener('paste', e => {
    e.preventDefault();
    document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
  });
  el.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'b') { e.preventDefault(); toggleBoldIn(el); }
    else if (k === 'i' || k === 'u') e.preventDefault();   // the print font has no italic/underline
  });
  return el;
}
function setBioCE(el, text) {
  el.innerHTML = '';
  const paras = String(text || '').replace(/\r\n/g, '\n').split('\n');
  let bold = false;
  paras.forEach(line => {
    const p = document.createElement('p'), r = bioRuns(line, bold); bold = r.bold;
    if (!r.runs.length) p.appendChild(document.createElement('br'));
    r.runs.forEach(x => {
      const tn = document.createTextNode(x.t);
      if (x.b) { const b = document.createElement('b'); b.appendChild(tn); p.appendChild(b); } else p.appendChild(tn);
    });
    el.appendChild(p);
  });
  el.classList.toggle('is-empty', !stripMarks(text));
  markBlankParas(el);
}
function setCaretCE(el, offset) {
  const selObj = window.getSelection(); if (!selObj) return;
  const range = document.createRange();
  const paras = [...el.querySelectorAll('p')];
  if (!paras.length) { range.selectNodeContents(el); range.collapse(false); selObj.removeAllRanges(); selObj.addRange(range); return; }
  let rem = Math.max(0, offset);
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i], nodes = textNodesIn(p);
    const len = nodes.reduce((a, n) => a + n.nodeValue.length, 0);
    if (rem <= len || i === paras.length - 1) {
      let left = Math.min(rem, len), placed = false;
      for (const n of nodes) { if (left <= n.nodeValue.length) { range.setStart(n, left); placed = true; break; } left -= n.nodeValue.length; }
      if (!placed) range.setStart(p, 0);
      range.collapse(true);
      selObj.removeAllRanges(); selObj.addRange(range);
      return;
    }
    rem -= len + 1; // +1 for the newline between paragraphs
  }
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
    el.style.setProperty('--para-gap', (TY.paraGap * scale) + 'px');
    syncFmtBar();   // keep the B button on the selection when zooming/panning

    el.style.maxHeight = maxH + 'px';
    el.style.height = 'auto';
    const sh = Math.min(maxH, Math.max(linePx, el.scrollHeight));
    const bioLayout = S.profile.bio.trim() ? layoutBody(S.profile.bio, '') : null;
    const domLastY = TY.bodyY + Math.max(0, (sh - linePx) / scale);
    inlineEd.lastBioY = bioLayout ? Math.max(bioLayout.lastY, domLastY) : TY.bodyY;
  }
}
function caretOffsetAt(kind, val, pt) {
  if (!pt || !val) return val ? val.length : 0;
  const closestChar = (str, font, size, dx) => {
    if (dx <= 0) return 0;
    let best = 0, bestD = dx;
    for (let i = 1; i <= str.length; i++) {
      const w = tw(font, str.slice(0, i), size), d = Math.abs(w - dx);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  };
  if (kind === 'name') return closestChar(val.toUpperCase(), fkBold, TY.nameSize, pt.x - TY.nameX);
  // map wrapped visual lines (matching layoutBody) back to exact character indices in val
  const lines = [];
  let y = TY.bodyY - TY.lead - TY.paraGap, offset = 0;
  val.split('\n').forEach(rawPara => {
    const trimmed = rawPara.trim();
    if (trimmed) {
      y += TY.paraGap;
      let cursor = rawPara.indexOf(trimmed);
      wrap(trimmed, fkBook, TY.bodySize, TY.bodyW).forEach(lineTxt => {
        y += TY.lead;
        const pos = rawPara.indexOf(lineTxt, cursor);
        const start = pos >= 0 ? pos : cursor;
        lines.push({y, start: offset + start, text: lineTxt});
        cursor = start + lineTxt.length;
      });
    }
    offset += rawPara.length + 1;
  });
  if (!lines.length) return val.length;
  const targetY = pt.y + TY.bodySize * 0.35;
  let bestLine = lines[0], bestDy = Math.abs(lines[0].y - targetY);
  for (let i = 1; i < lines.length; i++) {
    const dy = Math.abs(lines[i].y - targetY);
    if (dy < bestDy) { bestDy = dy; bestLine = lines[i]; }
  }
  return clamp(bestLine.start + closestChar(bestLine.text, fkBook, TY.bodySize, pt.x - TY.bodyX), 0, val.length);
}
function startInlineEdit(kind, pt) {
  closeInlineEdit();
  const layer = $('inlineLayer'); if (!layer) return;
  const isBio = kind === 'bio';
  const el = document.createElement(isBio ? 'div' : 'input');
  if (isBio) {
    el.contentEditable = 'true';
    el.dataset.placeholder = 'Type about yourself…';
    setBioCE(el, S.profile.bio);
  } else {
    el.type = 'text';
    el.value = S.profile.name;
    el.placeholder = 'YOUR NAME';
  }
  el.className = 'inline-ed ' + kind;
  layer.appendChild(el);
  inlineEd = {kind, el};
  positionInlineEdit();
  renderPanelText();
  const bioProxy = isBio ? {
    get value() { return getBioCE(el); },
    set value(v) { setBioCE(el, v); },
    setSelectionRange(s) { setCaretCE(el, stripMarks(getBioCE(el).slice(0, s)).length); },
  } : null;
  el.addEventListener('input', () => {
    if (isBio) {
      const txt = getBioCE(el);
      el.classList.toggle('is-empty', !stripMarks(txt));
      if (!el.querySelector('p')) { setBioCE(el, txt); setCaretCE(el, stripMarks(txt).length); }
      applyFieldInput('fBio', bioProxy);
      markBlankParas(el);
      positionInlineEdit(); renderPanelText();
    } else {
      applyFieldInput('fName', el);
    }
  });
  if (isBio) {
    el.addEventListener('paste', e => {
      e.preventDefault();
      const plain = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, plain);
    });
  }
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape' || (!isBio && e.key === 'Enter')) { e.preventDefault(); el.blur(); }
    if (isBio && (e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); toggleBoldCE(); }
      else if (k === 'i' || k === 'u') e.preventDefault();   // the print font has no italic/underline
    }
  });
  if (isBio) {
    // small floating format bar above the editor; pressing it must not steal focus or the selection
    const bar = document.createElement('div');
    bar.className = 'fmt-bar';
    bar.hidden = true;
    bar.innerHTML = '<button type="button" class="fmt-btn" title="Bold (Ctrl+B)" aria-label="Bold" aria-pressed="false"><b>B</b></button>';
    ['pointerdown', 'mousedown'].forEach(t => bar.addEventListener(t, e => { e.preventDefault(); e.stopPropagation(); }));
    bar.querySelector('button').addEventListener('click', () => toggleBoldCE());
    layer.appendChild(bar);
    inlineEd.bar = bar;
    positionInlineEdit();
  }
  el.addEventListener('blur', () => closeInlineEdit());
  const caret = caretOffsetAt(kind, isBio ? stripMarks(S.profile.bio) : S.profile.name, pt);
  setTimeout(() => {
    el.focus();
    try {
      if (isBio) setCaretCE(el, caret);
      else el.setSelectionRange(caret, caret);
    } catch (e) {}
  }, 0);
}

const SNAP_PT = 10;
let snapDisabled = false;
function applyPanWithSnap(t, st, p, noSnap, axisLock) {
  snapDisabled = !!noSnap;
  const r = t.br || t.r;
  const pl = place(t.im, r, t.obj.zoom, st.startFx, st.startFy, t.obj.rot);
  const canX = r.w - pl.w < -0.01, canY = r.h - pl.h < -0.01;
  let dx = p.x - st.startPt.x, dy = p.y - st.startPt.y;
  let lockX = false, lockY = false;
  if (axisLock && canX && canY) {
    if (Math.abs(dx) >= Math.abs(dy)) { dy = 0; lockY = true; }
    else { dx = 0; lockX = true; }
  }
  if (canX) {
    st.rawFx = lockX ? st.startFx : clamp(st.startFx + dx / (r.w - pl.w), 0, 1);
    t.obj.fx = (!lockX && !noSnap && Math.abs((st.rawFx - 0.5) * (pl.w - r.w)) < SNAP_PT) ? 0.5 : st.rawFx;
  }
  if (canY) {
    st.rawFy = lockY ? st.startFy : clamp(st.startFy + dy / (r.h - pl.h), 0, 1);
    t.obj.fy = (!lockY && !noSnap && Math.abs((st.rawFy - 0.5) * (pl.h - r.h)) < SNAP_PT) ? 0.5 : st.rawFy;
  }
}

/* ============================== precision zoom slider (drag vertically away for fine control) ============================== */
function attachPrecisionSlider(input, {onStart, onChange, onEnd}) {
  if (!input) return;
  let st = null;
  const min = parseFloat(input.min) || 1, max = parseFloat(input.max) || 4, span = max - min;
  input.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    input.focus();
    const r = input.getBoundingClientRect(), trackW = Math.max(1, r.width);
    let val = parseFloat(input.value) || min;
    const thumbX = r.left + ((val - min) / span) * trackW;
    const jumped = Math.abs(e.clientX - thumbX) > 12;
    if (jumped) {
      val = clamp(min + ((e.clientX - r.left) / trackW) * span, min, max);
      input.value = val;
    }
    st = {lastX: e.clientX, cy: r.top + r.height / 2, trackW, val, id: e.pointerId};
    input.setPointerCapture(e.pointerId);
    if (onStart) onStart();
    if (jumped && onChange) onChange(val);
  });
  input.addEventListener('pointermove', e => {
    if (!st) return;
    const dx = e.clientX - st.lastX; st.lastX = e.clientX;
    if (!dx) return;
    const dy = Math.abs(e.clientY - st.cy);
    const gear = dy <= 24 ? 1 : Math.max(0.06, 1 / (1 + Math.pow((dy - 24) / 36, 1.5)));
    st.val = clamp(st.val + (dx / st.trackW) * span * gear, min, max);
    input.value = st.val;
    if (onChange) onChange(st.val);
  });
  const finish = () => {
    if (!st) return;
    st = null;
    if (onEnd) onEnd();
  };
  input.addEventListener('pointerup', finish);
  input.addEventListener('pointercancel', finish);
  // keep keyboard arrow scrubbing working
  input.addEventListener('input', () => { if (!st && onChange) onChange(parseFloat(input.value)); });
  input.addEventListener('change', () => { if (!st && onEnd) onEnd(); });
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
  g.innerHTML = `<button type="button" class="gizmo-move" id="gMove" title="Move Image">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">
        <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>
      </svg>
    </button>
    <div class="gizmo-zoombar" id="gZoomBar">
      <input type="range" id="gZoom" min="1" max="4" step="0.01" value="1" aria-label="Zoom image">
      <button type="button" class="gizmo-zval" id="gReset" title="Reset zoom &amp; crop">100%</button>
      <button type="button" class="gizmo-rot" id="gRot" title="Rotate 90°" aria-label="Rotate image 90 degrees">${icon('rotateCW')}</button>
    </div>`;
  layer.appendChild(g);
  const mv = g.querySelector('#gMove'), zIn = g.querySelector('#gZoom'), rst = g.querySelector('#gReset'), rotBtn = g.querySelector('#gRot');
  let gDrag = null;
  mv.addEventListener('contextmenu', e => {
    if (view.preview || !sel || sel.kind !== 'block') return;
    const b = blockById(sel.id);
    if (b && b.type === 'image') { e.preventDefault(); openQuickImgPop(b.id, e.clientX, e.clientY); }
  });
  mv.addEventListener('pointerdown', e => {
    if (e.button !== 0 || view.preview) return;
    const t = gizmoTarget(); if (!t) return;
    e.preventDefault(); e.stopPropagation();
    // the handle appears under the cursor after the first click of a double-click, so it has to pass doubles on
    clearTimeout(popTimer);
    if (isDoublePress(e) && onBoardDoublePress(e)) return;
    mv.classList.add('grabbing');
    gDrag = {startX: e.clientX, startY: e.clientY, startPt: toPt(e), startFx: t.obj.fx, startFy: t.obj.fy, rawFx: t.obj.fx, rawFy: t.obj.fy, active: false, id: e.pointerId};
    mv.setPointerCapture(e.pointerId);
  });
  mv.addEventListener('pointermove', e => {
    if (!gDrag) return;
    const t = gizmoTarget(); if (!t) return;
    const pt = toPt(e);
    if (!gDrag.active) {
      if (Math.hypot(e.clientX - gDrag.startX, e.clientY - gDrag.startY) < 6) return;
      gDrag.active = true; gDrag.startPt = pt; gDrag.startFx = t.obj.fx; gDrag.startFy = t.obj.fy; gizmoBusy = true; gizmoPanning = true;
    }
    applyPanWithSnap(t, gDrag, pt, e.altKey, e.shiftKey);
    render();
  });
  const endG = () => {
    if (!gDrag) return;
    const wasActive = gDrag.active;
    gDrag = null; gizmoBusy = false; gizmoPanning = false; snapDisabled = false; mv.classList.remove('grabbing');
    if (wasActive) { render(); record(); persistSoon(); }
  };
  mv.addEventListener('pointerup', endG); mv.addEventListener('pointercancel', endG);

  attachPrecisionSlider(zIn, {
    onStart: () => { gizmoBusy = true; gizmoZooming = true; render(); },
    onChange: v => {
      const t = gizmoTarget(); if (!t) return;
      setImgZoom(t.obj, t.im, t.br, v);
      rst.textContent = Math.round(t.obj.zoom * 100) + '%';
      const iz = $('iZoom'); if (iz) iz.value = t.obj.zoom;
      render(); updatePpiBadge();
    },
    onEnd: () => { gizmoBusy = false; gizmoZooming = false; render(); renderInspector(); record(); persistSoon(); },
  });

  rst.addEventListener('click', e => {
    e.stopPropagation();
    const t = gizmoTarget(); if (!t) return;
    t.obj.zoom = 1; t.obj.fx = .5; t.obj.fy = .5;
    commit();
  });
  rotBtn.addEventListener('pointerdown', e => e.stopPropagation());
  rotBtn.addEventListener('click', e => {
    e.stopPropagation();
    const t = gizmoTarget(); if (!t) return;
    t.obj.rot = normRot((t.obj.rot || 0) + 90);
    commit();
  });
  gizmoEl = g;
  return g;
}
let photoTallEl = null;
function updatePhotoTallBtn() {
  if (!photoTallEl) {
    const layer = $('inlineLayer'); if (!layer) return;
    photoTallEl = document.createElement('button');
    photoTallEl.type = 'button';
    photoTallEl.className = 'photo-tall-btn';
    photoTallEl.hidden = true;
    photoTallEl.addEventListener('pointerdown', e => e.stopPropagation());
    photoTallEl.addEventListener('click', e => {
      e.stopPropagation();
      setPhotoTall(!S.profile.photoTall);
    });
    layer.appendChild(photoTallEl);
  }
  const panning = gizmoPanning || !!(drag && drag.mode === 'pan' && drag.moved);
  if (!sel || sel.kind !== 'photo' || view.preview || panning || gizmoZooming || (drag && drag.mode !== 'pan') || inlineEd) {
    photoTallEl.hidden = true;
    return;
  }
  const scale = svg.clientWidth / PW;
  if (!scale) { photoTallEl.hidden = true; return; }
  const pr = PHOTO(), tall = !!S.profile.photoTall;
  photoTallEl.style.left = ((pr.x + pr.w / 2 + BL) * scale) + 'px';
  photoTallEl.style.top = ((pr.y + BL) * scale + (tall ? 14 : 0)) + 'px';
  photoTallEl.innerHTML = tall ? `${icon('arrowDown')}Shrink` : `${icon('arrowUp')}Extend`;
  photoTallEl.dataset.tip = tall ? 'Shrink photo back to square (5 × 5 in)' : 'Extend photo into top row (5 × 7.5 in)';
  photoTallEl.hidden = false;
}
function hideImgGizmo() { gizmoBusy = false; gizmoHover = false; if (gizmoEl) gizmoEl.hidden = true; if (photoTallEl) photoTallEl.hidden = true; }
function updateImgGizmo() {
  updatePhotoTallBtn();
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

let hoverCell = null, hoverHintEl = null, hoverBox = null, hoverRingEl = null, panelHintEl = null, panelHintFor = null;
// what each part of the profile block does when clicked, outlined with a tip while hovering
function panelHintRegion(t) {
  const bioTop = TY.look.y + TY.look.h, qrTop = TY.qr.y - 10, x = PANEL_R.x, w = PANEL_R.w;
  // the black rule overlaps the bottom of the white bar, so frame what is actually visible
  const nameR = {x: TY.bar.x, y: TY.bar.y, w: TY.bar.w, h: TY.rule.y - TY.bar.y};
  const lookR = {x: TY.look.x, y: TY.rule.y, w: TY.look.w, h: TY.look.y + TY.look.h - TY.rule.y};
  if (t === 'name') return {r: nameR, tip: S.profile.name.trim() ? 'Click to edit your name' : 'Click to type your name'};
  if (t === 'looking') return {r: lookR, tip: 'Click to choose placement or internship'};
  if (t === 'bio') return {r: {x, y: bioTop, w, h: qrTop - bioTop}, tip: S.profile.bio.trim() ? 'Click to edit your text' : 'Click to write about yourself'};
  if (t === 'qr') return {r: {x, y: qrTop, w, h: PANEL_R.y + PANEL_R.h - qrTop}, tip: S.profile.phone ? 'Click to change your WhatsApp number' : 'Click to add your WhatsApp number for the QR'};
  return null;
}
function updatePanelHint(t) {
  panelHintFor = t || null;
  if (!panelHintEl) {
    const layer = $('inlineLayer'); if (!layer) return;
    panelHintEl = document.createElement('div');
    panelHintEl.className = 'grid-hover-hint panel-hint';
    panelHintEl.hidden = true;
    panelHintEl.innerHTML = '<span class="gh-tip"></span>';
    layer.appendChild(panelHintEl);
  }
  const reg = panelHintFor && panelHintRegion(panelHintFor);
  // hide while dragging/panning, in preview, or over the field that is already being edited
  if (!reg || view.preview || drag || gizmoBusy || panDrag || spaceDown || (inlineEd && inlineEd.kind === panelHintFor)) { panelHintEl.hidden = true; return; }
  const rect = svg.getBoundingClientRect(); if (!rect.width) { panelHintEl.hidden = true; return; }
  const sx = rect.width / PW, sy = rect.height / PH, r = reg.r;
  const left = (r.x + BL) * sx, top = (r.y + BL) * sy;
  Object.assign(panelHintEl.style, {left: left + 'px', top: top + 'px', width: (r.w * sx) + 'px', height: (r.h * sy) + 'px'});
  const tip = panelHintEl._tip || (panelHintEl._tip = panelHintEl.querySelector('.gh-tip'));
  tip.textContent = reg.tip;
  panelHintEl._originX = rect.left + left;
  panelHintEl._originY = rect.top + top;
  panelHintEl.hidden = false;
}
// the tip trails the cursor so it never covers the line you're about to click
function movePanelTip(e) {
  if (!panelHintEl || panelHintEl.hidden || !panelHintEl._tip) return;
  panelHintEl._tip.style.left = (e.clientX - panelHintEl._originX + 14) + 'px';
  panelHintEl._tip.style.top = (e.clientY - panelHintEl._originY + 20) + 'px';
}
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
  let r = null, label = '', isSticker = false;
  if (hoverBox.kind === 'sticker') {
    const pad = 4, d = STICKER.d + pad * 2;
    r = {x: STICKER.cx - d / 2, y: STICKER.cy - d / 2, w: d, h: d};
    label = 'Programme sticker';
    isSticker = true;
  } else if (hoverBox.kind === 'photo') { r = PHOTO(); label = 'Profile photo'; }
  else if (hoverBox.kind === 'panel') { r = PANEL_R; label = 'Profile block'; }
  else if (hoverBox.kind === 'block') {
    const b = blockById(hoverBox.id);
    if (b) { r = blockRect(b); label = `Block ${S.blocks.indexOf(b) + 1}`; }
  }
  if (!r) { hoverRingEl.hidden = true; return; }
  hoverRingEl.classList.toggle('is-sticker', isSticker);
  hoverRingEl.style.left = ((r.x + BL) * sx) + 'px';
  hoverRingEl.style.top = ((r.y + BL) * sy) + 'px';
  hoverRingEl.style.width = (r.w * sx) + 'px';
  hoverRingEl.style.height = (r.h * sy) + 'px';
  if (isSticker) {
    const half = r.w / 2;
    hoverRingEl.innerHTML = `<svg class="bhr-svg" viewBox="${-half} ${-half} ${r.w} ${r.h}" aria-hidden="true">` +
      `<path d="${stickerPath(0, 0, r.w)}" fill="none" stroke="var(--board-accent,var(--accent))" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><span>${label}</span>`;
  } else {
    hoverRingEl.innerHTML = `<span>${label}</span>`;
  }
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
  hoverHintEl.querySelector('.gh-tip').textContent = 'Click or drag to add box';
  hoverHintEl.hidden = false;
}
svg.addEventListener('pointerleave', () => { if (hoverCell) updateGridHover(null); if (hoverBox) updateBoxHover(null); if (panelHintFor) updatePanelHint(null); });
svg.addEventListener('pointerdown', e => {
  if (e.button !== 0 || view.preview) return;
  clearTimeout(popTimer);   // a pending single-click pop-up gives way to whatever this press does
  if (isDoublePress(e) && onBoardDoublePress(e)) { drag = null; return; }
  updateGridHover(null); updateBoxHover(null); updatePanelHint(null);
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
    openStickerPop(e.clientX, e.clientY);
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
    sel = {kind: 'panel', focus: null};
    openRightTab('design'); render(); renderInspector(); renderLibrary();
    if (target === 'name' || target === 'bio') startInlineEdit(target, p);
    else if (target === 'looking') openLookingPop(e.clientX, e.clientY);
    else if (target === 'qr') openPhonePop();
    return;
  }
  const b = blockAtPt(p);
  if (b) {
    const changed = !(sel && sel.kind === 'block' && sel.id === b.id);
    sel = {kind: 'block', id: b.id}; gizmoHover = true;
    // dragging a block moves it around the grid (crop the image with the gizmo's centre handle instead)
    // no pointer capture until the drag really starts: capturing on press stops Chrome firing click/dblclick,
    // which is how people open the image picker on a block
    drag = {mode: 'move', id: b.id, pid: e.pointerId, wasSelected: !changed, startX: e.clientX, startY: e.clientY, moved: false, from: gridCellAt(p), orig: {c0: b.c0, c1: b.c1, b0: b.b0, b1: b.b1}};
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
    if (panelHintFor && (inSticker(p) || !inR(p, PANEL_R))) updatePanelHint(null);
    if (inSticker(p)) { svg.style.cursor = 'pointer'; updateGridHover(null); if (!hoverBox || hoverBox.kind !== 'sticker') updateBoxHover({kind: 'sticker'}); }
    else if (inR(p, PHOTO())) { svg.style.cursor = 'pointer'; updateGridHover(null); if (!hoverBox || hoverBox.kind !== 'photo') updateBoxHover({kind: 'photo'}); }
    else if (inR(p, PANEL_R)) { const t = panelFocusAt(p); svg.style.cursor = (t === 'name' || t === 'bio') ? 'text' : 'pointer'; updateGridHover(null); if (!hoverBox || hoverBox.kind !== 'panel') updateBoxHover({kind: 'panel'}); if (t !== panelHintFor) updatePanelHint(t); movePanelTip(e); }
    else {
      const hb = blockAtPt(p);
      if (hb) {
        svg.style.cursor = 'move'; updateGridHover(null);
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
      drag.moved = true; drag.startPt = p; drag.startFx = t.obj.fx; drag.startFy = t.obj.fy; drag.rawFx = t.obj.fx; drag.rawFy = t.obj.fy;
    }
    applyPanWithSnap(t, drag, p, e.altKey, e.shiftKey);
    render();
  } else if (drag.mode === 'move') {
    const b = blockById(drag.id); if (!b) return;
    if (!(e.buttons & 1)) { endDrag(); return; }          // released outside the board before the drag began
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
      drag.moved = true; svg.style.cursor = 'grabbing'; updateBoxHover(null);
      try { svg.setPointerCapture(drag.pid); } catch (err) {}
    }
    const c = gridCellAt(p), o = drag.orig;
    const dc = clamp(c.c - drag.from.c, -o.c0, NC - 1 - o.c1), db = clamp(c.b - drag.from.b, -o.b0, NB - 1 - o.b1);
    const n = {c0: o.c0 + dc, c1: o.c1 + dc, b0: o.b0 + db, b1: o.b1 + db};
    if (n.c0 === b.c0 && n.b0 === b.b0) return;
    // band heights differ, so a block keeps its band count, not its height, when it changes rows
    if (fitsFree(n, b.id)) { Object.assign(b, n); render(); renderInspector(); }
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
  const d = drag; drag = null; snapDisabled = false;
  if (d.mode === 'draw') {
    const r = drawRectFrom(d);
    if (fitsFree(r)) {
      const b = newBlock(r.c0, r.c1, r.b0, r.b1);
      S.blocks.push(b); sortBlocks(); sel = {kind: 'block', id: b.id};
      if (coversPunch(b)) toast('Note: a punch hole will go through this block’s top corner. That’s allowed, just keep important content away from the dot.', 4000);
      if (S.blocks.length > MAX_BLOCKS) toast(`That's ${S.blocks.length} blocks. The template allows ${MAX_BLOCKS} at most.`);
      commit();
      if (d.upX != null) openQuickImgPop(b.id, d.upX, d.upY);
    } else { toast('Blocks can’t overlap the profile or other blocks.'); render(); }
  } else if (d.mode === 'move') {
    svg.style.cursor = '';
    const b = blockById(d.id);
    if (!d.moved && b && (d.wasSelected || (b.type === 'image' && !IMGS.get(b.img))) && d.upX != null) {
      // clicking an empty block, or a selected one, opens the image/colour pop-up (a quick double-click swaps it for the file picker)
      // wait out the double-click window so a double-click goes straight to the file picker without a flash
      render(); clearTimeout(popTimer);
      popTimer = setTimeout(() => { if (blockById(b.id) && sel && sel.id === b.id) openQuickImgPop(b.id, d.upX, d.upY); }, DOUBLE_MS);
      return;
    }
    if (!d.moved || !b || (b.c0 === d.orig.c0 && b.b0 === d.orig.b0)) { render(); return; }
    sortBlocks(); commit();
    if (coversPunch(b) && !coversPunch({...b, ...d.orig})) toast('Note: a punch hole will go through this block’s top corner. That’s allowed, just keep important content away from the dot.', 4000);
  } else {
    sortBlocks(); commit();
  }
}
let quickPopEl = null, quickPopFor = null;
function closeQuickImgPop() {
  quickPopFor = null;
  if (quickPopEl) quickPopEl.hidden = true;
}
function ensureQuickPop() {
  if (!quickPopEl) {
    quickPopEl = document.createElement('div');
    quickPopEl.className = 'quick-img-pop';
    quickPopEl.hidden = true;
    document.body.appendChild(quickPopEl);
  }
  return quickPopEl;
}
// open a pop-up beside a board-space rect (right of it if there's room, otherwise left), top-aligned with it
function showQuickPopBeside(r) {
  const sr = svg.getBoundingClientRect(), k = sr.width / PW;
  const L = sr.left + (r.x + BL) * k, T = sr.top + (r.y + BL) * k, Rt = L + r.w * k;
  quickPopEl.hidden = false;
  const pw = quickPopEl.offsetWidth || 272, ph = quickPopEl.offsetHeight || 220, gap = 10;
  const left = Rt + gap + pw <= window.innerWidth - 12 ? Rt + gap : Math.max(12, L - gap - pw);
  quickPopEl.style.left = left + 'px';
  quickPopEl.style.top = clamp(T, 56, window.innerHeight - ph - 12) + 'px';
}
function showQuickPopAt(cx, cy) {
  quickPopEl.hidden = false;
  const pw = quickPopEl.offsetWidth || 272, ph = quickPopEl.offsetHeight || 220;
  quickPopEl.style.left = clamp(cx + 12, 12, window.innerWidth - pw - 12) + 'px';
  quickPopEl.style.top = clamp(cy - 24, 56, window.innerHeight - ph - 12) + 'px';
}
// pick the programme sticker right where it sits on the board, instead of in the sidebar
function openStickerPop(cx, cy) {
  ensureQuickPop(); quickPopFor = 'sticker';
  quickPopEl.innerHTML = `<div class="quick-img-head"><b>Programme sticker</b><button type="button" id="qpClose" aria-label="Close">×</button></div>` +
    `<div class="quick-img-body"><div class="stickers" id="qpSticker" role="radiogroup" aria-label="Programme sticker"></div></div>`;
  const host = quickPopEl.querySelector('#qpSticker');
  buildStickerPicker(host);
  host.querySelectorAll('button').forEach(btn => { const pick = btn.onclick; btn.onclick = () => { pick(); closeQuickImgPop(); }; });
  syncChoices();
  quickPopEl.querySelector('#qpClose').onclick = closeQuickImgPop;
  const d = STICKER.d;
  showQuickPopBeside({x: STICKER.cx - d / 2, y: STICKER.cy - d / 2, w: d, h: d});
}
function openLookingPop(cx, cy) {
  ensureQuickPop(); quickPopFor = 'looking';
  quickPopEl.innerHTML = `<div class="quick-img-head"><b>Looking for</b><button type="button" id="qpClose" aria-label="Close">×</button></div>` +
    `<div class="quick-img-body"><div class="seg2" role="radiogroup" aria-label="Looking for"><button type="button" role="radio" data-look="PLACEMENT">Placement</button><button type="button" role="radio" data-look="INTERNSHIP">4 – 6 mo internship</button></div></div>`;
  quickPopEl.querySelectorAll('[data-look]').forEach(c => c.onclick = () => { S.profile.looking = c.dataset.look; syncChoices(); commit(); closeQuickImgPop(); });
  syncChoices();
  quickPopEl.querySelector('#qpClose').onclick = closeQuickImgPop;
  showQuickPopBeside({x: TY.look.x, y: TY.rule.y, w: PANEL_R.x + PANEL_R.w - TY.look.x, h: TY.look.y + TY.look.h - TY.rule.y});
}
// type the WhatsApp number right next to the QR instead of in the sidebar
function openPhonePop() {
  ensureQuickPop(); quickPopFor = 'phone';
  quickPopEl.innerHTML = `<div class="quick-img-head"><b>WhatsApp number</b><button type="button" id="qpClose" aria-label="Close">×</button></div>` +
    `<div class="quick-img-body"><div class="phone"><span>+</span><input id="qpCC" class="qp-cc" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" aria-label="Country code"><input id="qpPhone" type="tel" inputmode="numeric" pattern="[0-9]*" maxlength="16" placeholder="9876543210" aria-label="10-digit WhatsApp number"></div></div>`;
  const cc = quickPopEl.querySelector('#qpCC'), ph = quickPopEl.querySelector('#qpPhone');
  cc.value = S.profile.cc; ph.value = S.profile.phone;
  [cc, ph].forEach(inp => {
    inp.addEventListener('input', () => applyPhoneInput(cc, ph));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); closeQuickImgPop(); } });
  });
  quickPopEl.querySelector('#qpClose').onclick = closeQuickImgPop;
  showQuickPopBeside({x: TY.qr.x, y: TY.qr.y, w: TY.qr.s, h: TY.qr.s});
  setTimeout(() => { ph.focus(); ph.select(); }, 0);
}
function openQuickImgPop(blockId, cx, cy) {
  const b = blockById(blockId); if (!b) return;
  ensureQuickPop();
  quickPopFor = blockId;
  const idx = S.blocks.indexOf(b) + 1;
  const proj = S.library.map(id => IMGS.get(id)).filter(Boolean);
  const hasImg = b.type === 'image' && IMGS.get(b.img);
  quickPopEl.innerHTML = `<div class="quick-img-head"><b>Block ${idx}</b><button type="button" id="qpClose" aria-label="Close">×</button></div>` +
    `<div class="quick-img-body">${proj.length ? '<div class="quick-img-grid" id="qpGrid"></div>' : '<p class="hint" style="margin:0">No uploaded images yet.</p>'}` +
    `<div class="qp-color-sec"><span class="qp-sec-lbl">Or fill with colour</span><div class="swatches" id="qpSw"></div></div></div>` +
    `<div class="quick-img-actions"><button type="button" class="small primary" id="qpUpload">+ Upload new</button>${hasImg ? '<button type="button" class="small ghost" id="qpRemove">Remove</button>' : (b.type === 'color' ? '<button type="button" class="small ghost" id="qpRemove">Clear</button>' : '')}</div>`;
  const grid = quickPopEl.querySelector('#qpGrid');
  if (grid) {
    proj.forEach(item => {
      const used = S.blocks.filter(k => k.type === 'image' && k.img === item.id).map(k => S.blocks.indexOf(k) + 1);
      const t = document.createElement('button');
      t.type = 'button';
      t.className = 'thumb' + (used.length ? ' used' : '') + (b.type === 'image' && b.img === item.id ? ' cur' : '');
      t.appendChild(thumbCanvas(item, 110));
      const nm = document.createElement('span'); nm.className = 'thumb-name'; nm.textContent = item.name;
      t.appendChild(nm);
      if (used.length) t.dataset.used = used.join(',');
      t.onclick = () => {
        b.type = 'image'; b.img = item.id; b.zoom = 1; b.fx = .5; b.fy = .5; b.rot = 0;
        commit();
        openQuickImgPop(blockId, cx, cy);
      };
      grid.appendChild(t);
    });
  }
  makeSwatches(quickPopEl.querySelector('#qpSw'), () => b.type === 'color' ? b.color : -1, i => {
    b.type = 'color'; b.color = i;
    commit();
    openQuickImgPop(blockId, cx, cy);
  });
  quickPopEl.querySelector('#qpClose').onclick = closeQuickImgPop;
  quickPopEl.querySelector('#qpUpload').onclick = () => { closeQuickImgPop(); pickForBlock(blockId); };
  const rm = quickPopEl.querySelector('#qpRemove');
  if (rm) rm.onclick = () => { b.type = 'image'; b.img = null; commit(); closeQuickImgPop(); };
  showQuickPopAt(cx, cy);
}
document.addEventListener('pointerdown', e => {
  if (quickPopEl && !quickPopEl.hidden && !quickPopEl.contains(e.target)) closeQuickImgPop();
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && quickPopEl && !quickPopEl.hidden) { e.preventDefault(); closeQuickImgPop(); }
});
// The board re-renders on press/release, which removes the element under the cursor, so the browser's own
// click/dblclick events are unreliable here. Double presses are detected by hand in the pointerdown handler.
let lastPress = null, popTimer = 0;
const DOUBLE_MS = 250;   // a second press within this window counts as a double-click
function isDoublePress(e) {
  const now = performance.now(), prev = lastPress;
  lastPress = {t: now, x: e.clientX, y: e.clientY};
  if (!prev || now - prev.t > DOUBLE_MS || Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 8) return false;
  lastPress = null;   // a third press starts a new pair
  return true;
}
function onBoardDoublePress(e) {
  const p = toPt(e);
  if (inSticker(p)) return false;
  if (inR(p, PHOTO())) { $('photoInput').click(); return true; }
  const b = blockAtPt(p);
  if (b && b.type === 'image') {
    sel = {kind: 'block', id: b.id};
    closeQuickImgPop(); render(); renderInspector(); renderLibrary();
    // double-click always goes straight to the file picker (a single click opens the pop-up instead)
    pickForBlock(b.id);
    return true;
  }
  return false;
}
svg.addEventListener('pointerup', e => { if (drag) { drag.lastUp = toPt(e); drag.upX = e.clientX; drag.upY = e.clientY; } endDrag(); });
svg.addEventListener('pointercancel', endDrag);
svg.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (view.preview) return;
  const p = toPt(e);
  if (inSticker(p)) return;
  const b = blockAtPt(p);
  if (b) {
    clearTimeout(popTimer);
    closeInlineEdit();
    sel = {kind: 'block', id: b.id};
    openRightTab('design'); render(); renderInspector(); renderLibrary();
    openQuickImgPop(b.id, e.clientX, e.clientY);
  }
});
function removeProfilePhoto() {
  if (!S.profile.photo) return;
  S.profile.photo = null; commit();
  toast('Profile photo removed. Press Ctrl + Z to undo.');
}
function deleteSelected(fromKey) {
  if (sel && sel.kind === 'photo') return removeProfilePhoto();
  if (!sel || sel.kind !== 'block') return;
  const b = blockById(sel.id);
  if (fromKey && b && b.type === 'image' && IMGS.get(b.img)) {
    b.img = null; b.zoom = 1; b.fx = .5; b.fy = .5; b.rot = 0;
    commit();
    return;
  }
  closeQuickImgPop();
  S.blocks = S.blocks.filter(k => k.id !== sel.id); sel = null; commit();
}
document.addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel && (sel.kind === 'block' || (sel.kind === 'photo' && S.profile.photo))) { e.preventDefault(); deleteSelected(true); }
  if (e.key === 'Escape' && sel) { sel = null; render(); renderInspector(); renderLibrary(); }
});

/* ============================== board zoom & free pan (Figma-style) ============================== */
const stage = $('stage'), boardWrap = $('boardWrap');
const ZMIN = 0.5, ZMAX = 8, MIN_VIS = 80;
let zoom = 1, baseW = 0, baseH = 0, panX = 0, panY = 0, viewOffX = 0;
function fitBase() {
  const cs = getComputedStyle(stage), padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const aw = Math.max(50, stage.clientWidth - padX), ah = Math.max(80, stage.clientHeight - padY);
  baseH = Math.min(ah, aw * PH / PW); baseW = baseH * PW / PH;
  // the sidebars differ in width, so the stage's centre isn't the window's centre: shift the board to
  // line up with the middle of the browser window, but never so far that the fitted board slides under a sidebar
  const sr = stage.getBoundingClientRect(), room = Math.max(0, (aw - baseW) / 2);
  viewOffX = clamp(window.innerWidth / 2 - (sr.left + sr.width / 2), -room, room);
  document.documentElement.style.setProperty('--view-off', viewOffX + 'px');
}
function clampPan() {
  const bw = baseW * zoom, bh = baseH * zoom, sw = stage.clientWidth, sh = stage.clientHeight;
  const maxX = Math.max(0, (sw + bw) / 2 - MIN_VIS);
  const maxY = Math.max(0, (sh + bh) / 2 - MIN_VIS);
  panX = clamp(panX, -maxX - viewOffX, maxX - viewOffX);
  panY = clamp(panY, -maxY, maxY);
}
function applyPan() { clampPan(); boardWrap.style.transform = `translate3d(${panX + viewOffX}px, ${panY}px, 0)`; }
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
  positionInlineEdit(); updateImgGizmo(); updateGridHover(hoverCell); updateBoxHover(hoverBox); updatePanelHint(panelHintFor);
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
    if (e.shiftKey && Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
      panX -= e.deltaY * mult;
    } else {
      panX -= e.deltaX * mult; panY -= e.deltaY * mult;
    }
    applyPan();
  }
}, {passive: false});
let gScale = 1;                                         // Safari trackpad pinch
stage.addEventListener('gesturestart', e => { e.preventDefault(); gScale = 1; });
stage.addEventListener('gesturechange', e => { e.preventDefault(); zoomBy(e.scale / gScale, e.clientX, e.clientY); gScale = e.scale; });
stage.addEventListener('gestureend', e => e.preventDefault());
document.addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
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
// pointerenter never fires if the cursor was already over the board on load, so track it on every move too
document.addEventListener('pointermove', e => { if (!panDrag) overStage = stage.contains(e.target); }, {passive: true});
// only real text entry keeps Space; checkboxes, radios, ranges and buttons give it up to panning
const isTextEntry = el => !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' ||
  (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|reset|color|file)$/i.test(el.type)));
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || isTextEntry(document.activeElement)) return;
  if (!overStage && !spaceDown) return;               // Space keeps its normal meaning elsewhere
  e.preventDefault();
  const ae = document.activeElement;
  if (ae && ae !== document.body && !stage.contains(ae)) ae.blur();   // don't "press" a focused button or toggle a checkbox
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
