import { ArrowUpRight } from 'lucide-react';
import { navigationContent } from '@/content/localized/navigation';
import { profileContent } from '@/content/localized/profile';
import type { Locale } from '@/i18n/config';
import { commonDict } from '@/i18n/dictionaries/common';
import { Link } from '@/i18n/Link';
import { LanguageLinks } from './LanguageLinks';

/*
  A footer link is a line of small text, under 20px tall; on a touch screen
  each one is given a full fingertip of height instead, with the lists' own
  spacing taken out so the columns do not grow by more than that. The
  underline sits on the label, not the taller box.
*/
const LIST = 'space-y-2.5 pointer-coarse:space-y-0';
const ITEM =
  'group inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground pointer-coarse:min-h-11';

/**
 * Takes the locale as a prop rather than reading it itself. The footer is
 * rendered by the root layout, which has already resolved the language and
 * must not throw — so it hands the answer down instead of each piece of chrome
 * asking again.
 */
export function SiteFooter({ locale }: { locale: Locale }) {
  const year = new Date().getFullYear();
  const t = commonDict[locale];
  const { asideNav, footerNav } = navigationContent[locale];
  const { profile } = profileContent[locale];

  return (
    <footer data-site-chrome className="relative mt-24 border-t border-hairline">
      <div className="wrap py-14">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Link
              href="/"
              className="font-heading text-lg font-extrabold tracking-tight pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
              aria-label={t.header.homeAria(profile.fullName)}
            >
              RICHIE<span className="text-lime">.</span>KOH
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {t.footer.blurb(profile.role, profile.location)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
            <nav aria-label={t.footer.navAria}>
              <h2 className="eyebrow mb-4">{t.footer.site}</h2>
              <ul className={LIST}>
                {footerNav.map((item) => (
                  <li key={item.href}>
                    {/*
                      The résumé is a PDF, not a page. Through next/link it was
                      prefetched as a route whenever the footer scrolled into
                      view, downloading the whole file on every page; as a
                      plain link it loads only when someone opens it.
                    */}
                    {item.external ? (
                      <a href={item.href} target="_blank" rel="noreferrer noopener" className={ITEM}>
                        <span className="link-underline">{item.label}</span>
                      </a>
                    ) : (
                      <Link href={item.href} className={ITEM}>
                        <span className="link-underline">{item.label}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>

            <div>
              <h2 className="eyebrow mb-4">{t.footer.elsewhere}</h2>
              <ul className={LIST}>
                {profile.socials.map((social) => (
                  <li key={social.href}>
                    <a
                      href={social.href}
                      className={ITEM}
                      {...(social.external
                        ? { target: '_blank', rel: 'noreferrer noopener' }
                        : {})}
                    >
                      <span className="link-underline">{social.label}</span>
                      {social.external ? (
                        <ArrowUpRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
                      ) : null}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/*
              Deliberately quiet. Neither of these is part of the portfolio;
              they are what you find if you go looking.
            */}
            <div>
              <h2 className="eyebrow mb-4">{t.footer.detours}</h2>
              <ul className={LIST}>
                {asideNav.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className={ITEM}>
                      <span className="link-underline">{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <nav aria-label={t.footer.languages}>
              <h2 className="eyebrow mb-4">{t.footer.languages}</h2>
              <LanguageLinks />
            </nav>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-hairline pt-6 font-mono text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>{t.footer.builtWith(year, profile.legalName)}</p>
          <p className="flex items-center gap-2">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-lime opacity-70" />
              <span className="relative inline-flex size-1.5 rounded-full bg-lime" />
            </span>
            {t.footer.available}
          </p>
        </div>
      </div>
    </footer>
  );
}
