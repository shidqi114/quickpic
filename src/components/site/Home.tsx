import Link from 'next/link';
import { Check, Download } from 'lucide-react';
import { pathOf, type Lang } from '@/lib/site/pages';
import { Ending } from './Ending';
import { Band, Facts, lead, LinkButton, Questions, Shot, StartDisc, title, wide } from './parts';
import { SitePage } from './SitePage';
import { StartPicture } from './StartPicture';

/** The four poses that land on the strip. */
const POSES = ['friends-1', 'friends-4', 'friends-2', 'friends-3'];

const SHOTS = ['start', 'camera', 'decorate', 'done'];
const PRICES = ['start-free', 'start', 'pay', 'staff-pay'];
const LOOKS = ['look-wedding', 'look-cafe', 'look-birthday'];

const COPY = {
  en: {
    headline: 'Run a photobooth from your laptop',
    lead: 'Free photobooth software for Windows and Mac. Guests pose, or recreate an old photo of theirs, and leave with a print and a QR code.',
    start: 'Start',
    startLabel: 'Start the online photobooth',
    here: 'Try it here',
    download: 'Download free',
    needs: 'Windows 10 or newer, or a Mac with an Apple chip.',
    old: {
      title: 'Bring an old photo and take it again',
      lead: 'Guests hold an old photo up to the camera. It lies faintly over the live picture while they strike the same pose, and both come out on one strip.',
      screenAlt: 'The camera screen at pose 1 of 3. The two friends’ childhood photo lies faintly over the live picture of the same two friends.',
      stripAlt: 'The strip that comes out: the childhood photo labelled Then, and below it the same two friends today, labelled Now.',
    },
    help: [
      ['A failed print isn’t lost', 'The guest gets a code and prints the strip on another of your photoboxes, free. Nobody has to come and help.', 'code', 'The last screen after a print failed: “Your print didn’t come out”, and a code of eight digits.'],
      ['It finds the fault and fixes it', 'When the printer stops or the camera hangs, staff press Troubleshoot. It fixes what it can and gives plain steps for the rest. You can do it from your phone, too.', 'fix', 'Troubleshoot on the photobox: “The printer has stopped”, with a Fix button. Everything else works.'],
    ],
    guests: 'What your guests see',
    steps: [
      ['They tap Start', 'The screen shows your camera’s live picture, your name and the price.', 'The start screen: a photo of two friends, a photo strip, a round Start button and the price Rp 35.000.'],
      ['They pose', 'You set 1 to 12 shots. Every photo stays in view while they pose, and a tap retakes one.', 'The camera screen at pose 5 of 8, with the four photos taken so far beside the live picture.'],
      ['They decorate', 'They pick a frame, then add filters, stickers and labels.', 'The decorating screen, with a heart, a crown and the label Best day ever on a photo.'],
      ['They take it home', 'The strip prints, and the QR code opens the photos, a GIF and live clips on their phone.', 'The last screen, with the finished strip and a QR code.'],
    ],
    look: 'It carries your name',
    lookLead: 'Set the title, colours, background and logo for each photobox. Save a look as a template and use it again at the next event.',
    looks: ['A wedding: “Lala & Bayu” on a dark red screen, marked Free.', 'A café: “Kopi Sore” on a yellow screen, at Rp 25.000.', 'A birthday: “Nina turns 7” on a green screen, marked Free.'],
    price: 'You choose how guests pay',
    priceLead: 'Each photobox has its own setting, and you change it from the dashboard.',
    priceLegend: 'Ways to charge',
    prices: [
      ['Free', 'For weddings and private events. The start screen says Free.', 'The start screen with a Free tag beside the Start button.'],
      ['General price', 'One price for all photoboxes that follow it. Change it once and they all change.', 'The start screen with the price Rp 35.000 beside the Start button.'],
      ['Own price', 'A price for this photobox alone. Like the general price, it can include 2 or 3 sessions at once and extra prints.', 'The pay screen, with one, two or three sessions, extra prints and a sample QRIS code.'],
      ['Typed by staff', 'Guests pay your staff. Staff enter their PIN and the amount, and it counts as cash.', 'A blue screen that says: Pay our staff to start.'],
    ],
    qris: 'The QRIS code on the pay screen is a sample. QuickPic can’t take or check QRIS payments yet, so charge with “Typed by staff” for now.',
    dashboard: 'Your photoboxes on one page',
    dashboardLead: 'The dashboard opens in any browser, also on your phone.',
    dashboardAlt: 'The dashboard: 10 sessions, 11 prints and Rp 233.000 today, four photoboxes online, one printer out of paper, and the latest strips.',
    phoneAlt: 'The same page on a phone.',
    example: 'Example data',
    can: [
      'Income per photobox and per location, with an Excel file for your books',
      'A note when a printer is out of paper or photos are waiting to upload',
      'Your own frames, filters, vouchers and start screen',
      'Staff with their own PIN, and a list of every session they let through without paying',
    ],
    more: 'All features',
    need: 'What you need',
    needs2: [
      ['Computer', 'A laptop or mini PC with Windows 10 or newer, or a Mac with an Apple chip. A touchscreen is easiest for guests.'],
      ['Camera', 'The laptop’s own webcam, a USB webcam, or a Canon EOS camera on a USB cable.'],
      ['Printer', 'A photo printer that works with your computer. DNP and Citizen printers are picked automatically.'],
      ['Paper', '4×6 inch. Two strips fit on one sheet.'],
      ['Internet', 'To start the app and to upload photos.'],
    ] as Array<[string, string]>,
    list: 'Read the equipment list',
    wrong: 'When something goes wrong',
    wrongs: [
      ['The Wi-Fi drops', 'Guests keep shooting and printing. Their photos upload when it’s back. Only starting the app needs internet.'],
      ['The paper runs out', 'The guest gets a code for the missing strip. It prints on this photobox once there’s a new roll, or on another one.'],
      ['A guest walks off', 'After five minutes without a touch, the start screen comes back.'],
      ['Staff type the wrong price', 'Correct it in Income. The first amount stays on the record.'],
      ['Someone guesses PINs', 'Five wrong ones lock the PIN pad for 30 seconds. After that every miss locks it longer.'],
    ] as Array<[string, string]>,
    questions: 'Questions',
  },
  id: {
    headline: 'Jalankan photobooth dari laptop Anda',
    lead: 'Aplikasi photobooth gratis untuk Windows dan Mac. Tamu berpose, atau mengulang foto lama mereka, lalu pulang membawa hasil cetak dan kode QR.',
    start: 'Mulai',
    startLabel: 'Mulai photobooth online',
    here: 'Coba di sini',
    download: 'Unduh gratis',
    needs: 'Windows 10 ke atas, atau Mac dengan chip Apple.',
    old: {
      title: 'Bawa foto lama, ulangi posenya',
      lead: 'Tamu memegang foto lama di depan kamera. Foto itu tampil samar di atas gambar langsung selagi mereka meniru posenya, lalu keduanya tercetak di satu strip.',
      screenAlt: 'Layar kamera pada pose 1 dari 3. Foto masa kecil dua sahabat tampil samar di atas gambar langsung dua sahabat yang sama.',
      stripAlt: 'Strip yang keluar: foto masa kecil berlabel Dulu, dan di bawahnya dua sahabat yang sama sekarang, berlabel Kini.',
    },
    help: [
      ['Cetakan gagal tidak hilang', 'Tamu mendapat kode dan mencetak stripnya di photobox Anda yang lain, gratis. Tidak perlu ada yang datang membantu.', 'code', 'Layar terakhir setelah cetakan gagal: “Foto gagal dicetak”, dan kode delapan angka.'],
      ['Tahu masalahnya, lalu membereskannya', 'Saat printer berhenti atau kamera macet, staf menekan Troubleshoot. Yang bisa diperbaiki langsung dibereskan, dan sisanya dijelaskan langkah demi langkah. Anda juga bisa melakukannya dari HP.', 'fix', 'Perbaikan di photobox: “Printer berhenti”, dengan tombol Perbaiki. Yang lain semuanya berfungsi.'],
    ],
    guests: 'Yang dilihat tamu Anda',
    steps: [
      ['Mereka menekan Mulai', 'Layar menampilkan gambar langsung dari kamera, nama Anda, dan harganya.', 'Layar awal: foto dua sahabat, strip foto, tombol Mulai yang bulat, dan harga Rp 35.000.'],
      ['Mereka berpose', 'Anda menentukan 1 sampai 12 foto. Semua foto tetap terlihat saat berpose, dan foto yang ditekan bisa diulang.', 'Layar kamera pada pose 5 dari 8, dengan empat foto yang sudah diambil di samping gambar langsung.'],
      ['Mereka menghias', 'Mereka memilih frame, lalu menambah filter, stiker, dan label.', 'Layar menghias, dengan hati, mahkota, dan label Best day ever di atas foto.'],
      ['Mereka membawanya pulang', 'Strip dicetak, dan kode QR membuka foto, GIF, dan klip live di HP mereka.', 'Layar terakhir, dengan strip yang sudah jadi dan kode QR.'],
    ],
    look: 'Tampil dengan nama Anda',
    lookLead: 'Atur judul, warna, latar, dan logo tiap photobox. Simpan tampilannya sebagai template dan pakai lagi di acara berikutnya.',
    looks: ['Pernikahan: “Lala & Bayu” di layar merah tua, bertanda Gratis.', 'Kafe: “Kopi Sore” di layar kuning, seharga Rp 25.000.', 'Ulang tahun: “Nina 7 tahun” di layar hijau, bertanda Gratis.'],
    price: 'Anda yang memilih cara tamu membayar',
    priceLead: 'Tiap photobox punya pengaturannya sendiri, dan Anda mengubahnya dari dashboard.',
    priceLegend: 'Cara menagih',
    prices: [
      ['Gratis', 'Untuk pernikahan dan acara pribadi. Layar awal bertuliskan Gratis.', 'Layar awal dengan label Gratis di samping tombol Mulai.'],
      ['Harga umum', 'Satu harga untuk semua photobox yang mengikutinya. Ubah sekali, semuanya ikut berubah.', 'Layar awal dengan harga Rp 35.000 di samping tombol Mulai.'],
      ['Harga sendiri', 'Harga khusus photobox ini. Seperti harga umum, bisa berisi 2 atau 3 sesi sekaligus dan cetak tambahan.', 'Layar bayar, dengan satu, dua, atau tiga sesi, cetak tambahan, dan contoh kode QRIS.'],
      ['Diketik staf', 'Tamu membayar ke staf Anda. Staf memasukkan PIN dan jumlahnya, lalu tercatat sebagai tunai.', 'Layar biru yang meminta tamu membayar ke staf untuk mulai.'],
    ],
    qris: 'Kode QRIS di layar bayar masih contoh. QuickPic belum bisa menerima atau memeriksa pembayaran QRIS, jadi untuk sekarang pakai “Diketik staf”.',
    dashboard: 'Semua photobox di satu halaman',
    dashboardLead: 'Dashboard terbuka di browser apa saja, juga di HP Anda.',
    dashboardAlt: 'Dashboard: hari ini 10 sesi, 11 cetak, dan Rp 233.000, empat photobox online, satu printer kehabisan kertas, dan strip terbaru.',
    phoneAlt: 'Halaman yang sama di HP.',
    example: 'Data contoh',
    can: [
      'Pemasukan per photobox dan per lokasi, dengan file Excel untuk pembukuan',
      'Pemberitahuan saat kertas printer habis atau ada foto yang menunggu diunggah',
      'Frame, filter, voucher, dan layar awal buatan Anda sendiri',
      'Staf dengan PIN masing-masing, dan daftar setiap sesi yang mereka loloskan tanpa bayar',
    ],
    more: 'Semua fitur',
    need: 'Yang Anda butuhkan',
    needs2: [
      ['Komputer', 'Laptop atau mini PC dengan Windows 10 ke atas, atau Mac dengan chip Apple. Layar sentuh paling mudah untuk tamu.'],
      ['Kamera', 'Webcam laptop, webcam USB, atau kamera Canon EOS dengan kabel USB.'],
      ['Printer', 'Printer foto yang bisa dipakai di komputer Anda. Printer DNP dan Citizen dipilih otomatis.'],
      ['Kertas', '4×6 inci. Satu lembar muat dua strip.'],
      ['Internet', 'Untuk membuka aplikasi dan mengunggah foto.'],
    ] as Array<[string, string]>,
    list: 'Baca daftar perlengkapan',
    wrong: 'Saat ada yang tidak beres',
    wrongs: [
      ['Wi-Fi putus', 'Tamu tetap bisa berfoto dan mencetak. Fotonya diunggah saat internet kembali. Hanya membuka aplikasi yang butuh internet.'],
      ['Kertas habis', 'Tamu mendapat kode untuk strip yang belum keluar. Strip itu dicetak di photobox ini setelah gulungannya diganti, atau di photobox lain.'],
      ['Tamu pergi begitu saja', 'Setelah lima menit tanpa sentuhan, layar awal muncul lagi.'],
      ['Staf salah mengetik harga', 'Perbaiki di Pemasukan. Jumlah pertamanya tetap tercatat.'],
      ['Ada yang menebak PIN', 'Lima kali salah mengunci papan PIN selama 30 detik. Setelah itu, tiap kali salah kuncinya makin lama.'],
    ] as Array<[string, string]>,
    questions: 'Pertanyaan',
  },
};

