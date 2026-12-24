import type { Locale } from '@/i18n/config';
import * as en from '../drive-world';
import * as zh from '../zh/drive-world';
import * as ms from '../ms/drive-world';
import * as ta from '../ta/drive-world';

/**
 * `drive-world.ts` in every language. See `localized/profile.ts` for the pattern.
 *
 * For whatever prints a district's name or blurb. The 3D components want the
 * geometry and the in-world signage, which is the same in every language, and
 * import `@/content/drive-world` directly.
 */
export const driveWorldContent: Record<Locale, typeof en> = { en, zh, ms, ta };
