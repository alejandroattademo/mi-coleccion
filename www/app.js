'use strict';
(function () {
const $ = id => document.getElementById(id);
const Cap = window.Capacitor;
const NATIVE = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const plug = n => { if (!NATIVE) return null; try { return (Cap.Plugins && Cap.Plugins[n]) || Cap.registerPlugin(n); } catch (e) { return null; } };
const FS = plug('Filesystem'), SH = plug('Share'), APP = plug('App'), BS = plug('BarcodeScanner'), HTTP = plug('CapacitorHttp');

const UA = 'MiColeccionDiscos/1.1 (app personal para Android)';
const FILE = 'coleccion.json', BAK = 'coleccion-anterior.json', LS = 'coleccion';
const KEYS = ['artista','titulo','formato','estado','anio','sello','catalogo','codigo_barras','pais','genero','notas'];
const EXTRA = ['id','agregado','tapa','fuente','discogs_id','moneda','precio_fecha','en_venta'];
const FMTS = ['CD','Vinilo','Cassette','Otro'];
// Escala de estado de Discogs: [clave, nombre en Discogs, nombre en castellano]
const GRADES = [['M','Mint (M)','Nuevo / sellado'],['NM','Near Mint (NM or M-)','Casi nuevo'],['VG+','Very Good Plus (VG+)','Muy bueno +'],['VG','Very Good (VG)','Muy bueno'],['G+','Good Plus (G+)','Bueno +'],['G','Good (G)','Bueno'],['F','Fair (F)','Regular'],['P','Poor (P)','Malo']];
const GKEYS = GRADES.map(g => g[0]);
const LEGACY = { sellado: 'M', excelente: 'NM', muybueno: 'VG+', bueno: 'G+', regular: 'F' };
const VIN = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" style="fill:currentColor"/><circle cx="20" cy="20" r="13" style="fill:none;stroke:#fff;stroke-opacity:.18"/><circle cx="20" cy="20" r="6.5" style="fill:#ff6b2c"/><circle cx="20" cy="20" r="1.4" style="fill:#fff"/></svg>';
const CDI = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" style="fill:currentColor"/><path d="M20 5a15 15 0 0 1 13 7.5" style="fill:none;stroke:#fff;stroke-opacity:.7;stroke-width:2.5;stroke-linecap:round"/><circle cx="20" cy="20" r="5" style="fill:#fff"/></svg>';
const CAS = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="3" y="9" width="34" height="22" rx="3" style="fill:currentColor"/><rect x="8" y="13" width="24" height="9" rx="2" style="fill:#ff6b2c"/><circle cx="14" cy="17.5" r="2.4" style="fill:#fff"/><circle cx="26" cy="17.5" r="2.4" style="fill:#fff"/></svg>';
const ICON = { Vinilo: VIN, CD: CDI, Cassette: CAS };
const PAISES = { XE: 'Europa', XW: 'Mundial', XU: '', UK: 'Reino Unido', US: 'EE. UU.' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fecha = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : (s || '');
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) / 100 : null; };
let regionNames = null; try { regionNames = new Intl.DisplayNames(['es'], { type: 'region' }); } catch (e) {}
const paisName = c => { if (!c) return ''; if (c in PAISES) return PAISES[c]; if (/^[A-Z]{2}$/.test(c) && regionNames) { try { return regionNames.of(c) || c; } catch (e) {} } return c; };
const fmtFrom = s => /cassette/i.test(s) ? 'Cassette' : /vinyl|\blp\b|12"|10"|7"/i.test(s) ? 'Vinilo' : /\bcd|sacd|hdcd|cdr/i.test(s) ? 'CD' : 'Otro';
const ytm = x => 'https://music.youtube.com/search?q=' + encodeURIComponent([x.artista, x.titulo].filter(Boolean).join(' '));

/* estado y precios */
function normGrade(v) {
  const s = String(v || '').trim(); if (!s) return '';
  if (GKEYS.includes(s)) return s;
  const m = s.match(/\(([^)]+)\)\s*$/); if (m) { const k = m[1].replace(/\s*(o|or)\s*M-$/i, '').trim(); if (GKEYS.includes(k)) return k; }
  return LEGACY[norm(s)] || '';
}
const gradeLabel = k => { const g = GRADES.find(x => x[0] === k); return g ? `${g[2]} (${g[0]})` : ''; };
function cleanSug(s) { if (!s || typeof s !== 'object') return null; const o = {}; for (const k of GKEYS) { const v = num(s[k]); if (v != null) o[k] = v; } return Object.keys(o).length ? o : null; }
const priceOf = (x, k) => x && x.sug && typeof x.sug[k] === 'number' ? x.sug[k] : null;
const pBajo = x => priceOf(x, 'G'), pMed = x => priceOf(x, 'VG+'), pAlto = x => priceOf(x, 'NM'), pEstado = x => x.estado ? priceOf(x, x.estado) : null;
function money(v, cur, round) {
  if (v == null || v === '') return '—';
  try { return new Intl.NumberFormat('es-AR', { style: 'currency', currency: cur || 'USD', minimumFractionDigits: round ? 0 : 2, maximumFractionDigits: round ? 0 : 2 }).format(v); }
  catch (e) { return (cur || '') + ' ' + v; }
}

