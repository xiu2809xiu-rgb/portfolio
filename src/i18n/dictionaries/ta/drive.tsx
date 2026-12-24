import type { ReactNode } from 'react';
import type { QualityId } from '@/components/drive/quality';
import type { DriveStrings } from '../drive';

/*
  Tamil as written in Singapore, for the drive at /drive: modern standard
  written Tamil, the reader addressed as நீங்கள் with polite imperatives in
  -உங்கள் (இயந்திரத்தை இயக்குங்கள், திறங்கள்), Richie as நான். This is game
  interface, much of it set small in the HUD and on the pedals, so each label
  takes the shortest natural wording:

  · Labels that name a thing or a state are nouns: வரைகலை, ஒலி இல்லை. The
    key list and the touch buttons share the `controls` names, which are
    verbal nouns in -தல் (ஓட்டுதல், காட்சியை மாற்றுதல், மீட்டமைத்தல்) or plain
    nouns (ஒலிப்பான், கைப்பிரேக்).
  · The pedals: Gas is முடுக்கி, the Tamil word for an accelerator; Brake is
    பிரேக், which Singapore Tamil writes in Tamil script.
  · Toggles name the state they are in, as உண்டு / இல்லை (on / off).
  · The graphics tiers are உயர் / சமநிலை / பாதுகாப்பு. In a sentence the tier
    is a slot followed by என்ற நிலைக்கு: no case ending is glued to it.
  · Counts put the total first, as Tamil does: "3 of 6" is 6இல் 3. A number
    takes its case ending directly, with no hyphen.
  · Speed reads கி.மீ/மணி. The cockpit dial is geometry and keeps its KM/H.
  · "Reduced motion" is quoted as the system setting's name: “இயக்கத்தைக் குறை”.
  · Shared with other Tamil files, word for word: காரில் ஒரு சுற்று (the
    title, with காரில் accented) and தளத்துக்குத் திரும்புங்கள் (Back to the site).
*/

