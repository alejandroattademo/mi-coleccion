'use strict';
(function () {
const $ = id => document.getElementById(id);
const Cap = window.Capacitor;
const NATIVE = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const plug = n => { if (!NATIVE) return null; try { return (Cap.Plugins && Cap.Plugins[n]) || Cap.registerPlugin(n); } catch (e) { return null; } };
const FS = plug('Filesystem'), SH = plug('Share'), APP = plug('App'), BS = plug('BarcodeScanner'), HTTP = plug('CapacitorHttp');

const UA = 'MiColeccionDiscos/1.0 (app personal para Android)';
const FILE = 'coleccion.json', BAK = 'coleccion-anterior.json', LS = 'coleccion';
const KEYS = ['artista','titulo','formato','anio','sello','catalogo','codigo_barras','pais','genero','estado','notas'];
const EXTRA = ['id','agregado','tapa','foto','fuente'];
const COLS = [['artista','Artista',24],['titulo','Título',30],['formato','Formato',10],['anio','Año',7],['sello','Sello',20],['catalogo','Nº de catálogo',16],['codigo_barras','Código de barras',16],['pais','País',12],['genero','Género',14],['estado','Estado',12],['notas','Notas',30],['fuente','Fuente',30],['agregado','Agregado',12]];
const FMTS = ['CD','Vinilo','Cassette','Otro'];
const VIN = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" style="fill:currentColor"/><circle cx="20" cy="20" r="13" style="fill:none;stroke:#fff;stroke-opacity:.18"/><circle cx="20" cy="20" r="6.5" style="fill:#ff6b2c"/><circle cx="20" cy="20" r="1.4" style="fill:#fff"/></svg>';
const CDI = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" style="fill:currentColor"/><path d="M20 5a15 15 0 0 1 13 7.5" style="fill:none;stroke:#fff;stroke-opacity:.7;stroke-width:2.5;stroke-linecap:round"/><circle cx="20" cy="20" r="5" style="fill:#fff"/></svg>';
const CAS = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="3" y="9" width="34" height="22" rx="3" style="fill:currentColor"/><rect x="8" y="13" width="24" height="9" rx="2" style="fill:#ff6b2c"/><circle cx="14" cy="17.5" r="2.4" style="fill:#fff"/><circle cx="26" cy="17.5" r="2.4" style="fill:#fff"/></svg>';
const ICON = { Vinilo: VIN, CD: CDI, Cassette: CAS };
const PAISES = { XE: 'Europa', XW: 'Mundial', XU: '', UK: 'Reino Unido', US: 'EE. UU.' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let regionNames = null; try { regionNames = new Intl.DisplayNames(['es'], { type: 'region' }); } catch (e) {}
const paisName = c => { if (!c) return ''; if (c in PAISES) return PAISES[c]; if (/^[A-Z]{2}$/.test(c) && regionNames) { try { return regionNames.of(c) || c; } catch (e) {} } return c; };
const fmtFrom = s => /cassette/i.test(s) ? 'Cassette' : /vinyl|\blp\b|12"|10"|7"/i.test(s) ? 'Vinilo' : /\bcd|sacd|hdcd|cdr/i.test(s) ? 'CD' : 'Otro';

const S = { fmt: 'Vinilo', seguido: false, token: '', q: '', f: 'Todos' };
let items = [], loaded = false, dirty = false, draft = null, results = [], lastQ = null, busy = false, dataBase = '', shownMax = 150, dlgCancel = null;

function getLS(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function setLS(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

function toast(t) { if (!t) return; const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 4200); }
function setStatus(t) { $('status').hidden = !t; $('stxt').textContent = t || ''; $('bsearch').disabled = $('bscan').disabled = !!t; }
function ask(text, btns) {
  return new Promise(res => {
    $('dlgt').textContent = text;
    const box = $('dlgb'); box.innerHTML = '';
    const close = v => { $('dlg').hidden = true; dlgCancel = null; res(v); };
    btns.forEach((b, i) => { const e = document.createElement('button'); e.type = 'button'; e.className = i === 0 ? 'acc' : 'out'; e.textContent = b; e.onclick = () => close(i); box.append(e); });
    const c = document.createElement('button'); c.type = 'button'; c.className = 'out'; c.textContent = 'Cancelar'; c.onclick = () => close(-1); box.append(c);
    dlgCancel = () => close(-1);
    $('dlg').hidden = false;
  });
}
const scripts = {};
const loadScript = src => scripts[src] || (scripts[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete scripts[src]; rej(new Error('load')); }; document.head.append(s); }));

/* ---------------- datos en el teléfono ---------------- */
function clean(x) {
  const o = {};
  for (const k of [...KEYS, ...EXTRA]) o[k] = x && x[k] != null ? String(x[k]).trim() : '';
  if (!FMTS.includes(o.formato)) o.formato = o.formato ? 'Otro' : S.fmt;
  if (!o.id) o.id = newId();
  if (!o.agregado) o.agregado = today();
  return o;
}
async function loadData() {
  const parse = t => { try { const v = JSON.parse(t); const a = Array.isArray(v) ? v : v && v.items; return Array.isArray(a) ? a : null; } catch (e) { return null; } };
  let a = null;
  if (FS) {
    try { dataBase = (await FS.getUri({ path: '', directory: 'DATA' })).uri.replace(/\/$/, ''); } catch (e) {}
    for (const p of [FILE, BAK]) { try { const r = await FS.readFile({ path: p, directory: 'DATA', encoding: 'utf8' }); a = parse(r.data); if (a) break; } catch (e) {} }
  }
  if (!a) a = parse(getLS(LS, '[]'));
  items = (a || []).filter(x => x && typeof x === 'object').map(clean);
  if (FS && items.length) FS.writeFile({ path: BAK, data: JSON.stringify({ version: 1, items }), directory: 'DATA', encoding: 'utf8' }).catch(() => {});
}
let saveT = null;
function persist() { dirty = true; clearTimeout(saveT); saveT = setTimeout(writeNow, 250); }
async function writeNow() {
  if (!dirty) return; dirty = false; clearTimeout(saveT);
  const txt = JSON.stringify({ version: 1, items });
  setLS(LS, txt);
  if (FS) { try { await FS.writeFile({ path: FILE, data: txt, directory: 'DATA', encoding: 'utf8' }); } catch (e) { dirty = true; toast('No se pudo guardar en el teléfono. Probá de nuevo.'); } }
}

/* ---------------- tapas ---------------- */
function coverSrc(x) {
  if (x.foto && dataBase && Cap && Cap.convertFileSrc) return Cap.convertFileSrc(dataBase + '/' + x.foto);
  if (x.fotoPreview) return x.fotoPreview;
  return /^https:\/\//.test(x.tapa || '') ? x.tapa : '';
}
function cover(x, cls) {
  const src = coverSrc(x), f = x.formato || '';
  return src ? `<img class="${cls}" src="${esc(src)}" data-ph="${esc(f)}" alt="" loading="lazy">` : `<span class="${cls} ph" data-f="${esc(f)}">${ICON[f] || CAS}</span>`;
}
document.addEventListener('error', e => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && t.dataset.ph != null) { const s = document.createElement('span'); s.className = t.className + ' ph'; s.dataset.f = t.dataset.ph; s.innerHTML = ICON[t.dataset.ph] || CAS; t.replaceWith(s); }
}, true);
function loadImg(blob) { return new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { res(i); URL.revokeObjectURL(u); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); }; i.src = u; }); }
async function canvasOf(blob, max) { const i = await loadImg(blob); const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; }

