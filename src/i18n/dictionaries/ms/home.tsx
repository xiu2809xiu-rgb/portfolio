import type { HomeStrings } from '../home';

/*
  The hero, the stats band, About and the lanyard badge, in Malay: standard
  Malay as Singapore writes it (Dewan Bahasa dan Pustaka spelling, the plain
  register of Berita Harian). The reader is "anda", Richie is "saya".

  The headline keeps three lines, head noun first as Malay orders it:
  "Pembangun / full-stack, / pereka UX." The last line takes the gradient.
  "full-stack" and "UX" stay in English, as Malay-speaking developers write
  them. The hackathon keeps its own name, and "at the" hackathon is "dalam".

  The five highlights are cut from the Malay bio in `content/ms/profile.ts`
  and must match it character for character; change one, change both.

  The avatar chips all take the same full verb form (Berehat, Melambai…), and
  the ID badge is a "kad pas".
*/

export const ms: HomeStrings = {
  hero: {
    /**
     * The headline, one entry per line. Position decides the treatment: the last
     * line takes the lime gradient and any line between the first and the last
     * is outlined.
     */
    headline: ['Pembangun', 'full-stack,', 'pereka UX.'],
    /**
     * `specialism` is the rotating phrase, handed the full stop that ends its
     * sentence (see the English); `accent` sets the hackathon apart.
     */
    intro: (specialism, accent) => (
      <>
        Diploma Teknologi Maklumat di Politeknik Nanyang, mengkhusus dalam {specialism('.')} Tempat
        pertama dalam {accent('NYP × AWS Hackathon 2026')}. Sedang mencari latihan industri
        kejuruteraan perisian pada 2027 di Singapura.
      </>
    ),
    viewWork: 'Lihat hasil kerja saya',
    resume: 'Resume',
    scroll: 'Tatal',
  },

  stats: {
    /** Screen-reader name for the band of headline numbers. */
    label: 'Sepintas lalu',
  },

  about: {
    title: 'Tentang saya',
    exploring: 'Sedang diterokai',
    /**
     * Phrases brought into focus as the bio scrolls in. Each must exist verbatim
     * in `profile.bio` in `content/ms/profile.ts` — one that does not simply
     * never highlights, so the two are edited together.
     */
    highlights: [
      'antara muka, API di sebaliknya dan kajian',
      'Pembangunan Full-Stack dan Reka Bentuk UX Digital',
      'Lima daripada mereka tersekat oleh tetingkap timbul peta',
      'tempat pertama dalam NYP × AWS Hackathon 2026',
      'latihan industri kejuruteraan perisian pada 2027',
    ],
  },

  /** The 3D avatar beside the headline, and the chips that pick its animation. */
  avatar: {
    /** Shown in place of the canvas when the browser cannot give it WebGL. */
    unavailable: (lineBreak) => (
      <>Pratonton 3D memerlukan WebGL.{lineBreak}Pelayar atau GPU anda telah mematikannya.</>
    ),
    controlsLabel: 'Animasi avatar',
    auto: 'Auto',
    /** Tooltip on the Auto chip. It names what pressing it will do. */
    autoTitle: (cycling) => (cycling ? 'Hentikan kitaran animasi' : 'Mainkan kitaran animasi'),
    clips: {
      idle: 'Berehat',
      wave: 'Melambai',
      greet: 'Menyapa',
      talk: 'Bercakap',
      cheer: 'Bersorak',
      sway: 'Bergoyang',
      dance: 'Menari',
    },
  },

  /** The draggable ID badge in the contact section. */
  badge: {
    dragHint: 'Seret kad pas',
    /** The still image that touch and reduced-motion visitors get instead. */
    alt: 'Richie Koh — Pembangun Perisian, Politeknik Nanyang',
  },
};
