import * as en from '../resume';
import type { Achievement, ExperienceEntry, ProcessStep, SkillGroup, Testimonial } from '../types';

/**
 * The résumé, in Malay: standard Malay as Singapore writes it (Dewan Bahasa dan
 * Pustaka spelling, the plain register of Berita Harian). Richie is "saya", and
 * the reader, addressed once in the testing step, is "anda".
 *
 * Only what a person reads is restated. Periods, years, icons, the avatar path
 * and the `featured` / `minor` flags are spread in from the English entries, so
 * a fact is corrected in one place and the languages cannot disagree on it.
 *
 * Kept in Latin script on purpose:
 *
 *   · technologies, which are searched for and recognised in that spelling;
 *   · a certificate issued by a company — its title is what is printed on the
 *     certificate and what anyone checking it would look up, so only the
 *     description beside it is translated;
 *   · people, companies (SenseTime under its own name), the hackathon team and
 *     the hackathon's own name;
 *   · front-end, back-end, full-stack, wireframe, hackathon and breadboard,
 *     which Malay-speaking developers use as they are.
 *
 * Course names are the opposite case. They describe a subject rather than
 * identify a document, so they are translated, in title case after "modul"
 * when a sentence names them. NYP has no Malay name for the Director’s List:
 * it is "Senarai Pengarah", with the English in brackets at its first mention
 * in prose. A distinction is "gred cemerlang (Distinction)", not "kepujian",
 * which reads as a credit or an honours degree. "10+" and "30+" are "lebih
 * daripada 10" and "lebih daripada 30", and a number the English spells out
 * is spelled out here too.
 */

/*
  Every name the English module exports is redefined below, so today this line
  forwards nothing. It is there for a name added to the English file later,
  which then renders in English here until its translation is written, instead
  of breaking the build.
*/
export * from '../resume';

/**
 * The English entry that a Malay one is laid over.
 *
 * Found by the value of a field rather than by position, so an entry added to
 * or moved within the English list cannot leave a translation sitting under
 * someone else's dates. A miss throws: spreading `undefined` is legal, and the
 * result would be a card with its Malay text and no icon or period, which is
 * far easier to publish by accident than a build that fails.
 */
function englishEntry<T, K extends keyof T>(entries: readonly T[], key: K, value: T[K]): T {
  const entry = entries.find((candidate) => candidate[key] === value);
  if (!entry) {
    throw new Error(`ms/resume: no English entry whose ${String(key)} is “${String(value)}”`);
  }
  return entry;
}

/**
 * The skills that are ordinary words rather than product names.
 *
 * Every group's list goes through this, so a technology added to the English
 * file shows up here as it is, without this file being touched. Only a new
 * plain-language skill needs a line. Agile and Scrum are names of methods, and
 * Malay keeps them as they are.
 */
const plainSkills: ReadonlyMap<string, string> = new Map([
  ['Schema design', 'Reka bentuk skema'],
  ['Normalisation', 'Penormalan'],
  ['REST APIs', 'API REST'],
  ['Session & token auth', 'Pengesahan identiti sesi & token'],
  ['User stories', 'Cerita pengguna'],
  ['Test planning', 'Perancangan ujian'],
  ['Usability testing', 'Ujian kebolehgunaan'],
  ['Journey mapping', 'Pemetaan perjalanan pengguna'],
  ['Personas', 'Persona'],
  ['Hypothesis testing', 'Ujian hipotesis'],
]);

const group = (name: string): SkillGroup => {
  const base = englishEntry(en.skillGroups, 'name', name);
  return { ...base, items: base.items.map((item) => plainSkills.get(item) ?? item) };
};

export const skillGroups: readonly SkillGroup[] = [
  /* The programming sense: "Bahasa" alone would read as spoken languages. */
  { ...group('Languages'), name: 'Bahasa pengaturcaraan', blurb: 'Pilihan pertama saya.' },
  {
    ...group('Frontend'),
    name: 'Front-end',
    blurb: 'Bahagian yang benar-benar disentuh oleh pengguna.',
  },
  {
    ...group('Backend'),
    name: 'Back-end',
    blurb: 'Penghalaan, pengesahan identiti dan data di sebaliknya.',
  },
  /* "Data" is a Malay word as well. */
  { ...group('Data'), name: 'Data', blurb: 'Skema, kueri dan storan.' },
  { ...group('Cloud & DevOps'), name: 'Awan & DevOps', blurb: 'Cara hasil kerja dilancarkan.' },
  {
    ...group('Testing & research'),
    name: 'Pengujian & kajian',
    blurb: 'Menyemak hasil kerja — dengan alat, juga dengan manusia.',
  },
];

