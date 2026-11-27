(() => {
'use strict';

/* ---------- helpers ---------- */
const EDIT = new URLSearchParams(location.search).has('edit');
const $ = (s) => document.querySelector(s);
const DRAFT_KEY = 'cy_draft_v1';

const store = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k,v){ try { localStorage.setItem(k,v); return true; } catch(e){ return false; } },
  del(k){ try { localStorage.removeItem(k); } catch(e){} }
};

// Only allow http(s) links (blocks javascript: etc.)
function safeLink(u){
  if (!u) return '';
  try {
    const x = new URL(String(u).trim(), location.href);
    return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : '';
  } catch(e){ return ''; }
}
function safeSrc(u){
  if (!u) return '';
  try {
    const x = new URL(String(u), location.href);
    if (x.protocol === 'https:' || x.protocol === 'http:' || x.protocol === location.protocol) return x.href;
  } catch(e){}
  return '';
}

let toastT;
function toast(msg){
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ---------- tiny IndexedDB for files added in edit mode ---------- */
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('cy_media', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('f');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function idbPut(k, v){
  const d = await idb();
  return new Promise((res, rej) => { const t = d.transaction('f','readwrite'); t.objectStore('f').put(v,k); t.oncomplete = res; t.onerror = () => rej(t.error); });
}
async function idbAll(){
  const d = await idb();
  return new Promise((res, rej) => {
    const out = {}; const c = d.transaction('f').objectStore('f').openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur){ out[cur.key] = cur.value; cur.continue(); } else res(out); };
    c.onerror = () => rej(c.error);
  });
}
async function idbClear(){
  const d = await idb();
  return new Promise((res, rej) => { const t = d.transaction('f','readwrite'); t.objectStore('f').clear(); t.oncomplete = res; t.onerror = () => rej(t.error); });
}

/* ---------- data ---------- */
const FALLBACK = {
  name: '✦ Claire Yukii ✦', title: 'Click to Inspire',
  tagline: 'Watch, smile, and let a little sparkle in.', galleryTitle: 'Videos & Photos',
  facebook: '', instagram: '', titleLink: 'https://t.me/ClaireYukiiOfficialChannel',
  items: [
    { type: 'video', src: 'media/video-1.mp4', poster: 'media/video-1-poster.jpg', caption: 'Mediacon day ✨' },
    { type: 'photo', src: 'media/photo-1.jpg', caption: 'Golden hour mood' }
  ]
};
let data = null;
const blobUrls = {}; // path -> object URL (edit mode previews)
const resolve = (p) => blobUrls[p] || safeSrc(p);

async function load(){
  let d = null;
  try {
    const r = await fetch('content.json', { cache: 'no-cache' });
    if (r.ok) d = await r.json();
  } catch(e){}
  d = d && Array.isArray(d.items) ? d : FALLBACK;
  if (EDIT){
    const raw = store.get(DRAFT_KEY);
    if (raw){ try { const dd = JSON.parse(raw); if (dd && Array.isArray(dd.items)) d = dd; } catch(e){} }
    try {
      const files = await idbAll();
      for (const k in files) blobUrls[k] = URL.createObjectURL(files[k]);
    } catch(e){}
  }
  data = d;
}
const saveDraft = () => { if (EDIT) store.set(DRAFT_KEY, JSON.stringify(data)); };

/* ---------- render ---------- */
function el(tag, cls){ const n = document.createElement(tag); if (cls) n.className = cls; return n; }

const PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';

function renderText(){
  $('#name').textContent = data.name || '';
  $('#title').textContent = data.title || '';
  $('#tagline').textContent = data.tagline || '';
  $('#gtitle').textContent = data.galleryTitle || '';
  const fb = safeLink(data.facebook), ig = safeLink(data.instagram);
  const a = $('#fb'), b = $('#ig');
  a.href = fb || '#'; b.href = ig || '#';
  a.hidden = !fb && !EDIT; b.hidden = !ig && !EDIT;
  a.toggleAttribute('aria-disabled', !fb); b.toggleAttribute('aria-disabled', !ig);
  const tl = safeLink(data.titleLink), t = $('#titleLink');
  if (tl) { t.href = tl; t.removeAttribute('aria-disabled'); } else { t.removeAttribute('href'); t.setAttribute('aria-disabled', 'true'); }
}

