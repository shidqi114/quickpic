/**
 * What Troubleshoot says, on the booth and in the dashboard: what is wrong, and what a person can do
 * when the booth can't fix it by itself. Steps are for whoever stands at the booth, not for a technician.
 * Owners read them on a computer of their own, so "this computer" would be the wrong one.
 * Pure module: unit tests import it directly.
 */
import type { WelcomeLanguage } from '../../types/photobooth.ts';
import { AUTO_FIXES, isProblem, type AutoFix, type Check, type CheckId, type StaffFix } from './checks.ts';
import type { Door } from './electron.ts';

type Words = Record<WelcomeLanguage, string>;
interface Line {
  says: Words;
  steps?: Words[];
  /** The steps for whoever has the staff menu too, when those are others. */
  withMenu?: Words[];
}

const w = (en: string, id: string): Words => ({ en, id });

const TITLES: Record<CheckId, Words> = {
  internet: w('Internet', 'Internet'),
  cloud: w('QuickPic database', 'Database QuickPic'),
  service: w('Camera and printer service', 'Layanan kamera dan printer'),
  camera: w('Camera', 'Kamera'),
  printer: w('Printer', 'Printer'),
  paper: w('Paper', 'Kertas'),
  prints: w('Prints', 'Cetakan'),
  uploads: w('Photo uploads', 'Unggahan foto'),
  sales: w('Sales', 'Penjualan'),
  settings: w('Settings', 'Pengaturan'),
  storage: w('Storage', 'Penyimpanan'),
  clock: w('Clock', 'Jam'),
  speed: w('Speed', 'Kecepatan'),
  update: w('App version', 'Versi aplikasi'),
};

const restartComputer = w("Restart the photobox's computer.", 'Mulai ulang komputer photobox.');
const hotspot = w("Try your phone's hotspot. If that works, the venue's network is the problem.", 'Coba hotspot ponsel. Kalau berhasil, masalahnya di jaringan tempat ini.');
const closePrograms = w("Close other programs on the photobox's computer.", 'Tutup program lain di komputer photobox.');
const makeRoom = w('Delete files you no longer need, and empty the bin.', 'Hapus file yang tidak dipakai, lalu kosongkan tempat sampah.');
const usbAgain = w('Pull out its USB cable and plug it in again, or try another USB port.', 'Cabut kabel USB-nya lalu pasang lagi, atau coba port USB lain.');
const charged = w('Is the camera on, and the battery charged?', 'Apakah kamera menyala dan baterainya terisi?');
const printerOn = w('Is the printer on?', 'Apakah printernya menyala?');

