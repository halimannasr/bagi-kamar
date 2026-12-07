/**
 * Mesin pembagian kamar asrama.
 *
 * students: [{ id, name, sem, gender: 'L' | 'P' }]
 * options:
 *   capacity    kapasitas per kamar (default 12)
 *   roomCount   jumlah kamar; kosong = ceil(jumlah / kapasitas)
 *   ketuaSem    semester asal ketua kamar (mis. 5 atau 6)
 *   mursyidSem  semester asal mursyid kamar (mis. 7 atau 8)
 *   roomNames   daftar nama kamar (opsional; sisanya pakai nomor)
 *   previous    [[nama, nama, ...], ...] penghuni kamar semester lalu, untuk menghindari teman sekamar yang sama
 *   seed        angka acak; beda seed = susunan berbeda
 */

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const normName = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Nama kamar: dari daftar nama, atau "<awalan> <nomor>". */
export function roomName(i, { roomNames = [], prefix = 'Kamar', start = 1 } = {}) {
  const n = roomNames[i];
  if (n && n.trim()) return n.trim();
  return `${prefix ? prefix + ' ' : ''}${start + i}`.trim();
}

export function allocate(students, options = {}) {
  const {
    capacity = 12, roomCount, ketuaSem, mursyidSem,
    roomNames = [], prefix = 'Kamar', start = 1, previous = [], seed = 1, avoidIterations = 20000,
  } = options;
  const rand = rng(seed);
  const n = students.length;
  const R = Math.max(1, roomCount || Math.ceil(n / Math.max(1, capacity)));
  const rooms = Array.from({ length: R }, (_, i) => ({
    id: `r${i + 1}`,
    name: roomName(i, { roomNames, prefix, start }),
    members: [],
    ketua: null,
    mursyid: null,
  }));
  const bySem = new Map();
  for (const s of students) {
    if (!bySem.has(s.sem)) bySem.set(s.sem, []);
    bySem.get(s.sem).push(s);
  }
  for (const [k, v] of bySem) bySem.set(k, shuffle(v, rand));

  const roomOrder = shuffle(rooms.map((_, i) => i), rand);
  const warnings = [];

  // 1. Mursyid dan ketua: satu per kamar, diambil dari semester yang ditentukan.
  const takeLeaders = (sem, role) => {
    if (sem == null || !bySem.has(sem)) {
      if (sem != null) warnings.push({ type: `no-${role}`, missing: R });
      return;
    }
    const pool = bySem.get(sem);
    let given = 0;
    for (const ri of roomOrder) {
      if (!pool.length) break;
      const s = pool.shift();
      rooms[ri].members.push(s.id);
      rooms[ri][role] = s.id;
      given++;
    }
    if (given < R) warnings.push({ type: `no-${role}`, missing: R - given });
  };
  takeLeaders(mursyidSem, 'mursyid');
  takeLeaders(ketuaSem, 'ketua');

  // 2. Sisanya disebar per semester supaya komposisi tiap kamar seimbang.
  const semCount = rooms.map(() => new Map());
  const semOf = new Map(students.map((s) => [s.id, s.sem]));
  rooms.forEach((r, ri) => r.members.forEach((id) => {
    const m = semCount[ri];
    m.set(semOf.get(id), (m.get(semOf.get(id)) || 0) + 1);
  }));
  // Semester dengan jumlah terbanyak dibagikan lebih dulu.
  const semOrder = [...bySem.keys()].sort((a, b) => bySem.get(b).length - bySem.get(a).length);
  for (const sem of semOrder) {
    for (const s of bySem.get(sem)) {
      let best = -1;
      let bestKey = null;
      for (const ri of roomOrder) {
        const r = rooms[ri];
        const full = r.members.length >= capacity ? 1 : 0;
        const key = [full, semCount[ri].get(sem) || 0, r.members.length, rand()];
        if (!bestKey || cmp(key, bestKey) < 0) { best = ri; bestKey = key; }
      }
      rooms[best].members.push(s.id);
      semCount[best].set(sem, (semCount[best].get(sem) || 0) + 1);
    }
  }
  if (n > R * capacity) warnings.push({ type: 'over-capacity', extra: n - R * capacity });

  // 3. Kurangi pasangan yang sudah sekamar semester lalu (tukar sesama semester, bukan pengurus).
  let repeatPairs = 0;
  if (previous.length) {
    const nameOf = new Map(students.map((s) => [s.id, normName(s.name)]));
    const prevRoom = new Map();
    previous.forEach((names, i) => names.forEach((nm) => prevRoom.set(normName(nm), i)));
    const pr = (id) => prevRoom.get(nameOf.get(id));
    const roomCost = (r) => {
      const counts = new Map();
      for (const id of r.members) {
        const p = pr(id);
        if (p != null) counts.set(p, (counts.get(p) || 0) + 1);
      }
      let c = 0;
      for (const v of counts.values()) c += (v * (v - 1)) / 2;
      return c;
    };
    const movable = rooms.map((r) => r.members.filter((id) => id !== r.ketua && id !== r.mursyid));
    const costs = rooms.map(roomCost);
    for (let it = 0; it < avoidIterations; it++) {
      const a = Math.floor(rand() * R);
      const b = Math.floor(rand() * R);
      if (a === b || !movable[a].length || !movable[b].length) continue;
      const ia = Math.floor(rand() * movable[a].length);
      const x = movable[a][ia];
      const sameSem = movable[b].map((y, i) => [y, i]).filter(([y]) => semOf.get(y) === semOf.get(x));
      if (!sameSem.length) continue;
      const [y, ib] = sameSem[Math.floor(rand() * sameSem.length)];
      if (pr(x) == null && pr(y) == null) continue;
      swapMember(rooms[a], x, y); swapMember(rooms[b], y, x);
      const ca = roomCost(rooms[a]); const cb = roomCost(rooms[b]);
      if (ca + cb <= costs[a] + costs[b]) {
        costs[a] = ca; costs[b] = cb;
        movable[a][ia] = y; movable[b][ib] = x;
      } else {
        swapMember(rooms[a], y, x); swapMember(rooms[b], x, y);
      }
    }
    repeatPairs = costs.reduce((s, c) => s + c, 0);
  }

  return { rooms, warnings, repeatPairs };
}

