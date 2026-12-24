import type { SectionsStrings } from '../sections';

/*
  The home page from Skills down to Contact, and the award card, in Malay:
  standard Malay as Singapore writes it (Dewan Bahasa dan Pustaka spelling, the
  plain register of Berita Harian). The reader is "anda", Richie is "saya", and
  "kita" in the closing line takes the reader in.

  Section names are the navigation's ("Hasil kerja", "Lencongan"). The detour
  cards share sentences with /drive and /pitch and say them the same way: the
  town is "Sebuah pekan dengan jalan lingkaran…", the pitch card quotes the
  first pitch line as Malay has it (“jadi, ya, saya menulis perisian”), and
  "Every claim on it is true" ends on "kelantangannya", its volume. Numbers the
  English spells out are spelt out here too ("lima puluh kedudukan").

  The award card is laid out like a trading card ("kad dagangan"); the problem
  code PS1, the serial and "Holo" stay as printed on it. The testimonial is
  someone else's words, so the Malay page notes that it is a translation.
*/

export const ms: SectionsStrings = {
  skills: {
    title: 'Kemahiran',
    description:
      'Apa yang saya gunakan untuk membina. Kajian kes menunjukkan di mana setiap satunya benar-benar digunakan.',
  },

  work: {
    /** The section's name: the heading without motion, and the pinned section's label. */
    title: 'Hasil kerja',
    eyebrow: (index) => `${index} — Hasil kerja`,
    scrollHint: 'Tatal untuk masuk',
    /** The looping preview on a card. `name` is the project's title and subtitle. */
    previewAlt: (name) => `Pratonton ${name}`,
  },

  detours: {
    eyebrow: 'Lencongan',
    /** `accent` wraps the word set in the lime gradient. */
    heading: (accent) => <>Dua perkara yang {accent('bukan')} portfolio</>,
    lede: 'Dibina untuk berseronok, dan juga kerana laman web yang sekadar menyenaraikan hasil kerja tidak memberitahu anda apa-apa tentang cara seseorang membina sesuatu. Kedua-duanya tidak berada di laluan kritikal — masing-masing hanya dimuatkan apabila dibuka.',
    /** One card per page. Each card's title is the page's name in the navigation. */
    drive: {
      eyebrow: 'Interaktif',
      body: 'Sebuah pekan dengan jalan lingkaran, kitaran siang dan malam yang sebenar, serta projek saya di sebalik enam pintu gerbang. Model suspensi dan tayarnya saya tulis sendiri, kerana model yang terbina dalam enjin fizik itu tidak boleh dipandu.',
      meta: 'WASD · kira-kira 2 MB · hanya dimuatkan jika anda minta',
    },
    pitch: {
      eyebrow: 'Jenaka yang berisi CV',
      body: 'Satu penggelongsor, lima puluh kedudukan, dari “jadi, ya, saya menulis perisian” hingga halaman yang menjerit-jerit kepada anda. Setiap kenyataannya benar — hanya kelantangannya yang berubah.',
      meta: 'Seret dail · cari di mana ia mula melampau',
    },
  },

  experience: {
    title: 'Pengalaman',
  },

  process: {
    title: 'Cara saya bekerja',
    description:
      'Bukan rangka kerja yang boleh saya hafal — tetapi urutan sebenar saya melakukan sesuatu, dengan contoh nyata di bawah setiap langkah.',
    /** The kicker on each card. `index` is the step's two-digit number. */
    step: (index) => `Langkah ${index}`,
    /** What a screen reader calls the pinned region the cards scroll through. */
    stackLabel: 'Timbunan kad yang beralih semasa ditatal',
  },

  achievements: {
    title: 'Pencapaian',
    description: 'Pertandingan, sijil dan tanggungjawab yang telah diamanahkan kepada saya.',
    /** One of the older entries under the list, as a single line. `name` styles the title. */
    minorEntry: (name, title, organisation, body) => (
      <>
        {name(title)} — {organisation}. {body}
      </>
    ),
  },

  /**
   * The first-place card. Laid out like a trading card, so the labels are named
   * after the parts of one: the set line, the rarity mark, the moves and their
   * cost, the serial and the illustrator credit.
   */
  awardCard: {
    flip: 'Terbalikkan',
    artAlt: 'Aplikasi SmartRecap',
    placing: 'Tempat pertama',
    rarity: 'Holo',
    set: 'Politeknik Nanyang × AWS · 2026',
    frontend: {
      name: 'Front-end, sepenuhnya',
      cost: '25 komponen',
      body: 'Setiap komponen halaman dalam produk itu, dibina dalam satu sesi semalam suntuk.',
    },
    team: {
      name: 'Pasukan Stay Grounded',
      cost: 'PS1',
      body: 'Pernyataan Masalah 1 — Penjana Rumusan Kelas Automatik.',
    },
    serial: 'Holo · 001/001',
    credit: (name) => `Ilustrasi: ${name}`,
    back: {
      blurb: 'Catatan lengkapnya — apa masalahnya, apa yang saya bina dan apa harga yang perlu dibayar.',
      cta: 'Baca kajian kes',
      disclaimer: 'Bukan kad dagangan sebenar',
    },
  },

  /** The card component's own fallback, for a caller that does not name the flip. */
  holoCard: {
    flip: 'Terbalikkan kad',
  },

  testimonials: {
    title: 'Apa kata orang lain',
    /** Shown under the quote, which was written in English. */
    translationNote: 'Diterjemahkan daripada bahasa Inggeris.',
  },

  contact: {
    eyebrow: (index) => `${index} — Hubungi`,
    /** `accent` wraps the closing words, set in the serif. */
    heading: (accent) => <>Mari kita bina {accent('sesuatu yang hebat.')}</>,
    lede: 'Kini terbuka kepada latihan industri, kerjasama atau sekadar perbualan yang baik tentang kod. Cara paling pantas untuk menghubungi saya ialah dengan menempah masa dalam kalendar saya.',
    resume: 'Resume',
  },
};
