import type { Locale } from '@/i18n/config';
import * as en from '../uses';
import * as zh from '../zh/uses';
import * as ms from '../ms/uses';
import * as ta from '../ta/uses';

/** `uses.ts` in every language. See `localized/profile.ts` for the pattern. */
export const usesContent: Record<Locale, typeof en> = { en, zh, ms, ta };
