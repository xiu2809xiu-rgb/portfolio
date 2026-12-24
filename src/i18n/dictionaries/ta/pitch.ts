import type { PitchStrings } from '../pitch';

/*
  /pitch, apart from the fifty lines (`content/ta/hard-sell.ts`), in Tamil as
  written in Singapore.

  The page's name is சுய விளம்பரம் — self-promotion — and the slider runs from
  இன்னும் அடக்கமாக ("more restrained") to இன்னும் அதிரடியாக ("more full-on").
  Tamil has no capital letters, so nothing here can get louder by being set in
  upper case; the volume is in the wording.

  The ghost word behind the line is set at a quarter of the screen's width, so
  it has to be short: பணி ("work, a post") stands in for HIRE — the noun at
  the root of பணியமர்த்துங்கள் ("hire"), which the loud lines shout in full.
  The stamp is பணிக்குத் தயார் ("ready for work"), above the year.
*/

export const ta: PitchStrings = {
  meta: {
    title: 'சுய விளம்பரம்',
    /** The quote is the end of the first line in `content/ta/hard-sell.ts`, word for word. */
    description:
      'ஒரு நகர்த்தி, ஐம்பது நிலைகள் — “அதற்கென்ன?” என்பதிலிருந்து முழு மூச்சாகக் கத்தும் ஒரு பக்கம் வரை. இதிலுள்ள ஒவ்வொரு கூற்றும் உண்மை; மாறுவது சத்தம் மட்டுமே.',
  },

  /** The way out, which this route has to bring itself — it covers the header. */
  backToSite: 'தளத்துக்குத் திரும்புங்கள்',

  /** Pinned above the line once things warm up. */
  badge: 'முதலிடம் · NYP × AWS ஹேக்கத்தான் 2026',
  /** The huge faint word behind the line at the loud end. Decorative. */
  ghost: 'பணி',
  /** The rubber stamp, above the year. */
  stamp: 'பணிக்குத் தயார்',
  emailMe: 'எனக்கு மின்னஞ்சல் அனுப்புங்கள்',
  /** Accessible name of a project reel flying past. */
  reel: (project: string) => `${project} திட்ட அலசல்`,

  slider: {
    label: (max: number) =>
      `Richie தன்னை எவ்வளவு தீவிரமாக விளம்பரப்படுத்த வேண்டும்? 1 மிகக் குறைவு, ${max} மிக அதிகம்.`,
    /** What a screen reader announces as the slider moves: "50இல் 12: …". */
    value: (level: number, max: number, line: string) => `${max}இல் ${level}: ${line}`,
    less: 'இன்னும் அடக்கமாக',
    more: 'இன்னும் அதிரடியாக',
  },
};
