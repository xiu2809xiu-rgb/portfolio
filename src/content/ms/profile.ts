import {
  headlineStats as headlineStatsEn,
  marqueeTerms as marqueeTermsEn,
  profile as en,
} from '../profile';
import type { HeadlineStat, Profile } from '../types';

/**
 * The profile, in Malay: standard Malay as Singapore writes it (Dewan Bahasa
 * dan Pustaka spelling, the plain register of Berita Harian). The reader is
 * "anda", Richie is "saya".
 *
 * Only the prose is restated. Name, email, photo, résumé path and timezone are
 * spread in from the English object, and the headline numbers are the English
 * ones, so the two can never drift apart on a fact. The name stays exactly as
 * it is, with no title in front of it.
 *
 * Five phrases in the bio are the About highlights in
 * `i18n/dictionaries/ms/home.tsx`, which light up only on an exact match: edit
 * them together. The study's "strangers" are "orang luar", people from outside
 * the team; "orang asing" would read as foreigners. "Languages" in the facts
 * means spoken languages, so the value names them as Malay does
 * ("Bahasa Inggeris & Bahasa Mandarin").
 */
export const profile: Profile = {
  ...en,
  role: 'Pembangun Perisian Junior',
  tagline: 'Pembangun full-stack dan pereka UX.',
  location: 'Singapura',
  bio: [
    'Saya membina semuanya — antara muka, API di sebaliknya dan kajian yang menentukan apa yang patut dilakukan oleh kedua-duanya. Saya mengikuti pengajian Diploma Teknologi Maklumat di Politeknik Nanyang, mengkhusus dalam Pembangunan Full-Stack dan Reka Bentuk UX Digital.',
    'Dalam projek CertAIn, saya mengendalikan sendiri satu kajian kebolehgunaan bersama sembilan peserta. Lima daripada mereka tersekat oleh tetingkap timbul peta yang menutupi laluan yang mereka perlukan — kecacatan yang tidak disedari oleh seorang pun daripada kami semasa membinanya, kerana kami sudah tahu di mana laluan itu. Itulah hujah untuk menguji dengan orang luar, dan itulah sebabnya saya kini menganggap kajian sebagai sebahagian daripada proses membina, bukan satu langkah selepasnya.',
    'Yang terkini: tempat pertama dalam NYP × AWS Hackathon 2026, ketika saya membina keseluruhan front-end SmartRecap dalam satu sesi semalam suntuk. Saya sedang mencari latihan industri kejuruteraan perisian pada 2027 di Singapura.',
  ],
  facts: [
    { label: 'Pendidikan', value: 'Diploma IT — NYP' },
    { label: 'Bidang tumpuan', value: 'Pembangunan Full-Stack & Reka Bentuk UX Digital' },
    { label: 'Tamat pengajian', value: '2028' },
    { label: 'Bahasa', value: 'Bahasa Inggeris & Bahasa Mandarin' },
  ],
  exploring: ['React', 'Next.js', 'Antara muka berasaskan sumber', 'Sistem reka bentuk'],
  socials: en.socials.map((social) => (social.icon === 'mail' ? { ...social, label: 'E-mel' } : social)),
};

/** Thought bubbles above the avatar. Short, for the same reason as in English. */
export const avatarThoughts: readonly string[] = [
  'Terbuka kepada latihan industri 2027 👀',
  'Tanya saya tentang SmartRecap',
  'Tempat pertama, NYP × AWS 2026',
  'Laman ini bersumber terbuka',
  'Seret kad pas di bawah ↓',
  'Laman ini saya bina dari awal',
];

/** The two halves of the specialisation, cycling in the hero sub-line. */
export const heroRotation: readonly string[] = ['Pembangunan Full-Stack', 'Reka Bentuk UX Digital'];

/** Technology names are not translated; only the one plain-language term is. */
export const marqueeTerms: readonly string[] = marqueeTermsEn.map((term) =>
  term === 'USABILITY TESTING' ? 'UJIAN KEBOLEHGUNAAN' : term,
);

/** Keyed by the English label, so the figures and their order always come from English. */
const statLabels: Readonly<Record<string, string>> = {
  'Shipped projects': 'Projek dilancarkan',
  'Technologies used': 'Teknologi digunakan',
  'Awards & certifications': 'Anugerah & sijil',
  Graduating: 'Tamat pengajian',
};

export const headlineStats: readonly HeadlineStat[] = headlineStatsEn.map((stat) => ({
  ...stat,
  label: statLabels[stat.label] ?? stat.label,
}));
