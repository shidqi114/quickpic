import { Download } from 'lucide-react';
import { BUILT_IN_FILTERS } from '@/lib/booth/filters';
import { PRINT_SIZE } from '@/lib/booth/printSize';
import { EMOJI, LABELS } from '@/lib/booth/stickers';
import { pathOf, type Lang } from '@/lib/site/pages';
import { OnlineBooth } from './OnlineBooth';
import { Band, Facts, lead, LinkButton, Questions, Shot, title } from './parts';
import { SitePage } from './SitePage';

// The first filter is the photo as it is.
const FILTERS = BUILT_IN_FILTERS.length - 1;
const STICKERS = EMOJI.length;
const LABEL_COUNT = Object.keys(LABELS).length;
const { width, height } = PRINT_SIZE.strip;

const COPY: Record<Lang, { what: string; facts: Array<[string, string]>; real: string; realLead: string; realAlt: string; download: string; features: string; questions: string; answers: Array<[string, string]> }> = {
  en: {
    what: 'What you can do here',
    facts: [
      ['Take four photos', 'With your webcam, or the camera on your phone. Each photo has a three-second countdown.'],
      ['Or bring your own', 'Pick one to four photos from your device. If there are fewer than four, they repeat.'],
      ['Decorate', `${FILTERS} filters, ${STICKERS} emoji and ${LABEL_COUNT} labels. Drag a sticker to move it, and drag its corner to turn or resize it.`],
      ['Pick the paper', 'Six colours, with your own text at the bottom.'],
      ['Save the strip', `You get a JPEG of ${width.toLocaleString('en')} × ${height.toLocaleString('en')} pixels. That prints sharply at 2×6 inches.`],
    ],
    real: 'Now with a touchscreen and a printer',
    realLead: 'The QuickPic app is this booth for your own event or venue. It runs on a laptop, works with a Canon camera or a webcam, and prints the strip on the spot.',
    realAlt: 'The app’s camera screen at pose 5 of 8, with the photos taken so far beside the live picture.',
    download: 'Download free',
    features: 'See the features',
    questions: 'Questions',
    answers: [
      ['Are my photos uploaded?', 'No. The page works on the photos inside your browser. Close the tab and they’re gone, except for the strip you saved.'],
      ['Is it free?', 'Yes, without an account. The strip says QuickPic at the bottom until you type something else.'],
      ['The camera doesn’t start. What now?', 'Check that your browser may use the camera on this site, and that no other app is using it. Then press Start again. You can also use photos you already have.'],
      ['How do I print it at home?', 'Print the file at 2×6 inches. Two strips fit side by side on a sheet of 4×6 photo paper.'],
    ],
  },
  id: {
    what: 'Yang bisa Anda lakukan di sini',
    facts: [
      ['Ambil empat foto', 'Dengan webcam atau kamera HP. Tiap foto didahului hitungan tiga detik.'],
      ['Atau pakai foto sendiri', 'Pilih satu sampai empat foto dari perangkat Anda. Kalau kurang dari empat, fotonya diulang.'],
      ['Hias', `${FILTERS} filter, ${STICKERS} emoji, dan ${LABEL_COUNT} label. Geser stiker untuk memindahkannya, dan tarik sudutnya untuk memutar atau mengubah ukurannya.`],
      ['Pilih kertasnya', 'Enam warna, dengan teks Anda sendiri di bagian bawah.'],
      ['Simpan stripnya', `Hasilnya JPEG ${width.toLocaleString('id')} × ${height.toLocaleString('id')} piksel. Cukup tajam untuk dicetak 2×6 inci.`],
    ],
    real: 'Sekarang dengan layar sentuh dan printer',
    realLead: 'Aplikasi QuickPic adalah photobooth ini untuk acara atau tempat Anda sendiri. Aplikasinya berjalan di laptop, bisa memakai kamera Canon atau webcam, dan langsung mencetak stripnya.',
    realAlt: 'Layar kamera aplikasi pada pose 5 dari 8, dengan foto yang sudah diambil di samping gambar langsung.',
    download: 'Unduh gratis',
    features: 'Lihat fiturnya',
    questions: 'Pertanyaan',
    answers: [
      ['Apakah foto saya diunggah?', 'Tidak. Halaman ini mengolah foto di dalam browser Anda. Begitu tab ditutup, fotonya hilang, kecuali strip yang sudah Anda simpan.'],
      ['Apakah gratis?', 'Ya, tanpa akun. Di bagian bawah strip tertulis QuickPic sampai Anda menggantinya dengan teks lain.'],
      ['Kameranya tidak menyala. Harus bagaimana?', 'Pastikan browser Anda boleh memakai kamera di situs ini, dan tidak ada aplikasi lain yang sedang memakainya. Lalu tekan Mulai lagi. Anda juga bisa memakai foto yang sudah ada.'],
      ['Bagaimana mencetaknya di rumah?', 'Cetak filenya dengan ukuran 2×6 inci. Dua strip muat bersebelahan di selembar kertas foto 4×6.'],
    ],
  },
};

export function OnlinePhotobooth({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <SitePage page="online" lang={lang} tone="accent">
      <OnlineBooth lang={lang} />
      <Band>
        <h2 className={title.h2}>{copy.what}</h2>
        <div className="mt-10">
          <Facts rows={copy.facts} />
        </div>
      </Band>
      <Band tone="ink">
        <div className="grid items-center gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="grid gap-7 justify-items-start">
            <h2 className={title.h2}>{copy.real}</h2>
            <p className={lead}>{copy.realLead}</p>
            <div className="flex flex-wrap gap-4">
              <LinkButton href={pathOf('download', lang)}>
                <Download className="w-6 h-6" aria-hidden /> {copy.download}
              </LinkButton>
              <LinkButton href={pathOf('features', lang)} look="stage">
                {copy.features}
              </LinkButton>
            </div>
          </div>
          <div className="p-[2%] pb-[7%] bg-white rotate-2">
            <Shot name="camera" lang={lang} alt={copy.realAlt} sizes="(min-width: 84rem) 700px, (min-width: 64rem) 52vw, 92vw" />
          </div>
        </div>
      </Band>
      <Band>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <h2 className={title.h2}>{copy.questions}</h2>
          <Questions items={copy.answers.map(([q, a]) => [q, <p key="a">{a}</p>])} />
        </div>
      </Band>
    </SitePage>
  );
}
