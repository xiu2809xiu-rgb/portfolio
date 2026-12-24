import type { Locale } from '@/i18n/config';
import * as en from '../reboot';
import * as zh from '../zh/reboot';
import * as ms from '../ms/reboot';
import * as ta from '../ta/reboot';

/** `reboot.ts` in every language. See `localized/profile.ts` for the pattern. */
export const rebootContent: Record<Locale, typeof en> = { en, zh, ms, ta };
