import type { SellLine, Segment } from '../hard-sell';

/*
  The stage boundaries, `lineText` and `stageFor` come straight through from the
  English module: the dial has the same fifty positions in every language and
  changes regime at the same places.
*/
export * from '../hard-sell';

const to = (text: string, href: string): Segment => ({ text, href });

/**
 * The fifty pitches, in Malay: standard Malay as Singapore writes it (Dewan
 * Bahasa dan Pustaka spelling). The reader is "anda" and Richie is "saya". The
 * hackathon team is "kami"; "if we are keeping score" is "kita", because that
 * "we" takes the reader in.
 *
 * Rewritten rather than translated, because a joke translated word for word
 * stops being one. The low end is as flat as the English. Lines 33 to 50 stay
 * in capitals, as in English, and the loud end borrows the stock phrases of
 * Malay advertising — KINI DI PASARAN, TERBUKTI, BERTINDAK SEGERA DAN
 * DAPATKAN, PERCUMA, LENGKAP DENGAN — which a Malay reader recognises the way an
 * English one recognises "ACT NOW". Each stands where the English has a cliché
 * of its own; none adds a claim.
 *
 * What does not move: every claim is the same claim, with the same numbers,
 * spelt out in words exactly where the English spells them out, and every link
 * points at the same page as the English line in the same position, naming only
 * the thing it points at. "Hire" is "ambil … bekerja", never "sewa", which is
 * what you do to a car. Line 1 and line 26 are quoted elsewhere — the pitch
 * description, the detours card and the drive map — so change them together.
 */
