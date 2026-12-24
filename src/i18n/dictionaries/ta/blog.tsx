import type { ReactNode } from 'react';
import type { BlogStrings } from '../blog';

/*
  The frame around the blog, in Tamil as written in Singapore. The posts are
  MDX files: `src/content/blog/ta/<slug>.mdx`.

  The section is வலைப்பதிவு; a post is a கட்டுரை, never a பதிவு, which this
  site keeps for records and registration. Reading time is "4 நிமிட வாசிப்பு",
  the number before the unit as in English. Previous and Next stand alone over
  a post's title, so they are the nouns முந்தையது and அடுத்தது.
*/

/** Wraps part of a sentence in whatever element the page styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: BlogStrings = {
  meta: {
    title: 'வலைப்பதிவு',
    description:
      'உருவாக்குவது பற்றிய குறிப்புகள் — நேர அட்டவணையிடலைச் சரியாகச் செய்வது, 3D செயல்திறன், பள்ளித் திட்டப்பணிகள் உண்மையில் கற்றுத்தருவது.',
  },

  index: {
    heading: (accent: Wrap): ReactNode => <>{accent('உருவாக்கத்தின்போது')} எழுதிய குறிப்புகள்</>,
    lede: 'சிரமப்பட்டுப் புரிந்துகொண்டவை; விவரங்கள் நினைவில் பசுமையாக இருக்கும்போதே எழுதி வைத்தவை. பெரும்பாலும் பிழைகள் பற்றியவை — படிக்கத் தகுந்த பகுதிகள் அவைதான்.',
    empty: 'இன்னும் கட்டுரைகள் இல்லை. விரைவில் மீண்டும் வந்து பாருங்கள்.',
  },

  readingTime: (minutes: number) => `${minutes} நிமிட வாசிப்பு`,
  draft: 'வரைவு',

  /**
   * For a post that has not been translated yet, which this site serves in
   * English rather than 404ing.
   */
  untranslated: {
    badge: 'ஆங்கிலத்தில்',
    notice: 'இந்தக் கட்டுரை தற்போது ஆங்கிலத்தில் மட்டுமே உள்ளது.',
  },

  post: {
    allWriting: 'எல்லாக் கட்டுரைகளும்',
    previous: 'முந்தையது',
    next: 'அடுத்தது',
    cta: 'இதைப் போன்ற ஒன்றில் பணியாற்றுகிறீர்களா, அல்லது இதைப் பற்றிக் கலந்து பேச விரும்புகிறீர்களா?',
  },
};
