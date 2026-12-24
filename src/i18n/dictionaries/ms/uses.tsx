import type { UsesStrings } from '../uses';

/*
  The frame of /uses, in Malay: standard Malay as Singapore writes it (Dewan
  Bahasa dan Pustaka spelling, the plain register of Berita Harian). The reader
  is "anda", Richie is "saya".

  The page is "Peralatan", the tools he works with. In the heading the accent
  moves with the verb phrase it marks: "Apa yang {benar-benar saya guna}". A
  tech stack is a "gabungan teknologi"; "tindanan" is the data structure, and a
  reader would not recognise it here.
*/

export const ms: UsesStrings = {
  meta: {
    title: 'Peralatan',
    description:
      'Penyunting kod, gabungan teknologi, perkakasan dan pintasan papan kekunci yang benar-benar saya gunakan setiap hari.',
  },

  /** The page heading. `accent` wraps the words set in the lime gradient. */
  heading: (accent) => <>Apa yang {accent('benar-benar saya guna')}</>,
};