/* ---------------- búsqueda en bases de discos ---------------- */
async function getJSON(url, headers) {
  if (HTTP) {
    const r = await HTTP.get({ url, headers: headers || {}, responseType: 'json', connectTimeout: 15000, readTimeout: 20000 });
    if (r.status >= 400) throw new Error('HTTP ' + r.status);
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  }
  const r = await fetch(url, { headers: headers || {} });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const luc = s => String(s).replace(/[\\"]/g, '\\$&');
function barcodeVariants(b) { const v = new Set([b]); if (b.length === 12) v.add('0' + b); if (b.length === 13 && b[0] === '0') v.add(b.slice(1)); return [...v]; }
async function mbSearch(q) {
  let query;
  if (q.barcode) query = barcodeVariants(q.barcode).map(b => 'barcode:' + b).join(' OR ');
  else query = [q.artist && `artist:"${luc(q.artist)}"`, q.title && `release:"${luc(q.title)}"`].filter(Boolean).join(' AND ');
  const j = await getJSON('https://musicbrainz.org/ws/2/release/?fmt=json&limit=25&query=' + encodeURIComponent(query), { 'User-Agent': UA, Accept: 'application/json' });
  return (j.releases || []).map(r => {
    const li = r['label-info'] || [], media = r.media || [];
    const ft = [...new Set(media.map(m => m.format).filter(Boolean))].join(', ');
    return {
      src: 'MusicBrainz', id: r.id, rg: (r['release-group'] || {}).id || '',
      artista: (r['artist-credit'] || []).map(a => (a.name || (a.artist || {}).name || '') + (a.joinphrase || '')).join('').trim(),
      titulo: r.title || '', anio: String(r.date || '').slice(0, 4), pais: paisName(r.country || ''),
      sello: (li.map(l => (l.label || {}).name).filter(Boolean)[0]) || '', catalogo: (li.map(l => l['catalog-number']).filter(c => c && c !== '[none]')[0]) || '',
      codigo_barras: r.barcode || q.barcode || '', formato: fmtFrom(ft), formatoTxt: ft, genero: '', notas: r.disambiguation || '',
      tapa: 'https://coverartarchive.org/release/' + r.id + '/front-250', fuente: 'https://musicbrainz.org/release/' + r.id
    };
  });
}
async function mbGenre(rg) {
  const j = await getJSON('https://musicbrainz.org/ws/2/release-group/' + encodeURIComponent(rg) + '?inc=genres&fmt=json', { 'User-Agent': UA, Accept: 'application/json' });
  const g = (j.genres || []).sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 2).map(x => x.name.charAt(0).toUpperCase() + x.name.slice(1));
  return g.join(', ');
}
async function dgSearch(q) {
  const p = new URLSearchParams({ type: 'release', per_page: '25', token: S.token });
  if (q.barcode) p.set('barcode', q.barcode); else { if (q.artist) p.set('artist', q.artist); if (q.title) p.set('release_title', q.title); }
  const j = await getJSON('https://api.discogs.com/database/search?' + p.toString(), { 'User-Agent': UA });
  return (j.results || []).map(r => {
    const parts = String(r.title || '').split(' - '), fmt = (r.format || []).join(', ');
    const img = r.cover_image && !/spacer\.gif/.test(r.cover_image) ? r.cover_image : (r.thumb || '');
    return {
      src: 'Discogs', id: String(r.id),
      artista: parts[0].replace(/\*$/, '').replace(/\s\(\d+\)$/, '').trim(), titulo: parts.slice(1).join(' - ').trim(),
      anio: String(r.year || ''), pais: r.country || '', sello: (r.label || [])[0] || '', catalogo: r.catno && !/^none$/i.test(r.catno) ? r.catno : '',
      codigo_barras: q.barcode || '', formato: fmtFrom(fmt), formatoTxt: fmt, genero: [...(r.genre || []), ...(r.style || [])].slice(0, 2).join(', '), notas: '',
      tapa: /^https:\/\//.test(img) ? img : '', fuente: r.uri ? 'https://www.discogs.com' + (r.uri.startsWith('/') ? '' : '/') + r.uri : ''
    };
  });
}
async function runSearch(q, fromScan) {
  if (busy) return;
  busy = true; lastQ = { ...q, fromScan: !!fromScan };
  closeReview();
  $('res').hidden = false; $('reslist').innerHTML = ''; $('resnone').hidden = true; $('resmsg').textContent = 'Buscando…';
  setStatus(q.barcode ? 'Buscando el código ' + q.barcode + '…' : 'Buscando…');
  let res = [], fail = 0;
  try {
    if (S.token) { try { res = await dgSearch(q); } catch (e) { fail++; } }
    if (!res.length) { try { res = await mbSearch(q); } catch (e) { fail++; } }
  } finally { busy = false; setStatus(''); }
  res = res.map((r, i) => ({ r, i })).sort((a, b) => ((b.r.formato === S.fmt) - (a.r.formato === S.fmt)) || a.i - b.i).map(o => o.r);
  results = res;
  $('resnone').hidden = false;
  if (!res.length) {
    $('resmsg').textContent = fail && fail >= (S.token ? 2 : 1) ? 'No pude conectarme a la base de discos. Revisá que tengas internet y probá de nuevo.'
      : q.barcode ? `No encontré el código ${q.barcode}. Probá buscar por artista y título, o cargalo a mano.` : 'No encontré resultados. Probá con menos palabras, o cargalo a mano.';
  } else if (res.length === 1 && q.barcode) { pick(0); return; }
  else $('resmsg').textContent = `Encontré ${res.length} ediciones. Tocá la tuya:`;
  $('reslist').innerHTML = res.map((r, i) => `<li><button type="button" class="it" data-r="${i}">${cover(r, 'th')}<span class="tx"><b>${esc(r.artista || '?')}</b><span>${esc(r.titulo || '?')}</span><small>${esc([r.anio, r.pais, r.sello, r.catalogo, r.formatoTxt].filter(Boolean).join(' · ') || '\u00a0')}</small></span><span class="tag">${esc(r.formato)}</span></button></li>`).join('');
  $('res').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function hideRes() { $('res').hidden = true; results = []; }
function pick(i) {
  const r = results[i]; if (!r) return;
  const d = {}; for (const k of KEYS) d[k] = r[k] || '';
  if (d.formato === 'Otro' && S.fmt) d.formato = S.fmt;
  if (!d.codigo_barras && lastQ && lastQ.barcode) d.codigo_barras = lastQ.barcode;
  d.tapa = r.tapa; d.fuente = r.fuente; d.scan = !!(lastQ && lastQ.fromScan);
  hideRes(); openReview(d);
  if (r.src === 'MusicBrainz' && r.rg) {
    const me = draft;
    mbGenre(r.rg).then(g => { if (g && draft === me && !$('f_genero').value) $('f_genero').value = g; }).catch(() => {});
  }
}
function searchFromInputs() {
  const code = $('qcode').value.replace(/\D/g, ''), artist = $('qart').value.trim(), title = $('qtit').value.trim();
  if (code.length >= 8) return runSearch({ barcode: code });
  if (artist || title) return runSearch({ artist, title });
  if (code) { toast('Ese código parece incompleto. Revisá los números.'); return; }
  toast('Escribí un código de barras, o artista y título');
}

/* ---------------- escáner ---------------- */
function installScanner() {
  return new Promise(async (res, rej) => {
    let h = null; const done = f => { clearTimeout(t); if (h) h.remove(); f(); };
    const t = setTimeout(() => done(() => rej(new Error('Tardó demasiado en descargar el escáner. Revisá internet.'))), 120000);
    try {
      h = await BS.addListener('googleBarcodeScannerModuleInstallProgress', ev => {
        if (ev.progress != null) setStatus(`Preparando el escáner (solo la primera vez)… ${Math.round(ev.progress)}%`);
        if (ev.state === 4) done(res);
        if (ev.state === 3 || ev.state === 5) done(() => rej(new Error('No se pudo instalar el escáner de Google.')));
      });
      await BS.installGoogleBarcodeScannerModule();
    } catch (e) { done(() => rej(e)); }
  });
}
async function scan() {
  if (busy) return;
  if (!BS) { toast('El escáner funciona en la app instalada. Escribí el código a mano.'); return; }
  try {
    const sup = await BS.isSupported().catch(() => ({ supported: true }));
    if (!sup.supported) { toast('Este teléfono no tiene cámara compatible. Usá «Leer código desde una foto».'); return; }
    const av = await BS.isGoogleBarcodeScannerModuleAvailable();
    if (!av.available) { setStatus('Preparando el escáner (solo la primera vez)…'); try { await installScanner(); } finally { setStatus(''); } }
    const r = await BS.scan({ formats: ['EAN_13', 'UPC_A', 'EAN_8', 'UPC_E'], autoZoom: true });
    const b = r && r.barcodes && r.barcodes[0];
    const v = b ? String(b.rawValue || b.displayValue || '').replace(/\D/g, '') : '';
    if (!v) return;
    $('qcode').value = v; $('qart').value = ''; $('qtit').value = '';
    runSearch({ barcode: v }, true);
  } catch (e) {
    const m = String((e && (e.message || e.code)) || e || '');
    if (/cancel/i.test(m)) return;
    toast('No se pudo abrir el escáner: ' + m + '. Probá «Leer código desde una foto».');
  }
}
async function readCodeFromPhoto(file) {
  setStatus('Buscando el código en la foto…');
  try {
    const c = await canvasOf(file, 1800);
    let v = '';
    if ('BarcodeDetector' in window) { try { const r = await new window.BarcodeDetector({ formats: ['ean_13', 'upc_a', 'ean_8', 'upc_e'] }).detect(c); if (r[0]) v = r[0].rawValue; } catch (e) {} }
    if (!v) {
      try {
        await loadScript('lib/zxing.min.js');
        const Z = window.ZXing, h = new Map();
        h.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_E]);
        h.set(Z.DecodeHintType.TRY_HARDER, true);
        const r = await new Z.BrowserMultiFormatReader(h).decodeFromImageUrl(c.toDataURL('image/jpeg', .92));
        v = (r && r.getText && r.getText()) || '';
      } catch (e) {}
    }
    setStatus('');
    v = String(v).replace(/\D/g, '');
    if (!v) { toast('No encontré un código en la foto. Probá más cerca y con buena luz.'); return; }
    $('qcode').value = v; runSearch({ barcode: v }, false);
  } catch (e) { setStatus(''); toast('No pude abrir esa foto.'); }
}

/* ---------------- ficha ---------------- */
function showRevCover() {
  $('revcov').innerHTML = cover(draft, 'cov');
  $('bnoph').hidden = !(draft.foto || draft.fotoNueva) || draft.quitarFoto;
}
function openReview(d) {
  draft = { ...d };
  $('rev').hidden = false;
  $('revtitle').textContent = d.id ? 'Editar disco' : 'Revisá y guardá';
  for (const k of KEYS) $('f_' + k).value = d[k] || '';
  if (!$('f_formato').value) $('f_formato').value = S.fmt;
  const s = $('src');
  if (/^https:\/\//.test(d.fuente || '')) { s.href = d.fuente; s.textContent = /discogs/.test(d.fuente) ? 'Ver esta edición en Discogs' : 'Ver esta edición en MusicBrainz'; s.hidden = false; } else s.hidden = true;
  $('del').hidden = !d.id;
  showRevCover();
  $('rev').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeReview() { $('rev').hidden = true; draft = null; }
async function ownPhoto(file) {
  try {
    const c = await canvasOf(file, 600), url = c.toDataURL('image/jpeg', .82);
    draft.fotoNueva = url.split(',')[1]; draft.fotoPreview = url; draft.quitarFoto = false;
    const keep = draft.foto; draft.foto = ''; showRevCover(); draft.foto = keep;
    $('bnoph').hidden = false;
  } catch (e) { toast('No pude abrir esa foto.'); }
}
function removeOwnPhoto() { draft.fotoNueva = null; draft.fotoPreview = ''; if (draft.foto) draft.quitarFoto = true; const keep = draft.foto; draft.foto = ''; showRevCover(); draft.foto = keep; $('bnoph').hidden = true; }
async function save() {
  if (!draft) return;
  const d = { ...draft }; for (const k of KEYS) d[k] = $('f_' + k).value.trim();
  if (!d.artista && !d.titulo) { toast('Poné al menos el artista o el título'); $('f_artista').focus(); return; }
  const dup = items.find(x => x.id !== d.id && x.formato === d.formato && ((d.codigo_barras && norm(x.codigo_barras) === norm(d.codigo_barras)) || (norm(x.artista) === norm(d.artista) && norm(x.titulo) === norm(d.titulo))));
  if (dup && (await ask(`Ya tenés «${dup.artista || '?'} – ${dup.titulo || '?'}» en ${dup.formato}. ¿Lo guardo igual como otra copia?`, ['Guardar igual'])) !== 0) return;
  $('save').disabled = true;
  try {
    const isNew = !d.id; if (!d.id) d.id = newId();
    if (d.fotoNueva && FS) {
      try {
        const path = 'tapas/' + d.id + '-' + Date.now().toString(36) + '.jpg';
        await FS.writeFile({ path, data: d.fotoNueva, directory: 'DATA', recursive: true });
        if (d.foto) FS.deleteFile({ path: d.foto, directory: 'DATA' }).catch(() => {});
        d.foto = path;
      } catch (e) { toast('No se pudo guardar la foto de la tapa'); }
    } else if (d.quitarFoto && d.foto) { if (FS) FS.deleteFile({ path: d.foto, directory: 'DATA' }).catch(() => {}); d.foto = ''; }
    const rec = clean(d);
    const i = items.findIndex(x => x.id === rec.id);
    if (i >= 0) items[i] = rec; else items.push(rec);
    persist(); render(); closeReview();
    toast(isNew ? 'Guardado: ' + (rec.artista || rec.titulo) : 'Cambios guardados');
    if (isNew) { $('qcode').value = ''; $('qart').value = ''; $('qtit').value = ''; }
    if (d.scan && S.seguido) setTimeout(scan, 600);
    else if (isNew) window.scrollTo({ top: 0, behavior: 'smooth' });
  } finally { $('save').disabled = false; }
}
async function del() {
  const d = draft; if (!d || !d.id) return;
  if ((await ask(`¿Borrar «${d.artista || '?'} – ${d.titulo || '?'}» de la colección? No se puede deshacer.`, ['Borrar'])) !== 0) return;
  items = items.filter(x => x.id !== d.id);
  if (d.foto && FS) FS.deleteFile({ path: d.foto, directory: 'DATA' }).catch(() => {});
  persist(); render(); closeReview(); toast('Borrado');
}

/* ---------------- lista ---------------- */
const counts = () => { const c = { CD: 0, Vinilo: 0, Cassette: 0, Otro: 0 }; for (const x of items) c[FMTS.includes(x.formato) ? x.formato : 'Otro']++; return c; };
const sorted = a => [...a].sort((x, y) => norm(x.artista).localeCompare(norm(y.artista)) || String(x.anio || '').localeCompare(String(y.anio || '')) || norm(x.titulo).localeCompare(norm(y.titulo)));
function shown() { const q = norm(S.q); return sorted(items).filter(x => (S.f === 'Todos' || x.formato === S.f) && (!q || norm([x.artista, x.titulo, x.sello, x.genero, x.codigo_barras, x.catalogo, x.anio].join(' ')).includes(q))); }
function render() {
  const c = counts(), n = items.length;
  $('stats').textContent = loaded ? `${n} ${n === 1 ? 'disco' : 'discos'} · ${c.CD} CD · ${c.Vinilo} ${c.Vinilo === 1 ? 'vinilo' : 'vinilos'} · ${c.Cassette} ${c.Cassette === 1 ? 'cassette' : 'cassettes'}` : '';
  $('cnt').textContent = loaded ? `(${n})` : '';
  const a = shown();
  if (loaded) { $('msg').textContent = n ? 'No hay discos que coincidan con la búsqueda.' : 'Todavía no cargaste discos. Empezá escaneando uno arriba.'; $('msg').hidden = a.length > 0; }
  $('list').innerHTML = a.slice(0, shownMax).map(x => `<li><button type="button" class="it" data-id="${esc(x.id)}">${cover(x, 'th')}<span class="tx"><b>${esc(x.artista || 'Sin artista')}</b><span>${esc(x.titulo || 'Sin título')}</span><small>${esc([x.anio, x.sello, x.pais].filter(Boolean).join(' · ') || '\u00a0')}</small></span><span class="tag">${esc(x.formato || 'Otro')}</span></button></li>`).join('');
  $('more').hidden = a.length <= shownMax;
}
function setFmt(f) { S.fmt = f; document.querySelectorAll('[data-fmt]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fmt === f))); setLS('fmt', f); }
function setChip(f) { S.f = f; document.querySelectorAll('#chips [data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === f))); }

/* ---------------- exportar, copia y restaurar ---------------- */
async function deliver(name, data, encoding, title) {
  if (!NATIVE || !FS) {
    const a = document.createElement('a');
    a.href = encoding ? URL.createObjectURL(new Blob([data], { type: 'application/json' })) : 'data:application/octet-stream;base64,' + data;
    a.download = name; document.body.append(a); a.click(); a.remove(); return;
  }
  const opt = encoding ? { encoding } : {};
  let inDocs = false;
  try { await FS.writeFile({ path: 'Mi Coleccion/' + name, data, directory: 'DOCUMENTS', recursive: true, ...opt }); inDocs = true; } catch (e) {}
  const w = await FS.writeFile({ path: name, data, directory: 'CACHE', ...opt });
  if (inDocs) toast('Guardado en Documentos › Mi Coleccion');
  try { await SH.share({ title, files: [w.uri], dialogTitle: title }); }
  catch (e) { if (!/cancel/i.test(String((e && e.message) || e)) && !inDocs) toast('No se pudo compartir el archivo.'); }
}
async function exportXlsx() {
  if (!items.length) { toast('Todavía no hay discos para exportar'); return; }
  const b = $('xlsx'); b.disabled = true;
  try {
    await loadScript('lib/xlsx.full.min.js');
    const X = window.XLSX, c = counts();
    const aoa = [COLS.map(k => k[1]), ...sorted(items).map(x => COLS.map(([k]) => k === 'anio' && /^\d{4}$/.test(String(x.anio || '')) ? Number(x.anio) : String(x[k] ?? '')))];
    const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = COLS.map(k => ({ wch: k[2] })); ws['!autofilter'] = { ref: ws['!ref'] };
    const ws2 = X.utils.aoa_to_sheet([['Formato', 'Cantidad'], ['CD', c.CD], ['Vinilo', c.Vinilo], ['Cassette', c.Cassette], ['Otro', c.Otro], ['Total', items.length]]); ws2['!cols'] = [{ wch: 12 }, { wch: 10 }];
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Colección'); X.utils.book_append_sheet(wb, ws2, 'Resumen');
    await deliver(`Mi coleccion de discos ${today()}.xlsx`, X.write(wb, { bookType: 'xlsx', type: 'base64' }), null, 'Exportar colección a Excel');
  } catch (e) { toast('No se pudo generar el Excel.'); }
  finally { b.disabled = false; }
}
async function backup() {
  if (!items.length) { toast('Todavía no hay discos para guardar'); return; }
  await writeNow();
  try { await deliver(`Copia coleccion de discos ${today()}.json`, JSON.stringify({ app: 'MiColeccion', version: 1, fecha: today(), items }, null, 1), 'utf8', 'Copia de seguridad de la colección'); }
  catch (e) { toast('No se pudo crear la copia.'); }
}
async function importFile(f) {
  let inc = [];
  try {
    if (/\.xlsx$/i.test(f.name) || /sheet/.test(f.type)) {
      await loadScript('lib/xlsx.full.min.js');
      const X = window.XLSX, wb = X.read(await f.arrayBuffer(), { type: 'array' });
      const rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const map = {}; for (const [k, l] of COLS) map[norm(l)] = k;
      Object.assign(map, { titulo: 'titulo', ano: 'anio', anio: 'anio', year: 'anio', artist: 'artista', title: 'titulo', label: 'sello', barcode: 'codigo_barras', catalogo: 'catalogo', codigo: 'codigo_barras' });
      inc = rows.map(r => { const o = {}; for (const [h, v] of Object.entries(r)) { const k = map[norm(h)]; if (k) o[k] = String(v ?? '').trim(); } return o; }).filter(o => o.artista || o.titulo);
    } else {
      const v = JSON.parse(await f.text()); inc = Array.isArray(v) ? v : (v && v.items) || [];
      inc = inc.filter(o => o && typeof o === 'object' && (o.artista || o.titulo));
    }
  } catch (e) { toast('No pude leer ese archivo.'); return; }
  if (!inc.length) { toast('No encontré discos en ese archivo.'); return; }
  const ch = await ask(`Encontré ${inc.length} ${inc.length === 1 ? 'disco' : 'discos'} en «${f.name}». ¿Qué hago?`, ['Sumarlos a mi colección', 'Reemplazar toda mi colección']);
  if (ch < 0) return;
  inc = inc.map(clean);
  if (ch === 1) {
    if (items.length && (await ask(`Se van a borrar los ${items.length} discos que tenés ahora y quedan solo los del archivo. ¿Seguro?`, ['Sí, reemplazar'])) !== 0) return;
    items = inc; persist(); render(); toast(`Listo: ${inc.length} discos`); return;
  }
  const key = x => x.formato + '|' + (norm(x.codigo_barras) || norm(x.artista) + '/' + norm(x.titulo));
  const have = new Set(items.map(x => x.id)), keys = new Set(items.map(key));
  let added = 0;
  for (const x of inc) { if (have.has(x.id) || keys.has(key(x))) continue; items.push(x); have.add(x.id); keys.add(key(x)); added++; }
  persist(); render();
  toast(added ? `Sumé ${added} ${added === 1 ? 'disco' : 'discos'}${added < inc.length ? ' (los repetidos los salteé)' : ''}` : 'Todos esos discos ya estaban en tu colección');
}

/* ---------------- eventos ---------------- */
document.querySelectorAll('[data-fmt]').forEach(b => b.addEventListener('click', () => setFmt(b.dataset.fmt)));
$('seguido').addEventListener('change', e => { S.seguido = e.target.checked; setLS('seguido', S.seguido ? '1' : ''); });
$('bscan').addEventListener('click', scan);
$('bsearch').addEventListener('click', searchFromInputs);
for (const id of ['qcode', 'qart', 'qtit']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); searchFromInputs(); } });
$('hand').addEventListener('click', () => { hideRes(); openReview({ formato: S.fmt, codigo_barras: $('qcode').value.replace(/\D/g, ''), artista: $('qart').value.trim(), titulo: $('qtit').value.trim() }); });
$('bphoto').addEventListener('click', () => $('photoin').click());
$('photoin').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) readCodeFromPhoto(f); e.target.value = ''; });
$('reslist').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) pick(Number(b.dataset.r)); });
$('resclose').addEventListener('click', hideRes);
$('resnone').addEventListener('click', () => { const q = lastQ || {}; hideRes(); openReview({ formato: S.fmt, codigo_barras: q.barcode || '', artista: q.artist || '', titulo: q.title || '', scan: !!q.fromScan }); });
$('bown').addEventListener('click', () => $('ownin').click());
$('ownin').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f && draft) ownPhoto(f); e.target.value = ''; });
$('bnoph').addEventListener('click', removeOwnPhoto);
$('form').addEventListener('submit', e => { e.preventDefault(); save(); });
$('save').addEventListener('click', save);
$('discard').addEventListener('click', closeReview);
$('del').addEventListener('click', del);
$('q').addEventListener('input', () => { S.q = $('q').value; shownMax = 150; render(); });
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { setChip(b.dataset.f); shownMax = 150; render(); } });
$('list').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; const x = items.find(i => i.id === b.dataset.id); if (x) { hideRes(); openReview({ ...x }); } });
$('more').addEventListener('click', () => { shownMax += 150; render(); });
$('xlsx').addEventListener('click', exportXlsx);
$('bbak').addEventListener('click', backup);
$('bimp').addEventListener('click', () => $('impin').click());
$('impin').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
$('bset').addEventListener('click', () => { $('tok').value = S.token; $('set').hidden = false; });
$('setno').addEventListener('click', () => { $('set').hidden = true; });
$('setok').addEventListener('click', () => { S.token = $('tok').value.trim(); setLS('discogs', S.token); $('set').hidden = true; toast(S.token ? 'Listo: también voy a buscar en Discogs' : 'Listo: busco solo en MusicBrainz'); });

function onBack() {
  if (!$('dlg').hidden) { if (dlgCancel) dlgCancel(); return; }
  if (!$('set').hidden) { $('set').hidden = true; return; }
  if (!$('rev').hidden) { closeReview(); return; }
  if (!$('res').hidden) { hideRes(); return; }
  writeNow().finally(() => APP.exitApp());
}

/* ---------------- arranque ---------------- */
(async function init() {
  const f = getLS('fmt', 'Vinilo'); setFmt(FMTS.includes(f) ? f : 'Vinilo');
  S.seguido = !!getLS('seguido', ''); $('seguido').checked = S.seguido;
  S.token = getLS('discogs', '');
  setChip('Todos');
  if (APP) {
    try { APP.addListener('backButton', onBack); APP.addListener('pause', () => { writeNow(); }); } catch (e) {}
  }
  await loadData();
  loaded = true; render();
})();
})();
