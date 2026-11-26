'use strict';
/* ============================== inspector ============================== */
let imgPickerOpenFor = null;
function renderInspector() {
  const el = $('inspector');
  if (!sel) {
    el.innerHTML = `<h2>Inspector</h2><p class="hint" style="margin:0 0 12px">Select anything on the board to edit it, or drag empty cells to draw a block.</p>
      <div class="sec-label">Quick edit</div>
      <div class="insp-quick">
        <button type="button" data-qsel="panel"><span>Profile &amp; QR</span>${icon('chevR')}</button>
        <button type="button" data-qsel="photo"><span>Profile Photo</span>${icon('chevR')}</button>
        <button type="button" data-qsel="sticker"><span>Programme Sticker</span>${icon('chevR')}</button>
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
        <input id="ipName" type="text" placeholder="e.g. Aanya Mehta"></div>
      <div class="field"><label>Looking for</label>
        <div class="seg2" id="ipLooking" role="radiogroup" aria-label="Looking for"><button type="button" role="radio" data-look="PLACEMENT">Placement</button><button type="button" role="radio" data-look="INTERNSHIP">4 – 6 mo internship</button></div></div>
      <div class="field"><div class="label-row"><label for="ipBio">About you</label><button type="button" class="fmt-btn small-fmt" id="ipBold" title="Bold (Ctrl+B)" aria-label="Bold"><b>B</b></button></div>
        <div id="ipBio" class="ce-input" contenteditable="true" role="textbox" aria-multiline="true" aria-label="About you" data-placeholder="Short descriptive text about your expertise, interests, projects, internship experience…"></div>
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
        <div class="qr-msg-prev"><span class="qr-msg-lbl">Pre-filled WhatsApp message</span><p>${esc(RECRUITER_MSG)}</p></div>
      </div>`;
    makeBioField($('ipBio'));
    $('ipName').value = p.name; $('ipBio').value = p.bio; $('ipWeb').value = p.web;
    $('ipCC').value = p.cc; $('ipPhone').value = p.phone;
    $('ipName').addEventListener('input', () => applyFieldInput('fName', $('ipName')));
    $('ipBio').addEventListener('input', () => applyFieldInput('fBio', $('ipBio')));
    $('ipBold').addEventListener('mousedown', e => e.preventDefault());   // keep the textarea selection
    $('ipBold').addEventListener('click', () => toggleBoldIn($('ipBio')));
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
      <div class="insp-status-row">${ppiBadge(ppiOf(ph, bleedRect(PHOTO()), S.profile.photo.zoom, S.profile.photo.rot))}<div class="insp-status-btns"><button class="small ghost" id="iRot" title="Rotate 90°">${icon('rotateCW')}${normRot(S.profile.photo.rot) ? ` ${normRot(S.profile.photo.rot)}°` : ' Rotate'}</button><button class="small ghost" id="iReset">Reset crop</button></div></div>` : `<p class="hint">No photo yet.</p>`) +
      (ph
        ? `<div class="insp-actions"><label class="btn small" for="photoInput">Replace photo</label><button class="small danger" id="iRemovePhoto">Remove photo</button></div>`
        : `<div style="margin-top:10px"><label class="btn small wide" for="photoInput">Upload photo</label></div>`) + `
      <details class="guide" style="margin-top:12px"><summary>Face-shot guidelines</summary>
        <ul>
          <li>Professional, eye contact with the camera, up to mid-chest.</li>
          <li>Appropriately dressed; you are the only person in the frame.</li>
          <li>No side angles, glare, face tattoos, or very tight crops.</li>
          <li>Background should let your face stand out.</li>
        </ul>
      </details>`;
    bindZoom(S.profile.photo);
    if ($('iRemovePhoto')) $('iRemovePhoto').onclick = () => removeProfilePhoto();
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
    <div class="insp-footer"><button class="small danger wide" id="iDel">Delete block</button></div>`;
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
      <div class="insp-status-row">${ppiBadge(ppiOf(im, bleedRect(r), b.zoom, b.rot))}<div class="insp-status-btns"><button class="small ghost" id="iRot" title="Rotate 90°">${icon('rotateCW')}${normRot(b.rot) ? ` ${normRot(b.rot)}°` : ' Rotate'}</button><button class="small ghost" id="iReset">Reset crop</button></div></div>
      <div class="insp-actions"><button class="small" id="iReplace">Replace file</button><button class="small ghost" id="iRemove">Remove image</button></div>`
      : `<button class="small wide" id="iUpload">Upload image for this block</button>`);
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
        t.onclick = () => { imgPickerOpenFor = b.id; b.type = 'image'; b.img = item.id; b.zoom = 1; b.fx = .5; b.fy = .5; b.rot = 0; commit(); };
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
  const rt = $('iRot'); if (rt) rt.onclick = () => { obj.rot = normRot((obj.rot || 0) + 90); commit(); };
}
function updatePpiBadge() {
  const badge = $('inspector').querySelector('.badge'); if (!badge || !sel) return;
  let ppi;
  if (sel.kind === 'photo') ppi = ppiOf(IMGS.get(S.profile.photo.img), bleedRect(PHOTO()), S.profile.photo.zoom, S.profile.photo.rot);
  else { const b = blockById(sel.id); ppi = ppiOf(IMGS.get(b.img), bleedRect(blockRect(b)), b.zoom, b.rot); }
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
  b.type = 'image'; b.img = id; b.zoom = 1; b.fx = .5; b.fy = .5; b.rot = 0;
  sel = {kind: 'block', id: b.id};
  commit();
}
function autofill(silent) {
  const libImgs = S.library.map(id => IMGS.get(id)).filter(Boolean);
  if (!libImgs.length) {
    if (!silent) toast('Upload at least one image first.');
    return 0;
  }
  const unused = libImgs.filter(i => !S.blocks.some(b => b.img === i.id));
  let u = 0, c = 0, n = 0;
  S.blocks.forEach(b => {
    if (b.type !== 'image' || IMGS.get(b.img)) return;
    if (u < unused.length) {
      b.img = unused[u++].id; b.zoom = 1; b.fx = .5; b.fy = .5; n++;
    } else if (!silent) {
      b.img = libImgs[c++ % libImgs.length].id; b.zoom = 1; b.fx = .5; b.fy = .5; n++;
    }
  });
  if (!silent) toast(n ? `Filled ${n} empty block${n > 1 ? 's' : ''}.` : 'No empty image blocks to fill.');
  return n;
}
