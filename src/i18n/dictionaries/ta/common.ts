import type { CommonStrings } from '../common';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

export const ta: CommonStrings = {
  skipToContent: 'Skip to content',
  /** A short duration, as shown beside a post: "4 min". */
  minutes: (count: number) => `${count} min`,

  /** Screen-reader names for the toast region and a toast's close button. */
  toast: {
    region: 'Notifications',
    close: 'Close toast',
  },

  site: {
    /** `<title>` on the home page, and the default share-card title. */
    name: (fullName: string, role: string) => `${fullName} — ${role}`,
    description:
      'Full-stack developer and UX designer at Nanyang Polytechnic. First place at the NYP × AWS Hackathon 2026. Case studies, writing, and a calendar you can book directly. Seeking a 2027 software engineering internship in Singapore.',
    keywords: [
      'Richie Koh',
      'Koh Shan Shun',
      'software developer portfolio',
      'Nanyang Polytechnic',
      'Singapore developer',
      'Flask developer',
      'Next.js portfolio',
      'full-stack developer',
      'UX design',
      'software engineering internship',
      'SmartRecap',
    ],
    rssTitle: (fullName: string) => `${fullName} — Writing`,
    manifestDescription: 'Portfolio, case studies, writing, and a calendar you can book.',
  },

  header: {
    homeAria: (fullName: string) => `${fullName} — home`,
    rebuild: 'Rebuild the site',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    drive: 'Drive',
    book: 'Book me',
    bookSession: 'Book a session',
    driveCardTitle: 'Take the car out',
    driveCardMeta: 'A drivable world · loads only if you ask',
  },

  /**
   * The language menu in the header. The languages themselves are always named
   * in their own script (`localeLabel` in i18n/config.ts), so a reader who
   * cannot read the current page can still find theirs; these are only the
   * screen-reader names of the button and the list.
   */
  languageSwitch: {
    change: 'Change language',
    menu: 'Languages',
  },

  footer: {
    blurb: (role: string, location: string) =>
      `${role} in ${location}. Currently open to internships and collaborations.`,
    navAria: 'Footer',
    site: 'Site',
    elsewhere: 'Elsewhere',
    detours: 'Detours',
    /** Heading over the list of the site's languages. */
    languages: 'Language',
    builtWith: (year: number, name: string) =>
      `© ${year} ${name}. Built with Next.js, Three.js, and too much tea.`,
    available: 'Available for work',
  },

  notFound: {
    metaTitle: 'Page not found',
    metaDescription: 'That page does not exist.',
    heading: 'This page doesn’t exist',
    body: 'The link may be out of date, or I may have moved something. Here is everything that does exist:',
    backHome: 'Back home',
  },
};
