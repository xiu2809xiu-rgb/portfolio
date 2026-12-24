import type { UsesCategory } from '../types';
import { usesCategories as en } from '../uses';

export * from '../uses';

/*
  The /uses list, in Malay: standard Malay as Singapore writes it (Dewan Bahasa
  dan Pustaka spelling, the plain register of Berita Harian). The reader is
  "anda", Richie is "saya".

  "Languages" here are programming languages, hence "Bahasa pengaturcaraan".
  An editor is a "penyunting kod" and a stylesheet a "helaian gaya". Git's own
  words (diff, commit) stay in English and take no Malay affix: "membuat
  commit", not a hybrid verb. "Wireframe" stays in English too, as designers
  say it.
*/

export const usesIntro =
  'Alat yang benar-benar saya buka setiap hari — bukan senarai idaman. Dikemas kini setiap kali sesuatu layak mendapat tempat atau kehilangan tempatnya.';

interface CategoryInMalay {
  readonly name: string;
  /**
   * Keyed by the entry's English name. `name` is given only where the English
   * one is a description ("Wired earbuds") rather than a product or a key
   * combination, which read the same in every language.
   */
  readonly entries: Readonly<Record<string, { readonly name?: string; readonly note: string }>>;
}

/**
 * The list, in Malay — keyed by the English category and entry names rather
 * than written out as a second array.
 *
 * This page changes whenever a tool earns or loses its place, and a parallel
 * array would have to be edited in step every time. Laid over the English list
 * instead, the two cannot disagree about which tools there are or what order
 * they come in: a tool added in English shows up here at once, with its English
 * note until a line is written for it below, and one removed there disappears
 * from both.
 */
const inMalay: Readonly<Record<string, CategoryInMalay>> = {
  'Editor & terminal': {
    name: 'Penyunting kod & terminal',
    entries: {
      'Visual Studio Code': {
        note: 'Penyunting kod utama. Tema Dark+, fon Fira Code dengan ligatur dihidupkan.',
      },
      'Claude Code': {
        note: 'Rakan pengaturcaraan berpasangan di terminal, untuk menyusun semula kod dan membina kerangka awal.',
      },
      'Windows Terminal + Git Bash': { note: 'Tabiat POSIX pada mesin Windows.' },
      'GitHub Desktop': { note: 'Untuk menyemak diff secara visual sebelum saya membuat commit.' },
    },
  },
  'Languages & frameworks': {
    name: 'Bahasa pengaturcaraan & rangka kerja',
    entries: {
      'Python + Flask': { note: 'Di sinilah saya paling fasih. Blueprints, SQLAlchemy, Jinja2.' },
      'TypeScript + Next.js': {
        note: 'Asas binaan laman ini. Saya sedang mempelajarinya secara menyeluruh pada 2026.',
      },
      'Tailwind CSS': {
        note: 'Token reka bentuk di satu tempat, tanpa kerja arkeologi dalam helaian gaya.',
      },
      'PostgreSQL / MySQL': {
        note: 'Pangkalan data hubungan sebagai pilihan lalai. Saya memilih skema dahulu sebelum stor dokumen.',
      },
    },
  },
  'Design & planning': {
    name: 'Reka bentuk & perancangan',
    entries: {
      Figma: { note: 'Wireframe dan lakaran komponen sebelum sebarang kod ditulis.' },
      Excalidraw: { note: 'Papan putih untuk melakar seni bina dan aliran data.' },
      Notion: { note: 'Nota modul, taklimat projek dan senarai bacaan yang terus bertambah.' },
    },
  },
  Hardware: {
    name: 'Perkakasan',
    entries: {
      'Windows 11 laptop': {
        name: 'Komputer riba Windows 11',
        note: 'Mesin harian saya untuk kerja kursus dan projek sampingan.',
      },
      'External 1080p monitor': {
        name: 'Monitor luaran 1080p',
        note: 'Penyunting kod di komputer riba, pelayar dan dokumentasi di skrin kedua.',
      },
      'Wired earbuds': {
        name: 'Fon telinga berwayar',
        note: 'Tidak perlu dipasangkan, tiada bateri, tiada alasan.',
      },
    },
  },
  'Shortcuts worth stealing': {
    name: 'Pintasan yang patut ditiru',
    entries: {
      'Ctrl + P': {
        note: 'Buka fail dengan carian kabur. Saya hampir tidak pernah menggunakan pepohon fail.',
      },
      'Ctrl + Shift + L': { note: 'Pilih setiap kemunculan dan sunting semuanya serentak.' },
      'Alt + ↑ / ↓': { note: 'Alihkan satu baris tanpa memotong dan menampalnya.' },
      F2: { note: 'Namakan semula simbol di seluruh projek dengan selamat.' },
    },
  },
};

export const usesCategories: readonly UsesCategory[] = en.map((category) => {
  const translated = inMalay[category.name];
  if (!translated) return category;

  return {
    ...category,
    name: translated.name,
    entries: category.entries.map((entry) => ({ ...entry, ...translated.entries[entry.name] })),
  };
});