function swapMember(room, from, to) {
  const i = room.members.indexOf(from);
  if (i >= 0) room.members[i] = to;
}

function cmp(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Hitung pasangan yang sudah sekamar semester lalu. */
export function countRepeats(rooms, students, previous) {
  const nameOf = new Map(students.map((s) => [s.id, normName(s.name)]));
  const prevRoom = new Map();
  previous.forEach((names, i) => names.forEach((nm) => prevRoom.set(normName(nm), i)));
  let c = 0;
  for (const r of rooms) {
    const counts = new Map();
    for (const id of r.members) {
      const p = prevRoom.get(nameOf.get(id));
      if (p != null) counts.set(p, (counts.get(p) || 0) + 1);
    }
    for (const v of counts.values()) c += (v * (v - 1)) / 2;
  }
  return c;
}

/** Periksa susunan: kapasitas, ketua, mursyid, nama ganda. */
export function checkRooms(rooms, students, { capacity = 12, ketuaSem, mursyidSem } = {}) {
  const semOf = new Map(students.map((s) => [s.id, s.sem]));
  const issues = [];
  const seen = new Map();
  for (const r of rooms) {
    if (r.members.length > capacity) issues.push({ type: 'over', roomId: r.id, n: r.members.length });
    if (ketuaSem != null && !r.ketua) issues.push({ type: 'no-ketua', roomId: r.id });
    if (mursyidSem != null && !r.mursyid) issues.push({ type: 'no-mursyid', roomId: r.id });
    if (r.ketua && !r.members.includes(r.ketua)) issues.push({ type: 'ketua-outside', roomId: r.id });
    if (r.mursyid && !r.members.includes(r.mursyid)) issues.push({ type: 'mursyid-outside', roomId: r.id });
    for (const id of r.members) {
      if (seen.has(id)) issues.push({ type: 'duplicate', roomId: r.id, studentId: id });
      seen.set(id, r.id);
    }
  }
  const unassigned = students.filter((s) => !seen.has(s.id));
  for (const s of unassigned) issues.push({ type: 'unassigned', studentId: s.id });
  return { issues, semOf };
}

/** Ubah teks tempelan (satu nama per baris) jadi daftar nama bersih tanpa duplikat. */
export function parseNames(text) {
  const out = [];
  const seen = new Set();
  for (let line of String(text || '').split(/\r?\n/)) {
    line = line.replace(/^\s*\d+[.)]\s*/, '').split('\t')[0].trim();
    if (!line) continue;
    const k = normName(line);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(line);
  }
  return out;
}