/** By check, or by check and tag. `{n}` is the check's number. */
const LINES: Record<string, Line> = {
  'internet.none': {
    says: w('The photobox has no internet.', 'Photobox tidak terhubung ke internet.'),
    steps: [
      w('Check the Wi-Fi or the network cable.', 'Periksa Wi-Fi atau kabel jaringan.'),
      w('Switch the router off and on, and wait two minutes.', 'Matikan router, nyalakan lagi, lalu tunggu dua menit.'),
      w('Guests can go on. Photos and sales are sent once the internet is back.', 'Tamu tetap bisa lanjut. Foto dan penjualan dikirim setelah internet kembali.'),
    ],
  },
  'internet.blocked': {
    says: w("There is a network, but QuickPic's website doesn't answer.", 'Ada jaringan, tetapi situs QuickPic tidak menjawab.'),
    steps: [w('The Wi-Fi may want you to sign in: open any website in a browser on the photobox.', 'Wi-Fi mungkin meminta login: buka situs apa saja di browser photobox.'), hotspot],
  },
  /** Only the dashboard can say this one. */
  'internet.away': {
    says: w("The photobox doesn't answer. Its computer is off, QuickPic isn't open, or there is no internet.", 'Photobox tidak menjawab. Komputernya mati, QuickPic tidak terbuka, atau tidak ada internet.'),
    steps: [
      w('Is the computer on? Close QuickPic and open it again.', 'Apakah komputernya menyala? Tutup QuickPic lalu buka lagi.'),
      w('Check the Wi-Fi or the network cable.', 'Periksa Wi-Fi atau kabel jaringan.'),
      w('Switch the router off and on, and wait two minutes.', 'Matikan router, nyalakan lagi, lalu tunggu dua menit.'),
    ],
  },
  cloud: {
    says: w("The website works, but the database behind it doesn't answer. New settings and sales wait until it does.", 'Situsnya berjalan, tetapi databasenya tidak menjawab. Pengaturan dan penjualan baru menunggu.'),
    steps: [w('Check again in a few minutes.', 'Periksa lagi beberapa menit lagi.'), hotspot],
  },
  'service.down': {
    says: w("The program that runs the camera and printer doesn't answer.", 'Program yang menjalankan kamera dan printer tidak menjawab.'),
    steps: [w('Close QuickPic and open it again.', 'Tutup QuickPic, lalu buka lagi.'), restartComputer],
    withMenu: [w('Tap Exit in the staff menu, then open QuickPic again.', 'Ketuk Exit di menu staf, lalu buka QuickPic lagi.'), restartComputer],
  },
  'service.blocked': {
    says: w("The photobox's computer doesn't let the program for the camera and printer run.", 'Komputer photobox tidak mengizinkan program kamera dan printer berjalan.'),
    steps: [
      w('Open the virus protection. In Windows: Windows Security, Virus & threat protection, Protection history.', 'Buka antivirusnya. Di Windows: Windows Security, Virus & threat protection, Protection history.'),
      w('Look for “quickpic-daemon” in the list, and choose Actions, then Restore or Allow.', 'Cari “quickpic-daemon” di daftarnya, lalu pilih Actions, kemudian Restore atau Allow.'),
      w('Is it not in the list? Install QuickPic again. Settings and photos stay.', 'Tidak ada di daftar? Pasang QuickPic lagi. Pengaturan dan foto tetap ada.'),
    ],
  },
  'service.browser': {
    says: w('Printing needs the QuickPic app. The photobox runs in a browser.', 'Mencetak butuh aplikasi QuickPic. Photobox ini dibuka di browser.'),
    steps: [w('Open the photobox in the QuickPic app.', 'Buka photobox di aplikasi QuickPic.')],
  },
  'camera.stuck': {
    says: w('The Canon is plugged in but gives no picture.', 'Canon terpasang tetapi tidak memberi gambar.'),
    steps: [
      w('Switch the camera off, wait five seconds, and switch it on.', 'Matikan kamera, tunggu lima detik, lalu nyalakan.'),
      w('Set it to photo mode, not video.', 'Pilih mode foto, bukan video.'),
      w('Close other camera programs, such as EOS Utility.', 'Tutup program kamera lain, misalnya EOS Utility.'),
      w('Take the battery out for ten seconds.', 'Lepas baterainya selama sepuluh detik.'),
    ],
  },
  'camera.gone': {
    says: w('The Canon that worked here is gone.', 'Canon yang dipakai di sini tidak ada lagi.'),
    steps: [charged, usbAgain],
    withMenu: [charged, usbAgain, w('Is there no Canon here any more? Switch “Use DSLR” off in Settings.', 'Memang tidak pakai Canon lagi? Matikan “Use DSLR” di Settings.')],
  },
  'camera.denied': {
    says: w("The photobox's computer doesn't let QuickPic use the camera.", 'Komputer photobox tidak mengizinkan QuickPic memakai kamera.'),
    steps: [
      w('Windows: Settings, Privacy & security, Camera. Mac: System Settings, Privacy & Security, Camera.', 'Windows: Settings, Privacy & security, Camera. Mac: System Settings, Privacy & Security, Camera.'),
      w('Allow QuickPic, then open it again.', 'Izinkan QuickPic, lalu buka lagi.'),
    ],
  },
  'camera.inUse': {
    says: w('Another program is using the webcam.', 'Webcam sedang dipakai program lain.'),
    steps: [w('Close programs that use a camera, such as Zoom or a browser.', 'Tutup program yang memakai kamera, misalnya Zoom atau browser.'), usbAgain],
  },
  'camera.none': {
    says: w('No camera was found.', 'Kamera tidak ditemukan.'),
    steps: [w('Is the camera on?', 'Apakah kameranya menyala?'), usbAgain],
  },
  'printer.paper': {
    says: w('The printer is out of paper or ribbon, or the paper is stuck.', 'Kertas atau ribbon printer habis, atau kertasnya macet.'),
    steps: [
      w('Open the printer, take out loose paper, and put in new paper and ribbon.', 'Buka printer, ambil kertas yang tersangkut, lalu pasang kertas dan ribbon baru.'),
      w('Close it and wait until its light stops blinking.', 'Tutup, lalu tunggu sampai lampunya berhenti berkedip.'),
      w('Tap “Paper changed” on the photobox. It prints a test sheet.', 'Ketuk “Kertas diganti” di photobox. Selembar tes akan dicetak.'),
    ],
  },
  'printer.stopped': {
    says: w('The printer has stopped.', 'Printer berhenti.'),
    steps: [w('Is its door closed? Look for a red or blinking light on it.', 'Apakah pintunya tertutup? Cari lampu merah atau berkedip di printer.'), w('Switch the printer off and on.', 'Matikan printer lalu nyalakan lagi.'), restartComputer],
  },
  'printer.offline': {
    says: w("The printer doesn't answer.", 'Printer tidak menjawab.'),
    steps: [w('Is the printer on? Switch it off and on.', 'Apakah printer menyala? Matikan lalu nyalakan lagi.'), usbAgain, restartComputer],
  },
  'printer.missing': {
    says: w('The photobox finds no photo printer.', 'Photobox tidak menemukan printer foto.'),
    steps: [printerOn, usbAgain],
    withMenu: [printerOn, usbAgain, w('Is it another kind of printer? Pick it in Settings.', 'Jenis printernya lain? Pilih di Settings.')],
  },
  'printer.driver': {
    says: w('A photo printer is plugged in, but the computer lacks its driver.', 'Printer foto sudah terpasang, tetapi komputer belum punya drivernya.'),
    steps: [
      w("Get the driver for your printer from its maker's website, and install it.", 'Unduh driver printer Anda dari situs pembuatnya, lalu pasang.'),
      w("Pull out the printer's USB cable and plug it in again.", 'Cabut kabel USB printer, lalu pasang lagi.'),
      w('Still nothing? Restart the computer.', 'Belum juga? Mulai ulang komputernya.'),
    ],
  },
  'paper.left': { says: w('About {n} sheets left', 'Sisa sekitar {n} lembar') },
  'paper.low': { says: w('Sheets left: about {n}. Have new paper ready.', 'Tinggal sekitar {n} lembar. Siapkan kertas baru.') },
  'paper.out': { says: w('The paper should run out any moment. Have new paper ready.', 'Kertas akan segera habis. Siapkan kertas baru.') },
  prints: { says: w('Sessions of today whose print failed: {n}. Print them again for free.', 'Sesi hari ini yang cetakannya gagal: {n}. Cetak lagi, gratis.') },
  uploads: {
    says: w("Sessions whose photos can't be uploaded: {n}.", 'Foto dari {n} sesi gagal diunggah.'),
    steps: [
      w('They are safe on the photobox and are tried again by themselves.', 'Fotonya aman di photobox dan terus dicoba lagi.'),
      w('Tell the owner: the photo storage (Cloudinary) may be full.', 'Beri tahu pemilik: penyimpanan foto (Cloudinary) mungkin penuh.'),
    ],
  },
  sales: {
    says: w('Sales that are only on the photobox: {n}.', '{n} penjualan baru ada di photobox.'),
    steps: [w('They are sent by themselves later. Don’t uninstall QuickPic before that.', 'Nanti terkirim sendiri. Jangan hapus QuickPic sebelum itu.')],
  },
  settings: {
    says: w("Settings changed on the photobox that the dashboard doesn't have yet: {n}.", '{n} pengaturan yang diubah di photobox belum masuk dashboard.'),
    steps: [w('They are sent by themselves later.', 'Nanti terkirim sendiri.')],
  },
  'storage.memory': {
    says: w("The photobox can't store photos. Sessions that are lost if it is switched off: {n}.", 'Photobox tidak bisa menyimpan foto. {n} sesi hilang kalau dimatikan.'),
    steps: [w('Leave it on until the uploads are done.', 'Biarkan menyala sampai unggahan selesai.'), makeRoom],
  },
  'storage.low': { says: w("The photobox's computer is almost full: {n} MB left.", 'Komputer photobox hampir penuh: sisa {n} MB.'), steps: [makeRoom] },
  clock: {
    says: w('The clock of the photobox is {n} minutes off. QuickPic counts with the right time.', 'Jam photobox meleset {n} menit. QuickPic memakai waktu yang benar.'),
    steps: [w("Switch on automatic date and time in the computer's own settings.", 'Nyalakan tanggal dan waktu otomatis di pengaturan komputer.')],
  },
  'speed.tap': { says: w('The screen answers taps slowly.', 'Layar lambat menanggapi sentuhan.'), steps: [closePrograms, restartComputer] },
  'speed.photo': { says: w('Photos take long to show after the flash.', 'Foto lama muncul setelah kilat.'), steps: [closePrograms, restartComputer] },
  'speed.qr': { says: w('Guests wait long for their QR code.', 'Tamu lama menunggu kode QR.'), steps: [closePrograms, restartComputer] },
  update: { says: w('A new version is ready. Installing it restarts the app.', 'Versi baru siap. Memasangnya akan memulai ulang aplikasi.') },
};

