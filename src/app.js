import { allocate, checkRooms, parseNames, roomName, normName } from './allocator.js';
import { t as tr, LANGS } from './i18n.js';
import { SAHABIYAH, sampleStudents } from './sample.js';

const STORE_KEY = 'bagi-kamar:v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const SEM_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#84cc16'];

const TERMS = {
  ganjil: { semesters: [1, 3, 5, 7], ketuaSem: 5, mursyidSem: 7 },
  genap: { semesters: [2, 4, 6, 8], ketuaSem: 6, mursyidSem: 8 },
};

function emptyData() {
  return {
    settings: { institution: '', title: '', term: 'ganjil', ...TERMS.ganjil, capacity: 12, avoid: true },
    dorms: {
      L: { naming: 'number', prefix: 'Kamar', start: 1, names: [], roomCount: null },
      P: { naming: 'names', prefix: 'Kamar', start: 1, names: [...SAHABIYAH], roomCount: null },
    },
    students: [],
    result: { L: null, P: null },
    history: [],
  };
}

// ---------- state ----------
let D = emptyData();
let lang = 'id';
let tab = 'students';
let gender = 'L';
let query = '';
let started = false;
const undoStack = [];

try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  if (saved?.data) {
    const e = emptyData();
    D = { ...e, ...saved.data, settings: { ...e.settings, ...saved.data.settings }, dorms: { ...e.dorms, ...saved.data.dorms } };
    started = true;
  }
  if (saved?.lang && LANGS[saved.lang]) lang = saved.lang;
  if (saved?.tab) tab = saved.tab;
  if (saved?.gender) gender = saved.gender;
} catch { /* penyimpanan tidak tersedia */ }

const t = (k, v) => tr(lang, k, v);
const persist = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ data: D, lang, tab, gender })); } catch { /* abaikan */ } };
function commit(fn) {
  undoStack.push(JSON.stringify(D));
  if (undoStack.length > 50) undoStack.shift();
  fn();
  persist();
  render();
}
function undo() { const p = undoStack.pop(); if (!p) return; D = JSON.parse(p); persist(); render(); }

