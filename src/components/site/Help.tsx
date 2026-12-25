import Link from 'next/link';
import { dashboardHref } from '@/lib/routes';
import { pathOf, type Lang, type PageKey } from '@/lib/site/pages';
import { Chapters, type Chapter } from './Chapters';
import { Band, lead, LinkButton, Questions, ReadNext, Shot, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';

interface Step extends Chapter {
  /** A picture of the photobox. The staff's screens are in English only. */
  shot?: 'pair' | 'staff-camera' | 'staff-printer';
  alt?: string;
}

const en = (key: PageKey) => pathOf(key, 'en');
const id = (key: PageKey) => pathOf(key, 'id');

const STEPS: Record<Lang, Step[]> = {
  en: [
    {
      name: 'Install QuickPic',
      text: (
        <p>
          <Link href={en('download')}>Download QuickPic</Link> on the computer that will be your photobox, and open it. The same page explains the warning you get the first time. QuickPic fills the screen and asks for a code.
        </p>
      ),
    },
    {
      name: 'Make your account',
      text: (
        <p>
          On your phone or another computer, open the <a href={dashboardHref()}>dashboard</a> and press <b>New here? Create an account</b>. Open the link we email you, then sign in.
        </p>
      ),
    },
    {
      name: 'Pair the photobox',
      text: (
        <>
          <p>
            In the dashboard, open <b>Photobox</b>, press <b>Add photobox</b> and give it a name. You get a code of ten digits. Type it on the photobox within 15 minutes.
          </p>
          <p>From now on, what you change in the dashboard reaches the photobox by itself.</p>
        </>
      ),
      shot: 'pair',
      alt: 'The photobox’s first screen, “Pair this booth”, with four of the ten digits typed.',
    },
    {
      name: 'Set a PIN',
      text: (
        <>
          <p>
            In the dashboard, open <b>Users</b>, press the pencil beside your own name and fill in a PIN of six digits. For a colleague, press <b>Add user</b>.
          </p>
          <p>
            Then tap the top-left corner of the photobox’s start screen and type your PIN. This opens the staff menu, with <b>Settings</b>, <b>Sessions</b> and <b>Exit</b>.
          </p>
        </>
      ),
    },
    {
      name: 'Connect the camera',
      text: (
        <>
          <p>A webcam works as soon as it’s plugged in. For a Canon:</p>
          <ul>
            <li>Connect it with a USB cable and switch it on.</li>
            <li>Set it to a photo mode, not video.</li>
            <li>Close EOS Utility. Two programs can’t share the camera.</li>
            <li>Turn off its auto power off, so it stays awake between guests.</li>
          </ul>
          <p>
            In the staff menu, open <b>Settings</b>, then <b>Camera</b>. With <b>Use DSLR</b> on, QuickPic takes the Canon when it’s there and the webcam when it isn’t.
          </p>
        </>
      ),
      shot: 'staff-camera',
      alt: 'The photobox’s camera settings: the live picture, with Use DSLR switched on.',
    },
    {
      name: 'Connect the printer',
      text: (
        <>
          <p>
            Install the printer’s driver and print something from another program first. Then open <b>Settings</b>, <b>Printer</b> on the photobox and switch on <b>Print</b>. QuickPic finds DNP and Citizen printers by itself. Any other printer you pick from the list. Press <b>Test print</b> to try it.
          </p>
          <p>Two strips fit on one 4×6 sheet. If the driver has a 2-inch cut, the printer cuts them apart. If it doesn’t, use scissors.</p>
        </>
      ),
      shot: 'staff-printer',
      alt: 'The photobox’s printer settings: a DNP printer that is ready, Print switched on, one copy, and the Test print button.',
    },
    {
      name: 'Pick a price and try it',
      text: (
        <>
          <p>
            A new photobox is free for guests. To charge them, open <b>Photobox</b> in the dashboard, press the pencil and choose a price under <b>Sales</b>.
          </p>
          <p>
            For now, choose <b>Typed by staff</b>. Guests pay your staff, who type the amount. The other prices show guests a QRIS code, but that code is a sample and takes no money yet.
          </p>
          <p>Then play guest yourself. Pose, decorate, print, and scan the QR code.</p>
        </>
      ),
    },
  ],
  id: [
    {
      name: 'Pasang QuickPic',
      text: (
        <p>
          <Link href={id('download')}>Unduh QuickPic</Link> di komputer yang akan menjadi photobox, lalu buka. Halaman itu juga menjelaskan peringatan yang muncul pertama kali. QuickPic memenuhi layar dan meminta kode.
        </p>
      ),
    },
    {
      name: 'Buat akun',
      text: (
        <p>
          Di HP atau komputer lain, buka <a href={dashboardHref()}>dashboard</a> dan tekan <b>Belum punya akun? Buat akun</b>. Buka tautan yang kami kirim ke email Anda, lalu masuk. Dashboard bisa diganti ke bahasa Indonesia dengan tombol <b>ID</b>.
        </p>
      ),
    },
    {
      name: 'Pasangkan photobox',
      text: (
        <>
          <p>
            Di dashboard, buka <b>Photobox</b>, tekan <b>Tambah photobox</b>, dan beri nama. Anda mendapat kode sepuluh angka. Ketik kode itu di photobox dalam 15 menit.
          </p>
          <p>Setelah itu, semua yang Anda ubah di dashboard sampai ke photobox dengan sendirinya.</p>
        </>
      ),
      shot: 'pair',
      alt: 'Layar pertama photobox, “Pair this booth”, dengan empat dari sepuluh angka sudah diketik.',
    },
    {
      name: 'Atur PIN',
      text: (
        <>
          <p>
            Di dashboard, buka <b>Pengguna</b>, tekan ikon pensil di samping nama Anda, dan isi PIN enam angka. Untuk rekan kerja, tekan <b>Tambah pengguna</b>.
          </p>
          <p>
            Lalu tekan pojok kiri atas layar awal photobox dan ketik PIN Anda. Menu staf terbuka, dengan <b>Settings</b> (pengaturan), <b>Sessions</b> (sesi), dan <b>Exit</b> (keluar). Menu ini masih berbahasa Inggris.
          </p>
        </>
      ),
    },
    {
      name: 'Hubungkan kamera',
      text: (
        <>
          <p>Webcam langsung bisa dipakai begitu dicolokkan. Untuk Canon:</p>
          <ul>
            <li>Hubungkan dengan kabel USB dan nyalakan.</li>
            <li>Pilih mode foto, bukan video.</li>
            <li>Tutup EOS Utility. Dua program tidak bisa memakai kamera bersamaan.</li>
            <li>Matikan auto power off, supaya kamera tidak tidur di sela-sela tamu.</li>
          </ul>
          <p>
            Di menu staf, buka <b>Settings</b>, lalu <b>Camera</b>. Kalau <b>Use DSLR</b> menyala, QuickPic memakai Canon saat tersambung dan webcam saat tidak.
          </p>
        </>
      ),
      shot: 'staff-camera',
      alt: 'Pengaturan kamera di photobox: gambar langsung, dengan Use DSLR menyala.',
    },
    {
      name: 'Hubungkan printer',
      text: (
        <>
          <p>
            Pasang driver printernya dan coba cetak dari program lain dulu. Lalu buka <b>Settings</b>, <b>Printer</b> di photobox dan nyalakan <b>Print</b>. Printer DNP dan Citizen ditemukan sendiri oleh QuickPic. Printer lain Anda pilih dari daftar. Tekan <b>Test print</b> untuk mencobanya.
          </p>
          <p>Satu lembar 4×6 muat dua strip. Kalau driver printernya punya potongan 2 inci, printer yang memotongnya. Kalau tidak, pakai gunting.</p>
        </>
      ),
      shot: 'staff-printer',
      alt: 'Pengaturan printer di photobox: printer DNP yang siap, Print menyala, satu salinan, dan tombol Test print.',
    },
    {
      name: 'Pilih harga dan coba',
      text: (
        <>
          <p>
            Photobox baru gratis untuk tamu. Untuk memasang harga, buka <b>Photobox</b> di dashboard, tekan ikon pensil, dan pilih harga di bagian <b>Penjualan</b>.
          </p>
          <p>
            Untuk sekarang, pilih <b>Diketik staf</b>. Tamu membayar ke staf Anda, dan staf mengetik jumlahnya. Harga yang lain menampilkan kode QRIS, tetapi kode itu masih contoh dan belum bisa menerima uang.
          </p>
          <p>
            Layar tamu dimulai dalam bahasa Inggris. Gantilah di bagian <b>Tampilan</b>, <b>Bahasa</b>.
          </p>
          <p>Terakhir, jadilah tamu. Berpose, hias foto, cetak, dan pindai kode QR-nya.</p>
        </>
      ),
    },
  ],
};

type Topic = [string, Array<[string, React.ReactNode]>];

const QUESTIONS: Record<Lang, Topic[]> = {
  en: [
    [
      'Guests',
      [
        ['How do guests get their photos?', 'They scan the QR code at the end of the session. It opens a page with the strip, every photo, a GIF and the live clips, ready to save.'],
        [
          'How long do photos stay online?',
          <>
            Seven days. You can choose anything from 1 to 90 in the dashboard, under <b>Settings</b>. After that the pictures are deleted.
          </>,
        ],
        [
          'A guest lost the page. Can they get it back?',
          <>
            Yes, as long as the photos are online. Open <b>Gallery</b> in the dashboard, find their strip, press <b>Copy link</b> and send it.
          </>,
        ],
        [
          'A guest wants their photos deleted. How?',
          <>
            Open <b>Gallery</b> in the dashboard, find their strip and press <b>Delete photos</b>. Within minutes the photos, clips and GIF are offline, and the guest’s page says they were deleted. The sale stays in your numbers, with the guest’s name and number if they left them. Copies people have already saved stay with them.
          </>,
        ],
        [
          'Can I use my own logo and frames?',
          <>
            Yes. Your logo, colours and background are on the photobox’s own page, under <b>Look</b>. Under <b>Frame</b> you upload a PNG with see-through windows, and QuickPic finds the windows.
          </>,
        ],
      ],
    ],
    [
      'Money',
      [
        ['Can guests pay with QRIS?', 'Not inside QuickPic yet. The code on the pay screen is a sample. Guests can pay your staff in cash, or scan your own QRIS code, and staff type the amount on the photobox.'],
        [
          'What if staff type the wrong price?',
          <>
            Open <b>Income</b> in the dashboard and press <b>Correct price</b> beside the sale. The first amount stays on the record.
          </>,
        ],
        ['What does QuickPic cost?', 'Nothing. There’s no paid version today.'],
      ],
    ],
    [
      'Camera and printer',
      [
        ['The Canon isn’t found', 'Check the cable, and that the camera is on and in a photo mode. Close EOS Utility, and on a Mac also Image Capture. Then unplug the camera and plug it in again.'],
        [
          'The printer does nothing',
          <>
            On the photobox, open <b>Settings</b>, <b>Printer</b> and press <b>Check</b>. It says Ready, Offline, Out of paper or Stopped. Also see that <b>Print</b> is on. It’s off on a new photobox.
          </>,
        ],
        [
          'One strip didn’t print',
          <>
            In the staff menu, open <b>Sessions</b> and pick the one marked <b>Not printed</b>. Press <b>Print again, free</b>.
          </>,
        ],
        [
          'Can I use it without a printer?',
          <>
            Yes. Leave <b>Print</b> off, and guests get everything through the QR code.
          </>,
        ],
        [
          'What should I buy?',
          <>
            A laptop with a webcam is enough to start. The <Link href={en('equipment')}>equipment list</Link> has cameras, printers, light and paper.
          </>,
        ],
      ],
    ],
    [
      'Internet and updates',
      [
        ['What happens when the internet drops?', 'Guests can go on, and strips still print. The photos wait on the computer and upload when the connection is back. Until then the guest’s page says they aren’t ready yet. You do need internet to start QuickPic.'],
        [
          'How do I get a new version?',
          <>
            On Windows, QuickPic updates by itself between guests. On a Mac, <Link href={en('download')}>download the new version</Link> and replace the old one.
          </>,
        ],
        [
          'How do I close QuickPic?',
          <>
            Tap the top-left corner of the start screen, type your PIN and press <b>Exit</b>. Before it’s paired, hold <b>Hold to exit</b> on the first screen for three seconds.
          </>,
        ],
      ],
    ],
    [
      'Team and account',
      [
        [
          'I forgot my PIN',
          <>
            Open <b>Users</b> in the dashboard and set a new one. It works on the photobox straight away.
          </>,
        ],
        ['The PIN pad is locked', 'Five wrong PINs lock it for 30 seconds. Every wrong PIN after that locks it for longer, up to 15 minutes. Wait for the countdown.'],
        [
          'Can I run more than one photobox?',
          <>
            Yes. Add each one under <b>Photobox</b> and pair it with its own code. One dashboard shows them all.
          </>,
        ],
        [
          'How do I move a photobox to another computer?',
          <>
            Press <b>Unpair</b> beside it in the dashboard, then <b>Pair</b>. Type the new code on the other computer.
          </>,
        ],
        [
          'How do I delete my account?',
          <>
            <Link href={en('contact')}>Write to us</Link>. We delete it by hand for now.
          </>,
        ],
      ],
    ],
  ],
  id: [
    [
      'Tamu',
      [
        ['Bagaimana tamu mendapat fotonya?', 'Tamu memindai kode QR di akhir sesi. Halamannya berisi strip, semua foto, GIF, dan klip live, siap disimpan.'],
        [
          'Berapa lama foto tersimpan online?',
          <>
            Tujuh hari. Anda bisa memilih 1 sampai 90 hari di dashboard, menu <b>Pengaturan</b>. Setelah itu fotonya dihapus.
          </>,
        ],
        [
          'Tamu kehilangan halamannya. Bisa dibuka lagi?',
          <>
            Bisa, selama fotonya masih online. Buka <b>Galeri</b> di dashboard, cari stripnya, tekan <b>Salin tautan</b>, lalu kirim.
          </>,
        ],
        [
          'Tamu ingin fotonya dihapus. Bagaimana caranya?',
          <>
            Buka <b>Galeri</b> di dashboard, cari stripnya, lalu tekan <b>Hapus foto</b>. Dalam beberapa menit foto, klip, dan GIF-nya tidak lagi online, dan halaman tamu memberi tahu bahwa fotonya sudah dihapus. Penjualannya tetap tercatat, dengan nama dan nomor tamu kalau diisi. Salinan yang sudah disimpan orang tetap ada pada mereka.
          </>,
        ],
        [
          'Bisakah memakai logo dan frame sendiri?',
          <>
            Bisa. Logo, warna, dan latar ada di halaman photobox, bagian <b>Tampilan</b>. Di menu <b>Frame</b>, unggah PNG dengan jendela transparan, dan QuickPic menemukan jendelanya.
          </>,
        ],
      ],
    ],
    [
      'Uang',
      [
        ['Bisakah tamu membayar dengan QRIS?', 'Belum bisa di dalam QuickPic. Kode di layar bayar masih contoh. Tamu bisa membayar tunai ke staf, atau memindai kode QRIS milik Anda, lalu staf mengetik jumlahnya di photobox.'],
        [
          'Bagaimana kalau staf salah mengetik harga?',
          <>
            Buka <b>Pemasukan</b> di dashboard dan tekan <b>Perbaiki harga</b> di samping transaksinya. Jumlah pertamanya tetap tercatat.
          </>,
        ],
        ['Berapa biaya QuickPic?', 'Gratis. Saat ini tidak ada versi berbayar.'],
      ],
    ],
    [
      'Kamera dan printer',
      [
        ['Canon tidak ditemukan', 'Periksa kabelnya, dan pastikan kamera menyala dalam mode foto. Tutup EOS Utility, dan di Mac tutup juga Image Capture. Lalu cabut kamera dan colokkan lagi.'],
        [
          'Printer diam saja',
          <>
            Di photobox, buka <b>Settings</b>, <b>Printer</b> dan tekan <b>Check</b>. Muncul Ready (siap), Offline, Out of paper (kertas habis), atau Stopped (berhenti). Pastikan juga <b>Print</b> menyala. Di photobox baru, Print masih mati.
          </>,
        ],
        [
          'Satu strip tidak tercetak',
          <>
            Di menu staf, buka <b>Sessions</b> dan pilih yang bertanda <b>Not printed</b>. Tekan <b>Print again, free</b>.
          </>,
        ],
        [
          'Bisakah dipakai tanpa printer?',
          <>
            Bisa. Biarkan <b>Print</b> mati, dan tamu mendapat semuanya lewat kode QR.
          </>,
        ],
        [
          'Apa yang sebaiknya saya beli?',
          <>
            Untuk mulai, laptop dengan webcam sudah cukup. <Link href={id('equipment')}>Daftar perlengkapan</Link> memuat kamera, printer, lampu, dan kertas.
          </>,
        ],
      ],
    ],
    [
      'Internet dan pembaruan',
      [
        ['Bagaimana kalau internet putus?', 'Tamu bisa lanjut dan strip tetap tercetak. Foto menunggu di komputer dan diunggah saat internet kembali. Sampai saat itu, halaman tamu bilang fotonya belum siap. Untuk memulai QuickPic, internet harus ada.'],
        [
          'Bagaimana mendapat versi baru?',
          <>
            Di Windows, QuickPic memperbarui diri di sela-sela tamu. Di Mac, <Link href={id('download')}>unduh versi barunya</Link> dan ganti yang lama.
          </>,
        ],
        [
          'Bagaimana menutup QuickPic?',
          <>
            Tekan pojok kiri atas layar awal, ketik PIN Anda, lalu tekan <b>Exit</b>. Sebelum dipasangkan, tahan <b>Hold to exit</b> di layar pertama selama tiga detik.
          </>,
        ],
      ],
    ],
    [
      'Tim dan akun',
      [
        [
          'Saya lupa PIN',
          <>
            Buka <b>Pengguna</b> di dashboard dan atur PIN baru. PIN itu langsung berlaku di photobox.
          </>,
        ],
        ['Papan PIN terkunci', 'Lima kali salah PIN menguncinya selama 30 detik. Setiap salah PIN sesudahnya mengunci lebih lama, sampai 15 menit. Tunggu hitungan mundurnya.'],
        [
          'Bisakah menjalankan lebih dari satu photobox?',
          <>
            Bisa. Tambahkan masing-masing di menu <b>Photobox</b> dan pasangkan dengan kodenya sendiri. Semuanya terlihat di satu dashboard.
          </>,
        ],
        [
          'Bagaimana memindahkan photobox ke komputer lain?',
          <>
            Tekan <b>Lepas</b> di samping photobox itu di dashboard, lalu <b>Pasangkan</b>. Ketik kode barunya di komputer yang lain.
          </>,
        ],
        [
          'Bagaimana menghapus akun saya?',
          <>
            <Link href={id('contact')}>Hubungi kami</Link>. Untuk sekarang, kami menghapusnya secara manual.
          </>,
        ],
      ],
    ],
  ],
};

const COPY = {
  en: {
    headline: 'Set up your photobooth',
    lead: 'Seven steps, from installing QuickPic to your first print.',
    steps: 'Steps',
    questions: 'Questions',
    read: 'Before you buy',
    stuck: 'Still stuck?',
    stuckLead: 'Tell us what you did and what the screen said.',
    stuckButton: 'Contact',
  },
  id: {
    headline: 'Siapkan photobooth Anda',
    lead: 'Tujuh langkah, dari memasang QuickPic sampai cetakan pertama.',
    steps: 'Langkah',
    questions: 'Pertanyaan',
    read: 'Sebelum membeli',
    stuck: 'Masih buntu?',
    stuckLead: 'Ceritakan apa yang Anda lakukan dan apa yang muncul di layar.',
    stuckButton: 'Kontak',
  },
};

export function Help({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <SitePage page="help" lang={lang}>
      <section className={TONE.paper}>
        <div className={`${wide} pt-8 sm:pt-14 pb-18 sm:pb-28`}>
          <div className="grid gap-5 max-w-[56rem]">
            <h1 className={title.h1}>{copy.headline}</h1>
            <p className={lead}>{copy.lead}</p>
          </div>
          <div className="mt-14 sm:mt-20">
            <Chapters
              label={copy.steps}
              items={STEPS[lang].map(({ name, text, shot, alt = '' }) => ({
                name,
                text,
                more: shot && (
                  <div className="mt-3 max-w-[46rem] rounded-xl sm:rounded-2xl overflow-hidden">
                    <Shot name={shot} lang="en" alt={alt} sizes="(min-width: 64rem) 736px, 92vw" />
                  </div>
                ),
              }))}
            />
          </div>
        </div>
      </section>

      <Band tone="grey">
        <h2 className={title.h2}>{copy.questions}</h2>
        <div className="mt-12 grid gap-14">
          {QUESTIONS[lang].map(([topic, items]) => (
            <div key={topic} className="grid gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
              <h3 className="poster text-[clamp(1.9rem,3vw,2.6rem)] lg:pt-5">{topic}</h3>
              <Questions items={items} level="h4" />
            </div>
          ))}
        </div>
      </Band>

      <Band>
        <h2 className={title.h2}>{copy.read}</h2>
        <ReadNext pages={['equipment', 'choose']} lang={lang} />
      </Band>

      <section className={TONE.accent}>
        <div className={`${wide} py-18 sm:py-24 flex flex-wrap items-end justify-between gap-x-16 gap-y-8`}>
          <div className="grid gap-5 max-w-[42rem]">
            <h2 className={title.h2}>{copy.stuck}</h2>
            <p className={lead}>{copy.stuckLead}</p>
          </div>
          <LinkButton href={pathOf('contact', lang)} look="white">
            {copy.stuckButton}
          </LinkButton>
        </div>
      </section>
    </SitePage>
  );
}
