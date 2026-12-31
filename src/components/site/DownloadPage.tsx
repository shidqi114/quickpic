import Link from 'next/link';
import { Download, Scissors } from 'lucide-react';
import { dashboardHref } from '@/lib/routes';
import { pathOf, type Lang } from '@/lib/site/pages';
import { newestInstallers, portableUrl, RELEASES, type Installer } from '@/lib/site/release';
import { Band, Facts, lead, LinkButton, Photo, Shot, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';
import { day } from './words';

const COPY = {
  en: {
    headline: 'Download QuickPic',
    lead: 'Free, for Windows and Mac.',
    phone: (link: React.ReactNode) => <>QuickPic runs on a computer. On your phone, try the {link}.</>,
    phoneLink: 'online photobooth',
    windowsNeeds: 'Windows 10 or newer, 64-bit',
    macNeeds: 'Apple chip (M1 or newer), macOS 13 or newer',
    get: (system: string) => `Download for ${system}`,
    file: (f: Installer) => `Version ${f.version}, ${day(f.date, 'en')}, ${f.megabytes} MB`,
    pick: (ending: string) => `On the next page, pick the file that ends in ${ending}.`,
    first: 'Opening it the first time',
    firstLead: (dashboard: React.ReactNode) => <>Download it on the photobox’s own computer, in the browser where you’re signed in to the {dashboard}. Then the photobox adds itself. Microsoft and Apple don’t know QuickPic yet, so your computer warns you before it opens.</>,
    dashboard: 'dashboard',
    windowsSteps: [
      'Open the file you downloaded. If the browser warns about it, choose to keep it.',
      <>When “Windows protected your PC” shows up, press <b>More info</b>, then <b>Run anyway</b>.</>,
      'That’s all. QuickPic installs, looks for your camera and printer, and shows the start screen.',
    ],
    macSteps: [
      'Open the file you downloaded and drag QuickPic into Applications.',
      'Open QuickPic. macOS says it can’t check the app. Close that message.',
      <>Go to <b>System Settings</b>, then <b>Privacy & Security</b>, and scroll down to <b>Open Anyway</b>. The button is there for about an hour.</>,
      'Say yes when macOS asks about the camera. QuickPic does the rest.',
    ],
    more: 'Good to know',
    facts: (portable: React.ReactNode): Array<[string, React.ReactNode]> => [
      ['Updates on Windows', 'QuickPic downloads a new version by itself and installs it between two guests.'],
      ['Updates on a Mac', 'Download the new version here and replace the old one. Your photobox stays paired. macOS asks about each new version again.'],
      ['When it won’t open any more', 'Open the installer again. It puts QuickPic back in order, and keeps your settings and the photos that still have to upload.'],
      ['Without installing', portable],
      ['Older Macs', 'Macs with an Intel processor aren’t supported.'],
      ['Uninstalling', 'On Windows this also deletes what the photobox kept on the computer, such as photos still waiting to upload.'],
    ],
    portable: (link: React.ReactNode) => <>The {link} opens straight away, for example from a USB stick. It doesn’t update itself.</>,
    portableLink: 'portable Windows version',
    next: 'Then set it up',
    nextLead: 'Six steps, from your account to the first print.',
    nextButton: 'See the steps',
    setupAlt: 'The photobox after installing: internet, camera and printer each have a tick, and it says Ready for guests.',
  },
  id: {
    headline: 'Unduh QuickPic',
    lead: 'Gratis, untuk Windows dan Mac.',
    phone: (link: React.ReactNode) => <>QuickPic dijalankan di komputer. Di HP, Anda bisa mencoba {link}.</>,
    phoneLink: 'photobooth online',
    windowsNeeds: 'Windows 10 ke atas, 64-bit',
    macNeeds: 'Chip Apple (M1 ke atas), macOS 13 ke atas',
    get: (system: string) => `Unduh untuk ${system}`,
    file: (f: Installer) => `Versi ${f.version}, ${day(f.date, 'id')}, ${f.megabytes} MB`,
    pick: (ending: string) => `Di halaman berikutnya, pilih file yang berakhiran ${ending}.`,
    first: 'Membukanya pertama kali',
    firstLead: (dashboard: React.ReactNode) => <>Unduh di komputer yang akan menjadi photobox, dengan browser tempat Anda masuk ke {dashboard}. Photobox lalu menambahkan dirinya sendiri. Microsoft dan Apple belum mengenal QuickPic, jadi komputer Anda memberi peringatan sebelum membukanya.</>,
    dashboard: 'dashboard',
    windowsSteps: [
      'Buka file yang Anda unduh. Kalau browser memperingatkan, pilih untuk menyimpannya.',
      <>Saat muncul “Windows protected your PC”, tekan <b>More info</b>, lalu <b>Run anyway</b>. Di Windows berbahasa Indonesia, tulisannya bisa berbeda.</>,
      'Selesai. QuickPic terpasang, mencari kamera dan printer Anda, lalu menampilkan layar awal.',
    ],
    macSteps: [
      'Buka file yang Anda unduh dan seret QuickPic ke folder Aplikasi.',
      'Buka QuickPic. macOS bilang tidak bisa memeriksa aplikasinya. Tutup pesan itu.',
      <>Buka <b>Pengaturan Sistem</b>, lalu <b>Privasi & Keamanan</b>, dan gulir sampai tombol <b>Tetap Buka</b>. Tombolnya ada selama kira-kira satu jam.</>,
      'Izinkan saat macOS bertanya soal kamera. Sisanya dikerjakan QuickPic.',
    ],
    more: 'Yang perlu diketahui',
    facts: (portable: React.ReactNode): Array<[string, React.ReactNode]> => [
      ['Pembaruan di Windows', 'QuickPic mengunduh versi baru sendiri dan memasangnya di sela-sela tamu.'],
      ['Pembaruan di Mac', 'Unduh versi barunya di sini dan ganti yang lama. Photobox Anda tetap terpasang ke akun. macOS akan bertanya lagi untuk tiap versi baru.'],
      ['Kalau tidak mau terbuka lagi', 'Buka lagi penginstalnya. QuickPic dibereskan, sedangkan pengaturan dan foto yang masih menunggu diunggah tetap ada.'],
      ['Tanpa memasang', portable],
      ['Mac lama', 'Mac dengan prosesor Intel tidak didukung.'],
      ['Menghapus aplikasi', 'Di Windows, ini juga menghapus yang disimpan photobox di komputer, misalnya foto yang masih menunggu diunggah.'],
    ],
    portable: (link: React.ReactNode) => <>{link} langsung terbuka, misalnya dari flashdisk. Versi ini tidak memperbarui dirinya.</>,
    portableLink: 'Versi portabel untuk Windows',
    next: 'Lalu siapkan photobox-nya',
    nextLead: 'Enam langkah, dari membuat akun sampai cetakan pertama.',
    nextButton: 'Lihat langkahnya',
    setupAlt: 'Photobox setelah dipasang: internet, kamera, dan printer sudah dicentang, dan tertulis Siap untuk tamu.',
  },
};

const link = 'underline underline-offset-[0.18em]';

export async function DownloadPage({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  const { windows, mac } = await newestInstallers();
  const halves = [
    { name: 'Windows', needs: copy.windowsNeeds, file: windows, ending: '.exe', photo: 'friends-5' },
    { name: 'Mac', needs: copy.macNeeds, file: mac, ending: '.dmg', photo: 'couple-1' },
  ];
  return (
    <SitePage page="download" lang={lang} tone="accent">
      <section className={TONE.accent}>
        <div className={`${wide} pt-8 sm:pt-12 pb-18 sm:pb-24 grid gap-10 sm:gap-12`}>
          <div className="grid gap-4">
            <h1 className={title.h1}>{copy.headline}</h1>
            <p className={lead}>{copy.lead}</p>
            <p className="lg:hidden text-[1.1rem] leading-[1.45]">
              {copy.phone(
                <Link href={pathOf('online', lang)} className={link}>
                  {copy.phoneLink}
                </Link>,
              )}
            </p>
          </div>
          {/* Two strips on one sheet, before the printer cuts them. */}
          <div className="grid md:grid-cols-2 bg-white text-ink shadow-[0_1.5rem_4rem_rgb(0_0_0/0.3)]">
            {halves.map(({ name, needs, file, ending, photo }, i) => (
              <div key={name} className={`relative p-4 sm:p-8 grid gap-6 content-start justify-items-start ${i ? 'border-t-2 md:border-t-0 md:border-l-2 border-dashed border-ink/35' : ''}`}>
                {i > 0 && <Scissors aria-hidden className="absolute z-10 -top-3.5 right-3 rotate-180 md:top-3 md:right-auto md:-left-3.75 md:rotate-90 w-7 h-7 bg-white" />}
                <div className="w-full aspect-[5/2] overflow-hidden">
                  <Photo name={photo} eager className="h-full object-cover object-[50%_26%]" />
                </div>
                <div className="grid gap-1.5">
                  <h2 className={title.h2}>{name}</h2>
                  <p className="text-[1.15rem]">{needs}</p>
                </div>
                <div className="grid gap-4 justify-items-start">
                  <LinkButton href={file?.url ?? RELEASES}>
                    <Download className="w-6 h-6" aria-hidden /> {copy.get(name)}
                  </LinkButton>
                  <p className="text-[1rem] text-muted">{file ? copy.file(file) : copy.pick(ending)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Band>
        <div className="grid gap-5 max-w-[50rem]">
          <h2 className={title.h2}>{copy.first}</h2>
          <p className={lead}>
            {copy.firstLead(
              <a href={dashboardHref()} className={`${link} text-accent`}>
                {copy.dashboard}
              </a>,
            )}
          </p>
        </div>
        <div className="mt-12 grid gap-x-16 gap-y-12 md:grid-cols-2">
          {[
            { name: 'Windows', steps: copy.windowsSteps },
            { name: 'Mac', steps: copy.macSteps },
          ].map(({ name, steps }) => (
            <div key={name} className="grid gap-5 content-start border-t-2 border-ink pt-6">
              <h3 className={title.h3}>{name}</h3>
              <ol className="grid gap-4 text-[1.15rem] leading-[1.45]">
                {steps.map((step, i) => (
                  <li key={i} className="grid grid-cols-[2.4rem_1fr] items-baseline">
                    <span aria-hidden className="poster text-[1.65rem] text-accent">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="grey">
        <h2 className={title.h2}>{copy.more}</h2>
        <div className="mt-10">
          <Facts
            rows={copy.facts(
              copy.portable(
                <a href={windows ? portableUrl(windows) : RELEASES} className={`${link} text-accent`}>
                  {copy.portableLink}
                </a>,
              ),
            )}
          />
        </div>
      </Band>

      <section className={`${TONE.accent} overflow-clip`}>
        <div className={`${wide} py-18 sm:py-24 grid gap-x-20 gap-y-14 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center`}>
          <div className="grid gap-7 justify-items-start">
            <h2 className={title.h2}>{copy.next}</h2>
            <p className={lead}>{copy.nextLead}</p>
            <LinkButton href={pathOf('help', lang)} look="white">
              {copy.nextButton}
            </LinkButton>
          </div>
          <div className="p-[2.5%] pb-[8%] bg-white rotate-2 shadow-[0_1.2rem_3rem_rgb(0_0_0/0.35)]">
            <Shot name="setup" lang={lang} alt={copy.setupAlt} sizes="(min-width: 84rem) 640px, (min-width: 48rem) 50vw, 92vw" />
          </div>
        </div>
      </section>
    </SitePage>
  );
}