let toastTimer;
function toast(msg, kind = 'info') {
  queueMicrotask(() => showToast(msg, kind));
}
function showToast(msg, kind) {
  const el = $('#toast'); if (!el) return;
  el.textContent = msg; el.className = `toast show ${kind}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = 'toast'; }, 4500);
}
function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- helpers ----------
const semColor = (sem) => SEM_COLORS[(D.settings.semesters.indexOf(sem) + 8) % 8] || '#9ca3af';
const studentsOf = (g) => D.students.filter((s) => s.gender === g);
const suggestedRooms = (g) => Math.max(1, Math.ceil(studentsOf(g).length / Math.max(1, D.settings.capacity)));
const roomCountOf = (g) => D.dorms[g].roomCount || suggestedRooms(g);

function setNames(g, sem, text) {
  const names = parseNames(text);
  const existing = new Map(D.students.filter((s) => s.gender === g && s.sem === sem).map((s) => [normName(s.name), s]));
  const kept = names.map((nm) => existing.get(normName(nm)) ? { ...existing.get(normName(nm)), name: nm } : { id: uid(), name: nm, sem, gender: g });
  const keptIds = new Set(kept.map((s) => s.id));
  const removed = [...existing.values()].filter((s) => !keptIds.has(s.id)).map((s) => s.id);
  D.students = [...D.students.filter((s) => !(s.gender === g && s.sem === sem)), ...kept];
  const rooms = D.result[g];
  if (rooms) {
    const rm = new Set(removed);
    for (const r of rooms) {
      r.members = r.members.filter((id) => !rm.has(id));
      if (rm.has(r.ketua)) r.ketua = null;
      if (rm.has(r.mursyid)) r.mursyid = null;
    }
  }
}

function runAllocate(g, { quiet = false } = {}) {
  const S = studentsOf(g);
  if (!S.length) return;
  const dorm = D.dorms[g];
  const prev = D.settings.avoid && D.history.length ? D.history[D.history.length - 1][g] || [] : [];
  const res = allocate(S, {
    capacity: D.settings.capacity,
    roomCount: dorm.roomCount || undefined,
    ketuaSem: D.settings.ketuaSem ?? undefined,
    mursyidSem: D.settings.mursyidSem ?? undefined,
    roomNames: dorm.naming === 'names' ? dorm.names : [],
    prefix: dorm.prefix, start: dorm.start,
    previous: prev,
    seed: Math.floor(Math.random() * 1e9),
  });
  D.result[g] = res.rooms;
  if (!quiet) {
    let msg = '✓ ' + t('allocated', { n: S.length, r: res.rooms.length });
    if (prev.length) msg += ' · ' + t('repeats', { n: res.repeatPairs });
    toast(msg, 'ok');
  }
}

function renameRoomsFromSettings(g) {
  const rooms = D.result[g];
  if (!rooms) return;
  const dorm = D.dorms[g];
  rooms.forEach((r, i) => { if (!r.customName) r.name = roomName(i, { roomNames: dorm.naming === 'names' ? dorm.names : [], prefix: dorm.prefix, start: dorm.start }); });
}

// ---------- render ----------
function render() {
  document.documentElement.lang = lang;
  document.documentElement.dir = LANGS[lang].dir;
  document.title = `${t('appName')}${D.settings.institution ? ' · ' + D.settings.institution : ''}`;
  const tabs = [['students', t('tabStudents')], ['rooms', t('tabRooms')], ['result', t('tabResult')]];
  $('#app').innerHTML = `
    <header class="topbar no-print">
      <div class="brand"><span class="logo" aria-hidden="true">🛏</span><div><b>${t('appName')}</b><small>${t('tagline')}</small></div></div>
      <nav class="tabs" role="tablist">${tabs.map(([k, l], i) => `<button role="tab" class="tab ${tab === k ? 'active' : ''}" data-tab="${k}"><span class="step">${i + 1}</span>${l}</button>`).join('')}</nav>
      <div class="top-actions">
        <button class="ghost" data-act="undo" ${undoStack.length ? '' : 'disabled'}>↶ ${t('undo')}</button>
        <select class="lang" aria-label="Language">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === lang ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      </div>
    </header>
    <main>${!started && !D.students.length ? viewWelcome() : tab === 'students' ? viewStudents() : tab === 'rooms' ? viewRooms() : viewResult()}</main>
    <footer class="foot no-print">${t('savedLocal')} · ${t('footer')}</footer>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>
    <div id="modal" hidden></div>`;
  bindPerRender();
}

function genderSwitch() {
  return `<div class="seg gender" role="group">
    ${['L', 'P'].map((g) => `<button class="${gender === g ? 'on' : ''} ${g}" data-gender="${g}">${g === 'L' ? '👳 ' + t('putra') : '🧕 ' + t('putri')} <span class="n">${studentsOf(g).length}</span></button>`).join('')}
  </div>`;
}

function viewWelcome() {
  return `<section class="welcome card">
    <div class="hero-ico">🛏</div>
    <h1>${t('welcomeTitle')}</h1><p>${t('welcomeText')}</p>
    <div class="welcome-actions">
      <button class="primary big" data-act="sample">✨ ${t('trySample')}</button>
      <button class="big" data-act="start">${t('startEmpty')}</button>
    </div></section>`;
}

function viewStudents() {
  const s = D.settings;
  return `
  <section class="bar no-print">
    ${genderSwitch()}
    <div class="seg" role="group" title="${esc(t('termHint'))}">
      <span class="seg-label">${t('term')}</span>
      ${['ganjil', 'genap'].map((k) => `<button class="${s.term === k ? 'on' : ''}" data-term="${k}">${t(k)}</button>`).join('')}
    </div>
  </section>
  <p class="hint">${t('studentsHint')}</p>
  <div class="sem-grid">
    ${s.semesters.map((sem) => {
      const list = D.students.filter((x) => x.gender === gender && x.sem === sem);
      const roles = [sem === s.ketuaSem ? `<span class="tag ketua">★ ${t('ketua')}</span>` : '', sem === s.mursyidSem ? `<span class="tag mursyid">◆ ${t('mursyid')}</span>` : ''].join('');
      return `<section class="card sem-card" style="--sc:${semColor(sem)}">
        <header><span class="dot"></span><h3>${t('sem')} ${sem}</h3>${roles}<span class="count">${list.length} ${t('people')}</span></header>
        <textarea data-sem="${sem}" rows="12" placeholder="${esc(t('pasteNames'))}" spellcheck="false">${esc(list.map((x) => x.name).join('\n'))}</textarea>
      </section>`;
    }).join('')}
  </div>
  <div class="cta"><span class="muted">${t('total')}: <b>${studentsOf(gender).length}</b> ${t('students')} → ${roomCountOf(gender)} ${t('rooms')}</span>
    <button class="primary big" data-act="go-allocate">🎲 ${t('allocate')}</button></div>`;
}

function viewRooms() {
  const s = D.settings;
  const dorm = D.dorms[gender];
  const semOpts = (val) => `<option value="">${t('none')}</option>` + Array.from({ length: 8 }, (_, i) => i + 1).map((n) => `<option value="${n}" ${val === n ? 'selected' : ''}>${n}</option>`).join('');
  return `
  <section class="bar no-print">${genderSwitch()}</section>
  <div class="rooms-settings">
    <section class="card">
      <h2>${gender === 'L' ? t('dormL') : t('dormP')}</h2>
      <fieldset class="field"><legend>${t('naming')}</legend>
        <div class="seg">${['number', 'names'].map((k) => `<button class="${dorm.naming === k ? 'on' : ''}" data-naming="${k}">${k === 'number' ? '🔢 ' + t('byNumber') : '🏷 ' + t('byName')}</button>`).join('')}</div>
      </fieldset>
      <div class="two">
        <label class="field"><span>${t('prefix')}</span><input data-dorm="prefix" value="${esc(dorm.prefix)}"></label>
        <label class="field"><span>${t('startAt')}</span><input type="number" min="0" data-dorm="start" value="${dorm.start}"></label>
      </div>
      ${dorm.naming === 'names' ? `<label class="field"><span>${t('roomNames')}</span>
        <textarea data-dorm="names" rows="10">${esc(dorm.names.join('\n'))}</textarea><small class="muted">${t('roomNamesHint')} (${dorm.names.length})</small></label>` : ''}
      <div class="preview">${Array.from({ length: Math.min(roomCountOf(gender), 12) }, (_, i) => `<span class="pill">${esc(roomName(i, { roomNames: dorm.naming === 'names' ? dorm.names : [], prefix: dorm.prefix, start: dorm.start }))}</span>`).join('')}${roomCountOf(gender) > 12 ? '<span class="pill muted">…</span>' : ''}</div>
    </section>
    <section class="card">
      <div class="two">
        <label class="field"><span>${t('capacity')}</span><input type="number" min="1" max="100" data-set="capacity" value="${s.capacity}"></label>
        <label class="field"><span>${t('roomCount')} <small class="muted">(${t('suggested')}: ${suggestedRooms(gender)})</small></span><input type="number" min="1" placeholder="${t('auto')}" data-dorm="roomCount" value="${dorm.roomCount || ''}"></label>
      </div>
      <div class="two">
        <label class="field"><span>★ ${t('ketuaFrom')}</span><select data-set="ketuaSem">${semOpts(s.ketuaSem)}</select></label>
        <label class="field"><span>◆ ${t('mursyidFrom')}</span><select data-set="mursyidSem">${semOpts(s.mursyidSem)}</select></label>
      </div>
      <p class="hint">${t('termHint')}</p>
      <label class="field"><span>${t('institution')}</span><input data-set="institution" value="${esc(s.institution)}"></label>
      <label class="field"><span>${t('title')}</span><input data-set="title" value="${esc(s.title)}"></label>
      <div class="row-actions wrap">
        <button data-act="save-file">💾 ${t('saveFile')}</button>
        <label class="btn">📂 ${t('openFile')}<input type="file" accept=".json" data-file hidden></label>
        <button class="ghost danger" data-act="reset">${t('reset')}</button>
      </div>
    </section>
  </div>
  <div class="cta"><button class="primary big" data-act="go-allocate">🎲 ${t('allocate')}</button></div>`;
}

function viewResult() {
  const s = D.settings;
  const S = studentsOf(gender);
  const rooms = D.result[gender];
  const head = `<section class="bar no-print">
      ${genderSwitch()}
      <button class="primary" data-act="allocate">🎲 ${rooms ? t('reshuffle') : t('allocate')}</button>
      ${D.history.length ? `<label class="check"><input type="checkbox" data-avoid ${s.avoid ? 'checked' : ''}> ${t('avoid')}</label>` : ''}
      <input class="search" type="search" placeholder="${t('search')}" value="${esc(query)}" data-search>
      <span class="spacer"></span>
      ${rooms ? `<button data-act="print">🖨 ${t('print')}</button><button class="ghost" data-act="csv">${t('exportCsv')}</button>
      <button class="ghost" data-act="history" title="${esc(t('historySaved'))}">🕘 ${t('saveHistory')}</button>` : ''}
    </section>`;
  if (!S.length) return head + `<section class="card empty">${t('noStudents')} <button data-tab="students">${t('tabStudents')}</button></section>`;
  if (!rooms) return head + `<section class="card empty">${t('notYet')}</section>`;

  const byId = new Map(S.map((x) => [x.id, x]));
  const { issues } = checkRooms(rooms, S, { capacity: s.capacity, ketuaSem: s.ketuaSem, mursyidSem: s.mursyidSem });
  const issueByRoom = new Map();
  for (const i of issues) if (i.roomId) { if (!issueByRoom.has(i.roomId)) issueByRoom.set(i.roomId, []); issueByRoom.get(i.roomId).push(i.type); }
  const unassigned = issues.filter((i) => i.type === 'unassigned').map((i) => byId.get(i.studentId)).filter(Boolean);
  const q = normName(query);
  const nWarn = [...issueByRoom.values()].length + (unassigned.length ? 1 : 0);
  const legend = s.semesters.map((sem) => `<span class="leg"><i style="background:${semColor(sem)}"></i>${t('semShort')} ${sem}</span>`).join('');

  const cards = rooms.map((r, ri) => {
    const members = [...r.members].map((id) => byId.get(id)).filter(Boolean)
      .sort((a, b) => (b.id === r.mursyid) - (a.id === r.mursyid) || (b.id === r.ketua) - (a.id === r.ketua) || b.sem - a.sem || a.name.localeCompare(b.name));
    const comp = s.semesters.map((sem) => [sem, members.filter((m) => m.sem === sem).length]).filter(([, n]) => n);
    const probs = issueByRoom.get(r.id) || [];
    const over = members.length > s.capacity;
    const match = q && members.some((m) => normName(m.name).includes(q));
    return `<article class="room ${probs.length ? 'warn' : ''} ${q && !match ? 'dim' : ''}" data-room="${ri}">
      <header>
        <h3 class="rname" data-rename="${ri}" title="${esc(t('renameRoom'))}">${esc(r.name)}</h3>
        <span class="cap ${over ? 'over' : members.length === s.capacity ? 'full' : ''}">${members.length}/${s.capacity}</span>
      </header>
      <div class="compbar">${comp.map(([sem, n]) => `<i style="flex:${n};background:${semColor(sem)}" title="${t('semShort')} ${sem}: ${n}"></i>`).join('')}</div>
      <ul class="members">${members.map((m) => {
        const role = m.id === r.mursyid ? 'mursyid' : m.id === r.ketua ? 'ketua' : '';
        return `<li draggable="true" data-sid="${m.id}" class="${role} ${q && normName(m.name).includes(q) ? 'hit' : ''}">
          <span class="sem" style="background:${semColor(m.sem)}">${m.sem}</span>
          <span class="nm">${esc(m.name)}</span>
          ${role ? `<span class="tag ${role}">${role === 'ketua' ? '★ ' + t('ketua') : '◆ ' + t('mursyid')}</span>` : ''}
        </li>`;
      }).join('')}</ul>
      ${probs.length ? `<footer class="probs">⚠ ${probs.map((p) => ({ 'no-ketua': t('wNoKetua'), 'no-mursyid': t('wNoMursyid'), over: t('wOver') }[p] || p)).join(' · ')}</footer>` : ''}
    </article>`;
  }).join('');

  return head + `
  <section class="summary no-print">
    <span>${S.length} ${t('students')} · ${rooms.length} ${t('rooms')}</span>
    <span class="legend">${legend}</span>
    <span class="badge ${nWarn ? 'bad' : 'ok'}">${nWarn ? `⚠ ${nWarn} ${t('warnings')}` : `✓ ${t('allGood')}`}</span>
  </section>
  <p class="hint no-print">${t('dragHint')}</p>
  ${unassigned.length ? `<section class="tray no-print">${unassigned.map((m) => `<span class="chip" draggable="true" data-sid="${m.id}"><span class="sem" style="background:${semColor(m.sem)}">${m.sem}</span>${esc(m.name)}</span>`).join('')}</section>` : ''}
  <div class="print-head">
    ${s.institution ? `<div class="inst">${esc(s.institution)}</div>` : ''}
    <h1>${esc(s.title || t('appName'))} — ${gender === 'L' ? t('dormL') : t('dormP')}</h1>
  </div>
  <section class="rooms-grid">${cards}</section>`;
}

// ---------- modal ----------
function openModal(html, mount) {
  const root = $('#modal');
  root.innerHTML = `<div class="modal-backdrop" data-close></div><div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  root.hidden = false;
  root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', closeModal));
  mount?.(root.querySelector('.modal'));
}
function closeModal() { const m = $('#modal'); if (m) { m.hidden = true; m.innerHTML = ''; } }

