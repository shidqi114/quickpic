import Link from 'next/link';
import { dashboardHref } from '@/lib/routes';
import { pathOf, type Lang, type PageKey } from '@/lib/site/pages';
import { Chapters, type Chapter } from './Chapters';
import { Band, lead, LinkButton, Questions, ReadNext, Shot, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';

interface Step extends Chapter {
  /** A picture of the photobox. */
  shot?: 'setup' | 'fix';
  alt?: string;
}

const en = (key: PageKey) => pathOf(key, 'en');
const id = (key: PageKey) => pathOf(key, 'id');

// The makers' own pages. The desktop app sends people to the step called `driver` when their printer has none.
const DNP = 'https://dnpphoto.eu/downloads/';
const CITIZEN = 'https://www.citizen-systems.com/en/support/drivers-and-tools/';
const SMART_APP_CONTROL = 'https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003';

const STEPS: Record<Lang, Step[]> = {
  en: [
    {
      name: 'Make your account',
      text: (
        <>
          <p>
            On the computer that will be your photobox, open the <a href={dashboardHref()}>dashboard</a> and press <b>New here? Create an account</b>. Open the link we email you, then sign in.
          </p>
          <p>Stay signed in. QuickPic uses this browser to add the computer to your dashboard.</p>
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
          <p>QuickPic takes the Canon when it’s there and the webcam when it isn’t.</p>
        </>
      ),
    },
    {
      id: 'driver',
      name: 'Connect the printer',
      text: (
        <>
          <p>DNP and Citizen printers need a driver from their maker. You install it once on each computer:</p>
          <ol>
            <li>Switch the printer off and pull out its USB cable.</li>
            <li>
              Download the driver for your model from <a href={DNP}>DNP</a> or <a href={CITIZEN}>Citizen</a>.
            </li>
            <li>
              Open the file and follow it. If it’s a ZIP file, right-click it and press <b>Extract All</b> first.
            </li>
            <li>Restart the computer. Then plug the cable in and switch the printer on.</li>
          </ol>
          <p>QuickPic finds the printer by itself. If yours is from another maker, it asks which one to use. Without a printer, guests get everything through the QR code.</p>
          <p>Two strips fit on one 4×6 sheet. If the driver has a 2-inch cut, the printer cuts them apart. If it doesn’t, use scissors.</p>
        </>
      ),
    },
    {
      name: 'Install QuickPic',
      text: (
        <>
          <p>
            <Link href={en('download')}>Download QuickPic</Link> on the same computer and open the file. Windows warns you, because Microsoft doesn’t know QuickPic yet. Press <b>More info</b>, then <b>Run anyway</b>. A Mac takes more steps, and the download page has them.
          </p>
          <p>The rest goes by itself. Your browser opens for a moment and adds the computer to your dashboard. Then QuickPic looks for the internet, the camera and the printer. If something is missing, it says what to do, and goes on once it’s there.</p>
          <p>From now on, what you change in the dashboard reaches the photobox by itself.</p>
        </>
      ),
      shot: 'setup',
      alt: 'The photobox after installing: internet, camera and printer each have a tick, and it says Ready for guests.',
    },
    {
      name: 'Set a PIN',
      text: (
        <>
          <p>
            In the dashboard, open <b>Users</b>, press the pencil beside your own name and fill in a PIN of six digits. For a colleague, press <b>Add user</b>.
          </p>
          <p>
            Then tap the top-left corner of the photobox’s start screen and type your PIN. This opens the staff menu, with <b>Settings</b>, <b>Sessions</b>, <b>Troubleshoot</b> and <b>Exit</b>.
          </p>
          <p>
            Press <b>Troubleshoot</b> when something doesn’t work. It finds out what’s wrong, fixes what it can, and gives you steps for the rest.
          </p>
        </>
      ),
      shot: 'fix',
      alt: 'Troubleshoot on the photobox: the printer had stopped and is marked Fixed, and everything works.',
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
      name: 'Buat akun',
      text: (
        <>
          <p>
            Di komputer yang akan menjadi photobox, buka <a href={dashboardHref()}>dashboard</a> dan tekan <b>Belum punya akun? Buat akun</b>. Buka tautan yang kami kirim ke email Anda, lalu masuk. Dashboard bisa diganti ke bahasa Indonesia dengan tombol <b>ID</b>.
          </p>
          <p>Jangan keluar dari akun itu. QuickPic memakai browser ini untuk menambahkan komputernya ke dashboard Anda.</p>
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
          <p>QuickPic memakai Canon saat tersambung dan webcam saat tidak.</p>
        </>
      ),
    },
    {
      id: 'driver',
      name: 'Hubungkan printer',
      text: (
        <>
          <p>Printer DNP dan Citizen butuh driver dari pembuatnya. Cukup dipasang satu kali di tiap komputer:</p>
          <ol>
            <li>Matikan printer dan cabut kabel USB-nya.</li>
            <li>
              Unduh driver untuk model printer Anda dari <a href={DNP}>DNP</a> atau <a href={CITIZEN}>Citizen</a>.
            </li>
            <li>
              Buka filenya dan ikuti langkahnya. Kalau berupa file ZIP, klik kanan dan pilih <b>Extract All</b> dulu.
            </li>
            <li>Mulai ulang komputernya. Lalu colokkan kabelnya dan nyalakan printer.</li>
          </ol>
          <p>QuickPic menemukan printernya sendiri. Kalau mereknya lain, QuickPic bertanya printer mana yang dipakai. Tanpa printer, tamu mendapat semuanya lewat kode QR.</p>
          <p>Satu lembar 4×6 muat dua strip. Kalau driver printernya punya potongan 2 inci, printer yang memotongnya. Kalau tidak, pakai gunting.</p>
        </>
      ),
    },
    {
      name: 'Pasang QuickPic',
      text: (
        <>
          <p>
            <Link href={id('download')}>Unduh QuickPic</Link> di komputer yang sama dan buka filenya. Windows memberi peringatan, karena Microsoft belum mengenal QuickPic. Tekan <b>More info</b>, lalu <b>Run anyway</b>. Di Mac langkahnya lebih banyak, dan semuanya ada di halaman unduhan.
          </p>
          <p>Sisanya berjalan sendiri. Browser Anda terbuka sebentar dan menambahkan komputernya ke dashboard. Lalu QuickPic mencari internet, kamera, dan printer. Kalau ada yang kurang, QuickPic memberi tahu apa yang harus dilakukan, dan lanjut begitu semuanya ada.</p>
          <p>Setelah itu, semua yang Anda ubah di dashboard sampai ke photobox dengan sendirinya.</p>
        </>
      ),
      shot: 'setup',
      alt: 'Photobox setelah dipasang: internet, kamera, dan printer sudah dicentang, dan tertulis Siap untuk tamu.',
    },
    {
      name: 'Atur PIN',
      text: (
        <>
          <p>
            Di dashboard, buka <b>Pengguna</b>, tekan ikon pensil di samping nama Anda, dan isi PIN enam angka. Untuk rekan kerja, tekan <b>Tambah pengguna</b>.
          </p>
          <p>
            Lalu tekan pojok kiri atas layar awal photobox dan ketik PIN Anda. Menu staf terbuka, dengan <b>Settings</b> (pengaturan), <b>Sessions</b> (sesi), <b>Troubleshoot</b> (perbaikan), dan <b>Exit</b> (keluar). Menu ini masih berbahasa Inggris.
          </p>
          <p>
            Tekan <b>Troubleshoot</b> kalau ada yang tidak berfungsi. Photobox mencari penyebabnya, memperbaiki yang bisa diperbaiki, dan memberi langkah untuk sisanya.
          </p>
        </>
      ),
      shot: 'fix',
      alt: 'Perbaikan di photobox: printer tadi berhenti dan kini bertanda Sudah beres, dan semuanya berfungsi.',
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
      'Installing',
      [
        [
          'The browser warns about the file',
          <>
            Few people have downloaded it yet, so browsers are careful. In Edge, press the three dots beside the file, then <b>Keep</b>, <b>Show more</b> and <b>Keep anyway</b>. In Chrome, press the file in the list of downloads and choose to keep it.
          </>,
        ],
        [
          'Windows shows no “Run anyway”',
          <>
            Then Smart App Control is on. It only lets in programs that Microsoft knows, and you can’t make an exception for one program. <a href={SMART_APP_CONTROL}>Microsoft explains</a> how to switch it off and what that means for your computer. Or use another computer.
          </>,
        ],
        [
          'The photobox keeps showing a QR code',
          <>
            It isn’t in your dashboard yet. Scan the code with your phone and sign in there. Or press <b>Open the browser again</b> and sign in on the computer itself.
          </>,
        ],
        ['QuickPic doesn’t open any more', 'Open the installer again. It puts QuickPic back in order and starts it. Your settings stay, and so do photos that still have to upload.'],
      ],
    ],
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
        [
          'The Canon isn’t found',
          <>
            Check the cable, and that the camera is on and in a photo mode. Close EOS Utility, and on a Mac also Image Capture. Then press <b>Troubleshoot</b> in the staff menu.
          </>,
        ],
        [
          'The printer does nothing',
          <>
            Press <b>Troubleshoot</b> in the staff menu. It starts a stopped printer again, and says so when it’s the paper, the cable or the driver. Also see that <b>Print</b> is on, under <b>Settings</b>, <b>Printer</b>.
          </>,
        ],
        [
          'One strip didn’t print',
          <>
            The guest gets a code of eight digits. With <b>Collect a print</b> on the start screen, they print the strip themselves, on this photobox or on another one of yours. Staff can do it too: open <b>Sessions</b> in the staff menu, pick the one marked <b>Not printed</b> and press <b>Print again, free</b>.
          </>,
        ],
        [
          'Can I use it without a printer?',
          <>
            Yes. Press <b>Start without printing</b> after installing, and guests get everything through the QR code. If you plug in a DNP or Citizen printer later, QuickPic finds it.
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
        ['Can I run more than one photobox?', 'Yes. Install QuickPic on each computer. One dashboard shows them all.'],
        [
          'Can I fix a photobox when I’m not there?',
          <>
            Often, yes. Open <b>Photobox</b> in the dashboard and press the wrench beside it. The photobox checks itself and fixes what it can, as long as it’s on and has internet. If somebody has to touch it, you can send them the steps by WhatsApp.
          </>,
        ],
        [
          'How do I move a photobox to another computer?',
          <>
            Press <b>Unpair</b> beside it in the dashboard, then install QuickPic on the other computer. Your browser asks which photobox it is.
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
      'Memasang',
      [
        [
          'Browser memperingatkan soal filenya',
          <>
            Belum banyak orang mengunduhnya, jadi browser berhati-hati. Di Edge, tekan titik tiga di samping file, lalu <b>Keep</b>, <b>Show more</b>, dan <b>Keep anyway</b>. Di Chrome, tekan filenya di daftar unduhan dan pilih untuk menyimpannya.
          </>,
        ],
        [
          'Di Windows tidak ada “Run anyway”',
          <>
            Artinya Smart App Control menyala. Fitur ini hanya mengizinkan program yang dikenal Microsoft, dan tidak bisa dikecualikan untuk satu program. <a href={SMART_APP_CONTROL}>Microsoft menjelaskan</a> cara mematikannya dan akibatnya bagi komputer Anda. Atau pakai komputer lain.
          </>,
        ],
        [
          'Photobox terus menampilkan kode QR',
          <>
            Photobox itu belum ada di dashboard Anda. Pindai kodenya dengan HP dan masuk di sana. Atau tekan <b>Buka lagi browsernya</b> dan masuk di komputernya sendiri.
          </>,
        ],
        ['QuickPic tidak mau terbuka lagi', 'Buka lagi penginstalnya. QuickPic dibereskan lalu terbuka. Pengaturan Anda tetap ada, begitu juga foto yang masih menunggu diunggah.'],
      ],
    ],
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
        [
          'Canon tidak ditemukan',
          <>
            Periksa kabelnya, dan pastikan kamera menyala dalam mode foto. Tutup EOS Utility, dan di Mac tutup juga Image Capture. Lalu tekan <b>Troubleshoot</b> di menu staf.
          </>,
        ],
        [
          'Printer diam saja',
          <>
            Tekan <b>Troubleshoot</b> di menu staf. Printer yang berhenti dijalankan lagi, dan Anda diberi tahu kalau masalahnya kertas, kabel, atau driver. Pastikan juga <b>Print</b> menyala, di <b>Settings</b>, <b>Printer</b>.
          </>,
        ],
        [
          'Satu strip tidak tercetak',
          <>
            Tamu mendapat kode delapan angka. Dengan <b>Ambil cetakan</b> di layar awal, tamu mencetak stripnya sendiri, di photobox ini atau di photobox Anda yang lain. Staf juga bisa: di menu staf, buka <b>Sessions</b>, pilih yang bertanda <b>Not printed</b>, lalu tekan <b>Print again, free</b>.
          </>,
        ],
        [
          'Bisakah dipakai tanpa printer?',
          <>
            Bisa. Tekan <b>Mulai tanpa cetak</b> setelah memasang, dan tamu mendapat semuanya lewat kode QR. Kalau nanti Anda mencolokkan printer DNP atau Citizen, QuickPic menemukannya.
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
        ['Bisakah menjalankan lebih dari satu photobox?', 'Bisa. Pasang QuickPic di tiap komputer. Semuanya terlihat di satu dashboard.'],
        [
          'Bisakah memperbaiki photobox dari jauh?',
          <>
            Sering kali bisa. Buka <b>Photobox</b> di dashboard dan tekan ikon kunci pas di sampingnya. Photobox memeriksa dirinya dan memperbaiki yang bisa diperbaiki, selama menyala dan terhubung ke internet. Kalau harus ada yang menanganinya di tempat, langkahnya bisa Anda kirim lewat WhatsApp.
          </>,
        ],
        [
          'Bagaimana memindahkan photobox ke komputer lain?',
          <>
            Tekan <b>Lepas</b> di samping photobox itu di dashboard, lalu pasang QuickPic di komputer yang lain. Browser Anda akan bertanya photobox yang mana.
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
    lead: 'Six steps, from your account to your first print.',
    steps: 'Steps',
    questions: 'Questions',
    read: 'Before you buy',
    stuck: 'Still stuck?',
    stuckLead: 'Tell us what you did and what the screen said.',
    stuckButton: 'Contact',
  },
  id: {
    headline: 'Siapkan photobooth Anda',
    lead: 'Enam langkah, dari membuat akun sampai cetakan pertama.',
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
              items={STEPS[lang].map(({ shot, alt = '', ...step }) => ({
                ...step,
                more: shot && (
                  <div className="mt-3 max-w-[46rem] rounded-xl sm:rounded-2xl overflow-hidden">
                    <Shot name={shot} lang={lang} alt={alt} sizes="(min-width: 64rem) 736px, 92vw" />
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
