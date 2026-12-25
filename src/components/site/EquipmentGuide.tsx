import { BoothPlan } from './BoothPlan';
import { pathOf, type Lang } from '@/lib/site/pages';
import Link from 'next/link';
import { Chapters, type Chapter } from './Chapters';
import { PaperCount } from './PaperCount';
import { Band, lead, ReadNext, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';

const DNP = 'https://dnpphoto.com/en-us/Products/Printers';
const COSTS = 'https://www.idxchannel.com/milenomic/gen-z-dan-milenial-kumpul-intip-cara-buka-usaha-photobox-untuk-pemula/all';

/** As their makers state them. */
const PRINTERS = [
  { maker: 'DNP', model: 'DS-RX1HS', page: `${DNP}/DS-RX1HS`, seconds: 12.4, prints: 700, kilos: 14, strips: true },
  { maker: 'Citizen', model: 'CY-02', page: 'https://www.citizen-systems.com/en/products/printer/photo/cy-02', seconds: 12.4, prints: 700, kilos: 13.8, strips: false },
  { maker: 'DNP', model: 'QW410', page: `${DNP}/QW410`, seconds: 19, prints: 150, kilos: 5.9, strips: false },
];

const TABLE = {
  en: { name: 'Printers', speed: 'One 4×6 print', prints: 'Prints per set', weight: 'Weight', strips: 'Cuts 2×6 strips', seconds: 's', yes: 'Yes', no: 'Not listed', note: 'From the makers’ own pages, December 2026.' },
  id: { name: 'Printer', speed: 'Satu cetakan 4×6', prints: 'Cetakan per set', weight: 'Berat', strips: 'Memotong strip 2×6', seconds: 'detik', yes: 'Ya', no: 'Tidak disebut', note: 'Dari halaman pembuatnya, Desember 2026.' },
};

function Printers({ lang }: { lang: Lang }) {
  const copy = TABLE[lang];
  const number = (n: number) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
  const rows: Array<[string, (p: (typeof PRINTERS)[number]) => string]> = [
    [copy.speed, (p) => `${number(p.seconds)} ${copy.seconds}`],
    [copy.prints, (p) => number(p.prints)],
    [copy.weight, (p) => `${number(p.kilos)} kg`],
    [copy.strips, (p) => (p.strips ? copy.yes : copy.no)],
  ];
  return (
    <div className="mt-3">
      <table aria-label={copy.name} className="w-full table-fixed text-left text-[1.05rem] sm:text-[1.15rem] leading-[1.35]">
        <thead className="align-bottom">
          <tr className="border-b-2 border-ink">
            <td />
            {PRINTERS.map((p) => (
              <th key={p.model} scope="col" className="pb-3 pl-3 poster text-[clamp(1.05rem,5.2vw,1.3rem)] sm:text-[1.7rem]">
                <a href={p.page} className="hover:text-accent">
                  {p.maker} <span className="whitespace-nowrap">{p.model}</span>
                </a>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, value]) => (
            <tr key={name} className="border-b border-paper-line">
              <th scope="row" className="py-3.5 font-medium">
                {name}
              </th>
              {PRINTERS.map((p) => (
                <td key={p.model} className="py-3.5 pl-3">
                  {value(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[1rem] text-muted">{copy.note}</p>
    </div>
  );
}

const Plan = ({ lang }: { lang: Lang }) => (
  <div className="mt-3 max-w-[42rem] p-4 sm:p-8 bg-paper-surface">
    <BoothPlan lang={lang} />
  </div>
);

const ITEMS: Record<Lang, Chapter[]> = {
  en: [
    {
      name: 'Computer',
      text: (
        <>
          <p>A laptop with Windows 10 or newer, or a Mac with an Apple chip. Guests find a touchscreen easier than a mouse. If your laptop has none, plug in a touch monitor.</p>
          <p>Count the USB ports. The camera, the printer and the monitor each take one.</p>
        </>
      ),
    },
    {
      name: 'Camera',
      text: (
        <>
          <p>Start with a webcam. A photo on a 2×6 strip is less than 2 inches wide, and a photo printer puts 600 dots there. A 1080p webcam takes 1,920.</p>
          <p>A camera with a lens catches more light, so it looks better in a dark room. QuickPic connects Canon EOS cameras by USB. The lens that comes in the box is fine: at 18 mm, from 2 metres away, it takes in four people.</p>
          <p>Buy the mains adapter too, often sold as a dummy battery. The camera stays awake the whole event, and a battery won’t last that long.</p>
        </>
      ),
    },
    {
      name: 'Printer',
      text: (
        <>
          <p>Photobooths use dye-sublimation printers. The prints come out dry. Paper and ribbon are sold as one set, so you know what a print costs before the event.</p>
          <p>QuickPic finds the three below by itself. Any other printer that works on your computer can be picked from a list.</p>
        </>
      ),
      more: <Printers lang="en" />,
    },
    {
      name: 'Light',
      text: (
        <>
          <p>This changes your photos more than a new camera does. Put one ring light or softbox right beside the camera, a little above eye height, and leave it on.</p>
          <p>Then fix the exposure, so the photos on one strip match. With a Canon, start at 1/125, f/5.6 and ISO 1600, and pick a white balance. All four are on the photobox under <strong>Settings</strong>, <strong>Camera</strong>.</p>
        </>
      ),
    },
    {
      name: 'Backdrop',
      text: <p>Hang it half a metre behind your guests, so their shadows fall out of the picture. From 2 metres in front of them, the camera sees almost 3 metres of it. A curtain works, and so does a painted wall.</p>,
      more: <Plan lang="en" />,
    },
    {
      name: 'Small things',
      text: (
        <ul>
          <li>An extension cord with five sockets</li>
          <li>Tape for every cable on the floor</li>
          <li>A second set of paper and ribbon</li>
          <li>A second USB cable for the camera</li>
          <li>Your phone’s hotspot, for when the Wi-Fi drops</li>
        </ul>
      ),
    },
    {
      name: 'What to buy first',
      text: (
        <>
          <p>Nothing. <Link href={pathOf('download', 'en')}>QuickPic is free</Link>, so run a few sessions on the laptop you have, with its webcam. Then buy the light. The printer comes after that, and the camera last.</p>
          <p>In February 2025, IDX Channel put the cost of <a href={COSTS}>starting a photobox business in Indonesia</a> at Rp 10 to 20 million, depending on the equipment.</p>
        </>
      ),
    },
  ],
  id: [
    {
      name: 'Komputer',
      text: (
        <>
          <p>Laptop dengan Windows 10 ke atas, atau Mac dengan chip Apple. Tamu lebih mudah memakai layar sentuh daripada mouse. Kalau laptop Anda tidak punya, sambungkan monitor sentuh.</p>
          <p>Hitung port USB-nya. Kamera, printer, dan monitor masing-masing memakai satu.</p>
        </>
      ),
    },
    {
      name: 'Kamera',
      text: (
        <>
          <p>Mulai dengan webcam. Lebar satu foto di strip 2×6 kurang dari 2 inci, dan printer foto mencetak 600 titik di situ. Webcam 1080p menangkap 1.920.</p>
          <p>Kamera berlensa menangkap lebih banyak cahaya, jadi hasilnya lebih bagus di ruangan gelap. QuickPic menyambungkan kamera Canon EOS lewat USB. Lensa bawaannya sudah cukup: di 18 mm, dari jarak 2 meter, empat orang masuk ke foto.</p>
          <p>Beli juga adaptor listriknya, yang sering dijual dengan nama dummy battery. Kamera menyala sepanjang acara, dan baterai tidak akan kuat selama itu.</p>
        </>
      ),
    },
    {
      name: 'Printer',
      text: (
        <>
          <p>Photobooth memakai printer dye-sublimation. Hasil cetaknya langsung kering. Kertas dan ribbon dijual dalam satu set, jadi Anda tahu biaya per cetakan sebelum acara.</p>
          <p>Tiga printer di bawah ini ditemukan sendiri oleh QuickPic. Printer lain yang jalan di komputer Anda bisa dipilih dari daftar.</p>
        </>
      ),
      more: <Printers lang="id" />,
    },
    {
      name: 'Lampu',
      text: (
        <>
          <p>Lampu mengubah foto Anda lebih banyak daripada kamera baru. Pasang satu ring light atau softbox tepat di samping kamera, sedikit di atas mata, dan biarkan menyala.</p>
          <p>Lalu kunci exposure-nya, supaya semua foto di satu strip sama terang. Dengan Canon, mulai dari 1/125, f/5.6, dan ISO 1600, lalu pilih white balance. Keempatnya ada di photobox, di <strong>Settings</strong>, <strong>Camera</strong>.</p>
        </>
      ),
    },
    {
      name: 'Latar',
      text: <p>Pasang setengah meter di belakang tamu, supaya bayangan mereka tidak masuk ke foto. Dari 2 meter di depan mereka, kamera melihat hampir 3 meter latar. Tirai bisa dipakai, dinding yang dicat juga.</p>,
      more: <Plan lang="id" />,
    },
    {
      name: 'Barang kecil',
      text: (
        <ul>
          <li>Kabel rol dengan lima colokan</li>
          <li>Lakban untuk semua kabel di lantai</li>
          <li>Satu set kertas dan ribbon cadangan</li>
          <li>Kabel USB kedua untuk kamera</li>
          <li>Hotspot HP Anda, untuk saat Wi-Fi putus</li>
        </ul>
      ),
    },
    {
      name: 'Beli apa dulu',
      text: (
        <>
          <p>Belum perlu apa-apa. <Link href={pathOf('download', 'id')}>QuickPic gratis</Link>, jadi jalankan beberapa sesi di laptop yang Anda punya, dengan webcamnya. Lalu beli lampu. Setelah itu printer, dan kamera paling akhir.</p>
          <p>Pada Februari 2025, IDX Channel menulis <a href={COSTS}>modal awal usaha photobox</a> rata-rata Rp10 juta sampai Rp20 juta, tergantung peralatannya.</p>
        </>
      ),
    },
  ],
};

const COPY = {
  en: { headline: 'Photobooth equipment list', lead: 'What to buy, what can wait, and how much paper an event uses.', contents: 'Equipment', paper: 'How much paper?', next: 'Read next' },
  id: { headline: 'Daftar perlengkapan photobooth', lead: 'Apa yang perlu dibeli, apa yang bisa menyusul, dan berapa kertas yang habis di satu acara.', contents: 'Perlengkapan', paper: 'Berapa kertas yang habis?', next: 'Baca juga' },
};

export function EquipmentGuide({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <SitePage page="equipment" lang={lang} article>
      <section className={TONE.paper}>
        <div className={`${wide} pt-8 sm:pt-14 pb-18 sm:pb-28`}>
          <div className="grid gap-6 max-w-[60rem]">
            <h1 className={title.h1}>{copy.headline}</h1>
            <p className={`${lead} max-w-[46rem]`}>{copy.lead}</p>
          </div>
          <div className="mt-14 sm:mt-20">
            <Chapters label={copy.contents} items={ITEMS[lang]} />
          </div>
        </div>
      </section>

      <Band tone="ink">
        <h2 className={`${title.h2} mb-12 sm:mb-16`}>{copy.paper}</h2>
        <PaperCount lang={lang} />
      </Band>

      <Band>
        <h2 className={title.h2}>{copy.next}</h2>
        <ReadNext pages={['choose', 'help']} lang={lang} />
      </Band>
    </SitePage>
  );
}
