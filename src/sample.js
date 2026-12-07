// Nama default kamar putri: nama-nama sahabiyah. Bisa diubah di tab Kamar.
export const SAHABIYAH = [
  'Khadijah', 'Aisyah', 'Saudah', 'Hafshah', 'Zainab', 'Ummu Salamah', 'Juwairiyah', 'Ummu Habibah',
  'Shafiyyah', 'Maimunah', 'Fatimah', 'Ruqayyah', 'Ummu Kultsum', "Asma'", 'Sumayyah', 'Nusaibah',
  'Ummu Sulaim', 'Ummu Haram', 'Rufaidah', 'Khaulah', 'Ummu Aiman', 'Halimah', "Rubayyi'", "Syifa'",
  "Ummu Hani'", 'Lubabah', "Khansa'", 'Ummu Ruman', 'Ummu Syarik', 'Ummu Athiyyah', 'Ummu Waraqah',
  'Hamnah', 'Laila', 'Arwa', 'Hindun', 'Barirah', 'Zainab binti Khuzaimah', "Asma' binti Umais",
  'Ummu Kultsum binti Uqbah', 'Shafiyyah binti Abdul Muthalib', 'Fatimah binti Asad', 'Ummu Fadhl',
];

// Data contoh fiktif.
const L1 = ['Ahmad', 'Muhammad', 'Abdullah', 'Faiz', 'Hasan', 'Husain', 'Ilham', 'Rizki', 'Fajar', 'Hilmi', 'Zaki', 'Umar', 'Yusuf', 'Hamzah', 'Salman', 'Fikri', 'Nabil', 'Rafi', 'Akmal', 'Dzaki'];
const L2 = ['Fauzan', 'Ramadhan', 'Hidayat', 'Maulana', 'Syahputra', 'Nugroho', 'Firdaus', 'Hakim', 'Saputra', 'Ridwan', 'Kurniawan', 'Al-Fatih', 'Hanafi', 'Zulkifli', 'Iskandar'];
const P1 = ['Aisyah', 'Fatimah', 'Nur', 'Zahra', 'Hana', 'Salma', 'Nabila', 'Khairunnisa', 'Annisa', 'Laila', 'Maryam', 'Zainab', 'Hafizah', 'Syifa', 'Rahma', 'Alya', 'Najwa', 'Aqila', 'Kamila', 'Shofiyah'];
const P2 = ['Azzahra', 'Rahmawati', 'Nurhaliza', 'Salsabila', 'Putri', 'Hasanah', 'Lestari', 'Fadhilah', 'Maharani', 'Ramadhani', 'Kamilah', 'Hidayah', 'Amalia', 'Husna', 'Sakinah'];

function names(first, last, n, offset) {
  const out = [];
  const seen = new Set();
  for (let i = 0; out.length < n; i++) {
    const nm = `${first[(i * 7 + offset) % first.length]} ${last[(i * 3 + offset * 5 + Math.floor(i / first.length)) % last.length]}`;
    if (!seen.has(nm)) { seen.add(nm); out.push(nm); } else if (i > 2000) break;
  }
  return out;
}

export function sampleStudents() {
  const L = { 1: 40, 3: 34, 5: 26, 7: 22 };
  const P = { 1: 38, 3: 32, 5: 24, 7: 20 };
  const res = { L: {}, P: {} };
  let off = 0;
  for (const [sem, n] of Object.entries(L)) res.L[sem] = names(L1, L2, n, off++);
  for (const [sem, n] of Object.entries(P)) res.P[sem] = names(P1, P2, n, off++);
  // pastikan tidak ada nama sama antar-semester
  for (const g of ['L', 'P']) {
    const seen = new Set();
    for (const sem of Object.keys(res[g])) {
      res[g][sem] = res[g][sem].map((nm) => {
        let x = nm; let k = 2;
        while (seen.has(x)) x = `${nm} ${k++}`;
        seen.add(x);
        return x;
      });
    }
  }
  return res;
}
