# Bagi Kamar · توزيع الغرف

**Pembagian kamar asrama otomatis** untuk pesantren, ma'had, dan kampus berasrama. Cukup tempel nama mahasantri per semester, tekan satu tombol, dan setiap kamar langsung mendapat **komposisi semester yang seimbang**, **ketua kamar**, dan **mursyid**. Hasilnya bisa dirapikan dengan seret-lepas.

> **[Buka aplikasinya →](https://halimannasr.github.io/bagi-kamar/)**

Antarmuka: **Indonesia, العربية (kanan-ke-kiri), English**. Berjalan di browser, tanpa instalasi dan tanpa server.

![Hasil pembagian asrama putra](docs/hasil-putra.png)

## Fitur

- **Input mudah**: tempel daftar nama per semester dari Excel atau WhatsApp. Nomor urut dan nama ganda otomatis dibersihkan.
- **Asrama putra dan putri terpisah**, masing-masing dengan pengaturan sendiri.
- **Rasio semester seimbang**: misalnya 1.000 mahasantri dari smt 1, 3, 5, 7 dibagi ke kamar 12 orang, dan setiap kamar berisi campuran yang hampir sama (selisih paling banyak 1 orang per semester).
- **Ketua kamar dan mursyid otomatis**: satu per kamar, diambil dari semester yang Anda tentukan (default ganjil: ketua smt 5, mursyid smt 7; genap: ketua smt 6, mursyid smt 8). Bisa diganti kapan saja.
- **Penamaan kamar bebas**: nomor (dengan awalan dan angka awal, mis. "Kamar 101") atau daftar nama (default asrama putri: nama-nama sahabiyah, seperti Khadijah, Aisyah, Hafshah). Setiap nama kamar juga bisa diklik untuk diubah.
- **Acak ulang tiap semester**, dengan opsi **menghindari teman sekamar semester lalu** (simpan hasil sebagai riwayat, lalu pembagian berikutnya akan memisahkan mereka sebisa mungkin).
- **Ganti semester ganjil ↔ genap** sekali klik: semester 1·3·5·7 otomatis naik menjadi 2·4·6·8.
- **Edit dengan seret-lepas**: pindahkan nama antarkamar; klik nama untuk menjadikannya ketua atau mursyid.
- **Peringatan otomatis**: kamar tanpa ketua atau mursyid, atau melebihi kapasitas.
- **Cetak / PDF** daftar penghuni per kamar, **ekspor CSV**, **simpan dan buka file**, dan **Urungkan** (Ctrl+Z).

## Cara pakai

1. **Mahasantri**: pilih Putra/Putri dan Ganjil/Genap, lalu tempel nama di kotak setiap semester.
2. **Kamar**: atur kapasitas, jumlah kamar (otomatis jika dikosongkan), penamaan kamar, dan semester asal ketua serta mursyid.
3. **Hasil**: tekan **🎲 Bagi otomatis**, rapikan bila perlu, lalu **Cetak / PDF**.
4. Di akhir semester, tekan **🕘 Simpan sebagai riwayat semester** supaya pembagian semester depan tidak mengulang teman sekamar yang sama.

## Privasi

Semua data tetap di browser Anda. Tidak ada yang dikirim ke server. Untuk pindah komputer atau berbagi dengan pengurus lain, gunakan **Simpan file** dan **Buka file**.

## Untuk pengembang

Tanpa *build step*. Mesin pembagian ada di `src/allocator.js` dan bisa dipakai terpisah:

```js
import { allocate } from './src/allocator.js';
const { rooms, warnings, repeatPairs } = allocate(students, {
  capacity: 12, ketuaSem: 5, mursyidSem: 7, roomNames: ['Khadijah', 'Aisyah'], previous: lastTermRooms,
});
```

```bash
npm test                 # tes mesin pembagian
python3 -m http.server   # lalu buka http://localhost:8000
```

## Lisensi

[MIT](LICENSE) · Dibuat oleh Halim Faqihuddin Annasr.

---

## العربية

**توزيع الغرف**: أداة مفتوحة المصدر لتوزيع طلاب السكن على الغرف تلقائيًا، مع توازن نسب المستويات في كل غرفة، واختيار رئيس الغرفة والمرشد تلقائيًا، وتسمية الغرف بالأرقام أو بالأسماء (مثل أسماء الصحابيات)، وتجنّب زملاء الغرفة في الفصل السابق، والتعديل بالسحب والإفلات، والطباعة. تعمل في المتصفح وتبقى البيانات على جهازك.

## English

**Bagi Kamar** is an open-source, browser-only dormitory room allocator. Paste student names per semester; it balances the semester mix in every room, assigns a room leader and a mentor from chosen semesters, supports numbered or named rooms, can avoid last term's roommates, and lets you adjust by drag and drop before printing.
