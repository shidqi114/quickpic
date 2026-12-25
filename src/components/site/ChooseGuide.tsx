import Link from 'next/link';
import { pathOf, type Lang } from '@/lib/site/pages';
import { Chapters, type Chapter } from './Chapters';
import { Band, lead, ReadNext, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';
import styles from './site.module.css';

/** How QuickPic does on a check, good or bad. */
const Ours = ({ children }: { children: React.ReactNode }) => (
  <p className={styles.ours}>
    <b className="poster text-[1.25rem] mr-1.5">QuickPic</b> {children}
  </p>
);

const CHECKS: Record<Lang, Chapter[]> = {
  en: [
    {
      name: 'Your computer',
      text: (
        <>
          <p>An app made for iPad won’t help if you own a Windows laptop. Look up the oldest version of Windows or macOS it supports, not the newest. The laptop people keep for events is often an old one.</p>
          <Ours>runs on Windows 10 or newer, and on Macs with an Apple chip. It doesn’t run on iPad or Android.</Ours>
        </>
      ),
    },
    {
      name: 'Your camera',
      text: (
        <>
          <p>Nearly every app takes a webcam. For a camera with a lens, look for your exact model on the app’s list. If it isn’t there, an HDMI capture card can pass the camera off as a webcam, but then your photos are only as sharp as its video.</p>
          <Ours>takes webcams, and Canon cameras over USB. Nikon and Sony don’t work over USB.</Ours>
        </>
      ),
    },
    {
      name: 'Strips on paper',
      text: (
        <>
          <p>A classic strip is 2×6 inches. Photo printers make two from one 4×6 sheet and cut it down the middle, so ask if the app can use that cut. Then ask what happens to a guest’s strip when the paper runs out halfway.</p>
          <Ours>prints strips, 4×6, square and A4. It uses the 2-inch cut if your printer’s driver has one. A failed strip stays on a list, and staff print it again for free.</Ours>
        </>
      ),
    },
    {
      name: 'No internet',
      text: (
        <>
          <p>Wi-Fi at a venue drops sooner or later. Switch yours off during a session and watch what the guest sees. The strip should still print, and the photos should wait on the computer until the connection is back.</p>
          <Ours>does both. It does need internet to start, so open it before the venue fills up.</Ours>
        </>
      ),
    },
    {
      name: 'The money',
      text: (
        <>
          <p>If your staff take cash, the app has to write down who took how much. Look for a PIN per person, and a list of the sessions they gave away. If guests pay inside the app, ask what it keeps from each payment and when the rest reaches you.</p>
          <Ours>counts cash per staff member and lists every skipped payment. Paying inside the app doesn’t work yet: the QRIS code on its pay screen is a sample.</Ours>
        </>
      ),
    },
    {
      name: 'What guests get',
      text: (
        <>
          <p>Scan the QR code with your own phone, on mobile data. Count the taps until the photo is in your camera roll. An app to install or an account to make will cost you guests.</p>
          <Ours>opens a page with the strip, every photo, a GIF and live clips. No app, no account.</Ours>
        </>
      ),
    },
    {
      name: 'Your own look',
      text: (
        <>
          <p>A café wants its colours, and a wedding wants two names. See what you can change on the start screen, the frames and the page behind the QR code. Check if the app’s own logo goes away, and if that costs extra.</p>
          <Ours>lets you change the title, colours, logo and background, and takes your own frames. You save them as a template per event. The guest page carries your logo.</Ours>
        </>
      ),
    },
    {
      name: 'Whose photos',
      text: (
        <>
          <p>A guest’s face is personal data. Ask where the photos are kept, for how long, and how one guest gets theirs deleted. The app should ask guests before it shows them on a screen or a public page.</p>
          <Ours>keeps photos for 7 days, or up to 90 if you choose so, and asks guests before it shows them. Deleting one guest’s photos early isn’t in the dashboard yet. You <Link href={pathOf('contact', 'en')}>write to us</Link> and we do it.</Ours>
        </>
      ),
    },
    {
      name: 'A year of costs',
      text: (
        <>
          <p>Add up twelve months: the subscription, any charge per event or per photo, online storage, and each extra computer. Then find out what happens to your frames, photos and sales when you stop paying.</p>
          <Ours>is free, for as many photoboxes as you run. You can download your sales as Excel.</Ours>
        </>
      ),
    },
  ],
  id: [
    {
      name: 'Komputer Anda',
      text: (
        <>
          <p>Aplikasi untuk iPad tidak berguna kalau yang Anda punya laptop Windows. Cek versi Windows atau macOS tertua yang didukung, bukan yang terbaru. Laptop yang disimpan untuk acara sering kali laptop lama.</p>
          <Ours>berjalan di Windows 10 ke atas dan Mac dengan chip Apple. Tidak ada versi iPad atau Android.</Ours>
        </>
      ),
    },
    {
      name: 'Kamera Anda',
      text: (
        <>
          <p>Hampir semua aplikasi bisa memakai webcam. Untuk kamera berlensa, cari model Anda di daftar aplikasinya. Kalau tidak ada, HDMI capture card bisa membuat kamera dikenali sebagai webcam, tetapi foto Anda hanya setajam videonya.</p>
          <Ours>bisa memakai webcam, dan kamera Canon lewat USB. Nikon dan Sony belum bisa lewat USB.</Ours>
        </>
      ),
    },
    {
      name: 'Strip di kertas',
      text: (
        <>
          <p>Strip klasik berukuran 2×6 inci. Printer foto membuat dua strip dari satu lembar 4×6 lalu memotongnya di tengah, jadi tanyakan apakah aplikasinya bisa memakai potongan itu. Lalu tanyakan nasib strip tamu kalau kertas habis di tengah jalan.</p>
          <Ours>mencetak strip, 4×6, persegi, dan A4. Potongan 2 inci dipakai kalau driver printer Anda punya. Strip yang gagal masuk ke daftar, dan staf mencetaknya lagi secara gratis.</Ours>
        </>
      ),
    },
    {
      name: 'Tanpa internet',
      text: (
        <>
          <p>Wi-Fi di venue cepat atau lambat akan putus. Matikan Wi-Fi Anda di tengah sesi dan lihat apa yang muncul di depan tamu. Strip harus tetap tercetak, dan foto harus menunggu di komputer sampai internet kembali.</p>
          <Ours>melakukan keduanya. Untuk memulai, internet tetap dibutuhkan, jadi buka aplikasinya sebelum venue ramai.</Ours>
        </>
      ),
    },
    {
      name: 'Uangnya',
      text: (
        <>
          <p>Kalau staf Anda menerima tunai, aplikasi harus mencatat siapa menerima berapa. Cari yang punya PIN per orang dan daftar sesi yang diberikan gratis. Kalau tamu membayar di dalam aplikasi, tanyakan potongannya per pembayaran dan kapan sisanya sampai ke Anda.</p>
          <Ours>menghitung tunai per staf dan mencatat setiap sesi tanpa bayar. Membayar di dalam aplikasi belum bisa: kode QRIS di layar bayarnya masih contoh.</Ours>
        </>
      ),
    },
    {
      name: 'Yang didapat tamu',
      text: (
        <>
          <p>Pindai kode QR dengan HP Anda sendiri, pakai data seluler. Hitung berapa kali menekan sampai fotonya masuk ke galeri HP. Kalau harus memasang aplikasi atau membuat akun dulu, banyak tamu akan berhenti di situ.</p>
          <Ours>membuka halaman berisi strip, semua foto, GIF, dan klip live. Tanpa aplikasi, tanpa akun.</Ours>
        </>
      ),
    },
    {
      name: 'Tampilan sendiri',
      text: (
        <>
          <p>Kafe ingin warnanya sendiri, dan pernikahan ingin nama kedua mempelai. Cek apa yang bisa diubah di layar awal, frame, dan halaman di balik kode QR. Cek juga apakah logo aplikasinya bisa hilang, dan apakah itu menambah biaya.</p>
          <Ours>memberi pilihan judul, warna, logo, dan latar, dan menerima frame buatan Anda. Semuanya bisa disimpan sebagai template per acara. Halaman tamu memakai logo Anda.</Ours>
        </>
      ),
    },
    {
      name: 'Foto milik siapa',
      text: (
        <>
          <p>Wajah tamu adalah data pribadi. Tanyakan di mana fotonya disimpan, berapa lama, dan bagaimana satu tamu bisa meminta fotonya dihapus. Aplikasi harus bertanya ke tamu sebelum menampilkan fotonya di layar atau halaman umum.</p>
          <Ours>menyimpan foto selama 7 hari, atau sampai 90 hari kalau Anda memilihnya, dan bertanya ke tamu sebelum menampilkannya. Menghapus foto satu tamu lebih awal belum bisa dari dashboard. <Link href={pathOf('contact', 'id')}>Hubungi kami</Link> dan kami yang menghapusnya.</Ours>
        </>
      ),
    },
    {
      name: 'Biaya setahun',
      text: (
        <>
          <p>Jumlahkan dua belas bulan: langganan, biaya per acara atau per foto, penyimpanan online, dan tiap komputer tambahan. Lalu cari tahu nasib frame, foto, dan catatan penjualan Anda kalau berhenti membayar.</p>
          <Ours>gratis, berapa pun photobox yang Anda jalankan. Catatan penjualan bisa diunduh sebagai Excel.</Ours>
        </>
      ),
    },
  ],
};

const COPY = {
  en: {
    headline: 'How to choose photobooth software',
    lead: 'Nine things to check before you pay for anything, and a ten-minute test for every app on your list. We make QuickPic, so each part also says how it does, good or bad.',
    contents: 'Checks',
    test: 'The ten-minute test',
    testLead: 'Do this with every app on your list, on the computer you’ll really use.',
    tests: [
      'Run a whole session with four people in front of the camera.',
      'Print two copies.',
      'Scan the QR code with a phone that isn’t on your Wi-Fi.',
      'Switch the Wi-Fi off and run another session.',
      'Pull the camera’s cable out, then plug it back in.',
      'Hand it to someone who has never seen it, and say nothing.',
    ],
    last: 'The last one tells you the most.',
    not: 'When not to pick QuickPic',
    notRows: ['Your guests have to pay by QRIS or card inside the app.', 'You own a Nikon or a Sony and want to connect it by USB.', 'You want to run your photobooth on an iPad.'],
    next: 'Read next',
  },
  id: {
    headline: 'Cara memilih aplikasi photobooth',
    lead: 'Sembilan hal yang perlu dicek sebelum membayar apa pun, dan uji sepuluh menit untuk tiap aplikasi di daftar Anda. Kami membuat QuickPic, jadi tiap bagian juga menulis hasilnya, bagus atau tidak.',
    contents: 'Yang dicek',
    test: 'Uji sepuluh menit',
    testLead: 'Lakukan ini dengan tiap aplikasi di daftar Anda, di komputer yang nanti benar-benar dipakai.',
    tests: [
      'Jalankan satu sesi penuh dengan empat orang di depan kamera.',
      'Cetak dua salinan.',
      'Pindai kode QR dengan HP yang tidak memakai Wi-Fi Anda.',
      'Matikan Wi-Fi dan jalankan satu sesi lagi.',
      'Cabut kabel kamera, lalu colokkan lagi.',
      'Berikan ke orang yang belum pernah melihatnya, dan jangan bilang apa-apa.',
    ],
    last: 'Yang terakhir paling banyak bercerita.',
    not: 'Kapan jangan memilih QuickPic',
    notRows: ['Tamu Anda harus membayar dengan QRIS atau kartu di dalam aplikasi.', 'Anda punya Nikon atau Sony dan ingin menyambungkannya lewat USB.', 'Anda ingin menjalankan photobooth di iPad.'],
    next: 'Baca juga',
  },
};

export function ChooseGuide({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <SitePage page="choose" lang={lang} article>
      <section className={TONE.paper}>
        <div className={`${wide} pt-8 sm:pt-14 pb-18 sm:pb-28`}>
          <div className="grid gap-6 max-w-[60rem]">
            <h1 className={title.h1}>{copy.headline}</h1>
            <p className={`${lead} max-w-[46rem]`}>{copy.lead}</p>
          </div>
          <div className="mt-14 sm:mt-20">
            <Chapters label={copy.contents} items={CHECKS[lang]} />
          </div>
        </div>
      </section>

      <section className={`${TONE.accent} overflow-clip`}>
        <div className={`${wide} py-18 sm:py-28 grid gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-center`}>
          <div className="grid gap-5">
            <h2 className={title.h2}>{copy.test}</h2>
            <p className={lead}>{copy.testLead}</p>
          </div>
          <div className="p-6 sm:p-10 bg-white text-ink rotate-1 shadow-[0_1.2rem_3rem_rgb(0_0_0/0.35)]">
            <ol className="grid gap-5">
              {copy.tests.map((test) => (
                <li key={test} className="grid grid-cols-[2.6rem_1fr] text-[1.2rem] leading-[1.4]">
                  <span aria-hidden className="mt-0.5 w-6 h-6 border-[3px] border-ink" />
                  {test}
                </li>
              ))}
            </ol>
            <p className={`${title.h3} mt-8`}>{copy.last}</p>
          </div>
        </div>
      </section>

      <Band tone="grey">
        <h2 className={title.h2}>{copy.not}</h2>
        <ul className="mt-10 border-t-2 border-ink">
          {copy.notRows.map((row) => (
            <li key={row} className="py-5 border-b border-paper-line text-[1.3rem] leading-[1.4]">
              {row}
            </li>
          ))}
        </ul>
      </Band>

      <Band>
        <h2 className={title.h2}>{copy.next}</h2>
        <ReadNext pages={['equipment', 'features']} lang={lang} />
      </Band>
    </SitePage>
  );
}