/** NYP module names, in the order the English file lists them. */
const courseNames: ReadonlyMap<string, string> = new Map([
  ['Full Stack Application Development', 'Pembangunan Aplikasi Full-Stack'],
  ['Digital User Experience Design', 'Reka Bentuk Pengalaman Pengguna Digital'],
  ['Agile Development Process with DevOps', 'Proses Pembangunan Agile dengan DevOps'],
  ['Data Structures & Algorithms', 'Struktur Data & Algoritma'],
  ['Cloud Computing', 'Pengkomputeran Awan'],
  ['Database Design & Administration', 'Reka Bentuk & Pentadbiran Pangkalan Data'],
  ['Statistical Research Methods', 'Kaedah Penyelidikan Statistik'],
  ['Cybersecurity Technologies & Ethics', 'Teknologi & Etika Keselamatan Siber'],
]);

/*
  Two parts of an entry are not prose, and are put into Malay here for every
  entry rather than in each one: a role that is still running has a word in its
  period ("Kini"), and course names go through the table above. An entry added
  later gets both without anyone having to remember.
*/
const role = (title: string): ExperienceEntry => {
  const base = englishEntry(en.experience, 'title', title);
  return {
    ...base,
    period: base.period.replace('Present', 'Kini'),
    ...(base.coursework && {
      coursework: base.coursework.map((course) => courseNames.get(course) ?? course),
    }),
  };
};

export const experience: readonly ExperienceEntry[] = [
  {
    ...role('Diploma in Information Technology'),
    title: 'Diploma Teknologi Maklumat',
    organisation: 'Politeknik Nanyang',
    description:
      'Mengkhusus dalam Pembangunan Full-Stack dan Reka Bentuk UX Digital. Tersenarai dalam Senarai Pengarah (Director’s List) bagi Semester 1, Tahun Akademik 2026/27, dengan GPA semester 4.0 serta gred cemerlang (Distinction) dalam modul Struktur Data & Algoritma dan Inovasi Perniagaan & Keusahawanan.',
  },
  {
    ...role('Private Tutor — Mathematics & Chinese'),
    /* Bahasa Cina is the school subject; the spoken language is Bahasa Mandarin. */
    title: 'Tutor Persendirian — Matematik & Bahasa Cina',
    organisation: 'Tugasan yang diperoleh sendiri, Singapura',
    description:
      'Mengajar lebih daripada 10 pelajar yang berbeza-beza tahap kebolehannya, dengan merancang pengajaran mengikut topik yang paling lemah bagi setiap pelajar, bukan berpandukan sukatan pelajaran yang tetap. Tabiat menyemak sama ada sesuatu penerangan benar-benar difahami — bukan sekadar menganggapnya begitu — ialah tabiat yang turut menjadikan ujian kebolehgunaan berkesan.',
  },
  {
    ...role('Assistant Class Representative'),
    title: 'Penolong Wakil Kelas',
    organisation: 'Politeknik Nanyang, Sekolah Teknologi Maklumat',
    description:
      'Dipilih oleh rakan sebaya. Menyelaraskan komunikasi dan menyelesaikan masalah antara lebih daripada 30 rakan sekelas dengan pensyarah.',
  },
  {
    ...role('Overseas Education & Learning Programme (OELP-ACI)'),
    title: 'Program Pendidikan & Pembelajaran Luar Negara (OELP-ACI)',
    organisation: 'Politeknik Nanyang',
    description:
      'Menamatkan program pendidikan dan pembelajaran luar negara NYP ke ASEAN, China dan India.',
  },
];

/** The school keeps its own name after "Sekolah Menengah", as the Singapore Malay press writes it. */
export const earlierExperience =
  'Sebelum itu: ahli jawatankuasa eksekutif Kelab Robotik di Sekolah Menengah Riverside — Scratch, breadboard dan LEGO Mindstorms, termasuk anugerah penyertaan First LEGO League.';

const step = (index: string) => englishEntry(en.processSteps, 'index', index);

/**
 * Each step keeps the two halves the English has: the principle in `body`, and
 * in `evidence` the instance that shows the principle was actually followed.
 * The titles are all nouns, so the five read as one set.
 */
