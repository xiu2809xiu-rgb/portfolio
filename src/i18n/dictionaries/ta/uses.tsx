import type { ReactNode } from 'react';
import type { UsesStrings } from '../uses';

/*
  /uses, in Tamil as written in Singapore. The page is கருவிகள் ("tools"), as
  the Chinese calls it 工具: "Uses" has no Tamil counterpart that reads as a
  page name. The list itself is in `content/ta/uses.ts`.
*/

export const ta: UsesStrings = {
  meta: {
    title: 'கருவிகள்',
    description:
      'நான் ஒவ்வொரு நாளும் உண்மையில் பயன்படுத்தும் திருத்தி, தொழில்நுட்ப அடுக்கு, வன்பொருள், விசைப்பலகைக் குறுக்குவழிகள்.',
  },

  /** The page heading. `accent` wraps the words set in the lime gradient. */
  heading: (accent: (text: string) => ReactNode): ReactNode => (
    <>நான் {accent('உண்மையில் பயன்படுத்துபவை')}</>
  ),
};
