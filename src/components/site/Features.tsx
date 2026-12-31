import { BUILT_IN_FILTERS } from '@/lib/booth/filters';
import type { Lang } from '@/lib/site/pages';
import { Ending } from './Ending';
import { Band, Facts, lead, Shot, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';

type Rows = Array<[string, string]>;
// The first filter is the photo as it is.
const FILTERS = BUILT_IN_FILTERS.length - 1;

const COPY = {
  en: {
    headline: 'What QuickPic does',
    lead: 'Everything in the app and the dashboard today, and what’s still missing.',
    guests: 'For guests',
    cameraAlt: 'The camera screen at pose 5 of 8, with the four photos taken so far beside the live picture.',
    phoneAlt: 'The page a guest opens with the QR code: the finished strip and buttons to save it.',
    guestRows: [
      ['Then & now', 'Guests hold an old photo up to the camera, copy its pose, and get both on one strip. You switch this on for each photobox.'],
      ['Poses', '1 to 12 shots with a countdown. Or no fixed number: guests take up to 50 and pick the ones they like.'],
      ['Retakes', 'Every photo stays in view during the session, and a tap retakes one.'],
      ['Smart pick', 'Marks the sharpest photo when guests choose theirs, and one tap fills the frame with the sharpest. It’s off until you switch it on.'],
      ['Frames', 'Strips, 4×6 prints, squares and A4. Some are built in, and you can add your own.'],
      ['Filters and stickers', `${FILTERS} built-in filters, plus the ones you make. Stickers and labels are moved, turned and resized with a finger.`],
      ['QR code', 'It opens the strip, every photo, a GIF and live clips on their phone. There’s no app to install.'],
      ['Permission', 'Before the photos appear, the photobox asks if you may share them. Only photos with a yes show up on your event page and venue screen.'],
      ['Language', 'English or Indonesian, switched on the start screen.'],
    ] as Rows,
    staff: 'For staff',
    staffAlt: 'The price pad: Rp 35.000 typed, with the buttons Skip payment and Start.',
    staffRows: [
      ['Troubleshoot', 'Checks the internet, camera, printer, paper and uploads. It fixes what it can and gives plain steps for the rest.'],
      ['Failed prints', 'The guest gets a code and prints the strip free, once this photobox works again or on another one of yours. At a private event the code works for a day, on the same photobox.'],
      ['A PIN each', 'Staff open their menu from the top-left corner of the start screen. Five wrong PINs lock it.'],
      ['Cash', 'Staff type what the guest paid, and the dashboard lists it under their name.'],
      ['Skipped payments', 'With a PIN, staff can let someone in without paying. Each one lands on a list you can check.'],
      ['Reprints', 'Staff can print a strip from the day’s last 10 sessions again, for a price or free with their PIN.'],
      ['Settings', 'Shots, countdown, camera and printer can be changed on the photobox itself.'],
    ] as Rows,
    owner: 'For you',
    ownerLead: 'The dashboard is a website, so it opens on any computer or phone.',
    incomeAlt: 'The income page: Rp 1.740.000 from 56 sessions in 7 days, split by photobox, with cash per staff member.',
    galleryAlt: 'The gallery: a calendar and the strips of one day.',
    editAlt: 'A photobox’s own page, with its price, frames, filters and look.',
    example: 'Example data',
    ownerRows: [
      ['Setting up', 'The installer adds the photobox to your dashboard and looks for the camera and printer. If something is missing, it says what to do.'],
      ['Income', 'By day, photobox and location. Cash is counted per staff member, and you can download it all as Excel.'],
      ['Price', 'Free, one general price, a price per photobox, or typed by staff. You can correct a mistyped price, and the first amount stays on the record.'],
      ['Vouchers', 'A percentage, an amount or a free session. Limit them by date, location or number of uses, and make many codes at once.'],
      ['Look', 'Title, colours, logo and background for each photobox. Save them as a template for the next event.'],
      ['Frames', 'Upload a PNG with see-through windows and QuickPic finds them. A frame can have a start and an end date.'],
      ['Gallery', 'Every session by date. Delete a guest’s photos when they ask for it. A screen at the venue can show new photos as they come in.'],
      ['Team', 'Add people by email and pick the pages their role can open.'],
      ['Trouble', 'The first page tells you when a printer is out of paper or photos are waiting to upload. From there you can have the photobox check and fix itself.'],
      ['Paper', 'Enter how many sheets a full roll has, and QuickPic estimates how many are left. The first page of the dashboard says when a roll is almost used up.'],
      ['Guest page', 'Your logo and colours behind the QR code, with a button for a Google Maps review if you want one.'],
      ['Link page', 'One page with your logo, social accounts and links, at an address you choose.'],
    ] as Rows,
    missing: 'What it can’t do yet',
    missingRows: [
      ['QRIS inside the app', 'The code on the pay screen is a sample. Guests can pay your staff instead.'],
      ['Nikon and Sony over USB', 'Only Canon cameras and webcams work.'],
      ['iPad and Android', 'The photobox needs a Windows or Mac computer.'],
      ['Starting without internet', 'Once it’s running, a lost connection is fine. To start, it has to be online.'],
      ['The printer’s own paper counter', 'QuickPic doesn’t read it. The sheets left are an estimate from what it has printed.'],
      ['Updating itself on a Mac', 'On Windows it does. On a Mac you download new versions yourself.'],
    ] as Rows,
  },
  id: {
    headline: 'Yang bisa dilakukan QuickPic',
    lead: 'Semua yang ada di aplikasi dan dashboard saat ini, dan apa yang belum ada.',
    guests: 'Untuk tamu',
    cameraAlt: 'Layar kamera pada pose 5 dari 8, dengan empat foto yang sudah diambil di samping gambar langsung.',
    phoneAlt: 'Halaman yang dibuka tamu dari kode QR: strip yang sudah jadi dan tombol untuk menyimpannya.',
    guestRows: [
      ['Dulu & kini', 'Tamu memegang foto lama di depan kamera, meniru posenya, lalu mendapat keduanya di satu strip. Anda menyalakannya untuk tiap photobox.'],
      ['Pose', '1 sampai 12 foto dengan hitungan mundur. Bisa juga tanpa jumlah tetap: tamu mengambil sampai 50 foto lalu memilih yang disukai.'],
      ['Ulang foto', 'Semua foto terlihat selama sesi, dan foto yang ditekan bisa diulang.'],
      ['Smart pick', 'Menandai foto paling tajam saat tamu memilih fotonya, dan satu tekan mengisi frame dengan yang paling tajam. Baru aktif setelah Anda menyalakannya.'],
      ['Frame', 'Strip, cetak 4×6, persegi, dan A4. Ada yang bawaan, dan Anda bisa menambah buatan sendiri.'],
      ['Filter dan stiker', `${FILTERS} filter bawaan, ditambah yang Anda buat. Stiker dan label digeser, diputar, dan diubah ukurannya dengan jari.`],
      ['Kode QR', 'Membuka strip, semua foto, GIF, dan klip live di HP tamu. Tidak perlu memasang aplikasi.'],
      ['Izin', 'Sebelum foto muncul, photobox bertanya apakah Anda boleh membagikannya. Hanya foto yang diizinkan yang tampil di halaman acara dan layar venue.'],
      ['Bahasa', 'Inggris atau Indonesia, diganti di layar awal.'],
    ] as Rows,
    staff: 'Untuk staf',
    staffAlt: 'Papan harga: Rp 35.000 sudah diketik, dengan tombol untuk melewati pembayaran dan untuk mulai.',
    staffRows: [
      ['Troubleshoot', 'Memeriksa internet, kamera, printer, kertas, dan unggahan. Yang bisa diperbaiki langsung dibereskan, dan sisanya dijelaskan langkah demi langkah.'],
      ['Cetakan gagal', 'Tamu mendapat kode dan mencetak stripnya gratis, setelah photobox ini berfungsi lagi atau di photobox Anda yang lain. Di acara pribadi, kodenya berlaku sehari di photobox yang sama.'],
      ['PIN masing-masing', 'Staf membuka menunya dari pojok kiri atas layar awal. Lima kali salah PIN menguncinya.'],
      ['Tunai', 'Staf mengetik jumlah yang dibayar tamu, dan dashboard mencatatnya atas nama staf itu.'],
      ['Sesi tanpa bayar', 'Dengan PIN, staf bisa meloloskan tamu tanpa bayar. Tiap kali terjadi, sesinya masuk ke daftar yang bisa Anda periksa.'],
      ['Cetak ulang', 'Staf bisa mencetak ulang strip dari 10 sesi terakhir hari itu, dengan harga atau gratis dengan PIN.'],
      ['Pengaturan', 'Jumlah foto, hitungan mundur, kamera, dan printer bisa diubah langsung di photobox.'],
    ] as Rows,
    owner: 'Untuk Anda',
    ownerLead: 'Dashboard berupa situs web, jadi bisa dibuka di komputer atau HP apa saja.',
    incomeAlt: 'Halaman pemasukan: Rp 1.740.000 dari 56 sesi dalam 7 hari, dibagi per photobox, dengan tunai per staf.',
    galleryAlt: 'Galeri: kalender dan strip dari satu hari.',
    editAlt: 'Halaman satu photobox, dengan harga, frame, filter, dan tampilannya.',
    example: 'Data contoh',
    ownerRows: [
      ['Pemasangan', 'Installer menambahkan photobox ke dashboard Anda, lalu mencari kamera dan printernya. Kalau ada yang kurang, Anda diberi tahu harus berbuat apa.'],
      ['Pemasukan', 'Per hari, per photobox, dan per lokasi. Tunai dihitung per staf, dan semuanya bisa diunduh sebagai Excel.'],
      ['Harga', 'Gratis, satu harga umum, harga per photobox, atau diketik staf. Harga yang salah ketik bisa Anda perbaiki, dan jumlah pertamanya tetap tercatat.'],
      ['Voucher', 'Potongan persen, potongan rupiah, atau sesi gratis. Batasi dengan tanggal, lokasi, atau jumlah pemakaian, dan buat banyak kode sekaligus.'],
      ['Tampilan', 'Judul, warna, logo, dan latar untuk tiap photobox. Simpan sebagai template untuk acara berikutnya.'],
      ['Frame', 'Unggah PNG dengan jendela transparan dan QuickPic menemukannya sendiri. Frame bisa diberi tanggal mulai dan berakhir.'],
      ['Galeri', 'Semua sesi menurut tanggal. Hapus foto tamu kalau diminta. Layar di venue bisa menampilkan foto baru begitu masuk.'],
      ['Tim', 'Tambah orang lewat email dan pilih halaman yang boleh dibuka tiap peran.'],
      ['Masalah', 'Halaman pertama memberi tahu saat kertas printer habis atau ada foto yang menunggu diunggah. Dari sana photobox bisa disuruh memeriksa dan memperbaiki dirinya.'],
      ['Kertas', 'Isi jumlah lembar per rol penuh, dan QuickPic memperkirakan sisanya. Halaman pertama dashboard memberi tahu kalau rol hampir habis.'],
      ['Halaman tamu', 'Logo dan warna Anda di balik kode QR, dengan tombol ulasan Google Maps kalau Anda mau.'],
      ['Halaman link', 'Satu halaman berisi logo, akun sosial, dan tautan Anda, di alamat yang Anda pilih.'],
    ] as Rows,
    missing: 'Yang belum bisa',
    missingRows: [
      ['QRIS di dalam aplikasi', 'Kode di layar bayar masih contoh. Tamu bisa membayar ke staf Anda.'],
      ['Nikon dan Sony lewat USB', 'Baru kamera Canon dan webcam yang bisa dipakai.'],
      ['iPad dan Android', 'Photobox butuh komputer Windows atau Mac.'],
      ['Mulai tanpa internet', 'Setelah berjalan, koneksi yang putus tidak masalah. Untuk memulai, komputernya harus online.'],
      ['Penghitung kertas di printer', 'QuickPic tidak membacanya. Sisa lembar diperkirakan dari yang sudah dicetak.'],
      ['Memperbarui diri di Mac', 'Di Windows bisa. Di Mac, Anda mengunduh versi barunya sendiri.'],
    ] as Rows,
  },
};

export function Features({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <SitePage page="features" lang={lang} tone="ink">
      <section className={`${TONE.ink} overflow-clip`}>
        <div className={`${wide} pt-10 sm:pt-16 pb-18 sm:pb-28`}>
          <div className="grid gap-5 max-w-[52rem]">
            <h1 className={title.h1}>{copy.headline}</h1>
            <p className={lead}>{copy.lead}</p>
          </div>
          <div className="relative mt-14 mr-[8%] sm:mr-[14%]">
            <div className="p-[1.4%] pb-[5%] bg-white -rotate-1">
              <Shot name="camera" lang={lang} alt={copy.cameraAlt} sizes="(min-width: 84rem) 1080px, 86vw" eager />
            </div>
            <div className="absolute right-[-9%] sm:right-[-14%] bottom-[-9%] w-[25%] rotate-3 overflow-hidden rounded-[0.9rem] border-[0.25rem] sm:rounded-[1.7rem] sm:border-[0.5rem] border-ink bg-ink shadow-[0_1.5rem_3.5rem_rgb(0_0_0/0.5)]">
              <Shot name="phone-guest" lang={lang} alt={copy.phoneAlt} sizes="(min-width: 84rem) 270px, 24vw" />
            </div>
          </div>
          <h2 className={`${title.h2} mt-24 sm:mt-36`}>{copy.guests}</h2>
          <div className="mt-10">
            <Facts rows={copy.guestRows} onInk />
          </div>
        </div>
      </section>

      <section className={`${TONE.accent} overflow-clip`}>
        <div className={`${wide} py-18 sm:py-28 grid gap-x-20 gap-y-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] items-center`}>
          <div>
            <h2 className={title.h2}>{copy.staff}</h2>
            <dl className="mt-10 grid gap-8 sm:grid-cols-2 sm:gap-x-12">
              {copy.staffRows.map(([name, fact]) => (
                <div key={name} className="grid gap-2 content-start">
                  <dt className={title.h3}>{name}</dt>
                  <dd className="text-[1.15rem] leading-[1.45] text-pretty">{fact}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="p-[3%] pb-[10%] bg-white rotate-2 shadow-[0_1.2rem_3rem_rgb(0_0_0/0.35)]">
            <Shot name="staff-price" lang={lang} alt={copy.staffAlt} sizes="(min-width: 84rem) 520px, (min-width: 64rem) 38vw, 92vw" />
          </div>
        </div>
      </section>

      <Band className="overflow-clip">
        <div className="grid gap-5 max-w-[50rem]">
          <h2 className={title.h2}>{copy.owner}</h2>
          <p className={lead}>{copy.ownerLead}</p>
        </div>
        <figure className="mt-12">
          <div className="rounded-xl sm:rounded-2xl overflow-hidden border border-paper-line shadow-[0_1.5rem_4rem_rgb(0_0_0/0.14)]">
            <Shot name="dash-income" lang={lang} alt={copy.incomeAlt} sizes="(min-width: 84rem) 1264px, 92vw" />
          </div>
          <div className="mt-4 sm:mt-6 grid grid-cols-2 gap-4 sm:gap-6">
            {(['dash-gallery', 'dash-edit'] as const).map((name) => (
              <div key={name} className="rounded-xl sm:rounded-2xl overflow-hidden border border-paper-line shadow-[0_1rem_3rem_rgb(0_0_0/0.1)]">
                <Shot name={name} lang={lang} alt={name === 'dash-gallery' ? copy.galleryAlt : copy.editAlt} sizes="(min-width: 84rem) 620px, 46vw" />
              </div>
            ))}
          </div>
          <figcaption className="mt-5 text-[1rem] text-muted">{copy.example}</figcaption>
        </figure>
        <div className="mt-14">
          <Facts rows={copy.ownerRows} />
        </div>
      </Band>

      <Band tone="grey" id="missing">
        <h2 className={title.h2}>{copy.missing}</h2>
        <div className="mt-10">
          <Facts rows={copy.missingRows} />
        </div>
      </Band>
      <Ending lang={lang} photos={['family-1', 'family-2', 'family-3', 'family-4']} />
    </SitePage>
  );
}