const S = { fmt: 'Vinilo', seguido: false, token: '', q: '', f: 'Todos' };
let items = [], loaded = false, dirty = false, draft = null, results = [], lastQ = null, busy = false, shownMax = 150, dlgCancel = null, bulkOn = false, bulkStop = false;

function getLS(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function setLS(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

function toast(t) { if (!t) return; const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 4500); }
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

/* ---------------- datos en el teléfono (solo texto, sin imágenes) ---------------- */
function clean(x) {
  const o = {};
  for (const k of [...KEYS, ...EXTRA]) o[k] = x && x[k] != null && typeof x[k] !== 'object' ? String(x[k]).trim() : '';
  if (!FMTS.includes(o.formato)) o.formato = o.formato ? 'Otro' : S.fmt;
  o.estado = normGrade(o.estado);
  o.min_venta = num(x && x.min_venta);
  o.sug = cleanSug(x && x.sug);
  if (!/^https:\/\//.test(o.tapa)) o.tapa = '';
  if (!o.id) o.id = newId();
  if (!o.agregado) o.agregado = today();
  return o;
}
async function loadData() {
  const parse = t => { try { const v = JSON.parse(t); const a = Array.isArray(v) ? v : v && v.items; return Array.isArray(a) ? a : null; } catch (e) { return null; } };
  let a = null;
  if (FS) for (const p of [FILE, BAK]) { try { const r = await FS.readFile({ path: p, directory: 'DATA', encoding: 'utf8' }); a = parse(r.data); if (a) break; } catch (e) {} }
  if (!a) a = parse(getLS(LS, '[]'));
  items = (a || []).filter(x => x && typeof x === 'object').map(clean);
  if (FS) {
    if (items.length) FS.writeFile({ path: BAK, data: JSON.stringify({ version: 2, items }), directory: 'DATA', encoding: 'utf8' }).catch(() => {});
    FS.rmdir({ path: 'tapas', directory: 'DATA', recursive: true }).catch(() => {}); // fotos propias de la versión anterior
  }
}
let saveT = null;
function persist() { dirty = true; clearTimeout(saveT); saveT = setTimeout(writeNow, 250); }
async function writeNow() {
  if (!dirty) return; dirty = false; clearTimeout(saveT);
  const txt = JSON.stringify({ version: 2, items });
  setLS(LS, txt);
  if (FS) { try { await FS.writeFile({ path: FILE, data: txt, directory: 'DATA', encoding: 'utf8' }); } catch (e) { dirty = true; toast('No se pudo guardar en el teléfono. Probá de nuevo.'); } }
}

/* ---------------- tapas (solo desde internet) ---------------- */
function cover(x, cls) {
  const src = /^https:\/\//.test(x.tapa || '') ? x.tapa : '', f = x.formato || '';
  return src ? `<img class="${cls}" src="${esc(src)}" data-ph="${esc(f)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="${cls} ph" data-f="${esc(f)}">${ICON[f] || CAS}</span>`;
}
document.addEventListener('error', e => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && t.dataset.ph != null) { const s = document.createElement('span'); s.className = t.className + ' ph'; s.dataset.f = t.dataset.ph; s.innerHTML = ICON[t.dataset.ph] || CAS; t.replaceWith(s); }
}, true);
function loadImg(blob) { return new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { res(i); URL.revokeObjectURL(u); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); }; i.src = u; }); }
async function canvasOf(blob, max) { const i = await loadImg(blob); const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; }

