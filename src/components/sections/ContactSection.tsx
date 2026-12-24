'use client';

import { Link } from '@/i18n/Link';
import { ArrowUpRight, Download } from 'lucide-react';
import { Reveal } from '@/components/common/Reveal';
import { profileContent } from '@/content/localized/profile';
import { commonDict } from '@/i18n/dictionaries/common';
import { sectionsDict } from '@/i18n/dictionaries/sections';
import { useLocale, useT } from '@/i18n/LocaleProvider';
import type { Locale } from '@/i18n/config';
import { cn } from '@/lib/utils';
import { LanyardBadge } from './LanyardBadge';

/*
  The light serif italic is a Latin flourish. Chinese and Tamil have no italic,
  and neither script is in the serif, so there the accent is carried by the
  colour alone, as in the hero. It is also kept in one piece: Chinese may break
  between any two characters, and left to itself the heading wrapped as
  一起做点了不起的 / 东西, stranding the noun.
*/
const UPRIGHT_ACCENT: ReadonlySet<Locale> = new Set(['zh', 'ta']);

/*
  The heading's smallest size is lower in Tamil. Its last word, உருவாக்குவோம்,
  is 362px wide at 2.25rem: wider than the column on a 360px or a 390px phone,
  so it ran past the edge of the screen and was cut off there. At 1.75rem it is
  281px. Above about 400px wide the 7vw middle term takes over, as in the other
  languages.
*/
const HEADING_SIZE: Partial<Record<Locale, string>> = {
  ta: 'text-[clamp(1.75rem,7vw,4.25rem)]',
};

/**
 * Closing call to action, with the draggable ID badge alongside it.
 *
 * The badge replaced a WebGL grid background here rather than joining it: one
 * canvas per section keeps the live WebGL context count down, and a physics
 * badge carrying real contact details earns the slot more than an ambient
 * backdrop did.
 */
export function ContactSection() {
  const locale = useLocale();
  const t = useT(sectionsDict).contact;
  const { bookSession } = useT(commonDict).header;
  const { profile } = useT(profileContent);
  const accent = UPRIGHT_ACCENT.has(locale)
    ? 'inline-block text-lime'
    : 'font-serif font-light italic text-lime';

  return (
    <section id="contact" className="relative scroll-mt-24 overflow-hidden py-24 md:py-32">
      {/* Ambient wash, replacing the canvas that used to sit here. Both glows
          are centred outside the section, so each was brightest exactly where
          the section ends and stopped there in a hard line, against the
          testimonials above and the footer below. The mask fades the wash out
          at both ends instead. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_120%,rgba(180,255,57,0.10),transparent_60%),radial-gradient(ellipse_at_80%_-10%,rgba(57,255,216,0.07),transparent_55%)] [mask-image:linear-gradient(to_bottom,transparent,#000_12%,#000_85%,transparent)]"
      />

      <div className="wrap grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
        <div className="text-center lg:text-left">
          <Reveal>
            <p className="eyebrow">{t.eyebrow('08')}</p>
            <h2
              /* The size goes first: tailwind-merge drops a line height that comes
                 before a font size, since a font size can carry its own. */
              className={cn(
                HEADING_SIZE[locale] ?? 'text-[clamp(2.25rem,7vw,4.25rem)]',
                'mt-5 font-heading font-extrabold leading-[1.02] tracking-[-0.03em] [overflow-wrap:anywhere]',
              )}
            >
              {t.heading((words) => (
                <span className={accent}>{words}</span>
              ))}
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted-foreground lg:mx-0">
              {t.lede}
            </p>
          </Reveal>

          <Reveal delay={0.12}>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <Link
                href="/book"
                className="group inline-flex items-center gap-2 rounded-full bg-lime px-7 py-4 font-mono text-xs uppercase tracking-widest text-black transition-transform hover:scale-[1.03]"
              >
                {bookSession}
                <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>

              <a
                href={profile.resume}
                download
                className="inline-flex items-center gap-2 rounded-full border border-hairline px-7 py-4 font-mono text-xs uppercase tracking-widest transition-colors hover:border-lime/40 hover:bg-lime/5"
              >
                <Download className="size-4" />
                {t.resume}
              </a>
            </div>
          </Reveal>

          <Reveal delay={0.2}>
            <ul className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 lg:justify-start">
              {profile.socials.map((social) => (
                <li key={social.href}>
                  <a
                    href={social.href}
                    className="link-underline font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground"
                    {...(social.external
                      ? { target: '_blank', rel: 'noreferrer noopener' }
                      : {})}
                  >
                    {social.label}
                  </a>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <LanyardBadge />
      </div>
    </section>
  );
}
