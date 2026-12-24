// What changed in the dashboard and on the booth, newest first.
// Pure module: unit tests import it directly.

import { addDays, inDays } from '../day.ts';

export interface UpdateEntry {
  date: string; // YYYY-MM-DD
  title: { en: string; id: string };
  body: { en: string; id: string };
}

export const UPDATES: UpdateEntry[] = [
  {
    date: '2026-12-24',
    title: { en: 'A tidier dashboard', id: 'Dashboard lebih rapi' },
    body: {
      en: 'Every page now says when something couldn’t load or save, and asks before you leave unsaved changes. Vouchers can be edited. The Gallery opens a session in a side panel, and its live screen for the venue moved there. Renaming a frame category keeps its price.',
      id: 'Tiap halaman kini memberi tahu bila gagal memuat atau menyimpan, dan bertanya sebelum Anda meninggalkan perubahan yang belum disimpan. Voucher bisa diubah. Galeri membuka sesi di panel samping, dan layar live untuk venue kini ada di sana. Mengganti nama kategori frame tidak menghapus harganya.',
    },
  },
  {
    date: '2026-12-24',
    title: { en: 'Printing works', id: 'Cetak sudah berfungsi' },
    body: {
      en: 'Strips print on the DNP or Citizen printer connected to the photobox. Pick another printer in the photobox settings. If a print fails, staff can print it again for free from Sessions. The Photobox page shows printer trouble and photos waiting to upload.',
      id: 'Strip dicetak di printer DNP atau Citizen yang tersambung ke photobox. Pilih printer lain di pengaturan photobox. Jika gagal, staf bisa mencetak ulang gratis dari Sessions. Halaman Photobox menampilkan masalah printer dan foto yang menunggu diunggah.',
    },
  },
  {
    date: '2026-12-24',
    title: { en: 'Tighter security', id: 'Keamanan lebih ketat' },
    body: {
      en: 'Pairing codes now have 10 digits, and each photobox signs in on its own. Pair every photobox again once. Five wrong PINs lock the PIN pad for a while, and there is no default PIN: set one for each user on the Users page.',
      id: 'Kode pairing kini 10 digit, dan tiap photobox masuk dengan akunnya sendiri. Pairing ulang tiap photobox satu kali. Lima kali salah PIN mengunci papan PIN sementara, dan tidak ada PIN bawaan: atur untuk tiap pengguna di halaman Pengguna.',
    },
  },
  {
    date: '2026-12-16',
    title: { en: 'Users and roles', id: 'Pengguna dan peran' },
    body: {
      en: 'Everyone on the team is now one user with an email, User ID, PIN and role. Each user has an edit page and a history of bypassed sessions. Add your own roles and pick the pages each can open.',
      id: 'Semua orang di tim kini satu pengguna dengan email, User ID, PIN, dan peran. Tiap pengguna punya halaman ubah dan riwayat sesi bypass. Buat peran sendiri dan pilih halaman yang boleh dibuka.',
    },
  },
  {
    date: '2026-12-16',
    title: { en: 'Location and templates per photobox', id: 'Lokasi dan template per photobox' },
    body: {
      en: 'Type each photobox’s location on its edit page. Events are now templates, managed from the same page. Home, finance and vouchers use these locations.',
      id: 'Ketik lokasi tiap photobox di halaman edit. Event kini menjadi template, dikelola dari halaman yang sama. Beranda, keuangan dan voucher memakai lokasi ini.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'Today by location', id: 'Hari ini per lokasi' },
    body: {
      en: 'The home page now shows sessions, prints and online booths for each location, with the latest sessions and their frames.',
      id: 'Beranda kini menampilkan sesi, cetak, dan booth online per lokasi, beserta sesi terbaru dan framenya.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'Link-in-Bio', id: 'Link-in-Bio' },
    body: {
      en: 'Make one page with your logo, Instagram, TikTok and any links, at a short address you choose.',
      id: 'Buat satu halaman berisi logo, Instagram, TikTok, dan tautan lain di alamat singkat pilihan Anda.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'Income, Analytics and Excel', id: 'Pemasukan, Analitik, dan Excel' },
    body: {
      en: 'Three new pages under Finance share one filter for dates, paid or bypass, location and photobox. Income totals by location, Analytics shows the daily trend, and Excel exports every transaction. Sessions from before this update are not included.',
      id: 'Tiga halaman baru di Keuangan memakai satu filter untuk tanggal, dibayar atau bypass, lokasi, dan photobox. Pemasukan merangkum per lokasi, Analitik menampilkan tren harian, dan Excel mengekspor semua transaksi. Sesi sebelum pembaruan ini tidak termasuk.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'Socials and reviews on the guest page', id: 'Sosmed dan ulasan di halaman tamu' },
    body: {
      en: 'Add your Instagram and TikTok to Sharing, and switch on a Google Maps review button for guests.',
      id: 'Tambahkan Instagram dan TikTok di Berbagi, dan aktifkan tombol ulasan Google Maps untuk tamu.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'Gallery calendar and bypass totals', id: 'Kalender galeri dan total bypass' },
    body: {
      en: 'Pick a day on the Gallery calendar, show only guests who agreed to share, and copy one link for an event. Bypass shows totals and who skipped payment.',
      id: 'Pilih hari di kalender Galeri, tampilkan hanya tamu yang setuju berbagi, dan salin satu tautan untuk acara. Bypass menampilkan total dan siapa yang melewati pembayaran.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'More ways to run vouchers', id: 'Lebih banyak cara memakai voucher' },
    body: {
      en: 'Limit a voucher to a number of uses, a start date, one frame or one location. Create up to 500 codes at once, filter by status, and export to Excel.',
      id: 'Batasi voucher dengan jumlah pakai, tanggal mulai, satu frame, atau satu lokasi. Buat hingga 500 kode sekaligus, saring berdasarkan status, dan ekspor ke Excel.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'Frames you can schedule and reorder', id: 'Frame bisa dijadwalkan dan diurutkan' },
    body: {
      en: 'Switch a frame off or give it start and end dates. Drag frames to set the order guests see. Category tabs show how many are live. Filters can be previewed on your own sample photo.',
      id: 'Nonaktifkan frame atau beri tanggal mulai dan selesai. Seret frame untuk mengatur urutan yang dilihat tamu. Tab kategori menunjukkan jumlah yang aktif. Filter bisa dilihat pada foto contoh Anda.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'A PIN for each staff member', id: 'PIN untuk tiap staf' },
    body: {
      en: 'Add staff on the Users page with a User ID and a 6-digit PIN that works on every booth. Choose who may skip payment. Booths with no staff keep their old PIN.',
      id: 'Tambah staf di halaman Pengguna dengan User ID dan PIN 6 digit yang berlaku di semua booth. Atur siapa yang boleh melewati pembayaran. Booth tanpa staf tetap memakai PIN lama.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'More control over the guest flow', id: 'Kendali lebih atas alur tamu' },
    body: {
      en: 'Five start screen styles, three flows (frame first, photo first, unlimited photos), session bundles or prices per frame category, an optional customer form, colours and a background for every screen. Every finished session is now recorded for reports.',
      id: 'Lima gaya layar awal, tiga alur (frame dulu, foto dulu, foto sepuasnya), bundle sesi atau harga per kategori frame, form customer opsional, warna, dan latar untuk tiap layar. Setiap sesi selesai kini tercatat untuk laporan.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'Photobox has its own page', id: 'Photobox punya halaman sendiri' },
    body: {
      en: 'Each booth now opens on its own page with sales, look and device settings. The list shows price, frames and status.',
      id: 'Tiap booth kini punya halaman sendiri berisi penjualan, tampilan, dan perangkat. Daftar menampilkan harga, frame, dan status.',
    },
  },
];

export const NEW_DAYS = 14;

export const isNewUpdate = (date: string, now = Date.now()) => inDays(now, date, addDays(date, NEW_DAYS - 1));
