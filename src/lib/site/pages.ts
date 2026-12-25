// The website's pages: addresses, names, and what a search engine shows of them, in both languages.
// Pure module: unit tests import it directly.

export type Lang = 'en' | 'id';
export const LANGS: Lang[] = ['en', 'id'];
export const otherLang = (lang: Lang): Lang => (lang === 'en' ? 'id' : 'en');

interface SitePage {
  path: Record<Lang, string>;
  /** In menus and links. */
  name: Record<Lang, string>;
  title: Record<Lang, string>;
  description: Record<Lang, string>;
  /** The day its text last changed. */
  updated: string;
}

export type PageKey = 'home' | 'features' | 'online' | 'download' | 'help' | 'choose' | 'equipment' | 'about' | 'contact' | 'terms' | 'privacy';

export const PAGES: Record<PageKey, SitePage> = {
  home: {
    path: { en: '/', id: '/id' },
    name: { en: 'Home', id: 'Beranda' },
    title: { en: 'QuickPic: free photobooth software for Windows and Mac', id: 'QuickPic: aplikasi photobooth gratis untuk Windows & Mac' },
    description: {
      en: 'Turn a laptop and a camera into a photobooth. Guests pose, decorate, print, and scan a QR code to get their photos. Free to download.',
      id: 'Ubah laptop dan kamera menjadi photobooth. Tamu berpose, menghias foto, mencetak, lalu memindai QR untuk mengambil fotonya. Gratis diunduh.',
    },
    updated: '2026-12-25',
  },
  features: {
    path: { en: '/features', id: '/id/fitur' },
    name: { en: 'Features', id: 'Fitur' },
    title: { en: 'Photobooth software features - QuickPic', id: 'Fitur aplikasi photobooth - QuickPic' },
    description: {
      en: 'What QuickPic does for guests, staff and owners: up to 12 shots, filters, your own frames, prints, QR codes, prices, vouchers and sales records.',
      id: 'Yang bisa dilakukan QuickPic untuk tamu, staf, dan pemilik: sampai 12 foto, filter, frame sendiri, cetak, QR, harga, voucher, dan catatan penjualan.',
    },
    updated: '2026-12-25',
  },
  online: {
    path: { en: '/online-photobooth', id: '/id/photobooth-online' },
    name: { en: 'Online photobooth', id: 'Photobooth online' },
    title: { en: 'Free online photobooth: make a photo strip - QuickPic', id: 'Photobooth online gratis: buat strip foto - QuickPic' },
    description: {
      en: 'Take four photos with your webcam or phone, add a frame, a filter and stickers, and save the strip. Free, no account, and your photos stay on your device.',
      id: 'Ambil empat foto dengan webcam atau HP, beri frame, filter, dan stiker, lalu simpan stripnya. Gratis, tanpa akun, dan foto tetap di perangkat Anda.',
    },
    updated: '2026-12-25',
  },
  download: {
    path: { en: '/download', id: '/id/unduh' },
    name: { en: 'Download', id: 'Unduh' },
    title: { en: 'Download QuickPic for Windows and Mac', id: 'Unduh QuickPic untuk Windows dan Mac' },
    description: {
      en: 'Download QuickPic, free photobooth software for Windows 10 or newer and Macs with an Apple chip. With the steps for opening it the first time.',
      id: 'Unduh QuickPic, aplikasi photobooth gratis untuk Windows 10 ke atas dan Mac dengan chip Apple. Lengkap dengan langkah membukanya pertama kali.',
    },
    updated: '2026-12-25',
  },
  help: {
    path: { en: '/help', id: '/id/bantuan' },
    name: { en: 'Help', id: 'Bantuan' },
    title: { en: 'How to set up a photobooth with QuickPic', id: 'Cara membuat photobooth dengan QuickPic' },
    description: {
      en: 'Set up a photobooth in seven steps, from installing the app to the first print. Plus answers for when the camera, the printer or the internet doesn’t work.',
      id: 'Siapkan photobooth dalam tujuh langkah, dari memasang aplikasi sampai cetakan pertama. Ada juga jawaban saat kamera, printer, atau internet bermasalah.',
    },
    updated: '2026-12-25',
  },
  choose: {
    path: { en: '/guides/how-to-choose-photobooth-software', id: '/id/panduan/cara-memilih-aplikasi-photobooth' },
    name: { en: 'How to choose photobooth software', id: 'Cara memilih aplikasi photobooth' },
    title: { en: 'How to choose photobooth software: 9 checks - QuickPic', id: 'Cara memilih aplikasi photobooth: 9 hal - QuickPic' },
    description: {
      en: 'Nine things to check before you pick photobooth software, from cameras and strip printing to lost internet and cash. With a ten-minute test.',
      id: 'Sembilan hal yang perlu dicek sebelum memilih aplikasi photobooth, dari kamera dan cetak strip sampai internet putus dan uang tunai. Ada uji sepuluh menit.',
    },
    updated: '2026-12-25',
  },
  equipment: {
    path: { en: '/guides/photobooth-equipment', id: '/id/panduan/perlengkapan-photobooth' },
    name: { en: 'Photobooth equipment list', id: 'Daftar perlengkapan photobooth' },
    title: { en: 'Photobooth equipment: camera, printer, light - QuickPic', id: 'Perlengkapan photobooth: kamera, printer, lampu - QuickPic' },
    description: {
      en: 'What a photobooth needs and why: computer, camera, photo printer, light and backdrop. With print speeds and how much paper an event uses.',
      id: 'Yang dibutuhkan photobooth dan alasannya: komputer, kamera, printer foto, lampu, dan latar. Lengkap dengan kecepatan cetak dan kebutuhan kertas per acara.',
    },
    updated: '2026-12-25',
  },
  about: {
    path: { en: '/about', id: '/id/tentang' },
    name: { en: 'About', id: 'Tentang' },
    title: { en: 'About QuickPic', id: 'Tentang QuickPic' },
    description: {
      en: 'What QuickPic is, who it is for, what it costs, and what it can’t do yet.',
      id: 'Apa itu QuickPic, untuk siapa, berapa biayanya, dan apa yang belum bisa dilakukannya.',
    },
    updated: '2026-12-25',
  },
  contact: {
    path: { en: '/contact', id: '/id/kontak' },
    name: { en: 'Contact', id: 'Kontak' },
    title: { en: 'Contact - QuickPic', id: 'Kontak - QuickPic' },
    description: {
      en: 'Where to ask a question about QuickPic, report a problem, or ask about your photos and data.',
      id: 'Tempat bertanya tentang QuickPic, melaporkan masalah, atau menanyakan foto dan data Anda.',
    },
    updated: '2026-12-25',
  },
  terms: {
    path: { en: '/terms', id: '/id/ketentuan' },
    name: { en: 'Terms of use', id: 'Ketentuan penggunaan' },
    title: { en: 'Terms of use - QuickPic', id: 'Ketentuan penggunaan - QuickPic' },
    description: {
      en: 'The terms for using the QuickPic app, dashboard and website, in plain words.',
      id: 'Ketentuan memakai aplikasi, dashboard, dan situs QuickPic, dengan bahasa yang jelas.',
    },
    updated: '2026-12-25',
  },
  privacy: {
    path: { en: '/privacy', id: '/id/privasi' },
    name: { en: 'Privacy policy', id: 'Kebijakan privasi' },
    title: { en: 'Privacy policy - QuickPic', id: 'Kebijakan privasi - QuickPic' },
    description: {
      en: 'What QuickPic keeps about guests and owners, why, for how long, where, and how to get it changed or deleted.',
      id: 'Data tamu dan pemilik yang disimpan QuickPic, alasannya, berapa lama, di mana, dan cara mengubah atau menghapusnya.',
    },
    updated: '2026-12-25',
  },
};

export const PAGE_KEYS = Object.keys(PAGES) as PageKey[];
export const pathOf = (key: PageKey, lang: Lang) => PAGES[key].path[lang];

/** The code and the installers. */
export const GITHUB = 'https://github.com/shidqi114/quickpic';