export const processSteps: readonly ProcessStep[] = [
  {
    ...step('01'),
    title: 'Kajian',
    body: 'Ketahui apa yang benar-benar dilakukan oleh penggunanya dan apakah kekangan yang sebenar — sebelum apa-apa pun direka bentuk berdasarkan tekaan.',
    evidence:
      'CertAIn dibina dengan pendekatan mengutamakan luar talian kerana di tempat acaralah sambungan rangkaian sering terputus. Itu kekangan yang ditemui sejak awal, bukan ciri yang ditambah kemudian.',
  },
  {
    ...step('02'),
    title: 'Reka bentuk',
    body: 'Wireframe dan prototaip hi-fi dahulu. Mengalihkan butang dalam Figma jauh lebih murah daripada mengalihkannya selepas tiga skrin bergantung pada kedudukan asalnya.',
    evidence:
      'Prototaip hi-fi CertAIn sudah ada dalam Figma sebelum aliran penggunanya diuji, dan hanya kerana itulah ujian dapat dijalankan.',
  },
  {
    ...step('03'),
    title: 'Pembinaan',
    body: 'Perisian yang berfungsi, dalam skop yang benar-benar diizinkan oleh tarikh akhir. Memilih apa yang tidak akan dibina juga sebahagian daripada membina.',
    evidence:
      'SmartRecap: 25 komponen halaman, pembaca rujukan, panduan 3D saluran pemprosesan dan pengurusan sesi, dalam satu sesi semalam suntuk selepas kami tersalah baca jadual.',
  },
  {
    ...step('04'),
    title: 'Pengujian',
    body: 'Bersama orang luar yang berfikir secara lantang (think-aloud). Anda tidak dapat melihat antara muka anda sendiri dengan jelas kerana anda sudah tahu di mana letaknya segala-galanya.',
    evidence:
      'Sembilan peserta, tiga senario, purata SUS 74.2 — dan tetingkap timbul peta yang menutupi laluan sehingga lima daripada mereka tersekat, sesuatu yang tidak disedari oleh seorang pun daripada kami semasa membinanya.',
  },
  {
    ...step('05'),
    title: 'Pelancaran',
    body: 'Biarkan orang menggunakannya dan nyatakan keadaannya dengan terus terang. Demo dengan peringatan yang jujur lebih bernilai daripada demo yang gagal secara senyap.',
    evidence:
      'Demo SmartRecap kini berjalan pada pelan percuma memandangkan persekitaran AWS hackathon itu telah tamat tempoh. Kajian kesnya menyatakan perkara ini, bukannya membiarkan pemuatan pertama yang perlahan menjelaskannya.',
  },
];

const award = (title: string) => englishEntry(en.achievements, 'title', title);

export const achievements: readonly Achievement[] = [
  {
    ...award('1st Place — NYP × AWS Hackathon'),
    title: 'Tempat Pertama — NYP × AWS Hackathon',
    organisation: 'Politeknik Nanyang × AWS',
    body: 'Pernyataan Masalah 1, Penjana Rumusan Kelas Automatik. Membina SmartRecap bersama Stay Grounded, pasukan empat orang; sebagai ketua front-end, saya membina keseluruhan front-end dalam satu sesi semalam suntuk.',
  },
  {
    ...award('Director’s List'),
    title: 'Senarai Pengarah',
    organisation: 'Politeknik Nanyang',
    body: 'Semester 1, Tahun Akademik 2026/27 — GPA semester 4.0, dengan gred cemerlang (Distinction) dalam modul Struktur Data & Algoritma dan Inovasi Perniagaan & Keusahawanan.',
  },
  {
    ...award('Python Hackathon — RGB Face Filter'),
    body: 'Penglihatan komputer secara praktikal: penapis wajah RGB yang dibina dengan Python.',
  },
  {
    ...award('AI Fluency: Framework & Foundation'),
    body: 'Rangka kerja untuk pembangunan AI yang bertanggungjawab dan penggunaan praktikal dalam perisian moden.',
  },
  {
    ...award('UX Design Fundamentals'),
    body: 'Kajian, penghasilan wireframe dan penilaian sebagai satu disiplin, bukan satu peringkat.',
  },
  {
    ...award('Web Development Basics (MDLPT-268)'),
    body: 'HTML, CSS, JavaScript dan aliran kerja pembangunan moden.',
  },
  {
    ...award('Assistant Class Representative'),
    title: 'Penolong Wakil Kelas',
    organisation: 'Politeknik Nanyang',
    body: 'Dipilih oleh rakan sebaya untuk menyelaraskan komunikasi antara lebih daripada 30 rakan sekelas dengan pensyarah.',
  },
  {
    ...award('Hackathon — 4th Place'),
    title: 'Hackathon — Tempat Keempat',
    organisation: 'Pertandingan peringkat sekolah',
    body: 'Membina prototaip yang berfungsi dalam kekangan masa yang ketat.',
  },
];

/**
 * Someone else's words, so this is a translation and not a rewrite: nothing
 * added, nothing sharpened.
 */
export const testimonials: readonly Testimonial[] = [
  {
    ...englishEntry(en.testimonials, 'name', 'Rihan Iqbal'),
    quote:
      'Richie sentiasa menunjukkan ketelitian yang tinggi dan kesediaan yang ikhlas untuk membantu rakan sepasukannya. Sistem tiketnya antara yang paling kemas dalam kohort kami.',
    title: 'Rakan sepasukan — Singink, dan SmartRecap di NYP × AWS 2026',
  },
];