function answers(lang: Lang): Array<[string, React.ReactNode]> {
  const to = (key: 'privacy' | 'help') => pathOf(key, lang);
  return lang === 'en'
    ? [
        ['Is it really free?', <p key="a">Yes. The app and the dashboard cost nothing, and there is no paid plan. Your costs are the computer, camera, printer and paper.</p>],
        ['Can guests pay with QRIS?', <p key="a">Not inside the app yet. Guests can pay your staff in cash or with a QRIS stand of your own, and staff enter the amount.</p>],
        ['Does it run on an iPad or an Android tablet?', <p key="a">No. The photobox runs on Windows and Mac. The dashboard does open on a phone or tablet.</p>],
        [
          'Where are the guests’ photos?',
          <p key="a">
            Online, for 7 days unless you pick another number from 1 to 90. Then they are deleted. The <Link href={to('privacy')}>privacy policy</Link> has the details.
          </p>,
        ],
      ]
    : [
        ['Benar-benar gratis?', <p key="a">Ya. Aplikasi dan dashboard tidak dipungut biaya, dan tidak ada paket berbayar. Biaya Anda hanya komputer, kamera, printer, dan kertas.</p>],
        ['Bisakah tamu membayar dengan QRIS?', <p key="a">Belum bisa di dalam aplikasi. Tamu bisa membayar ke staf secara tunai atau lewat QRIS milik Anda sendiri, lalu staf memasukkan jumlahnya.</p>],
        ['Bisa di iPad atau tablet Android?', <p key="a">Tidak. Photobox berjalan di Windows dan Mac. Dashboard bisa dibuka di HP atau tablet.</p>],
        [
          'Di mana foto tamu disimpan?',
          <p key="a">
            Secara online, selama 7 hari kecuali Anda memilih angka lain dari 1 sampai 90. Setelah itu dihapus. Rinciannya ada di <Link href={to('privacy')}>kebijakan privasi</Link>.
          </p>,
        ],
      ];
}

