import type { Locale } from '@/i18n/config';
import * as en from '../navigation';
import * as zh from '../zh/navigation';
import * as ms from '../ms/navigation';
import * as ta from '../ta/navigation';

/** `navigation.ts` in every language. See `localized/profile.ts` for the pattern. */
export const navigationContent: Record<Locale, typeof en> = { en, zh, ms, ta };