/* ---------------- conexión a las bases de discos ---------------- */
async function getJSON(url, headers) {
  if (HTTP) {
    const r = await HTTP.get({ url, headers: headers || {}, responseType: 'json', connectTimeout: 15000, readTimeout: 20000 });
    if (r.status >= 400) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  }
  const r = await fetch(url, { headers: headers || {} });
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  return r.json();
}
let dgLast = 0;
async function dgGet(path, onWait) {
  for (let t = 0; t < 2; t++) {
    const w = dgLast + 1100 - Date.now(); if (w > 0) await sleep(w); // Discogs permite 60 consultas por minuto
    dgLast = Date.now();
    try { return await getJSON('https://api.discogs.com' + path, { 'User-Agent': UA, Authorization: 'Discogs token=' + S.token }); }
    catch (e) { if (e.status === 429 && t === 0) { if (onWait) onWait(); await sleep(61000); continue; } throw e; }
  }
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
      codigo_barras: r.barcode || q.barcode || '', formato: fmtFrom(ft), formatoTxt: ft, genero: '', notas: '',
      tapa: 'https://coverartarchive.org/release/' + r.id + '/front-250', fuente: 'https://musicbrainz.org/release/' + r.id
    };
  });
}
async function mbGenre(rg) {
  const j = await getJSON('https://musicbrainz.org/ws/2/release-group/' + encodeURIComponent(rg) + '?inc=genres&fmt=json', { 'User-Agent': UA, Accept: 'application/json' });
  return (j.genres || []).sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 2).map(x => x.name.charAt(0).toUpperCase() + x.name.slice(1)).join(', ');
}
async function dgSearch(q) {
  const p = new URLSearchParams({ type: 'release', per_page: '25' });
  if (q.barcode) p.set('barcode', q.barcode); else { if (q.artist) p.set('artist', q.artist); if (q.title) p.set('release_title', q.title); }
  const j = await dgGet('/database/search?' + p.toString());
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

/* ---------------- precios de Discogs ---------------- */
// Bajo = precio sugerido para estado Good (G), Mediano = Very Good Plus (VG+), Alto = Near Mint (NM).
async function fetchPrices(x, onWait) {
  const patch = {};
  let id = x.discogs_id;
  if (!id) {
    const bc = String(x.codigo_barras || '').replace(/\D/g, '');
    let r = bc ? await dgSearch({ barcode: bc }) : [];
    if (!r.length && (x.artista || x.titulo)) r = await dgSearch({ artist: x.artista, title: x.titulo });
    if (!r.length) return { error: 'nf' };
    const m = r.find(o => o.formato === x.formato) || r[0];
    id = patch.discogs_id = m.id;
    if (!/discogs/.test(x.fuente || '')) patch.fuente = m.fuente;
    if (!x.tapa && m.tapa) patch.tapa = m.tapa;
  }
  let sugErr = 0, sug = null;
  try {
    const s = await dgGet('/marketplace/price_suggestions/' + encodeURIComponent(id), onWait) || {};
    sug = {};
    for (const [label, v] of Object.entries(s)) {
      const m = label.match(/\(([^)]+)\)/); const k = m && normGrade('(' + m[1] + ')');
      if (k && v && typeof v.value === 'number') { sug[k] = Math.round(v.value * 100) / 100; if (v.currency) patch.moneda = v.currency; }
    }
    if (!Object.keys(sug).length) { sug = null; sugErr = 'vacio'; }
  } catch (e) { if (e.status === 401) throw e; sugErr = e.status || 'red'; }
  const cur = patch.moneda || x.moneda || 'USD';
  try {
    const st = await dgGet('/marketplace/stats/' + encodeURIComponent(id) + '?curr_abbr=' + encodeURIComponent(cur), onWait) || {};
    patch.min_venta = st.lowest_price && typeof st.lowest_price.value === 'number' ? Math.round(st.lowest_price.value * 100) / 100 : null;
    patch.en_venta = st.num_for_sale != null ? String(st.num_for_sale) : '0';
    if (!patch.moneda && st.lowest_price && st.lowest_price.currency) patch.moneda = st.lowest_price.currency;
  } catch (e) { if (e.status === 401) throw e; }
  if (sug) patch.sug = sug;
  if (!patch.moneda) patch.moneda = cur;
  patch.precio_fecha = today();
  return { patch, sugErr };
}
function priceMsgFor(err) {
  if (err === 403 || err === 422 || err === 400) return 'Para bajo, mediano y alto, Discogs pide que completes Settings › Seller Settings en tu cuenta (una sola vez).';
  if (err === 'vacio' || err === 404) return 'Discogs todavía no tiene precio sugerido para esta edición.';
  if (err) return 'No pude traer el precio sugerido. Probá de nuevo más tarde.';
  return '';
}
function applyPrices(target, patch) {
  Object.assign(target, patch);
  const it = target.id && items.find(x => x.id === target.id);
  if (it && it !== target) Object.assign(it, patch);
  if (it) { persist(); render(); }
  if (draft === target) renderPrices();
}
async function priceForDraft() {
  const t = draft; if (!t) return;
  if (!S.token) { renderPrices(); return; }
  if (t._loading) return;
  if (!(t.discogs_id || t.codigo_barras || t.artista || t.titulo)) { t._msg = 'Completá artista y título (o el código) para buscar el precio.'; renderPrices(); return; }
  t._loading = true; t._msg = ''; renderPrices();
  try {
    const r = await fetchPrices(t, () => { t._msg = 'Discogs pide una pausa de un minuto…'; if (draft === t) renderPrices(); });
    if (r.error) t._msg = 'No encontré este disco en Discogs.';
    else { t._msg = priceMsgFor(r.sugErr); applyPrices(t, r.patch); }
  } catch (e) { t._msg = e.status === 401 ? 'La clave de Discogs no es válida. Revisala en Ajustes.' : 'No pude conectarme a Discogs. Revisá internet.'; }
  finally { t._loading = false; if (draft === t) renderPrices(); }
}
function renderPrices() {
  const d = draft; if (!d) return;
  const cur = d.moneda || 'USD';
  $('pb').textContent = money(pBajo(d), cur); $('pm').textContent = money(pMed(d), cur); $('ph').textContent = money(pAlto(d), cur);
  const est = normGrade($('f_estado').value);
  $('pest').textContent = !d.sug ? '' : est ? `Según tu estado, ${gradeLabel(est)}: ${money(priceOf(d, est), cur)}` : 'Elegí el estado del disco para ver cuánto vale el tuyo.';
  $('pmin').textContent = d.precio_fecha && d.en_venta !== '' ? (Number(d.en_venta) > 0 ? `Más barato a la venta ahora: ${money(d.min_venta, cur)} · ${d.en_venta} publicados` : 'Ahora no hay copias a la venta en Discogs.') : '';
  let msg = d._loading ? 'Buscando precios en Discogs…' : d._msg || '';
  if (!S.token) msg = 'Para ver precios, cargá tu clave de Discogs en Ajustes.';
  else if (!msg && d.precio_fecha) msg = 'Precios del ' + fecha(d.precio_fecha) + ' · Bajo = estado G, Mediano = VG+, Alto = NM.';
  $('pmsg').textContent = msg;
  $('bprice').textContent = S.token ? (d._loading ? 'Buscando…' : 'Actualizar precio') : 'Ir a Ajustes';
  $('bprice').disabled = !!d._loading;
}
async function bulkPrices() {
  if (bulkOn) { bulkStop = true; $('bprices').textContent = 'Deteniendo…'; return; }
  if (!S.token) { openSettings(); toast('Primero cargá tu clave de Discogs'); return; }
  if (!items.length) { toast('Todavía no hay discos'); return; }
  const sin = items.filter(x => !x.sug);
  let list = items.slice();
  if (sin.length && sin.length < items.length) {
    const ch = await ask(`${sin.length} de tus ${items.length} discos ${sin.length === 1 ? 'no tiene' : 'no tienen'} precio todavía. ¿Cuáles actualizo?`, ['Solo los que no tienen precio', 'Todos']);
    if (ch < 0) return; if (ch === 0) list = sin;
  }
  const mins = Math.ceil(list.length * 2.4 / 60);
  if (list.length > 20 && (await ask(`Discogs deja hacer pocas consultas por minuto: esto va a tardar unos ${mins} minutos. Dejá la app abierta mientras tanto.`, ['Empezar'])) !== 0) return;
  bulkOn = true; bulkStop = false; $('bprices').textContent = 'Detener';
  let ok = 0, nf = 0, seller = false, err = '';
  try {
    for (let i = 0; i < list.length && !bulkStop; i++) {
      $('pstat').textContent = `Actualizando precios: ${i + 1} de ${list.length}…`;
      const it = items.find(x => x.id === list[i].id); if (!it) continue;
      try {
        const r = await fetchPrices(it, () => { $('pstat').textContent = `Discogs pide una pausa de un minuto… (${i + 1} de ${list.length})`; });
        if (r.error) { nf++; continue; }
        if (r.sugErr === 403 || r.sugErr === 422 || r.sugErr === 400) seller = true;
        Object.assign(it, r.patch); ok++;
        if (ok % 5 === 0) { persist(); render(); }
      } catch (e) { if (e.status === 401) { err = 'La clave de Discogs no es válida. Revisala en Ajustes.'; break; } }
    }
  } finally {
    bulkOn = false; $('bprices').textContent = 'Actualizar precios de la colección';
    persist(); render();
    $('pstat').textContent = err || [`Listo: ${ok} ${ok === 1 ? 'disco actualizado' : 'discos actualizados'}`, nf ? `${nf} no ${nf === 1 ? 'apareció' : 'aparecieron'} en Discogs` : '', bulkStop ? 'detenido a pedido' : ''].filter(Boolean).join(' · ') + '.';
    if (seller) toast('Para bajo, mediano y alto, completá Settings › Seller Settings en Discogs.');
  }
}