/** The app's own start screen: a big print, a strip that fills up, and a round button. */
function Hero({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <section className="bg-accent text-white overflow-clip">
      <div className={`${wide} grid items-center gap-x-24 gap-y-16 pt-8 pb-24 lg:min-h-[min(48rem,calc(100svh-4.75rem))] lg:grid-cols-[minmax(0,12fr)_minmax(0,13fr)] lg:pt-2 lg:pb-20`}>
        <div className="grid gap-8 justify-items-start">
          <h1 className={title.h1}>{copy.headline}</h1>
          <p className={`${lead} max-w-[34rem]`}>{copy.lead}</p>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-9">
            <Link href={pathOf('online', lang)} aria-label={copy.startLabel} className="group flex items-center rounded-full">
              <StartDisc>{copy.start}</StartDisc>
              <span className="poster text-[1.6rem] px-3 py-2 -ml-3 z-10 -rotate-6 bg-ink whitespace-nowrap">{copy.here}</span>
            </Link>
            <LinkButton href={pathOf('download', lang)} look="white">
              <Download className="w-6 h-6" aria-hidden /> {copy.download}
            </LinkButton>
          </div>
          <p className="text-[1rem]">{copy.needs}</p>
        </div>

        <div className="w-[80%] max-w-[34rem] lg:order-first lg:w-[84%] lg:max-w-none">
          <StartPicture poses={POSES} />
        </div>
      </div>
    </section>
  );
}

