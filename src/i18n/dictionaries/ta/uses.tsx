import type { ReactNode } from 'react';
import type { UsesStrings } from '../uses';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

export const ta: UsesStrings = {
  meta: {
    title: 'Uses',
    description: 'The editor, stack, hardware, and keyboard shortcuts I actually use every day.',
  },

  /** The page heading. `accent` wraps the words set in the lime gradient. */
  heading: (accent: (text: string) => ReactNode): ReactNode => (
    <>What I {accent('actually use')}</>
  ),
};
