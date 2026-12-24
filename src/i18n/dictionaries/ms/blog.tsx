import type { BlogStrings } from '../blog';

/*
  The blog index and the frame around a post, in Malay: standard Malay as
  Singapore writes it (Dewan Bahasa dan Pustaka spelling, the plain register of
  Berita Harian). The reader is "anda", Richie is "saya".

  A post is an "artikel" and the writing as a whole is "tulisan"; "Blog" stays
  as the section's name. A bug is a "pepijat", the term Dewan Bahasa uses in
  computing. Reading time puts the noun first: "Bacaan 4 minit".
*/

export const ms: BlogStrings = {
  meta: {
    title: 'Blog',
    description:
      'Catatan tentang membina sesuatu — ketepatan penjadualan, prestasi 3D dan apa yang sebenarnya anda pelajari daripada projek sekolah.',
  },

  index: {
    heading: (accent) => <>Catatan {accent('semasa membina')}</>,
    lede: 'Perkara yang saya fahami selepas bersusah payah, dicatat semasa butirannya masih segar dalam ingatan. Kebanyakannya tentang pepijat — bahagian itulah yang berbaloi dibaca.',
    empty: 'Belum ada artikel lagi. Jenguklah semula nanti.',
  },

  readingTime: (minutes) => `Bacaan ${minutes} minit`,
  draft: 'Draf',

  /**
   * For a post that has not been translated yet, which the Malay site serves in
   * English rather than 404ing.
   */
  untranslated: {
    badge: 'Bahasa Inggeris',
    notice: 'Buat masa ini, artikel ini hanya tersedia dalam bahasa Inggeris.',
  },

  post: {
    allWriting: 'Semua tulisan',
    previous: 'Sebelumnya',
    next: 'Seterusnya',
    cta: 'Sedang mengusahakan sesuatu yang serupa, atau mahu berbincang tentangnya?',
  },
};