/** Wraps part of a sentence in whatever element the component styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: DriveStrings = {
  meta: {
    title: 'கார் சவாரி',
    description:
      'படைப்புத் தொகுப்பில் கார் ஓட்டக்கூடிய ஒரு மூலை. உண்மையான வாகன இயற்பியல், தாறுமாறாக ஓட்டிப் பார்க்க ஒரு சதுக்கம், அதைச் சுற்றி நிறுத்தி வைக்கப்பட்டுள்ள என் படைப்புகள்.',
  },

  backToSite: 'தளத்துக்குத் திரும்புங்கள்',

  startCard: {
    title: (accent: Wrap) => <>{accent('காரில்')} ஒரு சுற்று</>,
    lede: 'சுற்றுச்சாலையும், உண்மையான பகல்-இரவுச் சுழற்சியும், ஆறு வாயில்களுக்குப் பின்னால் என் படைப்புகளும் கொண்ட ஒரு சிறு நகரம். இங்குள்ள எதுவும் படைப்புத் தொகுப்பின் முதன்மை ஏற்றத்தில் இல்லை — நீங்கள் கேட்டால் மட்டுமே ஏற்றப்படும்.',
    pickBody: 'கார் வடிவத்தைத் தேர்ந்தெடுங்கள்',
    eachDiffers: 'ஒவ்வொன்றுக்கும் அதற்கே உரிய வேகம், பிரேக், இயந்திர ஒலி',
    graphics: 'வரைகலை',
    engineSound: (on: boolean): string => (on ? 'இயந்திர ஒலி: உண்டு' : 'இயந்திர ஒலி: இல்லை'),
    start: 'இயந்திரத்தை இயக்குங்கள்',
  },

  /** Keyed by tier id, so a tier added to `quality.ts` fails to compile until it is named. */
  quality: {
    high: {
      name: 'உயர்',
      blurb: 'மென்மையான நிழல்கள், ஒளிர்வு, முழுத் தெளிவுத்திறன். தனி GPU தேவைப்படும்.',
    },
    balanced: {
      name: 'சமநிலை',
      blurb: 'பாதித் தெளிவுத்திறனில் மென்மையான நிழல்கள். இதுவே இயல்புநிலை.',
    },
    safe: {
      name: 'பாதுகாப்பு',
      blurb: 'பின்செயலாக்கம் இல்லை, கூர்மையான நிழல்கள். மடிக்கணினிகளுக்கும் பழைய GPU அட்டைகளுக்கும் ஏற்றது.',
    },
  } satisfies Record<QualityId, { name: string; blurb: string }>,

  /**
   * What each key does. The key caps are written in the components and stay as
   * printed on the keys (W A S D, H, V, E, R); Space is the one key named in
   * words, and Tamil names it இடைவெளி.
   */
  controls: {
    space: 'இடைவெளி',
    drive: 'ஓட்டுதல்',
    handbrake: 'கைப்பிரேக்',
    horn: 'ஒலிப்பான்',
    changeView: 'காட்சியை மாற்றுதல்',
    openProject: 'திட்டத்தைத் திறத்தல்',
    openChapter: 'அத்தியாயத்தைத் திறத்தல்',
    reset: 'மீட்டமைத்தல்',
  },

  /**
   * Phones and tablets: the on-screen controls, and the list that takes the
   * key list's place. Horn, view and reset reuse the names under `controls`.
   */
  touch: {
    /** The pad under the left thumb, named for screen readers. */
    steer: 'திசைதிருப்பல்',
    /** Printed on the two pedals, which makes it their names too. */
    gas: 'முடுக்கி',
    brake: 'பிரேக்',
    /** [control, what it does], in the order they sit on the screen. */
    hints: [
      ['திசைதிருப்பல்', 'இடமோ வலமோ நகர்த்துங்கள்'],
      ['முடுக்கி', 'ஓட்ட அழுத்திப் பிடியுங்கள்'],
      ['பிரேக்', 'நிறுத்த அழுத்திப் பிடியுங்கள்; நின்றதும் பின்னோக்கிச் செல்லும்'],
      ['பொத்தான்கள்', 'ஒலிப்பான், காட்சி, மீட்டமைத்தல்'],
    ],
  },

  /** Shown while the physics engine and the renderer download. */
  loading: 'இயந்திரம் சூடாகிறது',

  /** The mute button once driving. It names the state it is in, not the one it leads to. */
  sound: {
    on: 'ஒலி உண்டு',
    muted: 'ஒலி இல்லை',
  },

  hud: {
    next: (position: number, total: number) => `அடுத்து · ${total}இல் ${position}`,
    allFound: (total: number) => `${total} இடங்களும் கண்டுபிடிக்கப்பட்டன`,
    allDone: 'விரும்பும் வரை சுற்றி ஓட்டுங்கள்.',
    allWork: 'எல்லாப் படைப்புகளையும் பாருங்கள்',
    distance: (metres: number) => `${metres} மீ`,
    speedUnit: 'கி.மீ/மணி',
    /** How long a full day and night takes, in real minutes. */
    dayLength: (minutes: number) => `${minutes} நிமிடத்தில் ஒரு நாள்`,
    timeOfDay: 'நாளின் நேரம்',
    clockHolding: 'நேரம் நிற்கிறது',
    clockRunning: 'நேரம் ஓடுகிறது',
    open: 'திறக்க E விசையை அழுத்துங்கள்',
    /** The same link on a touch screen, where there is no E to press: a button that says what it does. */
    openTouch: 'திறங்கள்',
  },

  reducedMotion: {
    heading: 'இந்தப் பக்கம் முழுக்க முழுக்க இயக்கம்தான்',
    body: 'உங்கள் சாதன அமைப்புகள் “இயக்கத்தைக் குறை” என்று கேட்கின்றன. கார் ஓட்டும் விளையாட்டு என்றாலே கேமரா இடைவிடாமல் நகர்ந்துகொண்டே இருக்கும் — வெளியிடத் தகுந்த அமைதியான பதிப்பு எதுவும் இதற்கு இல்லை. இதில் இணைக்கப்பட்டுள்ள அனைத்தும் வழக்கமான பக்கங்களிலேயே உள்ளன.',
    seeWork: 'மாறாகப் படைப்புகளைப் பாருங்கள்',
  },

  contextLost: {
    heading: 'வரைகலைக்கு இடம் போதவில்லை',
    cause:
      'உங்கள் உலாவி 3D சூழலைக் கைவிட்டுவிட்டது. GPU-விடம் இருப்பதைவிட அதிகமாகக் கேட்கப்படும்போது உலாவி இப்படிச் செய்யும். எதுவும் பழுதாகவில்லை, எதுவும் தொலையவில்லை — இங்கிருந்து அப்படியே தொடர முடியாது, அவ்வளவுதான்.',
    turnedDown: (tier: string, accent: Wrap) => (
      <>வரைகலைத் தரம் {accent(tier)} என்ற நிலைக்குக் குறைக்கப்பட்டுள்ளது. மீண்டும் தொடங்கினால் தாக்குப்பிடிக்கும் என்று எதிர்பார்க்கலாம்.</>
    ),
    restart: 'மீண்டும் தொடங்குங்கள்',
  },

  /** When the scene's code fails to download after Start. Only a reload fetches it again. */
  downloadFailed: {
    heading: 'காட்சியின் பதிவிறக்கம் முழுமையடையவில்லை',
    body: 'அதன் ஒரு பகுதி வந்து சேரவே இல்லை, அதனால் தொடங்க முடியாது. பக்கத்தை மீண்டும் ஏற்றினால், அது மறுபடியும் பதிவிறக்கப்படும்.',
    reload: 'பக்கத்தை மீண்டும் ஏற்றுங்கள்',
  },
};
