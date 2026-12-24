import type { Link } from '../types';

/*
  Navigation, in Tamil as written in Singapore. Every href is the same
  canonical, unprefixed path the English file uses — `@/i18n/Link` adds `/ta`
  where it belongs.

  Each label names a page, so each is a noun: Work is படைப்புகள் (a body of
  work, not a job), Uses is கருவிகள் ("tools"), and "Take the car out" is
  காரில் ஒரு சுற்று ("a spin in the car"). The palette, the 404 and the detour
  cards all read their page names from here.
*/

export const primaryNav: readonly Link[] = [
  { label: 'முகப்பு', href: '/' },
  { label: 'என்னைப் பற்றி', href: '/#about' },
  { label: 'படைப்புகள்', href: '/work' },
  { label: 'வலைப்பதிவு', href: '/blog' },
  { label: 'கருவிகள்', href: '/uses' },
  { label: 'தொடர்பு', href: '/#contact' },
];

export const footerNav: readonly Link[] = [
  { label: 'படைப்புகள்', href: '/work' },
  { label: 'வலைப்பதிவு', href: '/blog' },
  { label: 'கருவிகள்', href: '/uses' },
  { label: 'முன்பதிவு', href: '/book' },
  { label: 'சுயவிவரக் குறிப்பு', href: '/docs/Resume_Richie_Koh.pdf', external: true },
];

/** The two pages that are not part of the portfolio proper. */
export const asideNav: readonly Link[] = [
  { label: 'காரில் ஒரு சுற்று', href: '/drive' },
  { label: 'சுய விளம்பரம்', href: '/pitch' },
];