/** Then & now, with the strip it makes. The strip is longer than this part of the page, like one that is still coming out. */
function OldPhoto({ lang }: { lang: Lang }) {
  const copy = COPY[lang].old;
  return (
    <section className="bg-paper text-ink overflow-clip">
      <div className={`${wide} grid gap-x-20 lg:grid-cols-[minmax(0,17fr)_minmax(0,10fr)]`}>
        <div className="pt-18 sm:pt-28 pb-14 lg:pb-28">
          <h2 className={title.h2}>{copy.title}</h2>
          <p className={`${lead} mt-6 max-w-[42rem]`}>{copy.lead}</p>
          <Shot name="then-now" lang={lang} alt={copy.screenAlt} sizes="(min-width: 84rem) 750px, (min-width: 64rem) 56vw, 92vw" className="mt-12 rounded-2xl border-[0.6rem] border-ink bg-ink" />
        </div>
        <div className="relative max-lg:h-[min(39rem,144vw)] max-lg:overflow-hidden max-lg:-mx-5 max-lg:sm:-mx-10">
          <div className="absolute top-3 lg:top-24 left-1/2 w-[min(20rem,76vw)] lg:w-full max-w-[25rem] -translate-x-1/2 rotate-3 shadow-[0_1rem_3rem_rgb(0_0_0/0.28)]">
            <Shot name="strip-then-now" lang={lang} alt={copy.stripAlt} sizes="(min-width: 64rem) 400px, 320px" />
          </div>
        </div>
      </div>
    </section>
  );
}