export const hardSellLines: readonly SellLine[] = [
  // ── 1–8 · deadpan ────────────────────────────────────────────────────────
  ['Jadi, ya, saya menulis perisian. Apa salahnya?'],
  ['Richie. Full-stack. Singapura. Itulah seluruh promosi saya.'],
  ['Saya membina sesuatu untuk web. Anda boleh teruskan urusan anda.'],
  ['Ada sebuah ', to('portfolio', '/work'), '. Itu dia, di situ. Tiada paksaan.'],
  ['Saya pembangun perisian. Sebahagian perisian saya berfungsi.'],
  ['Sedia menjalani latihan industri pada 2027, jika itu yang anda perlukan.'],
  ['Saya tidak akan berlebih-lebihan. ', to('Hasil kerja saya', '/work'), ' boleh dilihat dengan sekali klik.'],
  ['Diploma IT di Politeknik Nanyang. Tamat pengajian pada 2028.'],

  // ── 9–16 · mildly self-aware ─────────────────────────────────────────────
  ['Barangkali saya patut menyebut bahawa baru-baru ini saya memenangi sesuatu.'],
  ['Tempat pertama dalam ', to('NYP × AWS Hackathon 2026', '/work/smartrecap'), '. Disebut sambil lalu sahaja.'],
  ['Enam ', to('projek yang dilancarkan', '/work'), '. Saya mengiranya dua kali untuk kepastian.'],
  ['Front-end, back-end dan ', to('keputusan UX', '/#skills'), ' di antara kedua-duanya.'],
  ['Saya pernah membina dua puluh lima komponen halaman dalam satu malam. Dengan sengaja.'],
  [to('Projek semalam suntuk itu', '/work/smartrecap'), ' mendapat tempat pertama, jika kita mengira markah.'],
  ['Kita memang mengira markah.'],
  ['Lebih daripada tiga puluh teknologi. Tujuh ', to('anugerah dan sijil', '/#achievements'), '. Masih mengira.'],

  // ── 17–24 · actually selling now ─────────────────────────────────────────
  ['Biar saya berterus terang: saya akan melakukan kerja ini dengan baik.'],
  [to('SmartRecap', '/work/smartrecap'), ' merujuk slaid tepat di sebalik setiap kenyataan. Itulah tujuannya.'],
  ['Saya membina keseluruhan bahagian kliennya. Setiap komponen.'],
  [to('CertAIn', '/work/certain'), ' mencatat purata SUS 74.2 daripada sembilan peserta.'],
  [
    'Saya sendiri yang menjalankan ',
    to('kajian', '/work/certain'),
    ' itu. Sesi dikendalikan, berfikir secara lantang (think-aloud), tiga senario.',
  ],
  ['Lima daripada sembilan pengguna tersekat oleh tetingkap timbul yang tidak dapat dilihat oleh sesiapa pun dalam pasukan.'],
  ['Mengesan masalah seperti itulah kerja sebenar. Laluan yang serba lancar, sesiapa pun boleh melancarkannya.'],
  ['Flask, React, TypeScript, Next, Postgres, three.js. ', to('Pilih gabungan teknologi', '/#skills'), '.'],

  // ── 25–32 · keen ─────────────────────────────────────────────────────────
  ['Anda masih membaca. Itu petanda yang kuat untuk kita berdua.'],
  [
    'Dua belas laluan, enam jadual, lima belas peraturan pengesahan — ',
    to('di pelayan', '/work/singink-support'),
    ', tempat ia benar-benar bermakna.',
  ],
  ['Laman ini menempah ', to('mesyuarat sebenar dalam kalendar sebenar', '/book'), '. Cubalah.'],
  [to('Kereta di laman ini', '/drive'), ' ada suspensi yang berfungsi. Saya tidak dapat menahan diri.'],
  ['Saya ', to('menulis tentang kesilapan saya', '/blog'), '. Senarainya pendek. Kononnya.'],
  ['Saya lebih rela melancarkan satu ciri yang jujur daripada lima yang perlu dijelaskan.'],
  ['Ambil saya bekerja dan saya akan memberitahu anda apabila idea anda salah. Dengan sopan.'],
  ['Pelatih yang bertanya “mengapa” lebih murah daripada jurutera yang membaikinya kemudian.'],

  // ── 33–40 · infomercial ──────────────────────────────────────────────────
  ['KINI DI PASARAN. SINGAPURA. LATIHAN INDUSTRI 2027. CAKAP SAHAJA.'],
  [
    'TERBUKTI ',
    to('MENANG HACKATHON', '/work/smartrecap'),
    '. TERBUKTI ',
    to('MENJALANKAN KAJIAN', '/work/certain'),
    '. TERBUKTI MELANCARKAN PROJEK.',
  ],
  ['BERTINDAK SEGERA DAN DAPATKAN SEORANG PEMBANGUN YANG MENULIS MESEJ COMMIT SENDIRI.'],
  ['YA, ANDA TIDAK SALAH BACA. AYAT LENGKAP. DALAM KALA LAMPAU. MENERANGKAN SEBABNYA.'],
  ['CALON LAIN AKAN MENGHANTAR PDF. SAYA PULA MENGHANTAR KEPADA ANDA ', to('SEBUAH LAMAN WEB LENGKAP', '/'), '.'],
  ['LENGKAP DENGAN ', to('SISTEM TEMPAHAN', '/book'), '. DAN ', to('ENJIN FIZIK', '/drive'), '. DAN ', to('BLOG', '/blog'), '.'],
  ['PASUKAN SEBELAH SUDAH PUN MEMBACA HALAMAN INI. AGAKNYA.'],
  ['MAMPUKAH ANDA MENGAMBIL RISIKO ITU? MAMPUKAH?'],

  // ── 41–46 · unhinged ─────────────────────────────────────────────────────
  ['TEMPAH MESYUARAT. KALENDARNYA ADA DI SITU. PERCUMA.'],
  ['SAYA SUDAH KOSONGKAN JADUAL SAYA. SEJUJURNYA, MEMANG SUDAH KOSONG PUN.'],
  ['TEMPAT PERTAMA. NYP × AWS 2026. SAYA AKAN TERUS MENYEBUTNYA.'],
  ['TUJUH PULUH EMPAT PERPULUHAN DUA. ITU SKOR SUS SEBENAR. SEMAKLAH SENDIRI.'],
  ['DUA PULUH LIMA KOMPONEN. SATU MALAM. ENAM BELAS JAM SETENGAH.'],
  ['SAYA TIDAK TIDUR DAN KAMI MENANG DAN SAYA SANGGUP BUAT LAGI.'],

  // ── 47–50 · total collapse ───────────────────────────────────────────────
  ['HANTAR E-MEL KEPADA SAYA. TEMPAH MASA SAYA. BUTANGNYA SUDAH SEBESAR GERGASI. SAYA YANG MEMBESARKANNYA.'],
  ['PROJEK-PROJEK ITU SEDANG BERTERBANGAN. SEMUANYA HASIL KERJA SEBENAR. LIHATLAH.'],
  ['AMBIL RICHIE BEKERJA. AMBIL RICHIE BEKERJA. AMBIL RICHIE BEKERJA. AMBIL RICHIE BEKERJA.'],
  ['AMBIL RICHIE KOH BEKERJA'],
];

/** The marquee. Same facts as the English strip, in the same order. */
export const shoutingPoints: readonly string[] = [
  'TEMPAT PERTAMA · NYP × AWS HACKATHON 2026',
  'PURATA SUS 74.2',
  '25 KOMPONEN HALAMAN DALAM 16.5 JAM',
  'SEDIA UNTUK LATIHAN INDUSTRI PADA 2027',
  '6 PROJEK DILANCARKAN',
  'FULL-STACK & UX',
  'SINGAPURA',
];

/** The reels that fly past, with the table tennis club under its Malay name. */
export const flyingWork: readonly { title: string; src: string; href: string }[] = [
  { title: 'SmartRecap', src: '/video/work/smartrecap.mp4', href: '/work/smartrecap' },
  { title: 'Singink', src: '/video/work/singink-support.mp4', href: '/work/singink-support' },
  {
    title: 'CCA Tenis Meja',
    src: '/video/work/table-tennis-cca-website.mp4',
    href: '/work/table-tennis-cca-website',
  },
];
