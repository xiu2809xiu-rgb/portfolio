import type { PitchStrings } from '../pitch';

/*
  The frame of /pitch, in Malay: standard Malay as Singapore writes it (Dewan
  Bahasa dan Pustaka spelling, the plain register of Berita Harian). The reader
  is "anda", Richie is "saya"; the slider's label speaks of him in the third
  person, as "dirinya".

  "The pitch" is "Promosi diri" and a hard sell is "promosi agresif". "Jual
  diri", the literal "sell himself", means prostitution in Malay and is never
  used. To hire is "ambil bekerja" ("sewa" is to rent). The description quotes
  the end of the first pitch line as Malay has it (“apa salahnya?”) and closes
  on the sentence the detours card uses. The ghost word behind the loudest line
  is set at 26vw, so it has to stay within five letters: "KERJA". Both ends of
  the slider's scale name the adjective ("1 paling kurang agresif"), because
  "paling kurang" on its own reads as "at least".
*/

export const ms: PitchStrings = {
  meta: {
    title: 'Promosi diri',
    description:
      'Satu penggelongsor, lima puluh kedudukan, dari “apa salahnya?” hingga halaman yang menjerit-jerit. Setiap kenyataannya benar — hanya kelantangannya yang berubah.',
  },

  /** The way out, which this route has to bring itself — it covers the header. */
  backToSite: 'Kembali ke laman web',

  /** Pinned above the line once things warm up. */
  badge: 'Tempat pertama · NYP × AWS Hackathon 2026',
  /** The huge faint word behind the line at the loud end. Decorative. */
  ghost: 'KERJA',
  /** The rubber stamp, above the year. */
  stamp: 'SEDIA',
  emailMe: 'Hantar e-mel kepada saya',
  /** Accessible name of a project reel flying past. */
  reel: (project) => `Kajian kes ${project}`,

  slider: {
    label: (max) =>
      `Seagresif mana Richie patut mempromosikan dirinya? 1 paling kurang agresif, ${max} paling agresif.`,
    /** What a screen reader announces as the slider moves. */
    value: (level, max, line) => `${level} daripada ${max}: ${line}`,
    less: 'Kurang agresif',
    more: 'Lebih agresif',
  },
};
