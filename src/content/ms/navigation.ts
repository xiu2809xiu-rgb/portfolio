import type { Link } from '../types';

/*
  Navigation, in Malay: standard Malay as Singapore writes it (Dewan Bahasa dan
  Pustaka spelling, the plain register of Berita Harian). Every href is the
  same canonical, unprefixed path the English file uses — `@/i18n/Link` adds
  `/ms` where it belongs, so nothing here needs to know which language it is
  being rendered in.

  These labels are the names the rest of the Malay site uses for each page:
  the palette, the page titles and the detour cards all read them from here or
  say them the same way. "About" is "Tentang saya" (bare "Tentang" is a
  preposition), "Work" is "Hasil kerja" ("Kerja" alone reads as a job), and
  "Book me" is "Tempah masa saya" ("Tempah saya" would mean "my booking").
  "The pitch" is "Promosi diri", never "jual diri", which means prostitution.
*/

export const primaryNav: readonly Link[] = [
  { label: 'Utama', href: '/' },
  { label: 'Tentang saya', href: '/#about' },
  { label: 'Hasil kerja', href: '/work' },
  { label: 'Blog', href: '/blog' },
  { label: 'Peralatan', href: '/uses' },
  { label: 'Hubungi', href: '/#contact' },
];

export const footerNav: readonly Link[] = [
  { label: 'Hasil kerja', href: '/work' },
  { label: 'Blog', href: '/blog' },
  { label: 'Peralatan', href: '/uses' },
  { label: 'Tempah masa saya', href: '/book' },
  { label: 'Resume', href: '/docs/Resume_Richie_Koh.pdf', external: true },
];

/** The two pages that are not part of the portfolio proper. */
export const asideNav: readonly Link[] = [
  { label: 'Bawa kereta bersiar-siar', href: '/drive' },
  { label: 'Promosi diri', href: '/pitch' },
];
