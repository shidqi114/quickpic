import Link from 'next/link';
import { pathOf, type Lang } from '@/lib/site/pages';
import type { Chapter } from './Chapters';
import { LegalText } from './LegalText';

const SHORT: Record<Lang, string> = {
  en: 'The short version: QuickPic is free, your guests’ money and photos are between you and them, and we can’t promise it never breaks.',
  id: 'Singkatnya: QuickPic gratis, uang dan foto tamu adalah urusan Anda dengan tamu Anda, dan kami tidak bisa berjanji QuickPic tidak pernah bermasalah.',
};

const PARTS: Record<Lang, Chapter[]> = {
  en: [
    { name: 'What this covers', text: <p>These terms are about the QuickPic app, the dashboard and this website. “We” is the maker of QuickPic. “You” is whoever has the account, runs the photobox or visits this site. If you use QuickPic, you agree to these terms.</p> },
    { name: 'Your account', text: <p>You have to be 18 or older. Use an email address that’s yours, and keep your password and PINs to yourself. What your staff do in your account counts as done by you, so remove people who leave.</p> },
    { name: 'What it costs', text: <p>QuickPic is free today. If we ever charge for something, you hear it first and decide for yourself. We never charge you without your agreement.</p> },
    { name: 'Money from guests', text: <p>Guests pay you, not us. We don’t receive, hold or refund their money. Prices, refunds, receipts and tax are up to you. The QRIS code on the pay screen is a sample and can’t take a payment.</p> },
    {
      name: 'Guests’ photos and data',
      text: (
        <>
          <p>You decide what guests are asked, how long their photos stay and who gets to see them. So by law you’re the one responsible for that data. It means:</p>
          <ul>
            <li>Tell guests what you keep and why.</li>
            <li>Only show a photo when its guest said yes.</li>
            <li>Ask a parent or guardian before you photograph a child.</li>
            <li>When a guest wants their photos deleted, delete them in the Gallery. We help with what you can’t delete there, such as their name and number.</li>
          </ul>
          <p>Our part is in the <Link href={pathOf('privacy', 'en')}>privacy policy</Link>.</p>
        </>
      ),
    },
    { name: 'What you put in', text: <p>Your frames, logos, texts and photos stay yours. We store, copy and send them only to run QuickPic for you. Upload only what you’re allowed to use.</p> },
    {
      name: 'What isn’t allowed',
      text: (
        <ul>
          <li>Taking photos of people who don’t know about it</li>
          <li>Making or spreading images that are against the law</li>
          <li>Trying to get into someone else’s account or photobox</li>
          <li>Overloading or damaging QuickPic on purpose</li>
        </ul>
      ),
    },
    { name: 'The app and its code', text: <p>You may install QuickPic on all of your own computers and earn money with it. The source code is public so that anyone can read it. That isn’t permission to copy, change or sell it. Ask us first.</p> },
    {
      name: 'When something goes wrong',
      text: (
        <>
          <p>You get QuickPic as it is. It can have mistakes, lose its connection or lose a photo. Try it before an event, and have a plan for when it stops.</p>
          <p>As far as the law allows, we don’t pay for damage from using QuickPic, such as lost income or lost photos. Rights that the law gives you and that nobody can sign away stay yours.</p>
        </>
      ),
    },
    { name: 'Stopping', text: <p>You can stop at any time. To have your account deleted, <Link href={pathOf('contact', 'en')}>contact us</Link>. We can close an account that breaks these terms or harms other people. When we can, we tell you first and give you time to save your data.</p> },
    { name: 'Changes', text: <p>When these terms change, the new text and its date are on this page. If a change matters to you, it’s also in the dashboard under <strong>Updates</strong> before it starts.</p> },
    { name: 'The law', text: <p>Indonesian law applies. If you disagree with us about something, talk to us first. If we can’t work it out, a court in Indonesia decides. Where the Indonesian and English texts differ, the Indonesian text counts.</p> },
  ],
  id: [
    { name: 'Cakupan', text: <p>Ketentuan ini berlaku untuk aplikasi, dashboard, dan situs QuickPic. “Kami” adalah pembuat QuickPic. “Anda” adalah siapa pun yang punya akun, menjalankan photobox, atau mengunjungi situs ini. Dengan memakai QuickPic, Anda menyetujui ketentuan ini.</p> },
    { name: 'Akun Anda', text: <p>Anda harus berusia 18 tahun ke atas. Pakai alamat email milik Anda sendiri, dan jangan bagikan kata sandi dan PIN Anda. Apa yang dilakukan staf di akun Anda dianggap dilakukan oleh Anda, jadi hapus orang yang sudah berhenti bekerja.</p> },
    { name: 'Biaya', text: <p>QuickPic gratis saat ini. Kalau suatu hari ada yang berbayar, Anda diberi tahu dulu dan memutuskan sendiri. Kami tidak pernah menagih tanpa persetujuan Anda.</p> },
    { name: 'Uang dari tamu', text: <p>Tamu membayar ke Anda, bukan ke kami. Kami tidak menerima, menyimpan, atau mengembalikan uang mereka. Harga, pengembalian uang, struk, dan pajak menjadi urusan Anda. Kode QRIS di layar bayar masih contoh dan tidak bisa menerima pembayaran.</p> },
    {
      name: 'Foto dan data tamu',
      text: (
        <>
          <p>Anda yang menentukan apa yang ditanyakan ke tamu, berapa lama fotonya disimpan, dan siapa yang boleh melihatnya. Karena itu, menurut hukum Anda yang bertanggung jawab atas data itu. Artinya:</p>
          <ul>
            <li>Beri tahu tamu apa yang Anda simpan dan alasannya.</li>
            <li>Tampilkan foto hanya kalau tamunya setuju.</li>
            <li>Minta izin orang tua atau wali sebelum memotret anak.</li>
            <li>Kalau tamu ingin fotonya dihapus, hapus di Galeri. Kami membantu untuk data yang tidak bisa dihapus di sana, misalnya nama dan nomornya.</li>
          </ul>
          <p>Bagian kami ada di <Link href={pathOf('privacy', 'id')}>kebijakan privasi</Link>.</p>
        </>
      ),
    },
    { name: 'Yang Anda masukkan', text: <p>Frame, logo, teks, dan foto Anda tetap milik Anda. Kami menyimpan, menyalin, dan mengirimnya hanya untuk menjalankan QuickPic bagi Anda. Unggah hanya yang boleh Anda pakai.</p> },
    {
      name: 'Yang dilarang',
      text: (
        <ul>
          <li>Memotret orang tanpa sepengetahuan mereka</li>
          <li>Membuat atau menyebarkan gambar yang melanggar hukum</li>
          <li>Mencoba masuk ke akun atau photobox orang lain</li>
          <li>Sengaja membebani atau merusak QuickPic</li>
        </ul>
      ),
    },
    { name: 'Aplikasi dan kodenya', text: <p>Anda boleh memasang QuickPic di semua komputer Anda sendiri dan mencari uang dengannya. Kode sumbernya terbuka untuk dibaca siapa saja. Itu bukan izin untuk menyalin, mengubah, atau menjualnya. Tanyakan dulu ke kami.</p> },
    {
      name: 'Kalau ada yang salah',
      text: (
        <>
          <p>Anda mendapat QuickPic apa adanya. QuickPic bisa punya kesalahan, kehilangan koneksi, atau kehilangan foto. Coba dulu sebelum acara, dan siapkan rencana kalau aplikasinya berhenti.</p>
          <p>Sejauh diizinkan hukum, kami tidak mengganti kerugian karena memakai QuickPic, misalnya pendapatan atau foto yang hilang. Hak yang diberikan hukum dan tidak bisa dihapus lewat perjanjian tetap milik Anda.</p>
        </>
      ),
    },
    { name: 'Berhenti', text: <p>Anda bisa berhenti kapan saja. Untuk menghapus akun, <Link href={pathOf('contact', 'id')}>hubungi kami</Link>. Kami bisa menutup akun yang melanggar ketentuan ini atau merugikan orang lain. Kalau memungkinkan, kami memberi tahu dulu dan memberi waktu untuk menyimpan data Anda.</p> },
    { name: 'Perubahan', text: <p>Kalau ketentuan ini berubah, teks baru dan tanggalnya ada di halaman ini. Kalau perubahannya penting bagi Anda, kabarnya juga ada di dashboard, di menu <strong>Pembaruan</strong>, sebelum berlaku.</p> },
    { name: 'Hukum', text: <p>Hukum Indonesia berlaku. Kalau ada yang tidak Anda setujui, bicarakan dengan kami dulu. Kalau tidak selesai, pengadilan di Indonesia yang memutuskan. Kalau teks Indonesia dan Inggris berbeda, teks Indonesia yang berlaku.</p> },
  ],
};

export const Terms = ({ lang }: { lang: Lang }) => <LegalText page="terms" lang={lang} short={SHORT[lang]} parts={PARTS[lang]} />;
