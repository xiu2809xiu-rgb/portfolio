import { projects as en } from '../projects';
import type { Project } from '../types';

/**
 * The case studies, in Malay: standard Malay as Singapore writes it (Dewan
 * Bahasa dan Pustaka spelling, the plain register of Berita Harian). The reader
 * is "anda" and Richie is "saya"; the teams he built with are "kami", never
 * "kita", because the reader was not on them.
 *
 * Only what a reader sees is restated. Slugs, images, preview reels, links,
 * metric values and the code samples come from the English entries, so a fact
 * is corrected in one place and the languages cannot disagree on it. The code
 * samples stay exactly as they were shipped, English comments and error strings
 * included.
 *
 * Product names, technologies, people and course codes keep their Latin
 * spelling, and so do the words Malay-speaking developers use as they are:
 * full-stack, front-end, back-end, hackathon, wireframe, viewport, props, cache,
 * and the AWS names (bucket, distribution, Origin Access Control, Block Public
 * Access). So do the two print terms on the CertAIn cards, bleed and outline,
 * which are what a Malay-speaking printer says. Course names are translated; in
 * a sentence they follow the word "modul" in title case, without quotation
 * marks. The table tennis club is CCA Tenis Meja, as the drive map calls it, and
 * its case study spells CCA out once, as kegiatan kokurikulum. Where the Malay
 * term would be new to most readers, the English follows it once in brackets —
 * berfikir secara lantang (think-aloud), konteks tindanan (stacking context),
 * keadaan (state) — and the Malay stands alone after that.
 *
 * A few English words split in two. "Deploy" has no settled Malay computing
 * term, so it is rendered by what it means: dihoskan di (put on a host),
 * dijalankan dengan (run by a server), dilancarkan or pelancaran (going live).
 * Validation is pengesahan (input); authentication is pengesahan identiti. What
 * SmartRecap produces is a rumusan; a generic summary is a ringkasan. A metric
 * label that gives an earlier figure says "asalnya", because "daripada 46" would
 * read as "out of 46".
 */

/*
  `projects`, `getProject` and `featuredProjects` are all redefined below, which
  shadows them here. The star export is for a name added to the English module
  later: it shows up in English on the Malay site until it is translated,
  instead of failing the build.
*/
export * from '../projects';

/**
 * The English case study a Malay one is laid over.
 *
 * A miss throws. Spreading `undefined` is legal, and the result would be a page
 * with Malay prose and no slug, images or metrics.
 */
function original(slug: string): Project {
  const project = en.find((candidate) => candidate.slug === slug);
  if (!project) throw new Error(`ms/projects: no English case study with the slug “${slug}”`);
  return project;
}

/**
 * Malay text laid over an English list, item by item.
 *
 * Paired by position, because these lists have no key of their own and their
 * order is content: a walkthrough beat names its screenshot by index. Each
 * English item is spread underneath, so what the languages share — an image
 * path, a metric's value, which screenshot a beat shows — is written once. A
 * list that has gained or lost an entry on one side throws, rather than putting
 * a caption under the wrong image or a label beside the wrong number.
 */
function overlay<T extends object>(
  english: readonly T[] | undefined,
  malay: readonly Partial<T>[],
): T[] {
  const items = english ?? [];
  if (items.length !== malay.length) {
    throw new Error(`ms/projects: ${malay.length} Malay entries for a list of ${items.length}`);
  }
  return items.map((item, index) => ({ ...item, ...malay[index] }));
}

const smartrecap = original('smartrecap');
const certain = original('certain');
const singink = original('singink-support');
const tableTennis = original('table-tennis-cca-website');
const swaplah = original('swaplah');
const abcRetail = original('abc-retail');