/** What happens when a print or a machine fails, beside each other. */
function Rescue({ lang }: { lang: Lang }) {
  return (
    <Band tone="grey">
      <div className="grid gap-x-14 gap-y-16 lg:grid-cols-2">
        {COPY[lang].help.map(([name, text, shot, alt]) => (
          <div key={name} className="grid gap-4 content-start">
            <Shot name={shot} lang={lang} alt={alt} sizes="(min-width: 84rem) 600px, (min-width: 64rem) 45vw, 92vw" className="mb-4 rounded-2xl border-[0.6rem] border-ink bg-ink" />
            <h2 className="poster text-[clamp(2.1rem,3.2vw,3rem)]">{name}</h2>
            <p className="text-[1.2rem] leading-[1.45] max-w-[36rem] text-pretty">{text}</p>
          </div>
        ))}
      </div>
    </Band>
  );
}

/** One long strip that comes out from under the start screen, with the guests' four screens in its windows. */
function GuestStrip({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <section className="relative bg-stage text-white overflow-clip">
      <div aria-hidden className="absolute inset-x-0 top-0 h-3 bg-black" />
      <div className={`${wide} pb-20 sm:pb-28`}>
        <div className="bg-white text-ink px-4 sm:px-6 pt-20 sm:pt-28 pb-6 sm:pb-9 lg:w-[calc(65%+0.75rem)] shadow-[inset_0_1.4rem_1.2rem_-0.9rem_rgb(0_0_0/0.5)]">
          <h2 className={title.h2}>{copy.guests}</h2>
        </div>
        <ol>
          {copy.steps.map(([name, text, alt], i) => (
            <li key={name} className="grid bg-white text-ink lg:bg-transparent lg:text-white lg:grid-cols-[minmax(0,65%)_minmax(0,1fr)] lg:gap-x-16">
              <div className="bg-white px-4 sm:px-6 pb-4 sm:pb-6 lg:w-[calc(100%+0.75rem)]">
                <Shot name={SHOTS[i]} lang={lang} alt={alt} sizes="(min-width: 84rem) 820px, (min-width: 64rem) 62vw, 92vw" />
              </div>
              <div className="px-4 sm:px-6 pb-12 grid gap-2.5 content-center lg:px-0 lg:pb-6">
                <h3 className="poster text-[clamp(2.1rem,3.2vw,3rem)]">{name}</h3>
                <p className="text-[1.2rem] leading-[1.45] max-w-[30rem] text-pretty">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p aria-hidden className="bg-white text-ink poster text-center text-[clamp(2.4rem,6vw,5rem)] pt-6 pb-12 lg:w-[calc(65%+0.75rem)]">
          QuickPic
        </p>
      </div>
    </section>
  );
}

/** Three Owners' start screens, lying about like prints. */
function Looks({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <Band tone="grey" className="overflow-clip">
      <div className="grid gap-5 max-w-[50rem]">
        <h2 className={title.h2}>{copy.look}</h2>
        <p className={lead}>{copy.lookLead}</p>
      </div>
      <ul className="mt-14 grid gap-y-8 lg:block lg:relative lg:aspect-[100/47]">
        {copy.looks.map((alt, i) => (
          <li key={alt} className={`p-[2%] pb-[7%] lg:p-3.5 lg:pb-12 bg-white shadow-[0_1rem_2.5rem_rgb(0_0_0/0.22)] lg:absolute lg:w-[47%] ${LOOK_AT[i]}`}>
            <Shot name={LOOKS[i]} lang={lang} alt={alt} sizes="(min-width: 84rem) 600px, (min-width: 64rem) 44vw, 92vw" />
          </li>
        ))}
      </ul>
    </Band>
  );
}

const LOOK_AT = ['-rotate-2 lg:left-0 lg:top-0', 'rotate-[1.5deg] ml-[6%] lg:ml-0 lg:left-[27%] lg:bottom-0 lg:z-10', '-rotate-1 mr-[5%] lg:mr-0 lg:rotate-3 lg:right-0 lg:top-[3%]'];

/** The four price settings, each with the screen a guest gets. Works without scripts: the radio button that is on shows its picture. */
function Prices({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <Band>
      <div className="grid gap-5 max-w-[50rem]">
        <h2 className={title.h2}>{copy.price}</h2>
        <p className={lead}>{copy.priceLead}</p>
      </div>
      <fieldset className="relative mt-12 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-14 lg:grid-rows-[repeat(4,auto)_1fr]">
        <legend className="sr-only">{copy.priceLegend}</legend>
        {copy.prices.map(([name, text, alt], i) => (
          <div key={name} className="contents">
            <input type="radio" name="price" id={`price-${i}`} defaultChecked={i === 0} className="peer sr-only" />
            <label
              htmlFor={`price-${i}`}
              className="group/price px-5 py-4.5 grid grid-cols-[1.9rem_1fr] gap-x-4 rounded-2xl bg-paper-surface cursor-pointer transition-colors hover:bg-paper-line lg:col-start-1 peer-checked:bg-accent peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink [--tick:transparent] [--shown:0] peer-checked:[--tick:white] peer-checked:[--shown:1]"
            >
              <span aria-hidden className="mt-0.5 w-7.5 h-7.5 grid place-items-center rounded-full border-2 border-current bg-(--tick) text-accent">
                <Check className="w-5 h-5 stroke-[3.5] opacity-(--shown)" />
              </span>
              <span className={title.h3}>{name}</span>
              <span className="col-start-2 mt-1.5 text-[1.1rem] leading-[1.4]">{text}</span>
            </label>
            <div className="hidden peer-checked:block lg:col-start-2 lg:row-start-1 lg:row-span-5">
              <Shot name={PRICES[i]} lang={lang} alt={alt} sizes="(min-width: 84rem) 740px, (min-width: 64rem) 55vw, 92vw" className="rounded-2xl border-[0.6rem] border-ink bg-ink" />
            </div>
          </div>
        ))}
      </fieldset>
      <p className="mt-8 max-w-[42rem] text-[1.1rem] leading-[1.5]">{copy.qris}</p>
    </Band>
  );
}

function DashboardPart({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <Band tone="grey" className="overflow-clip">
      <div className="grid gap-5 max-w-[50rem]">
        <h2 className={title.h2}>{copy.dashboard}</h2>
        <p className={lead}>{copy.dashboardLead}</p>
      </div>
      <figure className="mt-12 relative">
        <div className="mr-[10%] sm:mr-[16%] rounded-xl sm:rounded-2xl overflow-hidden shadow-[0_1.5rem_4rem_rgb(0_0_0/0.18)]">
          <Shot name="dash-home" lang={lang} alt={copy.dashboardAlt} sizes="(min-width: 84rem) 1050px, 86vw" />
        </div>
        <div className="absolute right-0 bottom-[-6%] w-[27%] sm:w-[22%] overflow-hidden rounded-[0.9rem] border-[0.25rem] sm:rounded-[1.6rem] sm:border-[0.5rem] border-ink bg-ink shadow-[0_1.5rem_3.5rem_rgb(0_0_0/0.3)]">
          <Shot name="phone-home" lang={lang} alt={copy.phoneAlt} sizes="(min-width: 84rem) 270px, 27vw" />
        </div>
        <figcaption className="mt-5 text-[1rem] text-muted">{copy.example}</figcaption>
      </figure>
      <ul className="mt-14 grid gap-x-14 md:grid-cols-2 border-t-2 border-ink">
        {copy.can.map((line) => (
          <li key={line} className="py-5 text-[1.25rem] leading-[1.4] font-medium text-pretty border-b border-paper-control">
            {line}
          </li>
        ))}
      </ul>
      <LinkButton href={pathOf('features', lang)} look="plain" className="mt-10">
        {copy.more}
      </LinkButton>
    </Band>
  );
}

export function Home({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <SitePage page="home" lang={lang} tone="accent">
      <Hero lang={lang} />
      <OldPhoto lang={lang} />
      <Rescue lang={lang} />
      <GuestStrip lang={lang} />
      <Looks lang={lang} />
      <Prices lang={lang} />
      <DashboardPart lang={lang} />
      <Band>
        <h2 className={title.h2}>{copy.need}</h2>
        <div className="mt-10">
          <Facts rows={copy.needs2} />
        </div>
        <LinkButton href={pathOf('equipment', lang)} look="plain" className="mt-10">
          {copy.list}
        </LinkButton>
      </Band>
      <Band tone="ink">
        <h2 className={title.h2}>{copy.wrong}</h2>
        <div className="mt-10">
          <Facts rows={copy.wrongs} onInk />
        </div>
      </Band>
      <Band>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <h2 className={title.h2}>{copy.questions}</h2>
          <Questions items={answers(lang)} />
        </div>
      </Band>
      <Ending lang={lang} />
    </SitePage>
  );
}
