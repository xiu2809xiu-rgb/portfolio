import type { Locale } from '@/i18n/config';
import * as en from '../projects';
import * as zh from '../zh/projects';
import * as ms from '../ms/projects';
import * as ta from '../ta/projects';

/** `projects.ts` in every language. See `localized/profile.ts` for the pattern. */
export const projectsContent: Record<Locale, typeof en> = { en, zh, ms, ta };