/* ---------------- búsqueda ---------------- */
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
  d.estado = '';
  if (d.formato === 'Otro' && S.fmt) d.formato = S.fmt;
  if (!d.codigo_barras && lastQ && lastQ.barcode) d.codigo_barras = lastQ.barcode;
  d.tapa = r.tapa; d.fuente = r.fuente; d.discogs_id = r.src === 'Discogs' ? r.id : ''; d.scan = !!(lastQ && lastQ.fromScan);
  hideRes(); openReview(d);
  if (r.src === 'MusicBrainz' && r.rg) { const me = draft; mbGenre(r.rg).then(g => { if (g && draft === me && !$('f_genero').value) $('f_genero').value = g; }).catch(() => {}); }
  if (S.token) priceForDraft();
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
function updateYtm() { $('ytm').href = ytm({ artista: $('f_artista').value.trim(), titulo: $('f_titulo').value.trim() }); }
function openReview(d) {
  draft = { ...d };
  $('rev').hidden = false;
  $('revtitle').textContent = d.id ? 'Editar disco' : 'Revisá y guardá';
  for (const k of KEYS) $('f_' + k).value = d[k] || '';
  if (!$('f_formato').value) $('f_formato').value = S.fmt;
  const s = $('src');
  if (/^https:\/\//.test(d.fuente || '')) { s.href = d.fuente; s.textContent = /discogs/.test(d.fuente) ? 'Ver esta edición en Discogs' : 'Ver esta edición en MusicBrainz'; s.hidden = false; } else s.hidden = true;
  $('del').hidden = !d.id;
  $('revcov').innerHTML = cover(draft, 'cov');
  updateYtm(); renderPrices();
  $('rev').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeReview() { $('rev').hidden = true; draft = null; }
async function save() {
  if (!draft) return;
  for (const k of KEYS) draft[k] = $('f_' + k).value.trim();
  const d = draft;
  if (!d.artista && !d.titulo) { toast('Poné al menos el artista o el título'); $('f_artista').focus(); return; }
  const dup = items.find(x => x.id !== d.id && x.formato === d.formato && ((d.codigo_barras && norm(x.codigo_barras) === norm(d.codigo_barras)) || (norm(x.artista) === norm(d.artista) && norm(x.titulo) === norm(d.titulo))));
  if (dup && (await ask(`Ya tenés «${dup.artista || '?'} – ${dup.titulo || '?'}» en ${dup.formato}. ¿Lo guardo igual como otra copia?`, ['Guardar igual'])) !== 0) return;
  if (!d.id) d.id = newId(); // el id queda en la ficha para que el precio que siga buscándose se guarde en este disco
  const rec = clean(d);
  const i = items.findIndex(x => x.id === rec.id), isNew = i < 0;
  if (isNew) items.push(rec); else items[i] = rec;
  persist(); render(); closeReview();
  toast(isNew ? 'Guardado: ' + (rec.artista || rec.titulo) : 'Cambios guardados');
  if (isNew) { $('qcode').value = ''; $('qart').value = ''; $('qtit').value = ''; }
  if (d.scan && S.seguido) setTimeout(scan, 600);
  else if (isNew) window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function del() {
  const d = draft; if (!d || !d.id) return;
  if ((await ask(`¿Borrar «${d.artista || '?'} – ${d.titulo || '?'}» de la colección? No se puede deshacer.`, ['Borrar'])) !== 0) return;
  items = items.filter(x => x.id !== d.id);
  persist(); render(); closeReview(); toast('Borrado');
}

/* ---------------- lista y resumen ---------------- */
const fmtOf = x => FMTS.includes(x.formato) ? x.formato : 'Otro';
const counts = () => { const c = { CD: 0, Vinilo: 0, Cassette: 0, Otro: 0 }; for (const x of items) c[fmtOf(x)]++; return c; };
const sumOf = (a, fn) => a.reduce((t, x) => t + (fn(x) || 0), 0);
function mainCurrency() { const c = {}; for (const x of items) if (x.sug && x.moneda) c[x.moneda] = (c[x.moneda] || 0) + 1; return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 'USD'; }
const sorted = a => [...a].sort((x, y) => norm(x.artista).localeCompare(norm(y.artista)) || String(x.anio || '').localeCompare(String(y.anio || '')) || norm(x.titulo).localeCompare(norm(y.titulo)));
function shown() { const q = norm(S.q); return sorted(items).filter(x => (S.f === 'Todos' || x.formato === S.f) && (!q || norm([x.artista, x.titulo, x.sello, x.genero, x.codigo_barras, x.catalogo, x.anio, x.notas].join(' ')).includes(q))); }
function renderSummary() {
  const cur = mainCurrency();
  const rows = FMTS.map(f => { const a = items.filter(x => fmtOf(x) === f); return { f, n: a.length, p: a.some(x => x.sug), b: sumOf(a, pBajo), m: sumOf(a, pMed), h: sumOf(a, pAlto) }; }).filter(r => r.f !== 'Otro' || r.n);
  const tot = { n: items.length, p: items.some(x => x.sug), b: sumOf(items, pBajo), m: sumOf(items, pMed), h: sumOf(items, pAlto) };
  const cell = (v, n) => n ? money(v, cur, true) : '—';
  $('sumbody').innerHTML = rows.map(r => `<tr><td>${esc(r.f === 'Vinilo' ? 'Vinilos' : r.f === 'Cassette' ? 'Cassettes' : r.f === 'Otro' ? 'Otros' : 'CD')}</td><td>${r.n}</td><td>${esc(cell(r.b, r.p))}</td><td>${esc(cell(r.m, r.p))}</td><td>${esc(cell(r.h, r.p))}</td></tr>`).join('');
  $('sumfoot').innerHTML = `<tr><td>Total</td><td>${tot.n}</td><td>${esc(cell(tot.b, tot.p))}</td><td>${esc(cell(tot.m, tot.p))}</td><td>${esc(cell(tot.h, tot.p))}</td></tr>`;
  const sin = items.filter(x => !x.sug).length, est = sumOf(items, pEstado), conEst = items.filter(x => pEstado(x) != null).length;
  $('sumnote').textContent = [
    conEst ? `Según el estado de cada disco: ${money(est, cur, true)} (${conEst} ${conEst === 1 ? 'disco' : 'discos'}).` : '',
    sin && items.length ? `${sin} ${sin === 1 ? 'disco no tiene' : 'discos no tienen'} precio todavía.` : '',
    S.token ? 'Valores por unidad sugeridos por Discogs: Bajo = estado G, Mediano = VG+, Alto = NM.' : 'Para ver valores, cargá tu clave de Discogs en Ajustes.'
  ].filter(Boolean).join(' ');
}
function render() {
  const c = counts(), n = items.length;
  $('stats').textContent = loaded ? `${n} ${n === 1 ? 'disco' : 'discos'} · ${c.CD} CD · ${c.Vinilo} ${c.Vinilo === 1 ? 'vinilo' : 'vinilos'} · ${c.Cassette} ${c.Cassette === 1 ? 'cassette' : 'cassettes'}` : '';
  $('cnt').textContent = loaded ? `(${n})` : '';
  const a = shown();
  if (loaded) { $('msg').textContent = n ? 'No hay discos que coincidan con la búsqueda.' : 'Todavía no cargaste discos. Empezá escaneando uno arriba.'; $('msg').hidden = a.length > 0; }
  $('list').innerHTML = a.slice(0, shownMax).map(x => {
    const med = pMed(x);
    const meta = [x.anio, x.sello, x.estado, med != null ? 'Mediano ' + money(med, x.moneda || 'USD') : ''].filter(Boolean).join(' · ');
    return `<li><button type="button" class="it" data-id="${esc(x.id)}">${cover(x, 'th')}<span class="tx"><b>${esc(x.artista || 'Sin artista')}</b><span>${esc(x.titulo || 'Sin título')}</span><small>${esc(meta || '\u00a0')}</small></span><span class="tag">${esc(x.formato || 'Otro')}</span></button></li>`;
  }).join('');
  $('more').hidden = a.length <= shownMax;
  renderSummary();
}
function setFmt(f) { S.fmt = f; document.querySelectorAll('[data-fmt]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fmt === f))); setLS('fmt', f); }
function setChip(f) { S.f = f; document.querySelectorAll('#chips [data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === f))); }
function openSettings() { $('tok').value = S.token; $('set').hidden = false; }

/* ---------------- Excel, copia y restaurar ---------------- */
const XCOLS = [
  ['Artista', x => x.artista, 24], ['Título', x => x.titulo, 30], ['Formato', x => x.formato, 10], ['Estado', x => gradeLabel(x.estado), 20],
  ['Año', x => /^\d{4}$/.test(x.anio || '') ? Number(x.anio) : (x.anio || ''), 7], ['Sello', x => x.sello, 20], ['Nº de catálogo', x => x.catalogo, 16],
  ['Código de barras', x => x.codigo_barras, 16], ['País', x => x.pais, 12], ['Género', x => x.genero, 18],
  ['Precio bajo', pBajo, 12, 'p'], ['Precio mediano', pMed, 12, 'p'], ['Precio alto', pAlto, 12, 'p'], ['Precio según estado', pEstado, 13, 'p'],
  ['Más barato a la venta', x => x.min_venta, 13, 'p'], ['Moneda', x => x.sug || x.min_venta != null ? x.moneda : '', 8], ['Precios al', x => fecha(x.precio_fecha), 11],
  ['Notas y observaciones', x => x.notas, 40], ['YouTube Music', ytm, 22, 'l', 'Escuchar'], ['Discogs / fuente', x => x.fuente, 18, 'l', 'Ver ficha'], ['Agregado', x => fecha(x.agregado), 11]
];
async function exportXlsx() {
  if (!items.length) { toast('Todavía no hay discos para exportar'); return; }
  const btn = $('xlsx'); btn.disabled = true;
  try {
    await loadScript('lib/xlsx.full.min.js');
    const X = window.XLSX, list = sorted(items), cur = mainCurrency();
    const aoa = [XCOLS.map(c => c[0]), ...list.map(x => XCOLS.map(c => { const v = c[1](x); return v == null ? '' : v; }))];
    const ws = X.utils.aoa_to_sheet(aoa);
    list.forEach((x, r) => XCOLS.forEach((c, ci) => {
      const ref = X.utils.encode_cell({ r: r + 1, c: ci }), cell = ws[ref]; if (!cell) return;
      if (c[3] === 'p' && cell.t === 'n') cell.z = '#,##0.00';
      if (c[3] === 'l') { const u = String(cell.v || ''); if (/^https:\/\//.test(u)) { cell.l = { Target: u }; cell.v = c[4]; } else { cell.v = ''; } }
    }));
    ws['!cols'] = XCOLS.map(c => ({ wch: c[2] })); ws['!autofilter'] = { ref: ws['!ref'] };
    const col = name => X.utils.encode_col(XCOLS.findIndex(c => c[0] === name));
    const F = col('Formato'), B = col('Precio bajo'), M = col('Precio mediano'), H = col('Precio alto'), last = list.length + 1;
    const rng = c => `'Colección'!$${c}$2:$${c}$${last}`;
    const sheet2 = [['Formato', 'Cantidad', `Bajo (${cur})`, `Mediano (${cur})`, `Alto (${cur})`]];
    const fm = [['CD', 'CD'], ['Vinilos', 'Vinilo'], ['Cassettes', 'Cassette'], ['Otros', 'Otro']];
    const ws2 = X.utils.aoa_to_sheet(sheet2);
    fm.forEach(([lab, f], i) => {
      const r = i + 2, a = items.filter(x => fmtOf(x) === f);
      ws2['A' + r] = { t: 's', v: lab };
      ws2['B' + r] = { t: 'n', v: a.length, f: `COUNTIF(${rng(F)},"${f}")` };
      ws2['C' + r] = { t: 'n', v: sumOf(a, pBajo), f: `SUMIF(${rng(F)},"${f}",${rng(B)})`, z: '#,##0.00' };
      ws2['D' + r] = { t: 'n', v: sumOf(a, pMed), f: `SUMIF(${rng(F)},"${f}",${rng(M)})`, z: '#,##0.00' };
      ws2['E' + r] = { t: 'n', v: sumOf(a, pAlto), f: `SUMIF(${rng(F)},"${f}",${rng(H)})`, z: '#,##0.00' };
    });
    ws2.A6 = { t: 's', v: 'Total' };
    ws2.B6 = { t: 'n', v: items.length, f: 'SUM(B2:B5)' };
    ws2.C6 = { t: 'n', v: sumOf(items, pBajo), f: 'SUM(C2:C5)', z: '#,##0.00' };
    ws2.D6 = { t: 'n', v: sumOf(items, pMed), f: 'SUM(D2:D5)', z: '#,##0.00' };
    ws2.E6 = { t: 'n', v: sumOf(items, pAlto), f: 'SUM(E2:E5)', z: '#,##0.00' };
    ws2.A8 = { t: 's', v: 'Valores por unidad sugeridos por Discogs: Bajo = estado Good (G), Mediano = Very Good Plus (VG+), Alto = Near Mint (NM).' };
    ws2['!ref'] = 'A1:E8'; ws2['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 16 }, { wch: 14 }];
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Colección'); X.utils.book_append_sheet(wb, ws2, 'Resumen');
    await deliver(`Mi coleccion de discos ${today()}.xlsx`, X.write(wb, { bookType: 'xlsx', type: 'base64' }), null, 'Exportar colección a Excel');
  } catch (e) { toast('No se pudo generar el Excel.'); }
  finally { btn.disabled = false; }
}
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
async function backup() {
  if (!items.length) { toast('Todavía no hay discos para guardar'); return; }
  await writeNow();
  try { await deliver(`Copia coleccion de discos ${today()}.json`, JSON.stringify({ app: 'MiColeccion', version: 2, fecha: today(), items }, null, 1), 'utf8', 'Copia de seguridad de la colección'); }
  catch (e) { toast('No se pudo crear la copia.'); }
}
async function importFile(f) {
  let inc = [];
  try {
    if (/\.xlsx$/i.test(f.name) || /sheet/.test(f.type)) {
      await loadScript('lib/xlsx.full.min.js');
      const X = window.XLSX, wb = X.read(await f.arrayBuffer(), { type: 'array' });
      const rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const map = { artista: 'artista', artist: 'artista', titulo: 'titulo', title: 'titulo', formato: 'formato', estado: 'estado', ano: 'anio', anio: 'anio', year: 'anio', sello: 'sello', label: 'sello', ndecatalogo: 'catalogo', catalogo: 'catalogo', codigodebarras: 'codigo_barras', barcode: 'codigo_barras', pais: 'pais', genero: 'genero', notas: 'notas', notasyobservaciones: 'notas', observaciones: 'notas', fuente: 'fuente', discogsfuente: 'fuente', agregado: 'agregado', moneda: 'moneda', preciobajo: 'pG', preciomediano: 'pVG+', precioalto: 'pNM', masbaratoalaventa: 'min_venta' };
      inc = rows.map(r => {
        const o = {}, sug = {};
        for (const [h, v] of Object.entries(r)) { const k = map[norm(h)]; if (!k) continue; if (k[0] === 'p' && k !== 'pais') { const n = num(v); if (n != null) sug[k.slice(1)] = n; } else o[k] = String(v ?? '').trim(); }
        if (Object.keys(sug).length) o.sug = sug;
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(o.agregado || '')) o.agregado = o.agregado.slice(6) + '-' + o.agregado.slice(3, 5) + '-' + o.agregado.slice(0, 2);
        return o;
      }).filter(o => o.artista || o.titulo);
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
$('f_artista').addEventListener('input', updateYtm);
$('f_titulo').addEventListener('input', updateYtm);
$('f_estado').addEventListener('change', renderPrices);
$('bprice').addEventListener('click', () => { if (!S.token) { openSettings(); return; } if (draft) { for (const k of KEYS) draft[k] = $('f_' + k).value.trim(); priceForDraft(); } });
$('form').addEventListener('submit', e => { e.preventDefault(); save(); });
$('save').addEventListener('click', save);
$('discard').addEventListener('click', closeReview);
$('del').addEventListener('click', del);
$('q').addEventListener('input', () => { S.q = $('q').value; shownMax = 150; render(); });
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { setChip(b.dataset.f); shownMax = 150; render(); } });
$('list').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; const x = items.find(i => i.id === b.dataset.id); if (x) { hideRes(); openReview({ ...x }); } });
$('more').addEventListener('click', () => { shownMax += 150; render(); });
$('xlsx').addEventListener('click', exportXlsx);
$('bprices').addEventListener('click', bulkPrices);
$('bbak').addEventListener('click', backup);
$('bimp').addEventListener('click', () => $('impin').click());
$('impin').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
$('bset').addEventListener('click', openSettings);
$('setno').addEventListener('click', () => { $('set').hidden = true; });
$('setok').addEventListener('click', () => { S.token = $('tok').value.trim(); setLS('discogs', S.token); $('set').hidden = true; render(); if (draft) renderPrices(); toast(S.token ? 'Listo: busco en Discogs y traigo precios' : 'Listo: busco solo en MusicBrainz'); });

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
  if (APP) { try { APP.addListener('backButton', onBack); APP.addListener('pause', () => { writeNow(); }); } catch (e) {} }
  await loadData();
  loaded = true; render();
})();
})();