function studentMenu(sid) {
  const rooms = D.result[gender];
  const ri = rooms.findIndex((r) => r.members.includes(sid));
  const st = D.students.find((x) => x.id === sid);
  const r = rooms[ri];
  openModal(`
    <h2><span class="sem" style="background:${semColor(st.sem)}">${st.sem}</span> ${esc(st.name)}</h2>
    <p class="muted">${esc(r?.name || '')}</p>
    <div class="menu">
      <button data-role="ketua" ${r?.ketua === sid ? 'disabled' : ''}>★ ${t('makeKetua')}</button>
      <button data-role="mursyid" ${r?.mursyid === sid ? 'disabled' : ''}>◆ ${t('makeMursyid')}</button>
      ${r && (r.ketua === sid || r.mursyid === sid) ? `<button data-role="none">${t('removeRole')}</button>` : ''}
    </div>
    <label class="field"><span>${t('moveTo')}</span>
      <select data-move>${rooms.map((x, i) => `<option value="${i}" ${i === ri ? 'selected' : ''}>${esc(x.name)} (${x.members.length}/${D.settings.capacity})</option>`).join('')}</select></label>
    <div class="modal-actions"><button class="primary" data-close>${t('close')}</button></div>`,
  (m) => {
    m.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', () => {
      closeModal();
      commit(() => {
        const room = D.result[gender][ri];
        const role = b.dataset.role;
        if (role === 'none') { if (room.ketua === sid) room.ketua = null; if (room.mursyid === sid) room.mursyid = null; return; }
        if (room.ketua === sid) room.ketua = null;
        if (room.mursyid === sid) room.mursyid = null;
        room[role] = sid;
      });
    }));
    m.querySelector('[data-move]').addEventListener('change', (e) => { closeModal(); moveStudent(sid, +e.target.value); });
  });
}

