import type { Metadata } from 'next';
import { driveDict } from '@/i18n/dictionaries/drive';
import { getLocale, localizedAlternates } from '@/i18n/server';
import { DriveClient } from './DriveClient';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = driveDict[locale].meta;

  return {
    title: t.title,
    description: t.description,
    alternates: localizedAlternates(locale, '/drive'),
    /*
      Not indexable while the vehicle physics is unfinished. The route works and is
      linked from nowhere, but a search engine finding a half-built toy on a
      portfolio being read by recruiters is a bad trade. Remove once it drives.
    */
    robots: { index: false, follow: false },
  };
}

/**
 * The playground route.
 *
 * Its own page rather than a section on the home page: a physics engine and a
 * renderer are a large thing to hand someone who came to read a CV. Only the
 * start card loads with the page. The scene, the physics engine, the car and
 * its model loader are a dynamic import in DriveClient, fetched when Start is
 * pressed. three and React Three Fiber still come with the start card, because
 * the day clock, the graphics tiers and the zone tracker it imports use them.
 *
 * Keep the start card's imports lean. The header links here from every page,
 * and those pages prefetch the route, so they fetch whatever it imports too.
 */
export default function DrivePage() {
  return <DriveClient />;
}
