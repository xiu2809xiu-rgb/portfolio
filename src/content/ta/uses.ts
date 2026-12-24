import type { UsesCategory } from '../types';
import { usesCategories as en } from '../uses';

export * from '../uses';

/*
  /uses, in Tamil as written in Singapore. Product names and key combinations
  stay as they are; an entry's name is translated only where the English one is
  a description (the laptop, the monitor, the earbuds). Group names joined by
  "&" become -உம் … -உம் (திருத்தியும் முனையமும்).

  The notes keep Richie's dry tone and their jokes: stylesheet "archaeology" is
  அகழ்வாராய்ச்சி, and the earbuds' three noes stay three. What a shortcut does
  is a verbal noun in -தல், as a list of keys reads.
*/
export const usesIntro =
  'நான் ஒவ்வொரு நாளும் உண்மையில் திறக்கும் கருவிகள் — கனவுப் பட்டியல் அல்ல. ஏதாவது ஒன்று இங்கே இடம் பிடிக்கும்போதோ இடத்தை இழக்கும்போதோ இது புதுப்பிக்கப்படும்.';

interface CategoryInTamil {
  readonly name: string;
  /**
   * Keyed by the entry's English name. `name` is given only where the English
   * one is a description ("Wired earbuds") rather than a product or a key
   * combination, which read the same in every language.
   */
  readonly entries: Readonly<Record<string, { readonly name?: string; readonly note: string }>>;
}

/**
 * The list, in Tamil — keyed by the English category and entry names rather
 * than written out as a second array, so the two cannot disagree about which
 * tools there are or what order they come in. A tool added in English shows up
 * here at once, with its English note until a line is written for it below.
 */
const ta: Readonly<Record<string, CategoryInTamil>> = {
  'Editor & terminal': {
    name: 'திருத்தியும் முனையமும்',
    entries: {
      'Visual Studio Code': {
        note: 'முதன்மைத் திருத்தி. Dark+ கருப்பொருள், இணைப்பெழுத்துகள் இயக்கப்பட்ட Fira Code எழுத்துரு.',
      },
      'Claude Code': {
        note: 'முனையத்தில் இயங்கும் இணை நிரலாளர் — மறுசீரமைப்புக்கும் அடிப்படைக் கட்டமைப்புக்கும்.',
      },
      'Windows Terminal + Git Bash': { note: 'Windows கணினியில் POSIX பழக்கங்கள்.' },
      'GitHub Desktop': {
        note: 'நான் commit செய்வதற்கு முன், மாற்றங்களைக் கண்ணால் பார்த்து மதிப்பாய்வு செய்ய.',
      },
    },
  },
  'Languages & frameworks': {
    name: 'நிரலாக்க மொழிகளும் சட்டகங்களும்',
    entries: {
      'Python + Flask': {
        note: 'நான் மிகச் சரளமாகக் கையாள்வது இதைத்தான். Blueprints, SQLAlchemy, Jinja2.',
      },
      'TypeScript + Next.js': {
        note: 'இந்தத் தளம் இதைக் கொண்டுதான் உருவாக்கப்பட்டது. 2026இல் இதை முறையாகக் கற்று வருகிறேன்.',
      },
      'Tailwind CSS': {
        note: 'வடிவமைப்பு டோக்கன்கள் அனைத்தும் ஒரே இடத்தில்; பாணித்தாள்களில் அகழ்வாராய்ச்சி தேவையில்லை.',
      },
      'PostgreSQL / MySQL': {
        note: 'என் இயல்புநிலைத் தேர்வு உறவுநிலைத் தரவுத்தளம். ஆவணச் சேமிப்பகத்துக்கு முன், அட்டவணைக் கட்டமைப்பையே நாடுவேன்.',
      },
    },
  },
  'Design & planning': {
    name: 'வடிவமைப்பும் திட்டமிடலும்',
    entries: {
      Figma: { note: 'குறியீடு எழுதுவதற்கு முன்பே வரைச்சட்டங்களும் கூறுகளின் வரைவுகளும் இங்கேதான்.' },
      Excalidraw: { note: 'கட்டமைப்பையும் தரவு ஓட்டத்தையும் வெண்பலகையில் வரைந்து பார்க்க.' },
      Notion: { note: 'பாடக் குறிப்புகள், திட்டப் பணி விவரங்கள், தொடர்ந்து நீளும் வாசிப்புப் பட்டியல்.' },
    },
  },
  Hardware: {
    name: 'வன்பொருள்',
    entries: {
      'Windows 11 laptop': {
        name: 'Windows 11 மடிக்கணினி',
        note: 'பாடப்பணிகளுக்கும் தனிப்பட்ட திட்டங்களுக்கும் தினமும் பயன்படுத்தும் முதன்மைக் கணினி.',
      },
      'External 1080p monitor': {
        name: '1080p வெளிப்புறத் திரை',
        note: 'மடிக்கணினியில் திருத்தி; இரண்டாவது திரையில் உலாவியும் ஆவணங்களும்.',
      },
      'Wired earbuds': {
        name: 'கம்பியுள்ள காதொலிப்பான்கள்',
        note: 'இணைத்தல் இல்லை, மின்கலம் இல்லை, சாக்குப்போக்கும் இல்லை.',
      },
    },
  },
  'Shortcuts worth stealing': {
    name: 'களவாடத் தகுந்த குறுக்குவழிகள்',
    entries: {
      'Ctrl + P': {
        note: 'தோராயத் தேடல் மூலம் கோப்பைத் திறத்தல். கோப்பு மரத்தை நான் கிட்டத்தட்ட தொடுவதே இல்லை.',
      },
      'Ctrl + Shift + L': {
        note: 'அதே உரை வரும் எல்லா இடங்களையும் தேர்ந்தெடுத்து, ஒரே நேரத்தில் திருத்துதல்.',
      },
      'Alt + ↑ / ↓': { note: 'வெட்டி ஒட்டாமலேயே ஒரு வரியை நகர்த்துதல்.' },
      F2: { note: 'குறியீட்டிலுள்ள ஒரு பெயரைத் திட்டம் முழுவதும் பாதுகாப்பாக மாற்றுதல்.' },
    },
  },
};

export const usesCategories: readonly UsesCategory[] = en.map((category) => {
  const translated = ta[category.name];
  if (!translated) return category;

  return {
    ...category,
    name: translated.name,
    entries: category.entries.map((entry) => ({ ...entry, ...translated.entries[entry.name] })),
  };
});
