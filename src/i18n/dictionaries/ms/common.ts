import type { CommonStrings } from '../common';

/*
  The chrome on every page, in Malay: standard Malay as Singapore writes it
  (Dewan Bahasa dan Pustaka spelling, the plain register of Berita Harian).
  The reader is "anda", Richie is "saya".

  "Book me" is "Tempah masa saya": "Tempah saya" would read as "my booking".
  "Book a session" is "Tempah sesi", the same words the booking page uses for
  its title. The site description keeps the hackathon's own name as it is and
  says the internship the way the hero and the bio do, in the same order
  ("latihan industri kejuruteraan perisian pada 2027 di Singapura"). The footer
  line is built around the role and place the profile gives
  ("Pembangun Perisian Junior di Singapura."). Lists drop the English comma
  before "dan".
*/

export const ms: CommonStrings = {
  skipToContent: 'Langkau ke kandungan',
  /** A short duration, as shown beside a post: "4 minit". */
  minutes: (count) => `${count} minit`,

  /** Screen-reader names for the toast region and a toast's close button. */
  toast: {
    region: 'Pemberitahuan',
    close: 'Tutup pemberitahuan',
  },

  site: {
    /** `<title>` on the home page, and the default share-card title. */
    name: (fullName, role) => `${fullName} — ${role}`,
    description:
      'Pembangun full-stack dan pereka UX di Politeknik Nanyang. Sedang mencari latihan industri kejuruteraan perisian pada 2027 di Singapura. Tempat pertama dalam NYP × AWS Hackathon 2026. Kajian kes, tulisan dan kalendar yang terbuka untuk tempahan terus.',
    keywords: [
      'Richie Koh',
      'Koh Shan Shun',
      'portfolio pembangun perisian',
      'Politeknik Nanyang',
      'pembangun perisian Singapura',
      'pembangun Flask',
      'portfolio Next.js',
      'pembangun full-stack',
      'reka bentuk UX',
      'latihan industri kejuruteraan perisian',
      'SmartRecap',
    ],
    rssTitle: (fullName) => `${fullName} — Tulisan`,
    manifestDescription: 'Portfolio, kajian kes, tulisan dan kalendar yang terbuka untuk tempahan.',
  },

  header: {
    homeAria: (fullName) => `${fullName} — laman utama`,
    /* Beside the footer's "Navigasi pengaki". */
    navAria: 'Navigasi utama',
    rebuild: 'Bina semula laman ini',
    openMenu: 'Buka menu',
    closeMenu: 'Tutup menu',
    drive: 'Pandu',
    book: 'Tempah masa saya',
    bookSession: 'Tempah sesi',
    driveCardTitle: 'Bawa kereta bersiar-siar',
    driveCardMeta: 'Dunia yang boleh dipandu · hanya dimuatkan jika anda minta',
  },

  /**
   * The language menu in the header. The languages themselves are always named
   * in their own script (`localeLabel` in i18n/config.ts), so a reader who
   * cannot read the current page can still find theirs; these are only the
   * screen-reader names of the button and the list.
   */
  languageSwitch: {
    change: 'Tukar bahasa',
    menu: 'Bahasa',
  },

  footer: {
    blurb: (role, location) =>
      `${role} di ${location}. Kini terbuka kepada latihan industri dan kerjasama.`,
    /* "Pengaki" is the standard Malay term for a page footer. */
    navAria: 'Navigasi pengaki',
    site: 'Laman ini',
    elsewhere: 'Di tempat lain',
    detours: 'Lencongan',
    /** Heading over the list of the site's languages. */
    languages: 'Bahasa',
    builtWith: (year, name) =>
      `© ${year} ${name}. Dibina dengan Next.js, Three.js dan terlalu banyak teh.`,
    available: 'Sedia untuk bekerja',
  },

  notFound: {
    metaTitle: 'Halaman tidak ditemui',
    metaDescription: 'Halaman itu tidak wujud.',
    heading: 'Halaman ini tidak wujud',
    body: 'Pautan itu mungkin sudah lapuk, atau saya mungkin telah mengalihkan sesuatu. Inilah semua yang memang wujud:',
    backHome: 'Kembali ke laman utama',
  },
};
