import type { Locale } from '@/i18n/config';
import * as en from '../resume';
import * as zh from '../zh/resume';
import * as ms from '../ms/resume';
import * as ta from '../ta/resume';

/** `resume.ts` in every language. See `localized/profile.ts` for the pattern. */
export const resumeContent: Record<Locale, typeof en> = { en, zh, ms, ta };
