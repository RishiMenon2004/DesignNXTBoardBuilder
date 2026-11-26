'use strict';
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
  if (obStep === 0) { back.textContent = 'Skip to editor'; next.innerHTML = `Start setup ${icon('arrowR')}`; }
  else if (obStep === 1) {
    back.innerHTML = `${icon('arrowL')} Back`; next.innerHTML = `Colours &amp; layout ${icon('arrowR')}`;
    if ($('obName')) { $('obName').value = S.profile.name; setTimeout(() => $('obName').focus(), 20); }
    buildStickerPicker($('obSticker')); syncChoices();
  } else {
    back.innerHTML = `${icon('arrowL')} Back`; next.innerHTML = `Start building ${icon('arrowR')}`;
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
