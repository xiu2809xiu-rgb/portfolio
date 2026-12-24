import type { CommonStrings } from '../common';

/*
  Tamil, as written in Singapore: modern standard written Tamil, in the
  register of Tamil Murasu and Singapore government Tamil. The reader is
  நீங்கள். A button or link that does something is a polite imperative in
  -உங்கள் (மூடுங்கள், திரும்புங்கள்); a label that names a page or a state is a
  noun (முன்பதிவு, கார் சவாரி), even where the English is phrased as a command.
  Names, products and technologies stay in Latin script, as in the Chinese.

  No case ending is ever glued to a variable. The role and the location arrive
  already in Tamil, and `${location}இல்` would print சிங்கப்பூர்இல் where Tamil
  writes சிங்கப்பூரில் — so the footer blurb is set as `${role}, ${location}.`
  and the sentence goes on from there.

  Keywords: Tamil for each plain English phrase; "Flask developer" and
  "Next.js portfolio" are reduced to the technology names, as the Chinese does,
  because nobody searches for them half in Tamil.
*/

export const ta: CommonStrings = {
  skipToContent: 'உள்ளடக்கத்துக்குச் செல்லுங்கள்',
  /** A short duration, as shown beside a post or on a session length: "4 நிமிடம்". */
  minutes: (count: number) => `${count} நிமிடம்`,

  /** Screen-reader names for the toast region and a toast's close button. */
  toast: {
    region: 'அறிவிப்புகள்',
    close: 'அறிவிப்பை மூடுங்கள்',
  },

  site: {
    /** `<title>` on the home page, and the default share-card title. */
    name: (fullName: string, role: string) => `${fullName} — ${role}`,
    description:
      'நன்யாங் பலதுறைத் தொழிற்கல்லூரியில் பயிலும் முழு அடுக்கு மென்பொருள் உருவாக்குநர், UX வடிவமைப்பாளர். சிங்கப்பூரில் 2027ஆம் ஆண்டுக்கான மென்பொருள் பொறியியல் உள்ளகப் பயிற்சியைத் தேடுகிறேன். NYP × AWS ஹேக்கத்தான் 2026 போட்டியில் முதலிடம். திட்ட அலசல்கள், கட்டுரைகள், நேரடியாக முன்பதிவு செய்யக்கூடிய நாள்காட்டி ஆகியவை இங்கே உள்ளன.',
    keywords: [
      'Richie Koh',
      'Koh Shan Shun',
      'மென்பொருள் உருவாக்குநர் படைப்புத் தொகுப்பு',
      'நன்யாங் பலதுறைத் தொழிற்கல்லூரி',
      'சிங்கப்பூர் மென்பொருள் உருவாக்குநர்',
      'Flask',
      'Next.js',
      'முழு அடுக்கு மென்பொருள் உருவாக்குநர்',
      'UX வடிவமைப்பு',
      'மென்பொருள் பொறியியல் உள்ளகப் பயிற்சி',
      'SmartRecap',
    ],
    rssTitle: (fullName: string) => `${fullName} — கட்டுரைகள்`,
    manifestDescription:
      'படைப்புத் தொகுப்பு, திட்ட அலசல்கள், கட்டுரைகள், முன்பதிவு செய்யக்கூடிய நாள்காட்டி.',
  },

  header: {
    homeAria: (fullName: string) => `${fullName} — முகப்புப் பக்கம்`,
    /* வழிசெலுத்தல், the word Tamil interfaces use for navigation; முதன்மை, "main". */
    navAria: 'முதன்மை வழிசெலுத்தல்',
    rebuild: 'தளத்தை மீண்டும் உருவாக்குங்கள்',
    openMenu: 'பட்டியைத் திறங்கள்',
    closeMenu: 'பட்டியை மூடுங்கள்',
    drive: 'கார் சவாரி',
    book: 'முன்பதிவு',
    bookSession: 'சந்திப்பு முன்பதிவு',
    driveCardTitle: 'காரில் ஒரு சுற்று',
    driveCardMeta: 'ஓட்டக்கூடிய ஒரு சிறு உலகம் · நீங்கள் கேட்டால் மட்டுமே ஏற்றப்படும்',
  },

  /**
   * The language menu in the header. The languages themselves are always named
   * in their own script (`localeLabel` in i18n/config.ts); these are only the
   * screen-reader names of the button and the list.
   */
  languageSwitch: {
    change: 'மொழியை மாற்றுங்கள்',
    menu: 'மொழிகள்',
  },

  footer: {
    blurb: (role: string, location: string) =>
      `${role}, ${location}. உள்ளகப் பயிற்சிகளுக்கும் கூட்டுப்பணிகளுக்கும் தற்போது தயாராக இருக்கிறேன்.`,
    navAria: 'பக்க அடிப்பகுதி',
    site: 'இந்தத் தளம்',
    elsewhere: 'பிற தளங்களில்',
    detours: 'சுற்றுவழிகள்',
    /** Heading over the list of the site's languages. */
    languages: 'மொழி',
    builtWith: (year: number, name: string) =>
      `© ${year} ${name}. Next.js, Three.js, அளவுக்கு மீறிய தேநீர் ஆகியவற்றால் உருவாக்கப்பட்டது.`,
    available: 'பணிக்குத் தயார்',
  },

  notFound: {
    metaTitle: 'பக்கம் கிடைக்கவில்லை',
    metaDescription: 'அந்தப் பக்கம் இல்லை.',
    heading: 'இந்தப் பக்கம் இல்லை',
    body: 'இணைப்பு பழையதாக இருக்கலாம், அல்லது நான் எதையாவது இடம் மாற்றியிருக்கலாம். இருப்பவை அனைத்தும் இதோ:',
    backHome: 'முகப்புக்குத் திரும்புங்கள்',
  },
};
