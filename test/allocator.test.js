import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocate, checkRooms, countRepeats, parseNames, roomName } from '../src/allocator.js';

function students(counts, gender = 'L') {
  const out = [];
  for (const [sem, n] of Object.entries(counts)) {
    for (let i = 0; i < n; i++) out.push({ id: `${gender}${sem}_${i}`, name: `Santri ${sem}-${i}`, sem: +sem, gender });
  }
  return out;
}

test('500 mahasantri putra: kapasitas, ketua, mursyid terpenuhi', () => {
  const S = students({ 1: 160, 3: 140, 5: 110, 7: 90 });
  const { rooms, warnings } = allocate(S, { capacity: 12, ketuaSem: 5, mursyidSem: 7, seed: 7 });
  assert.equal(rooms.length, Math.ceil(500 / 12));
  const { issues } = checkRooms(rooms, S, { capacity: 12, ketuaSem: 5, mursyidSem: 7 });
  assert.deepEqual(issues, []);
  assert.deepEqual(warnings, []);
  const semOf = new Map(S.map((s) => [s.id, s.sem]));
  for (const r of rooms) {
    assert.equal(semOf.get(r.ketua), 5);
    assert.equal(semOf.get(r.mursyid), 7);
  }
});

test('komposisi semester tiap kamar seimbang (selisih paling banyak 1)', () => {
  const S = students({ 1: 160, 3: 140, 5: 110, 7: 90 });
  const { rooms } = allocate(S, { capacity: 12, ketuaSem: 5, mursyidSem: 7, seed: 3 });
  const semOf = new Map(S.map((s) => [s.id, s.sem]));
  for (const sem of [1, 3, 5, 7]) {
    const per = rooms.map((r) => r.members.filter((id) => semOf.get(id) === sem).length);
    assert.ok(Math.max(...per) - Math.min(...per) <= 1, `sem ${sem}: ${per}`);
  }
  const sizes = rooms.map((r) => r.members.length);
  assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `ukuran: ${sizes}`);
});

test('seed berbeda menghasilkan susunan berbeda (acak ulang)', () => {
  const S = students({ 1: 30, 3: 30, 5: 20, 7: 20 });
  const a = allocate(S, { ketuaSem: 5, mursyidSem: 7, seed: 1 }).rooms.map((r) => r.members.join());
  const b = allocate(S, { ketuaSem: 5, mursyidSem: 7, seed: 2 }).rooms.map((r) => r.members.join());
  assert.notDeepEqual(a, b);
});

test('peringatan bila calon mursyid kurang dari jumlah kamar', () => {
  const S = students({ 1: 60, 3: 40, 5: 30, 7: 5 });
  const { rooms, warnings } = allocate(S, { ketuaSem: 5, mursyidSem: 7 });
  assert.equal(rooms.filter((r) => r.mursyid).length, 5);
  assert.deepEqual(warnings, [{ type: 'no-mursyid', missing: rooms.length - 5 }]);
});

test('semester genap: ketua dari smt 6, mursyid dari smt 8', () => {
  const S = students({ 2: 40, 4: 40, 6: 20, 8: 20 }, 'P');
  const { rooms } = allocate(S, { ketuaSem: 6, mursyidSem: 8, roomNames: ['Khadijah', 'Aisyah'] });
  assert.equal(rooms[0].name, 'Khadijah');
  assert.equal(rooms[1].name, 'Aisyah');
  assert.equal(rooms[2].name, 'Kamar 3');
  const semOf = new Map(S.map((s) => [s.id, s.sem]));
  assert.ok(rooms.every((r) => semOf.get(r.ketua) === 6 && semOf.get(r.mursyid) === 8));
});

test('menghindari teman sekamar semester lalu', () => {
  const S = students({ 1: 48, 3: 48, 5: 24, 7: 24 });
  const first = allocate(S, { ketuaSem: 5, mursyidSem: 7, seed: 11 });
  const nameOf = new Map(S.map((s) => [s.id, s.name]));
  const previous = first.rooms.map((r) => r.members.map((id) => nameOf.get(id)));
  const naive = allocate(S, { ketuaSem: 5, mursyidSem: 7, seed: 12 });
  const smart = allocate(S, { ketuaSem: 5, mursyidSem: 7, seed: 12, previous });
  const before = countRepeats(naive.rooms, S, previous);
  const after = countRepeats(smart.rooms, S, previous);
  assert.equal(after, smart.repeatPairs);
  assert.ok(after < before, `${after} < ${before}`);
  assert.deepEqual(checkRooms(smart.rooms, S, { ketuaSem: 5, mursyidSem: 7 }).issues, []);
});

test('jumlah kamar bisa ditentukan sendiri', () => {
  const S = students({ 1: 20, 3: 20 });
  const { rooms } = allocate(S, { roomCount: 5, capacity: 12 });
  assert.equal(rooms.length, 5);
  assert.ok(rooms.every((r) => r.members.length === 8));
});

test('parseNames membersihkan nomor, duplikat, dan kolom tambahan', () => {
  assert.deepEqual(parseNames('1. Ahmad\n2) Budi\n\nahmad\nCitra\t3\n  Dewi  '), ['Ahmad', 'Budi', 'Citra', 'Dewi']);
  assert.equal(roomName(4, { prefix: 'Kamar', start: 101 }), 'Kamar 105');
});