function renderGrid(){
  const grid = $('#grid'); grid.textContent = '';
  const frag = document.createDocumentFragment();
  data.items.forEach((it, i) => {
    const tile = el('div', 'tile');
    const btn = el('button', 'tile-btn'); btn.type = 'button';
    btn.setAttribute('aria-label', (it.type === 'video' ? 'Play video: ' : 'Open photo: ') + (it.caption || (i + 1)));
    const thumb = it.type === 'video' ? it.poster : it.src;
    const url = resolve(thumb);
    if (url){
      const img = new Image(); img.loading = 'lazy'; img.decoding = 'async';
      img.alt = it.caption || ''; img.src = url; btn.appendChild(img);
    } else { btn.appendChild(el('span', 'ph')); }
    btn.addEventListener('click', () => openLB(i));
    tile.appendChild(btn);
    if (it.type === 'video'){ const p = el('span', 'play'); p.innerHTML = PLAY; tile.appendChild(p); }
    if (it.caption){ const c = el('span', 'cap'); c.textContent = it.caption; tile.appendChild(c); }
    if (EDIT){
      const ctl = el('div', 'tctl');
      const g1 = el('div', 'grp'), g2 = el('div', 'grp');
      const mk = (txt, label, fn, cls) => { const b = el('button', 'chip' + (cls ? ' ' + cls : '')); b.type = 'button'; b.textContent = txt; b.setAttribute('aria-label', label); b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return b; };
      g1.append(mk('←', 'Move earlier', () => move(i, -1)), mk('→', 'Move later', () => move(i, 1)));
      g2.append(mk('✎', 'Edit caption', () => editCaption(i)), mk('✕', 'Delete', () => del(i), 'del'));
      ctl.append(g1, g2); tile.appendChild(ctl);
    }
    frag.appendChild(tile);
  });
  grid.appendChild(frag);
  $('#empty').hidden = data.items.length > 0;
}

function move(i, d){
  const j = i + d; if (j < 0 || j >= data.items.length) return;
  [data.items[i], data.items[j]] = [data.items[j], data.items[i]];
  saveDraft(); renderGrid();
}
function del(i){
  if (!confirm('Remove this from the gallery?')) return;
  data.items.splice(i, 1); saveDraft(); renderGrid();
}
function editCaption(i){
  const dlg = $('#capDlg'), inp = $('#capInput');
  inp.value = data.items[i].caption || '';
  dlg.returnValue = '';
  dlg.onclose = () => {
    if (dlg.returnValue === 'ok'){ data.items[i].caption = inp.value.trim(); saveDraft(); renderGrid(); }
  };
  dlg.showModal();
}

/* ---------- lightbox ---------- */
let cur = -1;
const lb = () => $('#lb');
function showLB(i){
  const n = data.items.length; if (!n) return;
  cur = (i + n) % n;
  const it = data.items[cur], stage = $('#lbStage');
  stage.textContent = '';
  const url = resolve(it.src);
  if (it.type === 'video'){
    const v = document.createElement('video');
    v.controls = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    const p = resolve(it.poster); if (p) v.poster = p;
    v.src = url; stage.appendChild(v);
    const pr = v.play(); if (pr && pr.catch) pr.catch(() => {});
  } else {
    const img = new Image(); img.alt = it.caption || ''; img.decoding = 'async'; img.src = url; stage.appendChild(img);
  }
  $('#lbCap').textContent = it.caption || '';
  const multi = n > 1;
  $('#lbPrev').hidden = !multi; $('#lbNext').hidden = !multi;
}
function openLB(i){ if (!lb().open) lb().showModal(); showLB(i); }
function closeLB(){
  const v = $('#lbStage video'); if (v){ v.pause(); v.removeAttribute('src'); v.load(); }
  $('#lbStage').textContent = ''; if (lb().open) lb().close();
}

function initLB(){
  $('#lbClose').addEventListener('click', closeLB);
  $('#lbPrev').addEventListener('click', () => { pauseCur(); showLB(cur - 1); });
  $('#lbNext').addEventListener('click', () => { pauseCur(); showLB(cur + 1); });
  lb().addEventListener('cancel', (e) => { e.preventDefault(); closeLB(); });
  lb().addEventListener('click', (e) => { if (e.target === lb() || e.target === $('#lbStage')) closeLB(); });
  document.addEventListener('keydown', (e) => {
    if (!lb().open) return;
    if (e.key === 'ArrowLeft'){ pauseCur(); showLB(cur - 1); }
    if (e.key === 'ArrowRight'){ pauseCur(); showLB(cur + 1); }
  });
  let x0 = null;
  lb().addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  lb().addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 70 && !(e.target.tagName === 'VIDEO')){ pauseCur(); showLB(cur + (dx < 0 ? 1 : -1)); }
  }, { passive: true });
}
function pauseCur(){ const v = $('#lbStage video'); if (v) v.pause(); }

/* ---------- edit mode ---------- */
const slug = (n) => n.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'file';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

async function shrinkImage(file){
  try {
    const bmp = await createImageBitmap(file);
    const max = 1600, s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.84));
    return blob || file;
  } catch(e){ return file; }
}
function videoPoster(file){
  return new Promise((resolveP) => {
    const v = document.createElement('video'), u = URL.createObjectURL(file);
    let done = false;
    const finish = (blob) => { if (done) return; done = true; URL.revokeObjectURL(u); resolveP(blob); };
    v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.src = u;
    v.addEventListener('loadeddata', () => { try { v.currentTime = Math.min(1, (v.duration || 1) / 3); } catch(e){ finish(null); } });
    v.addEventListener('seeked', () => {
      try {
        const s = Math.min(1, 540 / v.videoWidth);
        const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((b) => finish(b), 'image/jpeg', 0.8);
      } catch(e){ finish(null); }
    });
    v.addEventListener('error', () => finish(null));
    setTimeout(() => finish(null), 8000);
  });
}

