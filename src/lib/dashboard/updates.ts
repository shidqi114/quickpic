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
    date: '2026-12-31',
    title: { en: 'Then & now: take an old photo again', id: 'Dulu & kini: foto lama, pose yang sama' },
    body: {
      en: 'Switch it on in a photobox’s settings. Guests hold an old photo up to the camera, on paper or on a phone. Then they see it faintly over the live picture while they take the same pose. The old and the new photo come out on one strip. It needs a frame with two photos or more.',
      id: 'Nyalakan di pengaturan photobox. Tamu mengarahkan foto lama ke kamera, dari kertas atau ponsel. Foto itu lalu tampak samar di atas gambar kamera saat mereka meniru posenya. Foto lama dan foto baru keluar di satu strip. Frame-nya perlu dua foto atau lebih.',
    },
  },
  {
    date: '2026-12-31',
    title: { en: 'A print that fails isn’t lost', id: 'Cetakan yang gagal tidak hilang' },
    body: {
      en: 'When a print fails, the guest gets a code on the screen and on their phone. On any of your photoboxes in Regular mode that prints, they tap Collect a print, type the code and get their strip, free and once. The code works for 30 days, or as long as you keep the photos if that is shorter. A print from an event waits one day, on that event’s photobox.',
      id: 'Kalau cetakan gagal, tamu mendapat kode di layar dan di ponselnya. Di photobox Anda mana pun yang bermode Reguler dan bisa mencetak, mereka mengetuk Ambil cetakan dan mengetik kodenya. Strip-nya keluar, gratis dan satu kali. Kodenya berlaku 30 hari, atau selama foto disimpan kalau itu lebih singkat. Cetakan dari event menunggu satu hari, di photobox event itu.',
    },
  },
  {
    date: '2026-12-31',
    title: { en: 'Fix a photobox without calling anyone', id: 'Perbaiki photobox tanpa menelepon siapa pun' },
    body: {
      en: 'Troubleshoot is in the staff menu of every photobox, and on the Photobox page here. It checks the internet, camera, printer, uploads and settings, fixes what it can with one tap, and gives steps for the rest. You can send those steps by WhatsApp. When a camera or printer hangs while nobody uses the photobox, it starts it again by itself. Fill in how many sheets a full roll has, and the Dashboard page warns you before the paper runs out. Some of this needs app version 0.3.0.',
      id: 'Tekan Troubleshoot di menu staf photobox, atau Perbaikan di halaman Photobox di sini. QuickPic memeriksa internet, kamera, printer, unggahan, dan pengaturan, memperbaiki yang bisa dengan satu ketuk, dan memberi langkah untuk sisanya. Langkah itu bisa Anda kirim lewat WhatsApp. Kalau kamera atau printer macet saat photobox tidak dipakai, QuickPic menyalakannya lagi sendiri. Isi jumlah lembar per rol penuh, dan halaman Dashboard memberi tahu sebelum kertas habis. Sebagian memerlukan aplikasi versi 0.3.0.',
    },
  },
  {
    date: '2026-12-31',
    title: { en: 'Install QuickPic in two clicks', id: 'Pasang QuickPic dalam dua klik' },
    body: {
      en: 'Add a photobox. On its computer, sign in to this dashboard, download QuickPic and open the file. It installs itself, pairs, and checks the printer and camera. If something is missing, the screen says what to do. The two clicks are Windows asking whether you trust the app. A computer that isn’t signed in shows a QR code, so you can pair it with your phone.',
      id: 'Tambah photobox. Di komputernya, masuk ke dashboard ini, unduh QuickPic, lalu buka file-nya. QuickPic memasang dirinya, terhubung ke photobox Anda, dan memeriksa printer serta kamera. Kalau ada yang kurang, layar memberi tahu caranya. Dua kliknya adalah pertanyaan Windows apakah Anda memercayai aplikasi ini. Komputer yang belum masuk menampilkan kode QR, jadi bisa dipasangkan lewat ponsel.',
    },
  },
  {
    date: '2026-12-31',
    title: { en: 'Less waiting', id: 'Lebih sedikit menunggu' },
    body: {
      en: 'The QR code shows while the strip prints, not after it. With a Canon, guests see their photo right after the flash. A guest’s photo page and the Gallery open about twice as fast.',
      id: 'Kode QR muncul selagi strip dicetak, bukan sesudahnya. Dengan Canon, tamu melihat fotonya langsung setelah flash. Halaman foto tamu dan Galeri terbuka sekitar dua kali lebih cepat.',
    },
  },
  {
    date: '2026-12-31',
    title: { en: 'Smart pick', id: 'Smart pick' },
    body: {
      en: 'Switch it on in a photobox’s settings, and it marks each guest’s sharpest photos. One tap puts them on the strip. Guests can still choose for themselves.',
      id: 'Nyalakan di pengaturan photobox, dan foto paling tajam tiap tamu diberi tanda. Satu ketukan memasukkannya ke strip. Tamu tetap bisa memilih sendiri.',
    },
  },
  {
    date: '2026-12-25',
    title: { en: 'Fixes in every part of the app', id: 'Perbaikan di semua bagian aplikasi' },
    body: {
      en: 'The QR code now shows as soon as the strip is done, while the photos upload. Photos taken without internet are sent later, also after a restart. If the camera took no picture, the photobox asks for staff, and the sale stays. A guest can add up to 10 extra prints, and a voucher takes money off the sessions only. Somebody you invite now chooses to join before they see your dashboard. A screen that crashes goes back to the start on its own.',
      id: 'Kode QR kini muncul begitu strip selesai, sementara fotonya diunggah. Foto yang diambil tanpa internet dikirim belakangan, juga setelah photobox dinyalakan ulang. Kalau kamera tidak menghasilkan foto, photobox meminta tamu memanggil staf, dan penjualannya tetap tercatat. Tamu bisa menambah sampai 10 cetak tambahan, dan voucher hanya memotong harga sesi. Orang yang Anda undang kini memilih bergabung dulu sebelum melihat dashboard Anda. Layar yang macet kembali ke awal dengan sendirinya.',
    },
  },
  {
    date: '2026-12-25',
    title: { en: 'Delete a guest’s photos', id: 'Hapus foto tamu' },
    body: {
      en: 'When a guest asks for it, open their session in the Gallery and press Delete photos. The photos, clips and GIF go offline within minutes, and the guest’s link says they were deleted. Photoboxes delete their own copy too, once they’re online. The sale stays in your numbers, with the guest’s name and number if they left them. The terms and the privacy policy now say so as well.',
      id: 'Kalau tamu memintanya, buka sesinya di Galeri dan tekan Hapus foto. Dalam beberapa menit foto, klip, dan GIF-nya tidak lagi online, dan tautan tamu memberi tahu bahwa fotonya sudah dihapus. Photobox juga menghapus salinannya begitu online. Penjualannya tetap tercatat, dengan nama dan nomor tamu kalau diisi. Ketentuan dan kebijakan privasi kini juga menyebutkannya.',
    },
  },
  {
    date: '2026-12-25',
    title: { en: 'A website, with help and terms', id: 'Situs web, dengan bantuan dan ketentuan' },
    body: {
      en: 'QuickPic’s own address now opens a public website. It has a setup guide, answers for when something doesn’t work, and the terms of use and privacy policy. Sign in at the top of that page, or bookmark this dashboard.',
      id: 'Alamat QuickPic kini membuka situs web untuk umum. Isinya panduan menyiapkan photobooth, jawaban saat ada masalah, serta ketentuan penggunaan dan kebijakan privasi. Masuk lewat bagian atas halaman itu, atau simpan dashboard ini sebagai bookmark.',
    },
  },
  {
    date: '2026-12-25',
    title: { en: 'A new look for the photobox', id: 'Tampilan baru photobox' },
    body: {
      en: 'Every screen your guests see is new, and while they pose all their photos are in view at once, up to 12. Photoboxes without a chosen style now start with Photo strip. The price is one choice in the photobox settings: Free, General price, Own price or Typed by staff. If staff mistype a price, correct it on the Income page. A screen nobody touches for five minutes goes back to the start.',
      id: 'Semua layar yang dilihat tamu kini baru, dan saat berpose semua fotonya terlihat sekaligus, sampai 12. Photobox yang belum dipilihkan gaya kini memakai Strip foto. Harga menjadi satu pilihan di pengaturan photobox: Gratis, Harga umum, Harga sendiri, atau Diketik staf. Jika staf salah ketik harga, perbaiki di halaman Pemasukan. Layar yang tidak disentuh selama lima menit kembali ke awal.',
    },
  },
  {
    date: '2026-12-25',
    title: { en: 'General price and cash', id: 'Harga umum dan tunai' },
    body: {
      en: 'Set one general price on the Photobox page and tick the photoboxes that use it. A photobox can also leave the price to staff: they type their PIN and what the guest paid, and Income counts it as cash. For a free session, staff can type a price later from Sessions. A reprint now costs the photobox’s extra print price for each print.',
      id: 'Atur satu harga umum di halaman Photobox dan centang photobox yang memakainya. Harga juga bisa diketik staf: masukkan PIN dan jumlah yang dibayar tamu, lalu Pemasukan mencatatnya sebagai tunai. Untuk sesi gratis, staf bisa mengetik harganya belakangan dari Sessions. Cetak ulang kini memakai harga cetak tambahan photobox untuk tiap cetakan.',
    },
  },
  {
    date: '2026-12-24',
    title: { en: 'Fixes on the photobox', id: 'Perbaikan di photobox' },
    body: {
      en: 'Settings you change while a photobox is off now stay changed when it starts. Sales and voucher uses made without internet are sent once it is back, also after a restart. A voucher or extra prints no longer carry over to the next guest. Paid reprints count as income. Every event session is recorded, and Excel lists it with the guest’s name and WhatsApp number.',
      id: 'Pengaturan yang diubah saat photobox mati kini tetap berlaku ketika dinyalakan. Penjualan dan pemakaian voucher tanpa internet dikirim begitu internet kembali, juga setelah photobox dinyalakan ulang. Voucher atau cetak tambahan tidak lagi terbawa ke tamu berikutnya. Cetak ulang yang dibayar masuk ke pemasukan. Setiap sesi event tercatat, dan Excel mencantumkannya dengan nama dan nomor WhatsApp tamu.',
    },
  },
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
      en: 'Pairing codes now have 10 digits, and each photobox signs in on its own. Pair every photobox again once. Five wrong PINs lock the PIN pad for a while, and there is no default PIN: set one for each user on the Users page. Invited people open a link in their email before they first sign in.',
      id: 'Kode pairing kini 10 digit, dan tiap photobox masuk dengan akunnya sendiri. Pairing ulang tiap photobox satu kali. Lima kali salah PIN mengunci papan PIN sementara, dan tidak ada PIN bawaan: atur untuk tiap pengguna di halaman Pengguna. Orang yang diundang membuka tautan di emailnya sebelum masuk pertama kali.',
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
      en: 'The home page now shows sessions, prints and online photoboxes for each location, with the latest sessions and their frames.',
      id: 'Beranda kini menampilkan sesi, cetak, dan photobox online per lokasi, beserta sesi terbaru dan framenya.',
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
      en: 'Add staff on the Users page with a User ID and a 6-digit PIN that works on every photobox. Choose who may skip payment. Photoboxes with no staff keep their old PIN.',
      id: 'Tambah staf di halaman Pengguna dengan User ID dan PIN 6 digit yang berlaku di semua photobox. Atur siapa yang boleh melewati pembayaran. Photobox tanpa staf tetap memakai PIN lama.',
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
      en: 'Each photobox now opens on its own page with sales, look and device settings. The list shows price, frames and status.',
      id: 'Tiap photobox kini punya halaman sendiri berisi penjualan, tampilan, dan perangkat. Daftar menampilkan harga, frame, dan status.',
    },
  },
];

export const NEW_DAYS = 14;

export const isNewUpdate = (date: string, now = Date.now()) => inDays(now, date, addDays(date, NEW_DAYS - 1));