const GOOD: Words = w('Works', 'Berfungsi');
/** Which one it is. */
const GOOD_TAGS: Partial<Record<string, Words>> = {
  'camera.canon': w('Works: Canon', 'Berfungsi: Canon'),
  'camera.webcam': w('Works: webcam', 'Berfungsi: webcam'),
};
/** What a good check still has to say when it has a number. */
const GOOD_COUNTS: Partial<Record<CheckId, Words>> = {
  uploads: w('{n} being sent', '{n} sedang dikirim'),
  sales: w('{n} waiting for the internet', '{n} menunggu internet'),
  settings: w('{n} waiting for the internet', '{n} menunggu internet'),
};

const lineOf = (c: Check): Line | undefined => LINES[`${c.id}.${c.tag}`] ?? LINES[c.id];

export const checkTitle = (id: CheckId, lang: WelcomeLanguage) => TITLES[id][lang];

/** What a check found, in a sentence. */
export function checkSays(c: Check, lang: WelcomeLanguage): string {
  const words = c.status === 'ok' && c.id !== 'paper' ? (c.n ? GOOD_COUNTS[c.id] : GOOD_TAGS[`${c.id}.${c.tag}`]) : lineOf(c)?.says;
  return (words ?? GOOD)[lang].replace('{n}', String(c.n ?? 0));
}

