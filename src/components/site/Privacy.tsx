import Link from 'next/link';
import { GITHUB, pathOf, type Lang } from '@/lib/site/pages';
import type { Chapter } from './Chapters';
import { LegalText } from './LegalText';

const FIREBASE = 'https://firebase.google.com/support/privacy';
const CLOUDINARY = 'https://cloudinary.com/privacy';
const VERCEL = 'https://vercel.com/legal/privacy-notice';
const GITHUB_PRIVACY = 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement';

const SHORT: Record<Lang, string> = {
  en: 'What QuickPic keeps about guests, Owners and visitors, why, and how to get it changed or deleted. We don’t sell it, and we don’t use it for adverts.',
  id: 'Data tamu, pemilik, dan pengunjung yang disimpan QuickPic, alasannya, dan cara mengubah atau menghapusnya. Kami tidak menjualnya dan tidak memakainya untuk iklan.',
};

// What this says follows from the code: sessions.ts and transaction.ts (records), sessionAssets.ts and
// scripts/cleanup-expired.mts (how long pictures stay), firestore.rules (who can read what).
const PARTS: Record<Lang, Chapter[]> = {
  en: [
    {
      name: 'Who is responsible',
      text: (
        <>
          <p>For guests, that’s the Owner of the photobox: the café, vendor or host whose booth you stood in. The Owner decides what you’re asked and how long your photos stay. We keep the data for them.</p>
          <p>For dashboard accounts and this website, it’s us, the maker of QuickPic.</p>
        </>
      ),
    },
    {
      name: 'If you’re a guest',
      text: (
        <>
          <ul>
            <li><strong>Your photos.</strong> The strip, each shot, a GIF and live clips without sound. If you hold up an old photo to recreate it, the photobox’s picture of it is one of them. They’re for printing and for you to save. They stay online for 7 days, or another number up to 90 if the Owner picked one. Then they’re deleted by themselves. If you want them gone sooner, ask the Owner to delete them.</li>
            <li><strong>Your name and WhatsApp number,</strong> only if the Owner asks for them before the session. The Owner uses them to reach you.</li>
            <li><strong>Your answer</strong> when the photobox asks if your photo may be shown, and your Instagram name if you type it. That’s how the Owner knows which photos they can show.</li>
            <li><strong>The session.</strong> Its time, photobox, frame, number of prints and what was paid. The Owner needs that for their books. If your print failed, also the code you collect it with.</li>
          </ul>
          <p>Everything except the photos stays after those days, until you or the Owner have it deleted. The photobox itself also keeps its latest 10 sessions, so staff can print one again. If the Owner deletes your photos, your Instagram name goes with them, and the photobox deletes its copy once it’s online.</p>
        </>
      ),
    },
    {
      name: 'Who sees your photos',
      text: (
        <>
          <p>Anyone with your link or QR code can open your page. The link is too long to guess, so it’s up to you who gets it.</p>
          <p>The Owner and their team see your photos in the dashboard. If you said yes, the Owner can also show them on a screen at the venue, on a page with the event’s photos, or on social media. If you said no, they stay off that screen and page.</p>
        </>
      ),
    },
    {
      name: 'If you have an account',
      text: (
        <>
          <ul>
            <li><strong>Your email address, User ID and role.</strong> Google keeps your password. We can’t read it.</li>
            <li><strong>Your PIN.</strong> The Owner and admins can see it in the dashboard. Photoboxes only get a scrambled copy.</li>
            <li><strong>What you set up,</strong> such as photoboxes, prices, frames, logos and vouchers.</li>
            <li><strong>What happens on your photoboxes:</strong> sales, Bypasses, printer trouble, and which User took the cash.</li>
          </ul>
          <p>We need it to run your photoboxes, and keep it as long as you have an account.</p>
        </>
      ),
    },
    {
      name: 'If you visit this site',
      text: (
        <>
          <p>There are no cookies, adverts or visitor statistics here. Vercel, which runs the site, sees your IP address and browser, to send you the page and to stop attacks.</p>
          <p>The <Link href={pathOf('online', 'en')}>online photobooth</Link> works inside your browser. Your photos aren’t sent to us or anyone else, unless you share them yourself.</p>
          <p>The dashboard remembers in your browser that you’re signed in, your language, and which photobox you added from there.</p>
        </>
      ),
    },
    {
      name: 'Why we’re allowed to',
      text: (
        <ul>
          <li><strong>You asked for it.</strong> A guest who starts a session wants the photos. An Owner who makes an account wants it to work.</li>
          <li><strong>You said yes,</strong> to showing your photo or to leaving your name and number.</li>
          <li><strong>It’s needed for the books,</strong> as with sales and the log of skipped payments.</li>
        </ul>
      ),
    },
    {
      name: 'Where it’s kept',
      text: (
        <>
          <p>Four companies do part of the work:</p>
          <ul>
            <li><a href={FIREBASE}>Google Firebase</a> keeps accounts, sessions and sales.</li>
            <li><a href={CLOUDINARY}>Cloudinary</a> keeps photos, clips and the pictures Owners upload.</li>
            <li><a href={VERCEL}>Vercel</a> runs this site and the dashboard. Photos pass through it on their way to Cloudinary.</li>
            <li><a href={GITHUB_PRIVACY}>GitHub</a> hands out the app, and has what you write to us <a href={`${GITHUB}/issues`}>there</a>.</li>
          </ul>
          <p>Their computers can be outside Indonesia. Nobody else gets your data from us, unless the law forces us to hand it over.</p>
        </>
      ),
    },
    {
      name: 'Keeping it safe',
      text: (
        <>
          <p>Data travels over encrypted connections. An Owner’s team can open only that Owner’s data, and a role decides which pages each person sees.</p>
          <p>If data leaks anyway, we write to the people it belongs to and to the authorities within 3 × 24 hours.</p>
        </>
      ),
    },
    { name: 'Children', text: <p>The Owner has to ask a parent or guardian before a child’s photo is taken. A parent or guardian can ask for everything on this page in the child’s place.</p> },
    {
      name: 'What you can ask for',
      text: (
        <>
          <ul>
            <li>To see what’s kept about you, and to get a copy that other programs can read</li>
            <li>To have it corrected</li>
            <li>To have it deleted, or not used for a while</li>
            <li>To take back a yes, for example to showing your photo</li>
          </ul>
          <p>As a guest, ask the Owner first, because they know your session. If that doesn’t work, <Link href={pathOf('contact', 'en')}>ask us</Link>. If you have an account, ask us straight away. For most of these, the law asks for an answer within 3 × 24 hours.</p>
          <p>If your data was handled against the law, you can go to court and claim damages. QuickPic makes no decisions about people by itself.</p>
        </>
      ),
    },
    { name: 'Changes', text: <p>When this policy changes, the new text and its date are on this page. Owners read about it in the dashboard, under <strong>Updates</strong>, before it starts.</p> },
  ],
  id: [
    {
      name: 'Siapa yang bertanggung jawab',
      text: (
        <>
          <p>Untuk tamu, pemilik photobox: kafe, vendor, atau tuan rumah yang photobooth-nya Anda pakai. Pemilik menentukan apa yang ditanyakan dan berapa lama foto Anda disimpan. Kami menyimpan datanya untuk mereka.</p>
          <p>Untuk akun dashboard dan situs ini, kami, pembuat QuickPic.</p>
        </>
      ),
    },
    {
      name: 'Kalau Anda tamu',
      text: (
        <>
          <ul>
            <li><strong>Foto Anda.</strong> Strip, tiap foto, GIF, dan klip live tanpa suara. Kalau Anda menunjukkan foto lama untuk ditiru, gambar foto itu termasuk di dalamnya. Gunanya untuk dicetak dan Anda simpan. Foto ada online selama 7 hari, atau angka lain sampai 90 kalau pemilik memilihnya. Setelah itu terhapus sendiri. Kalau Anda ingin fotonya hilang lebih cepat, minta pemilik menghapusnya.</li>
            <li><strong>Nama dan nomor WhatsApp Anda,</strong> hanya kalau pemilik memintanya sebelum sesi. Pemilik memakainya untuk menghubungi Anda.</li>
            <li><strong>Jawaban Anda</strong> saat photobox bertanya apakah foto Anda boleh ditampilkan, dan nama Instagram kalau Anda mengetiknya. Dari situ pemilik tahu foto mana yang boleh ditampilkan.</li>
            <li><strong>Sesinya.</strong> Waktu, photobox, frame, jumlah cetakan, dan yang dibayar. Pemilik membutuhkannya untuk pembukuan. Kalau cetakan Anda gagal, juga kode untuk mengambilnya.</li>
          </ul>
          <p>Semua selain foto tetap ada setelah hari-hari itu, sampai Anda atau pemilik meminta dihapus. Photobox-nya juga menyimpan 10 sesi terakhir, supaya staf bisa mencetak ulang. Kalau pemilik menghapus foto Anda, nama Instagram Anda ikut terhapus, dan photobox menghapus salinannya begitu online.</p>
        </>
      ),
    },
    {
      name: 'Siapa yang melihat foto Anda',
      text: (
        <>
          <p>Siapa pun yang punya tautan atau kode QR Anda bisa membuka halaman Anda. Tautannya terlalu panjang untuk ditebak, jadi Anda yang menentukan siapa yang mendapatkannya.</p>
          <p>Pemilik dan timnya melihat foto Anda di dashboard. Kalau Anda setuju, pemilik juga boleh menampilkannya di layar venue, di halaman foto acara, atau di media sosial. Kalau tidak setuju, foto Anda tidak muncul di layar dan halaman itu.</p>
        </>
      ),
    },
    {
      name: 'Kalau Anda punya akun',
      text: (
        <>
          <ul>
            <li><strong>Alamat email, User ID, dan peran Anda.</strong> Kata sandi Anda disimpan Google. Kami tidak bisa membacanya.</li>
            <li><strong>PIN Anda.</strong> Pemilik dan admin bisa melihatnya di dashboard. Photobox hanya mendapat salinan yang diacak.</li>
            <li><strong>Yang Anda atur,</strong> seperti photobox, harga, frame, logo, dan voucher.</li>
            <li><strong>Yang terjadi di photobox Anda:</strong> penjualan, Bypass, masalah printer, dan Pengguna mana yang menerima tunai.</li>
          </ul>
          <p>Kami membutuhkannya untuk menjalankan photobox Anda, dan menyimpannya selama Anda punya akun.</p>
        </>
      ),
    },
    {
      name: 'Kalau Anda mengunjungi situs ini',
      text: (
        <>
          <p>Di sini tidak ada cookie, iklan, atau statistik pengunjung. Vercel, yang menjalankan situs ini, melihat alamat IP dan browser Anda, untuk mengirim halamannya dan menahan serangan.</p>
          <p><Link href={pathOf('online', 'id')}>Photobooth online</Link> bekerja di dalam browser Anda. Foto Anda tidak dikirim ke kami atau siapa pun, kecuali Anda sendiri yang membagikannya.</p>
          <p>Dashboard mengingat di browser Anda bahwa Anda sudah masuk, bahasa Anda, dan photobox yang Anda tambahkan dari sana.</p>
        </>
      ),
    },
    {
      name: 'Dasar hukumnya',
      text: (
        <ul>
          <li><strong>Anda memintanya.</strong> Tamu yang memulai sesi menginginkan fotonya. Pemilik yang membuat akun ingin akunnya berfungsi.</li>
          <li><strong>Anda setuju,</strong> foto Anda ditampilkan, atau nama dan nomor Anda dicatat.</li>
          <li><strong>Dibutuhkan untuk pembukuan,</strong> seperti penjualan dan catatan sesi tanpa bayar.</li>
        </ul>
      ),
    },
    {
      name: 'Di mana disimpan',
      text: (
        <>
          <p>Empat perusahaan mengerjakan sebagian tugasnya:</p>
          <ul>
            <li><a href={FIREBASE}>Google Firebase</a> menyimpan akun, sesi, dan penjualan.</li>
            <li><a href={CLOUDINARY}>Cloudinary</a> menyimpan foto, klip, dan gambar yang diunggah pemilik.</li>
            <li><a href={VERCEL}>Vercel</a> menjalankan situs ini dan dashboard. Foto melewatinya dalam perjalanan ke Cloudinary.</li>
            <li><a href={GITHUB_PRIVACY}>GitHub</a> membagikan aplikasinya, dan menyimpan yang Anda tulis ke kami <a href={`${GITHUB}/issues`}>di sana</a>.</li>
          </ul>
          <p>Komputer mereka bisa berada di luar Indonesia. Tidak ada pihak lain yang mendapat data Anda dari kami, kecuali hukum mewajibkan kami menyerahkannya.</p>
        </>
      ),
    },
    {
      name: 'Menjaganya tetap aman',
      text: (
        <>
          <p>Data dikirim lewat koneksi terenkripsi. Tim seorang pemilik hanya bisa membuka data pemilik itu, dan peran menentukan halaman yang dilihat tiap orang.</p>
          <p>Kalau data tetap bocor, kami memberi tahu orang yang datanya bocor dan pihak berwenang secara tertulis dalam 3 × 24 jam.</p>
        </>
      ),
    },
    { name: 'Anak-anak', text: <p>Pemilik harus meminta izin orang tua atau wali sebelum foto anak diambil. Orang tua atau wali bisa meminta semua yang ada di halaman ini atas nama anaknya.</p> },
    {
      name: 'Yang bisa Anda minta',
      text: (
        <>
          <ul>
            <li>Melihat data Anda yang disimpan, dan mendapat salinan yang bisa dibaca program lain</li>
            <li>Memperbaikinya</li>
            <li>Menghapusnya, atau menunda pemakaiannya</li>
            <li>Menarik kembali persetujuan, misalnya untuk menampilkan foto Anda</li>
          </ul>
          <p>Sebagai tamu, tanyakan ke pemilik dulu, karena mereka tahu sesi Anda. Kalau tidak berhasil, <Link href={pathOf('contact', 'id')}>tanyakan ke kami</Link>. Kalau Anda punya akun, langsung tanyakan ke kami. Untuk sebagian besar permintaan ini, hukum mewajibkan jawaban dalam 3 × 24 jam.</p>
          <p>Kalau data Anda dipakai dengan melanggar hukum, Anda berhak menggugat dan menerima ganti rugi. QuickPic tidak mengambil keputusan apa pun tentang orang secara otomatis.</p>
        </>
      ),
    },
    { name: 'Perubahan', text: <p>Kalau kebijakan ini berubah, teks baru dan tanggalnya ada di halaman ini. Pemilik membaca kabarnya di dashboard, di menu <strong>Pembaruan</strong>, sebelum berlaku.</p> },
  ],
};

export const Privacy = ({ lang }: { lang: Lang }) => <LegalText page="privacy" lang={lang} short={SHORT[lang]} parts={PARTS[lang]} />;
