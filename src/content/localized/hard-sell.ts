import type { Locale } from '@/i18n/config';
import * as en from '../hard-sell';
import * as zh from '../zh/hard-sell';
import * as ms from '../ms/hard-sell';
import * as ta from '../ta/hard-sell';

/** `hard-sell.ts` in every language. See `localized/profile.ts` for the pattern. */
export const hardSellContent: Record<Locale, typeof en> = { en, zh, ms, ta };