/** What a person can do, once the booth has tried what it could. `menu`: the booth is paired, so it has a staff menu. */
export function checkSteps(c: Check, lang: WelcomeLanguage, menu = true): string[] {
  const { steps = [], withMenu = steps } = lineOf(c) ?? {};
  return (menu ? withMenu : steps).map((s) => s[lang]);
}

/** The problems with their steps, to send to whoever stands at the booth. */
export const problemMessage = (boothName: string, checks: Check[], lang: WelcomeLanguage): string =>
  [boothName, ...checks.filter(isProblem).map((c) => [`${checkTitle(c.id, lang)}: ${checkSays(c, lang)}`, ...checkSteps(c, lang).map((s, i) => `${i + 1}. ${s}`)].join('\n'))].join('\n\n');

/** Where the photobox's computer has what a problem needs. */
const DOOR_OF: Partial<Record<string, Door>> = {
  'internet.none': 'wifi',
  'internet.blocked': 'signin',
  'camera.denied': 'camera',
  'printer.missing': 'printers',
  'printer.driver': 'driver',
  clock: 'clock',
};
const DOOR_WORDS: Record<Door, Words> = {
  wifi: w('Wi-Fi settings', 'Pengaturan Wi-Fi'),
  signin: w('Sign in to the Wi-Fi', 'Login Wi-Fi'),
  camera: w('Camera settings', 'Pengaturan kamera'),
  printers: w('Printer settings', 'Pengaturan printer'),
  driver: w('Get the driver', 'Unduh driver'),
  clock: w('Clock settings', 'Pengaturan jam'),
};

export const doorOf = (c: Check): Door | undefined => DOOR_OF[`${c.id}.${c.tag}`] ?? DOOR_OF[c.id];
export const doorLabel = (door: Door, lang: WelcomeLanguage) => DOOR_WORDS[door][lang];

const STAFF_WORDS: Record<StaffFix, Words> = {
  newPaper: w('Paper changed', 'Kertas diganti'),
  openSessions: w('Open sessions', 'Buka sesi'),
  reload: w('Restart app', 'Mulai ulang'),
  install: w('Install', 'Pasang'),
};

/** The button of a fix that takes a person. The booth's own fixes share one button. */
export const staffFixLabel = (fix: StaffFix, lang: WelcomeLanguage) => STAFF_WORDS[fix][lang];

export const isAutoFix = (fix: Check['fix']): fix is AutoFix => (AUTO_FIXES as readonly unknown[]).includes(fix);
export const isStaffFix = (fix: Check['fix']): fix is StaffFix => fix !== undefined && !isAutoFix(fix);
