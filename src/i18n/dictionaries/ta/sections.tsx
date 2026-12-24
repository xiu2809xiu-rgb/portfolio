import type { ReactNode } from 'react';
import type { SectionsStrings } from '../sections';

/*
  The home page from Skills down to Contact, and the award card, in Tamil as
  written in Singapore.

  Headings and labels are nouns; the card's buttons are polite imperatives
  (திருப்பிப் பாருங்கள், படியுங்கள்). Contact's “Let’s build…” includes the
  reader, so it takes the -ஓம் form (உருவாக்குவோம்).

  An accent always wraps whole words. Where Tamil word order moves the phrase
  the English accents, the accent moves with it: in the Detours heading it sits
  on அல்ல ("not"), which Tamil puts last; in Contact, on சிறப்பான ஒன்றை
  ("something great"), with the verb after it.

  The award card is tiny type on a small card, so its labels are the shortest
  natural Tamil. "Holo" — the foil finish, the collector's rarity mark — has no
  Tamil collector's word, so it is described: மின்னும் அட்டை, a card that
  shimmers. "Problem Statement 1" is the hackathon's போட்டிச் சவால் 1 (சவால் 1
  in the cost slot), as in the case study and the résumé.
*/

/** Wraps part of a sentence in whatever element the component styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: SectionsStrings = {
  skills: {
    title: 'திறன்கள்',
    description:
      'நான் உருவாக்கப் பயன்படுத்துபவை. இவை ஒவ்வொன்றையும் உண்மையில் எங்கே பயன்படுத்தினேன் என்பதைத் திட்ட அலசல்களில் காணலாம்.',
  },

  work: {
    /** The section's name: the heading without motion, and the pinned section's label. */
    title: 'படைப்புகள்',
    eyebrow: (index: string) => `${index} — படைப்புகள்`,
    scrollHint: 'உள்ளே செல்ல உருட்டுங்கள்',
    /** The looping preview on a card. `name` is the project's title and subtitle. */
    previewAlt: (name: string) => `${name} முன்னோட்டம்`,
  },

  detours: {
    eyebrow: 'சுற்றுவழிகள்',
    /** `accent` wraps the word set in the lime gradient. */
    heading: (accent: Wrap): ReactNode => <>இவை இரண்டும் படைப்புத் தொகுப்பு {accent('அல்ல')}</>,
    lede: 'வேடிக்கைக்காகவும், படைப்புகளை மட்டும் பட்டியலிடும் தளம் ஒருவர் எப்படி உருவாக்குகிறார் என்பது பற்றி எதையும் சொல்லாது என்பதற்காகவும் உருவாக்கியவை இவை. இரண்டுமே தளத்தின் முதன்மை ஏற்றத்தில் இல்லை — திறக்கும்போது மட்டுமே ஏற்றப்படும்.',
    /** One card per page. Each card's title is the page's name in the navigation. */
    drive: {
      eyebrow: 'ஊடாடும் அனுபவம்',
      body: 'சுற்றுச்சாலையும், உண்மையான பகல்-இரவுச் சுழற்சியும், ஆறு வாயில்களுக்குப் பின்னால் என் திட்டங்களும் கொண்ட ஒரு சிறு நகரம். இயற்பியல் பொறியில் உள்ளமைந்த மாதிரியைக் கொண்டு காரை ஓட்ட முடியவில்லை; அதனால் அதிர்வுதாங்கி அமைப்புக்கும் டயர்களுக்கும் இதற்கென்றே தனி மாதிரியை எழுதினேன்.',
      meta: 'WASD · சுமார் 2 MB · நீங்கள் கேட்டால் மட்டுமே ஏற்றப்படும்',
    },
    pitch: {
      eyebrow: 'சுயவிவரக் குறிப்பு அடங்கிய நகைச்சுவை',
      /** The quote is the first of the fifty lines in `content/ta/hard-sell.ts`, word for word. */
      body: 'ஒரு நகர்த்தி, ஐம்பது நிலைகள் — “ஆமாம், நான் மென்பொருள் எழுதுகிறேன்” என்பதிலிருந்து உங்களை நோக்கி முழு மூச்சாகக் கத்தும் ஒரு பக்கம் வரை. இதிலுள்ள ஒவ்வொரு கூற்றும் உண்மை — மாறுவது சத்தம் மட்டுமே.',
      meta: 'நகர்த்தியை இழுங்கள் · எல்லை மீறும் இடத்தைக் கண்டுபிடியுங்கள்',
    },
  },

  experience: {
    title: 'அனுபவம்',
  },

  process: {
    title: 'நான் பணியாற்றும் விதம்',
    description:
      'நான் மனப்பாடமாக ஒப்பிக்கக்கூடிய வழிகாட்டு நெறிமுறை அல்ல — வேலைகள் உண்மையில் நடக்கும் வரிசை இது; ஒவ்வொரு படியின் கீழும் ஓர் உண்மையான எடுத்துக்காட்டு உண்டு.',
    /** The kicker on each card. `index` is the step's two-digit number. */
    step: (index: string) => `படி ${index}`,
    /** What a screen reader calls the pinned region the cards scroll through. */
    stackLabel: 'உருளும் அட்டை அடுக்கு',
  },

  achievements: {
    title: 'சாதனைகள்',
    description: 'போட்டிகள், சான்றிதழ்கள், என்னை நம்பி ஒப்படைக்கப்பட்ட பொறுப்புகள்.',
    /** One of the older entries under the list, as a single line. `name` styles the title. */
    minorEntry: (name: Wrap, title: string, organisation: string, body: string): ReactNode => (
      <>
        {name(title)} — {organisation}. {body}
      </>
    ),
  },

  /**
   * The first-place card. Laid out like a trading card, so the labels are named
   * after the parts of one: the set line, the rarity mark, the moves and their
   * cost, the serial and the illustrator credit.
   */
  awardCard: {
    flip: 'திருப்பிப் பாருங்கள்',
    artAlt: 'SmartRecap செயலி',
    placing: 'முதலிடம்',
    rarity: 'மின்னும் அட்டை',
    set: 'நன்யாங் பலதுறைத் தொழிற்கல்லூரி × AWS · 2026',
    frontend: {
      name: 'முன்முனை முழுவதும்',
      cost: '25 கூறுகள்',
      body: 'தயாரிப்பின் எல்லாப் பக்கக் கூறுகளும் ஒரே இரவில் இடைவிடாமல் உருவாக்கப்பட்டவை.',
    },
    team: {
      name: 'Stay Grounded குழு',
      cost: 'சவால் 1',
      body: 'போட்டிச் சவால் 1 — தானியங்கி வகுப்புச் சுருக்க உருவாக்கி.',
    },
    serial: 'மின்னும் அட்டை · 001/001',
    credit: (name: string) => `ஓவியம்: ${name}`,
    back: {
      blurb: 'முழு விவரம் — சிக்கல் என்னவாக இருந்தது, நான் என்ன உருவாக்கினேன், அதற்கு என்ன விலை கொடுத்தேன்.',
      cta: 'திட்ட அலசலைப் படியுங்கள்',
      disclaimer: 'இது உண்மையான சேகரிப்பு அட்டை அல்ல',
    },
  },

  /** The card component's own fallback, for a caller that does not name the flip. */
  holoCard: {
    flip: 'அட்டையைத் திருப்பிப் பாருங்கள்',
  },

  testimonials: {
    title: 'மற்றவர்கள் சொல்வது',
    /** Shown under the quote, which was given in English. */
    translationNote: 'ஆங்கில மூலத்திலிருந்து மொழிபெயர்க்கப்பட்டது',
  },

  contact: {
    eyebrow: (index: string) => `${index} — தொடர்பு`,
    /** `accent` wraps "something great", which Tamil puts before the verb. */
    heading: (accent: Wrap): ReactNode => <>{accent('சிறப்பான ஒன்றை')} உருவாக்குவோம்.</>,
    lede: 'உள்ளகப் பயிற்சி, கூட்டுப்பணி அல்லது குறியீடு பற்றி வெறுமனே ஒரு நல்ல உரையாடல் — எதற்கும் தற்போது தயாராக இருக்கிறேன். என்னைத் தொடர்புகொள்ள மிக விரைவான வழி, என் நாள்காட்டியில் ஒரு நேரத்தை முன்பதிவு செய்வதுதான்.',
    resume: 'சுயவிவரக் குறிப்பு',
  },
};