async function addFiles(files){
  let added = 0;
  for (const f of files){
    try {
      const isVid = f.type.startsWith('video/'), isImg = f.type.startsWith('image/');
      if (!isVid && !isImg) continue;
      const id = uid();
      if (isImg){
        const blob = await shrinkImage(f);
        const path = 'media/photo-' + id + '.jpg';
        await idbPut(path, blob); blobUrls[path] = URL.createObjectURL(blob);
        data.items.unshift({ type: 'photo', src: path, caption: '' });
      } else {
        const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
        const path = 'media/video-' + id + '.' + ext;
        await idbPut(path, f); blobUrls[path] = URL.createObjectURL(f);
        const item = { type: 'video', src: path, caption: '' };
        const pb = await videoPoster(f);
        if (pb){ const pp = 'media/video-' + id + '-poster.jpg'; await idbPut(pp, pb); blobUrls[pp] = URL.createObjectURL(pb); item.poster = pp; }
        data.items.unshift(item);
      }
      added++;
    } catch(e){ toast('Could not add ' + (f.name || 'a file')); }
  }
  saveDraft(); renderGrid();
  if (added) toast(added + ' added ✨ Tap “Save & publish” when you’re done.');
}

function download(name, blob){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function publishExport(){
  const out = {
    name: data.name, title: data.title, tagline: data.tagline, galleryTitle: data.galleryTitle,
    facebook: safeLink(data.facebook), instagram: safeLink(data.instagram), titleLink: safeLink(data.titleLink),
    items: data.items.map((i) => { const o = { type: i.type, src: i.src, caption: i.caption || '' }; if (i.poster) o.poster = i.poster; return o; })
  };
  download('content.json', new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
  let files = {}; try { files = await idbAll(); } catch(e){}
  const used = new Set(); out.items.forEach((i) => { used.add(i.src); if (i.poster) used.add(i.poster); });
  let n = 0;
  for (const path of Object.keys(files)){
    if (!used.has(path)) continue;
    await new Promise((r) => setTimeout(r, 500));
    download(path.replace('media/', ''), files[path]); n++;
  }
  toast('Downloaded content.json' + (n ? ' + ' + n + ' new file(s)' : '') + '. Upload them to your site (see README).');
}

function initEdit(){
  document.body.classList.add('editing');
  $('#editbanner').hidden = false; $('#toolbar').hidden = false;
  ['#name', '#title', '#tagline', '#gtitle'].forEach((sel) => {
    const n = $(sel);
    n.contentEditable = 'plaintext-only';
    if (n.contentEditable !== 'plaintext-only') n.contentEditable = 'true';
    n.spellcheck = false;
    n.addEventListener('input', () => {
      const k = { '#name': 'name', '#title': 'title', '#tagline': 'tagline', '#gtitle': 'galleryTitle' }[sel];
      data[k] = n.textContent; saveDraft();
    });
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter'){ e.preventDefault(); n.blur(); } });
  });
  $('#cue').hidden = true;
  $('#titleLink').addEventListener('click', (e) => e.preventDefault());
  $('#fb').addEventListener('click', (e) => { e.preventDefault(); openLinks(); });
  $('#ig').addEventListener('click', (e) => { e.preventDefault(); openLinks(); });
  $('#addBtn').addEventListener('click', () => $('#fileIn').click());
  $('#fileIn').addEventListener('change', (e) => { addFiles(Array.from(e.target.files)); e.target.value = ''; });
  $('#linksBtn').addEventListener('click', openLinks);
  $('#saveBtn').addEventListener('click', publishExport);
  $('#resetBtn').addEventListener('click', async () => {
    if (!confirm('Discard all unsaved edits on this device and go back to the published version?')) return;
    store.del(DRAFT_KEY); try { await idbClear(); } catch(e){} location.reload();
  });
}
function openLinks(){
  const dlg = $('#linksDlg');
  $('#fbInput').value = data.facebook || ''; $('#igInput').value = data.instagram || ''; $('#tgInput').value = data.titleLink || '';
  dlg.returnValue = '';
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    const f = $('#fbInput').value.trim(), g = $('#igInput').value.trim(), tg = $('#tgInput').value.trim();
    if ((f && !safeLink(f)) || (g && !safeLink(g)) || (tg && !safeLink(tg))){ toast('Links must start with https://'); return; }
    data.facebook = f ? safeLink(f) : ''; data.instagram = g ? safeLink(g) : ''; data.titleLink = tg ? safeLink(tg) : '';
    saveDraft(); renderText();
  };
  dlg.showModal();
}

/* ---------- boot ---------- */
(async function(){
  $('#year').textContent = new Date().getFullYear();
  await load();
  renderText(); renderGrid(); initLB();
  if (EDIT) initEdit();
  else {
    $('#titleLink').addEventListener('click', (e) => { if (e.currentTarget.hasAttribute('aria-disabled')) e.preventDefault(); });
    ['#fb', '#ig'].forEach((s) => $(s).addEventListener('click', (e) => { if (e.currentTarget.hasAttribute('aria-disabled')) e.preventDefault(); }));
  }
})();
})();