export const projects: readonly Project[] = [
  {
    ...smartrecap,
    titleAccent: 'Rumusan Kelas Berujukan',
    role: 'Ketua front-end — membina keseluruhan bahagian klien',
    module: 'NYP × AWS Hackathon 2026 · Pernyataan Masalah 1',
    term: 'Ogos 2026',
    award: 'Tempat Pertama',
    team: 'Pasukan Stay Grounded — bersama Rihan Iqbal, Hong Yi Tan dan Dillon Poh',
    summary:
      'Mengubah slaid kuliah, PDF dan dokumen Word menjadi rumusan berstruktur dan kuiz ulang kaji, dengan setiap kenyataan merujuk tepat kepada slaid asalnya.',
    features: [
      '📎 Menerima slaid, PDF & DOCX',
      '🔗 Rujukan hingga ke peringkat slaid',
      '🧪 Kuiz ulang kaji yang dijana',
      '🧭 Panduan 3D saluran pemprosesan',
      '🐍 IDE Python dalam pelayar',
      '⏲️ Tamat masa sesi apabila tiada aktiviti',
      '📄 25 komponen halaman',
      '🚫 Menggugurkan kenyataan yang tidak dapat dijejak',
    ],
    screenshots: overlay(smartrecap.screenshots, [
      { title: 'Halaman utama' },
      { title: 'Pembaca rujukan' },
      { title: 'Ciri ulang kaji' },
      { title: 'Log masuk' },
    ]),
    story: overlay(smartrecap.story, [
      {
        label: 'Masalah',
        heading: 'Ringkasan yang masih perlu anda semak faktanya bukanlah ringkasan',
        body: 'Minta model meringkaskan satu set slaid kuliah, dan anda akan mendapat perenggan yang lancar tanpa sebarang cara untuk mengetahui slaid mana yang menjadi sumber sesuatu ayat — jadi anda tetap membaca semula set slaid itu. Tugasan yang diberikan ialah membina penjana rumusan kelas automatik; kekangan yang menarik ialah menjadikan output cukup boleh dipercayai untuk menggantikan set slaid itu, bukan sekadar berada di sampingnya.',
      },
      {
        label: 'Peraturan',
        heading: 'Setiap kenyataan merujuk slaidnya — jika tidak, ia digugurkan',
        body: 'Setiap baris rumusan dipautkan kembali kepada slaid tepat tempat ia diambil, dan apa-apa yang tidak dapat dijejak oleh model kepada sesuatu sumber digugurkan sebelum sampai kepada anda, bukannya diselitkan secara senyap sebagai fakta. Rumusan yang terhasil menyatakan lebih sedikit daripada alat peringkas biasa — dan tiada satu pun yang dinyatakannya perlu disemak semula dengan slaid. Halaman utamanya menyatakan sasaran itu dengan terus terang: kenyataan tanpa rujukan yang sampai kepada pengguna, sifar.',
      },
      {
        label: 'Pembaca rujukan',
        heading: 'Rujukan yang boleh anda ikuti tanpa kehilangan tempat bacaan',
        body: 'Saya membina pembaca yang menghubungkan setiap baris rumusan dengan slaid sumbernya, jadi menyemak sesuatu kenyataan hanya memerlukan satu klik, bukannya menyelongkar fail asal. Rujukan ialah interaksi utama, bukan nota kaki.',
      },
      {
        label: 'Menjadikannya jelas',
        heading: 'Panduan 3D yang dipacu saluran pemprosesan sebenar',
        body: 'Pemprosesan dokumen perlahan dan tidak kelihatan, sehingga ia nampak seperti rosak. Saya membina panduan WebGL yang setiap peringkatnya disambungkan kepada saluran pemprosesan back-end yang sebenar, jadi apa yang terpapar pada skrin mencerminkan peringkat sebenar pemprosesan itu, bukannya animasi berdasarkan tekaan.',
      },
      {
        label: 'Berlatih',
        heading: 'IDE Python dalam pelayar',
        body: 'Rumusan dan kuiz memberitahu anda apa yang anda terlepas, tetapi kedua-duanya tidak menyediakan tempat untuk anda berlatih. Penyunting Python dibenamkan dalam bahagian klien, supaya soalan ulang kaji boleh dijawab dengan menulis kod, bukan dengan memilih jawapan.',
      },
      {
        label: 'Kekangan',
        heading: 'Satu malam, bukan dua hari',
        body: 'Kami tersalah baca jadual, lalu mendapati kami hanya ada satu sesi, bukan dua hari — dari pukul 2 petang hari Selasa hingga 6.30 pagi hari Rabu. Dua puluh lima komponen halaman, pembaca rujukan, panduan 3D dan pengurusan sesi dibina dalam tempoh itu. Hasilnya: tempat pertama.',
      },
    ]),
    caseStudy: overlay(smartrecap.caseStudy, [
      {
        label: 'Situasi & Tugasan',
        body: 'Pernyataan Masalah 1 dalam NYP × AWS Hackathon 2026 meminta sebuah penjana rumusan kelas automatik. Binaan yang paling jelas — berikan set slaid kepada model, paparkan ringkasannya — menghasilkan sesuatu yang masih perlu disemak oleh pelajar baris demi baris dengan bahan asal, lalu menghilangkan sebahagian besar nilainya. Pasukan kami mentafsir tugasan itu dengan cara yang lebih sukar: output itu mesti boleh dipercayai dengan sendirinya.',
      },
      {
        label: 'Tindakan yang Diambil',
        body: 'Saya bertanggungjawab sepenuhnya atas front-end: 25 komponen halaman, pembaca rujukan yang memautkan setiap baris rumusan kepada slaid sumbernya, panduan 3D WebGL yang dipacu peringkat sebenar saluran pemprosesan back-end (bukan animasi yang ditetapkan lebih awal), IDE latihan Python dalam pelayar dan pengurusan sesi dengan log keluar automatik selepas sejam tanpa aktiviti. Kami hanya ada satu sesi semalam suntuk, bukan dua hari seperti yang kami sangka — dari pukul 2 petang hari Selasa hingga 6.30 pagi hari Rabu.',
      },
      {
        label: 'Hasil yang Dicapai',
        body: 'Tempat pertama. Peraturan berasaskan sumber itu — rujuk slaidnya atau gugurkan kenyataannya — itulah yang membezakan SmartRecap daripada alat peringkas, dan itulah keputusan yang paling saya pertahankan: ia membuatkan alat itu menyatakan lebih sedikit, dan menjadikan setiap perkara yang dinyatakannya boleh disemak dengan satu klik.',
      },
    ]),
    metrics: overlay(smartrecap.metrics, [
      { label: 'Kedudukan, NYP × AWS 2026' },
      { label: 'Komponen halaman' },
      // The one value restated here: its unit is a word, and the word is English.
      { label: 'Tempoh pembinaan', value: '16.5 jam' },
      { label: 'Ahli pasukan' },
    ]),
    learnings: [
      'Mendasarkan output pada rujukan ialah keputusan produk sebelum menjadi keputusan teknikal — keputusan itu mengubah apa yang dibenarkan untuk dikatakan oleh alat tersebut.',
      'Memaparkan peringkat sebenar saluran pemprosesan lebih baik daripada ikon pemuatan yang berpusing: penantian yang jujur terasa lebih singkat daripada penantian yang tidak kelihatan.',
      'Menentukan skop ketika berdepan dengan tarikh akhir yang ketat bermaksud memilih apa yang tidak akan dibina, kemudian membina selebihnya dengan betul.',
      'Apabila bertanggungjawab atas keseluruhan bahagian front-end, anda terpaksa membuat keputusan tentang konsistensi — keputusan yang boleh dielakkan jika kerja itu dibahagikan.',
    ],
    links: overlay(smartrecap.links, [{ label: 'Demo langsung' }, { label: 'Lihat kod sumber' }]),
    demoNote:
      'Persekitaran AWS hackathon itu telah tamat tempoh. Demo langsung berjalan pada pelan percuma Vercel dan Render dengan model yang lebih ringan, dan Render beralih ke mod tidur apabila tiada aktiviti — pemuatan pertama mengambil masa kira-kira seminit.',
  },
  {
    ...certain,
    titleAccent: 'Daftar Masuk Mengutamakan Luar Talian',
    role: 'Pembangun full-stack & penyelidik UX',
    module: 'Pembangunan Aplikasi Full-Stack · klien industri',
    term: 'April – Ogos 2026',
    summary:
      'Sistem daftar masuk acara yang dibina untuk klien industri supaya terus berfungsi apabila rangkaian di tempat acara gagal — daftar masuk melalui NFC, QR dan pengecaman wajah pada peranti, berserta kiraan kehadiran masa nyata dan peta tempat acara.',
    features: [
      '📶 Reka bentuk mengutamakan luar talian',
      '💳 Kad NFC PVC bertimbul',
      '🔳 QR sebagai sandaran',
      '🙂 Daftar masuk melalui pengecaman wajah pada peranti',
      '📊 Kiraan kehadiran masa nyata',
      '🔀 Togol enjin tempatan / awan',
      '🗺️ Peta tempat acara',
      '🎫 Setem acara',
      '🧪 Kajian kebolehgunaan dengan 9 peserta',
    ],
    caseStudy: overlay(certain.caseStudy, [
      {
        label: 'Situasi & Tugasan',
        body: 'CertAIn dibina untuk klien industri melalui modul Pembangunan Aplikasi Full-Stack di NYP, dengan keperluan yang dikumpulkan terus daripada klien, serta semakan interim sepanjang semester. Di tempat acaralah sambungan rangkaian gagal — dewan yang sesak, rangkaian yang dipinjam, tiada jaminan ada isyarat di pintu masuk — dan sistem daftar masuk yang memerlukan awan untuk membenarkan seseorang masuk akan gagal pada saat paling genting. Oleh itu, sistem ini direka bentuk untuk mengutamakan luar talian: kad NFC dan kod QR untuk pengenalpastian, serta pengecaman wajah yang berjalan pada peranti, bukan pada pelayan.',
      },
      {
        label: 'Tindakan yang Diambil',
        body: 'Saya membinanya secara full-stack — Node.js dan Sequelize di belakang klien React, dihoskan di Azure App Service — lalu menghasilkan daftar masuk melalui NFC, QR dan pengecaman wajah pada peranti, kiraan kehadiran masa nyata, serta peta tempat acara. Prototaip hi-fi dibina dahulu dalam Figma, dan saya turut menguruskan bahagian fizikalnya: kad NFC PVC bertimbul yang ditempah khas dengan reka bentuk sedia cetak — bleed, teks yang ditukar kepada outline — melalui pembekal luar negara. Kemudian, dalam modul yang berasingan, saya menilai binaan saya sendiri: sesi berfikir secara lantang (think-aloud) yang saya kendalikan bersama sembilan peserta, berdasarkan persona “pemilik PKS yang teragak-agak dengan teknologi”, merangkumi tiga senario — daftar masuk NFC, peta tempat acara dan setem acara.',
      },
      {
        label: 'Hasil yang Dicapai',
        body: 'Mendapat gred A. Kajian itu menghasilkan purata skor SUS 74.2, tetapi dapatan yang paling penting ialah satu kegagalan: tetingkap timbul peta yang menutupi laluan yang diperlukan pengguna, sehingga lima daripada sembilan peserta tersekat. Tiada seorang pun antara kami menyedarinya semasa membina, kerana kami sudah tahu di mana laluan itu. Empat peserta, tanpa diminta, menamakan “Setem Acara” sebagai ciri kegemaran mereka.',
      },
    ]),
    metrics: overlay(certain.metrics, [
      { label: 'Purata skor SUS' },
      { label: 'Peserta kajian' },
      { label: 'Senario ujian' },
      { label: 'Tersekat oleh satu tetingkap timbul' },
    ]),
    learnings: [
      'Lima daripada sembilan pengguna tersekat oleh tetingkap timbul yang tidak dapat dilihat oleh seorang pun pembinanya — itulah hujah paling jelas yang pernah saya temui untuk menguji dengan orang luar.',
      'Mereka bentuk sistem yang mengutamakan luar talian mengubah seni binanya, bukan sekadar keadaan ralatnya — pengenalpastian mesti berfungsi tanpa apa-apa di belakangnya.',
      'Protokol berfikir secara lantang mendedahkan rasa teragak-agak yang dicatat sebagai kejayaan dalam metrik penyiapan tugasan.',
      'Pengeluaran bahan cetak ada kekangannya sendiri — bleed, teks yang ditukar kepada outline, tempoh penghantaran pembekal — yang tidak akan anda pelajari daripada prototaip skrin.',
    ],
  },
  {
    ...singink,
    titleAccent: 'Sokongan & Tiket',
    role: 'Bertanggungjawab sepenuhnya atas sistem sokongan pelanggan',
    module: 'IT1x25 Projek Pembangunan Web',
    term: 'Semester 2, Tahun Akademik 2025/26',
    summary:
      'Bahagian sokongan pelanggan platform e-dagang Singink — penyerahan tiket dengan pengesahan input, balasan dalam rangkaian perbualan, lampiran fail dan papan pemuka pentadbir dengan analitik langsung.',
    features: [
      '🎫 CRUD tiket',
      '📊 Papan pemuka pentadbir',
      '🔍 Penapisan mengikut status',
      '💬 Sistem balasan',
      '📎 Lampiran fail',
      '🔒 Pengesahan identiti sesi',
      '📈 Carta analitik',
      '❓ Carian Soalan Lazim',
    ],
    screenshots: overlay(singink.screenshots, [
      { title: 'Pusat Sokongan' },
      { title: 'Cipta Tiket' },
      { title: 'Tiket Saya' },
      { title: 'Butiran Tiket' },
      { title: 'Papan Pemuka Pentadbir' },
      { title: 'Tiket Pentadbir' },
    ]),
    story: overlay(singink.story, [
      {
        label: 'Masalah',
        heading: 'Sokongan terkubur dalam borang pertanyaan',
        body: 'Setiap soalan tiba sebagai e-mel yang tidak berstruktur — tiada kategori, tiada keutamaan, tiada sejarah. Kakitangan bertanya semula soalan penjelasan yang sama, dan pengguna tidak dapat menyemak sama ada sesiapa sudah mula menguruskan isu mereka. Langkah pertama ialah memberi kedua-dua pihak satu rekod bersama.',
      },
      {
        label: 'Penyerahan',
        heading: 'Sahkan di sempadan, bukan selepas itu',
        body: 'Borang penyerahan mewajibkan baris subjek yang sewajarnya, kategori dan keutamaan sebelum apa-apa sampai ke pangkalan data. Peraturan yang sama juga ada di sebelah pelayan, kerana atribut HTML hanyalah satu kemudahan — sesiapa pun boleh menghantar permintaan POST terus ke titik akhir. Jika ditolak, borang itu dipaparkan semula dengan input yang kekal utuh.',
      },
      {
        label: 'Penjejakan',
        heading: 'Tiket yang benar-benar dapat diikuti pengguna',
        body: 'Sebaik sahaja dihantar, tiket itu ada status, dan pengguna dapat melihatnya berubah. Ciri yang satu itu sahaja menghapuskan kebanyakan soalan susulan “ada kemas kini?”, kerana jawapannya sudah terpapar pada skrin.',
      },
      {
        label: 'Rangkaian perbualan',
        heading: 'Balasan, lampiran dan jejak audit',
        body: 'Setiap tiket mengandungi rangkaian perbualan berserta lampiran fail, dan nota dalaman yang boleh ditambah kakitangan tanpa dilihat pengguna. Garis masa itulah jejak audit — siapa mengubah apa, dan bila.',
      },
      {
        label: 'Untuk kakitangan',
        heading: 'Papan pemuka yang menjawab soalan dengan sekali pandang',
        body: 'Bilangan tiket terbuka mengikut status dan keutamaan, masa penyelesaian, serta baris gilir itu sendiri dalam satu skrin. Dibina supaya perkara pertama yang dilihat kakitangan ialah apa yang memerlukan perhatian, bukan borang penapis yang kosong.',
      },
      {
        label: 'Hasil',
        heading: 'Borang penyerahanlah yang memikul beban terberat',
        body: 'Hampir tiada manfaat yang datang daripada papan pemuka yang paling saya nantikan. Manfaatnya datang daripada borang penyerahan yang mengumpulkan maklumat yang betul pada kali pertama, jadi tiket tiba dalam keadaan boleh terus diambil tindakan, tanpa perlu berulang-alik.',
      },
    ]),
    caseStudy: overlay(singink.caseStudy, [
      {
        label: 'Situasi & Tugasan',
        body: 'Singink mengalami kadar lantunan yang tinggi, dan beban kerja sokongannya dikendalikan sepenuhnya secara manual. Pengguna tidak dapat mencari bantuan dengan cekap, lalu timbul pertanyaan berulang dan masa penyelesaian yang panjang. Saya ditugaskan untuk mereka bentuk dan membina bahagian sistem tiket platform itu bagi memberikan struktur kepada pelaporan isu dan pengendalian respons.',
      },
      {
        label: 'Tindakan yang Diambil',
        body: 'Saya mereka bentuk dan membina modul tiket berasaskan OOP, dengan pengkapsulan untuk pengendalian data yang selamat dan pewarisan untuk komponen yang boleh diguna semula. Modul itu merangkumi borang penyerahan tiket dengan pengesahan medan dan pengendalian ralat, pemilihan kategori dan keutamaan, sokongan muat naik fail, penjejakan status masa nyata, serta bahagian Soalan Lazim dengan fungsi carian. Turut dibina ialah papan pemuka pentadbir yang lengkap dengan carta analitik, penapisan mengikut status dan keutamaan, nota dalaman, serta fungsi balasan. Saya juga melaksanakan pengesahan identiti berasaskan sesi dan kawalan akses berasaskan peranan.',
      },
      {
        label: 'Hasil yang Dicapai',
        body: 'Penyerahan berstruktur menggantikan e-mel teks bebas, jadi tiket tiba dengan kategori, keutamaan dan butiran yang diperlukan untuk diambil tindakan tanpa soalan susulan. Penjejakan status memberi pengguna cara untuk menyemak kemajuan sendiri, dan papan pemuka pentadbir memaparkan keadaan baris gilir serta masa penyelesaian dalam satu skrin. Projek akhir berpasukan ini mendapat gred A; kawalan versinya menggunakan GitLab, dan ia dijalankan dengan Gunicorn.',
      },
    ]),
    metrics: overlay(singink.metrics, [
      { label: 'Operasi CRUD' },
      { label: 'Laluan Flask' },
      { label: 'Jadual pangkalan data' },
      { label: 'Peraturan pengesahan' },
    ]),
    architecture: {
      flow: [
        '🌐 Pelayar (HTML/CSS/JS)',
        '⚙️ Flask + Jinja2',
        '🛠️ SQLAlchemy ORM',
        '🗄️ Pangkalan data SQLite',
      ],
      description:
        'Seni bina MVC dengan Blueprint Flask untuk penghalaan bermodul, templat Jinja2 untuk pemaparan di sebelah pelayan dan SQLAlchemy untuk abstraksi pangkalan data. Bootstrap 5 digunakan untuk komponen UI yang responsif.',
    },
    learnings: [
      'Melaksanakan operasi CRUD dengan pengesahan input yang betul dan mesej ralat yang membimbing pengguna.',
      'Membina kawalan akses berasaskan peranan untuk memisahkan fungsi pentadbir dan pengguna.',
      'Mereka bentuk skema pangkalan data hubungan dengan kunci asing demi integriti data.',
      'Membuat papan pemuka responsif dengan penapisan dan analitik masa nyata.',
      'Mengendalikan muat naik fail dengan selamat menggunakan Flask dan pengesahan di sebelah pelayan.',
    ],
  },
  {
    ...tableTennis,
    title: 'CCA Tenis Meja',
    titleAccent: 'Laman Web',
    role: 'Pembangun Front-End',
    module: 'IT1x15 Reka Bentuk UX dalam Pembangunan Web',
    term: 'Semester 1, Tahun Akademik 2025/26',
    summary:
      'Kelab itu tidak mempunyai laman sendiri di web — jadual dan keputusan pertandingan berada dalam sembang kumpulan. Saya mereka bentuk dan membina laman itu, dari wireframe hingga dilancarkan.',
    features: [
      '🏠 Bahagian hero & halaman utama',
      '🏆 Jadual pencapaian',
      '📅 Kalendar acara',
      '📷 Suapan Instagram',
      '👥 Sorotan ahli',
      '📱 Reka bentuk responsif',
      '🎨 UI akordion',
      '🔗 Pautan media sosial',
    ],
    screenshots: overlay(tableTennis.screenshots, [
      { title: 'Bahagian Hero Laman Utama' },
      { title: 'Mengapa Sertai Kami' },
      { title: 'Pencapaian & Acara' },
      { title: 'Media Sosial & Suapan Kelab' },
      { title: 'Sorotan Ahli' },
    ]),
    story: overlay(tableTennis.story, [
      {
        label: 'Masalah',
        heading: 'Kelab itu bertapak dalam sembang kumpulan',
        body: 'Waktu latihan, keputusan pertandingan dan notis pengambilan ahli bertaburan dalam sejarah sembang, dan pelajar baharu tiada tempat untuk mencarinya. Laman web itu perlu menjadi satu-satunya tempat yang menjawab soalan-soalan itu.',
      },
      {
        label: 'Pengambilan ahli',
        heading: 'Jawab “mengapa saya patut menyertainya?” dahulu',
        body: 'Bahagian yang mula-mula ditemui bakal ahli ialah bahagian yang perlu meraih perhatian mereka. Manfaat, komitmen latihan dan tahap kemahiran dinyatakan dengan jelas, bukannya terkubur di bawah sejarah kelab.',
      },
      {
        label: 'Kredibiliti',
        heading: 'Keputusan pertandingan, boleh diisih dan terkini',
        body: 'Jadual pencapaian yang boleh diisih, di samping kalendar acara. Keputusan pertandingan ialah hujah terkuat kelab untuk menarik ahli baharu, jadi ia mendapat bahagiannya sendiri, bukan sekadar nota kaki.',
      },
      {
        label: 'Sentiasa terkini',
        heading: 'Biar suapan yang melakukan kemas kini',
        body: 'Laman web itu membenamkan suapan Instagram kelab, bukannya menyelenggara bahagian beritanya sendiri, jadi halamannya sentiasa terkini tanpa sesiapa perlu ingat untuk mengemas kininya.',
      },
      {
        label: 'Warga kelab',
        heading: 'Orang-orang dalam kelab itu',
        body: 'Sorotan ahli berserta testimoni — bahagian yang menjadikan laman web itu terasa seperti sebuah kelab, bukannya risalah.',
      },
    ]),
    caseStudy: overlay(tableTennis.caseStudy, [
      {
        label: 'Situasi & Tugasan',
        body: 'Kegiatan kokurikulum (CCA) Tenis Meja tidak mempunyai kehadiran rasmi dalam talian, sekali gus mengehadkan jangkauan dan penglibatannya dengan pelajar. Tanpa platform berpusat untuk jadual acara, pencapaian atau pengambilan ahli, maklumat bertaburan dalam pelbagai sembang kumpulan. Saya ditugaskan untuk membina laman web responsif dari awal bagi mewujudkan platform digital mereka.',
      },
      {
        label: 'Tindakan yang Diambil',
        body: 'Saya mereka bentuk dan membina keseluruhan laman web CCA itu dari awal — bahagian hero dengan karusel imej, jadual pencapaian yang boleh diisih, kalendar acara, integrasi suapan Instagram melalui benaman, sorotan ahli berserta testimoni, maklumat hubungan dalam UI akordion, serta pautan media sosial. Prinsip reka bentuk responsif digunakan di seluruh laman demi keserasian dengan peranti mudah alih.',
      },
      {
        label: 'Hasil yang Dicapai',
        body: 'Projek ini memberikan CCA itu platform digital berpusat yang menghimpunkan semua maklumat kelab di satu tempat. Ia turut memperbaik keterlihatan aktiviti dan pencapaian, meningkatkan penglibatan pelajar melalui reka bentuk moden yang mesra pengguna, serta mewujudkan templat yang boleh diperluas dan diguna pakai oleh CCA lain.',
      },
    ]),
    metrics: overlay(tableTennis.metrics, [
      { label: 'Bahagian halaman' },
      { label: 'Komponen UI' },
      { label: 'Responsif sepenuhnya' },
      { label: 'Integrasi API' },
    ]),
    architecture: {
      flow: ['🎨 Wireframe Figma', '🌐 HTML5 / CSS3 / JS', '📐 Grid Bootstrap 5', '📱 Pelancaran responsif'],
      description:
        'Front-end statik yang dibina dengan HTML5 semantik, animasi CSS3 dan grid Bootstrap 5. Benaman pihak ketiga mengendalikan suapan Instagram dan Google Calendar.',
    },
    learnings: [
      'Membina laman web yang lengkap dari wireframe hingga pelancaran dengan HTML5, CSS3 dan JavaScript.',
      'Melaksanakan reka bentuk responsif dengan grid Bootstrap untuk pendekatan yang mengutamakan mudah alih.',
      'Mengintegrasikan API dan benaman pihak ketiga (Instagram, Google Calendar).',
      'Mengaplikasikan prinsip UX — hierarki visual, ruang kosong dan pengoptimuman aliran pengguna.',
      'Membuat komponen UI yang boleh diguna semula seperti karusel, akordion dan navigasi bertab.',
      'Mengumpulkan keperluan pihak berkepentingan dan membuat lelaran berdasarkan maklum balas ahli CCA.',
    ],
  },
  {
    ...swaplah,
    titleAccent: 'Pasaran Koperasi Pelajar',
    role: 'Peneraju pengurusan pengguna',
    module: 'Proses Pembangunan Agile dengan DevOps',
    term: 'April – Ogos 2026',
    summary:
      'Pasaran koperasi pelajar yang dibina dalam modul Agile dan DevOps, serta diuruskan melalui GitLab. Saya bertanggungjawab sepenuhnya atas pengurusan pengguna, dari awal hingga akhir.',
    features: [
      '🔐 Pendaftaran & log masuk',
      '👤 Pengurusan profil',
      '⏲️ Tamat masa sesi',
      '🚧 Sekatan akses',
      '🔑 Pencincangan kata laluan dengan Werkzeug',
      '📋 GitLab Epic & cerita pengguna',
      '🔁 Dokumentasi CI/CD',
      '🧾 Pelan ujian & definisi selesai',
    ],
    caseStudy: overlay(swaplah.caseStudy, [
      {
        label: 'Situasi & Tugasan',
        body: 'Sebuah pasaran koperasi pelajar, dibina oleh satu pasukan melalui GitLab dalam modul Proses Pembangunan Agile dengan DevOps. Bahagian saya ialah pengurusan pengguna: segala-galanya dari saat orang luar tiba hingga dia menjadi ahli yang telah disahkan identitinya, lengkap dengan profil dan sesi yang akan tamat tempoh.',
      },
      {
        label: 'Tindakan yang Diambil',
        body: 'Saya membina pendaftaran, log masuk dan log keluar, pengurusan profil, tamat masa sesi, serta sekatan akses sebagai satu Blueprint Flask, menggunakan sqlite3 mentah, bukannya ORM, dan werkzeug untuk pencincangan kata laluan. Kerja ini diperincikan lebih awal sebagai satu GitLab Epic yang dipecahkan kepada lima cerita pengguna dengan kriteria penerimaan Given-When-Then, jadi maksud “selesai” sudah ditetapkan sebelum sebaris kod pun ditulis. Untuk pasukan, saya juga menulis dokumentasi saluran CI/CD, pelan ujian, definisi selesai dan dokumentasi keselamatan.',
      },
      {
        label: 'Hasil yang Dicapai',
        body: 'Ternyata kriteria Given-When-Then itulah bahagian yang berguna: menulis syarat penerimaan sebelum kod bermaksud kes tamat masa sesi dan sekatan akses sudah ditetapkan, bukannya ditemui kemudian, dan pelan ujian terhasil dengan sendirinya daripada cerita pengguna. Modul ini mendapat gred A.',
      },
    ]),
    metrics: overlay(swaplah.metrics, [
      { label: 'Cerita pengguna' },
      { label: 'GitLab Epic' },
      { label: 'Dokumen ditulis' },
      { label: 'Kriteria penerimaan GWT' },
    ]),
    learnings: [
      'Kriteria penerimaan Given-When-Then yang ditulis sebelum kod mengubah “selesai” daripada satu pendapat kepada satu senarai semak.',
      'Pencincangan kata laluan dan tamat tempoh sesi ialah bahagian pengesahan identiti yang mudah dilangkau tetapi mahal untuk ditambah kemudian.',
      'Menggunakan sqlite3 mentah, bukannya ORM, menjadikan SQL itu kelihatan — satu kompromi yang wajar untuk skema yang kecil.',
      'Menulis dokumentasi CI/CD dan keselamatan memaksa saya memahami saluran itu, bukan sekadar menggunakannya.',
    ],
  },
  {
    ...abcRetail,
    titleAccent: 'Disemak & Dibina Semula',
    role: 'Tugasan individu',
    module: 'IT2113 Pengkomputeran Awan',
    term: 'Ogos 2026',
    summary:
      'Prototaip kedai dalam talian yang dijana dengan Kiro, persekitaran pembangunan agentik AWS — kemudian disemak secara manual seperti mana-mana draf pertama. Semakan manual menemui tujuh kecacatan yang tidak dikesan oleh ujian yang dijana. Logik yang terbukti betul dikekalkan; setiap komponen dibina semula.',
    features: [
      '📝 Penjanaan dipacu spesifikasi dalam Kiro',
      '🔍 Tujuh kecacatan ditemui secara manual',
      '♻️ Lapisan logik tulen dikekalkan seperti yang dijana',
      '🧱 Kesemua sepuluh komponen dibina semula',
      '🛒 Penapis kategori & harga',
      '💱 Togol mata wang SGD / MYR',
      '🧊 Pentas produk 3D pada desktop',
      '🔒 S3 peribadi di belakang CloudFront',
    ],
    caseStudy: overlay(abcRetail.caseStudy, [
      {
        label: 'Situasi & Tugasan',
        body: 'Tugasan modul Pengkomputeran Awan ialah cadangan migrasi untuk ABC Retail, syarikat yang menjadi kajian kes dalam taklimatnya: sebuah peruncit elektronik di Singapura yang menjalankan laman web, pangkalan data dan storan failnya pada satu pelayan yang semakin usang. Sebahagian daripadanya ialah prototaip front-end bagi kedai dalam talian itu, yang dijana dengan Kiro dan dihoskan di AWS. Menjana laman itu ialah separuh yang mudah. Menyemaknya pula ialah separuh yang berbaloi dilakukan dengan baik.',
      },
      {
        label: 'Tindakan yang Diambil',
        body: 'Saya menggunakan aliran kerja Kiro yang dipacu spesifikasi, bukannya menulis gesaan secara ad hoc, jadi keperluan, reka bentuk dan senarai tugasan disemak sebelum sebarang kod wujud. Versi asasnya — 46 fail sumber, sepuluh komponen, 21 fail ujian — kemudian melalui semakan manual: ujian klik, navigasi papan kekunci, pemprofilan dan pengukuran pada viewport kecil. Lapisan logik tulen itu betul dan diliputi ujian berasaskan sifat, jadi ia dikekalkan tepat seperti yang ditulis oleh Kiro. Setiap komponen dibina semula di atas struktur dan props asalnya.',
      },
      {
        label: 'Hasil yang Dicapai',
        body: 'Tujuh kecacatan yang tidak dikesan oleh sebarang semakan automatik, dan setiap satunya dibaiki — antaranya butang “Tambah ke Troli” yang tidak dapat diklik akibat satu konteks tindanan (stacking context) yang tersasar, slaid karusel yang disembunyikan daripada pembaca skrin tetapi masih boleh dicapai dengan kekunci Tab (gagal memenuhi WCAG 4.1.2), togol mata wang yang mengemas kini keadaan (state) tetapi tidak pernah dipaparkan semula, serta menu WebGL yang terus membuat pemaparan walaupun telah dialih keluar. Projek ini berkembang kepada 191 fail sumber dan 44 fail ujian, dan dihoskan dalam bucket S3 peribadi di belakang CloudFront. Mendapat gred A.',
      },
    ]),
    metrics: overlay(abcRetail.metrics, [
      { label: 'Kecacatan ditemui secara manual' },
      { label: 'Komponen dibina semula' },
      { label: 'Fail sumber (asalnya 46)' },
      { label: 'Fail ujian (asalnya 21)' },
    ]),
    architecture: {
      flow: ['Spesifikasi Kiro', 'Binaan Vite', 'Bucket S3 peribadi', 'CloudFront', 'Pengunjung'],
      description:
        'Bucket itu tidak pernah dibuka kepada umum. Origin Access Control hanya membenarkan distribution CloudFront ini membacanya, jadi pengunjung mendapat HTTPS dan cache di tepi rangkaian sementara Block Public Access kekal aktif. Pelancaran hanya tiga langkah: bina, segerakkan dist/ ke bucket, batalkan kesahan cache.',
    },
    learnings: [
      'Set ujian yang dijana menyemak apa yang terfikir oleh penjananya untuk disemak. Butang “Tambah ke Troli” yang tidak dapat diklik oleh sesiapa pun lulus kesemua ujian itu.',
      'Setiap kecacatan yang penting muncul apabila diuji dengan tetikus, papan kekunci, pemprofil atau viewport yang sempit — tiada satu pun ketika menggunakan pelaksana ujian.',
      'Menyemak dengan baik termasuklah memutuskan apa yang perlu dibiarkan: penapisan dan pemformatan harga yang digunakan pengunjung hari ini masih kod Kiro, kerana kod itu memang betul.',
    ],
  },
];

export const getProject = (slug: string): Project | undefined =>
  projects.find((project) => project.slug === slug);

/** Redefined rather than re-exported: the English one filters the English list. */
export const featuredProjects = projects.filter((project) => project.featured);
