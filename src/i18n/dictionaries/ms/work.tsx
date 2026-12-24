import type { WorkStrings } from '../work';

/*
  The work index, the case-study frame and the screenshot gallery, in Malay:
  standard Malay as Singapore writes it (Dewan Bahasa dan Pustaka spelling, the
  plain register of Berita Harian). The reader is "anda", Richie is "saya".

  "Work" is "Hasil kerja" everywhere ("Kerja" alone reads as a job), and a case
  study is a "kajian kes". "Shipped" is "dilancarkan": made available to real
  users. "Deploy" has no settled Malay computing term, so "from wireframe to
  deploy" says what happened ("dari wireframe hingga dilancarkan"); "wireframe"
  stays in English, as Malay-speaking designers say it. CCA is spelt out once,
  in the description, as "kegiatan kokurikulum (CCA)". Headings with a project
  name put the head noun first ("Demo SmartRecap", "Seterusnya: CertAIn").
*/

export const ms: WorkStrings = {
  meta: {
    title: 'Hasil kerja',
    description:
      'Kajian kes daripada hasil kerja yang telah dilancarkan — SmartRecap (tempat pertama, NYP × AWS Hackathon 2026), CertAIn, Singink, SwapLah, ABC Retail dan laman web kegiatan kokurikulum (CCA) yang dibina dari wireframe hingga dilancarkan.',
  },

  index: {
    heading: (accent) => <>Hasil kerja yang {accent('benar-benar saya lancarkan')}</>,
    lede: 'Kajian kes yang lengkap. Setiap satu merangkumi masalah yang diserahkan kepada saya, apa yang saya bina, kompromi yang saya buat dan perubahan yang terhasil — bukan sekadar tangkapan skrin dan senarai teknologi.',
  },

  status: {
    completed: 'Selesai',
    inProgress: 'Sedang berjalan',
  },

  /** Section headings on a case study, in the order they appear. */
  caseStudy: {
    allWork: 'Semua hasil kerja',
    whatItDoes: 'Fungsinya',
    builtWith: 'Dibina dengan',
    walkthrough: 'Jelajah skrin demi skrin',
    walkthroughHint: 'Tatal untuk mengikuti pembinaannya, skrin demi skrin.',
    theCaseStudy: 'Kajian kes',
    architecture: 'Seni bina',
    code: 'Sedikit petikan kod',
    demo: 'Demo',
    /** The video's accessible name. */
    demoTitle: (project) => `Demo ${project}`,
    takeaways: 'Apa yang saya pelajari',
    next: (project) => `Seterusnya: ${project}`,
  },

  gallery: {
    expand: 'Besarkan',
    /** Name of the row of thumbnails. */
    screenshots: 'Tangkapan skrin',
    close: 'Tutup',
    previous: 'Tangkapan skrin sebelumnya',
    next: 'Tangkapan skrin seterusnya',
  },
};