function moveStudent(sid, toIdx) {
  commit(() => {
    const rooms = D.result[gender];
    for (const r of rooms) {
      const i = r.members.indexOf(sid);
      if (i >= 0) { r.members.splice(i, 1); if (r.ketua === sid) r.ketua = null; if (r.mursyid === sid) r.mursyid = null; }
    }
    rooms[toIdx].members.push(sid);
  });
}

function renameRoom(ri) {
  const r = D.result[gender][ri];
  openModal(`<h2>${t('room')}</h2><label class="field"><span>${t('name')}</span><input class="rn" value="${esc(r.name)}"></label>
    <div class="modal-actions"><button class="ghost" data-close>✕</button><button class="primary" data-ok>✓</button></div>`,
  (m) => {
    const inp = m.querySelector('.rn'); inp.focus(); inp.select();
    const ok = () => { const v = inp.value.trim(); closeModal(); if (v) commit(() => { r.name = v; r.customName = true; }); };
    m.querySelector('[data-ok]').addEventListener('click', ok);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
  });
}

// ---------- export ----------
function exportCsv() {
  const lines = [[t('room'), t('name'), t('sem'), t('role')].join(',')];
  const byId = new Map(D.students.map((s) => [s.id, s]));
  for (const g of ['L', 'P']) {
    for (const r of D.result[g] || []) {
      for (const id of r.members) {
        const s = byId.get(id); if (!s) continue;
        const role = id === r.mursyid ? t('mursyid') : id === r.ketua ? t('ketua') : t('member');
        lines.push([`${g === 'L' ? t('dormL') : t('dormP')} - ${r.name}`, s.name, s.sem, role].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
      }
    }
  }
  download('pembagian-kamar.csv', '﻿' + lines.join('\n'), 'text/csv;charset=utf-8');
}

// ---------- events ----------
function bindPerRender() {
  const app = $('#app');
  app.querySelector('.lang')?.addEventListener('change', (e) => { lang = e.target.value; persist(); render(); });

  app.querySelectorAll('textarea[data-sem]').forEach((ta) => ta.addEventListener('change', () => {
    commit(() => setNames(gender, +ta.dataset.sem, ta.value));
  }));
  app.querySelectorAll('[data-dorm]').forEach((inp) => inp.addEventListener('change', () => commit(() => {
    const dorm = D.dorms[gender];
    const k = inp.dataset.dorm;
    if (k === 'names') dorm.names = inp.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    else if (k === 'start') dorm.start = Math.max(0, Math.round(+inp.value || 0));
    else if (k === 'roomCount') dorm.roomCount = Math.max(0, Math.round(+inp.value || 0)) || null;
    else dorm[k] = inp.value;
    renameRoomsFromSettings(gender);
  })));
  app.querySelectorAll('[data-set]').forEach((inp) => inp.addEventListener('change', () => commit(() => {
    const k = inp.dataset.set;
    if (k === 'capacity') D.settings.capacity = Math.max(1, Math.round(+inp.value || 12));
    else if (k === 'ketuaSem' || k === 'mursyidSem') D.settings[k] = inp.value ? +inp.value : null;
    else D.settings[k] = inp.value;
  })));
  app.querySelector('[data-file]')?.addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.students)) throw new Error();
      const el = emptyData();
      commit(() => { D = { ...el, ...data, settings: { ...el.settings, ...data.settings }, dorms: { ...el.dorms, ...data.dorms } }; });
      started = true; toast('✓ ' + f.name, 'ok');
    } catch { toast('✕ ' + f.name, 'warn'); }
  });
  app.querySelector('[data-avoid]')?.addEventListener('change', (e) => { D.settings.avoid = e.target.checked; persist(); });
  const search = app.querySelector('[data-search]');
  search?.addEventListener('input', () => {
    query = search.value; const pos = search.selectionStart; render();
    const s2 = $('#app [data-search]'); s2.focus(); s2.setSelectionRange(pos, pos);
  });

  // seret-lepas
  app.querySelectorAll('[draggable][data-sid]').forEach((el) => el.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', el.dataset.sid); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging');
  }));
  app.querySelectorAll('.room').forEach((card) => {
    card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('over'); });
    card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('over'); });
    card.addEventListener('drop', (e) => {
      e.preventDefault(); card.classList.remove('over');
      const sid = e.dataTransfer.getData('text/plain');
      const to = +card.dataset.room;
      if (sid && !D.result[gender][to].members.includes(sid)) moveStudent(sid, to);
    });
  });
}

// Satu listener klik untuk semua tombol (dipasang sekali).
$('#app').addEventListener('click', (e) => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) { tab = tabBtn.dataset.tab; persist(); render(); window.scrollTo(0, 0); return; }
  const g = e.target.closest('[data-gender]');
  if (g) { gender = g.dataset.gender; persist(); render(); return; }
  const term = e.target.closest('[data-term]');
  if (term) {
    commit(() => {
      const k = term.dataset.term;
      const old = D.settings.semesters;
      Object.assign(D.settings, { term: k, ...TERMS[k] });
      // pindahkan nama dari semester lama ke semester baru sesuai urutan (1→2, 3→4, ...)
      const map = new Map(old.map((s, i) => [s, D.settings.semesters[i]]));
      D.students = D.students.map((s) => ({ ...s, sem: map.get(s.sem) ?? s.sem }));
      D.result = { L: null, P: null };
    });
    return;
  }
  const naming = e.target.closest('[data-naming]');
  if (naming) { commit(() => { D.dorms[gender].naming = naming.dataset.naming; renameRoomsFromSettings(gender); }); return; }
  const rn = e.target.closest('[data-rename]');
  if (rn) { renameRoom(+rn.dataset.rename); return; }
  const li = e.target.closest('.members li[data-sid]');
  if (li) { studentMenu(li.dataset.sid); return; }

  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'undo') undo();
  else if (act === 'sample') {
    const smp = sampleStudents();
    commit(() => {
      D = emptyData();
      D.settings.institution = 'Ma\'had Contoh';
      D.settings.title = 'Pembagian Kamar Semester Ganjil 2026/2027';
      for (const gg of ['L', 'P']) for (const [sem, names] of Object.entries(smp[gg])) setNames(gg, +sem, names.join('\n'));
      runAllocate('L', { quiet: true }); runAllocate('P', { quiet: true });
    });
    started = true; tab = 'result'; persist(); render();
    toast('✓ ' + t('trySample'), 'ok');
  } else if (act === 'start') { started = true; tab = 'students'; persist(); render(); }
  else if (act === 'go-allocate') { commit(() => runAllocate(gender)); tab = 'result'; persist(); render(); window.scrollTo(0, 0); }
  else if (act === 'allocate') commit(() => runAllocate(gender));
  else if (act === 'print') window.print();
  else if (act === 'csv') exportCsv();
  else if (act === 'history') {
    const byId = new Map(D.students.map((s) => [s.id, s.name]));
    commit(() => {
      D.history.push({
        label: D.settings.title || new Date().toISOString().slice(0, 10),
        date: new Date().toISOString(),
        L: (D.result.L || []).map((r) => r.members.map((id) => byId.get(id))),
        P: (D.result.P || []).map((r) => r.members.map((id) => byId.get(id))),
      });
      D.settings.avoid = true;
    });
    toast('🕘 ' + t('historySaved'), 'ok');
  } else if (act === 'save-file') download(`bagi-kamar-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(D, null, 2), 'application/json');
  else if (act === 'reset') { if (confirm(t('resetConfirm'))) { commit(() => { D = emptyData(); }); started = false; render(); } }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) { e.preventDefault(); undo(); }
});

render();
