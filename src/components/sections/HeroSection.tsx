'use client';

import dynamic from 'next/dynamic';
import { Fragment } from 'react';
import { Link } from '@/i18n/Link';
import { ArrowRight, ArrowUpRight, Download } from 'lucide-react';
import { InViewMount } from '@/components/common/InViewMount';
import { AvatarStage } from '@/components/three/AvatarStage';
import { profileContent } from '@/content/localized/profile';
import type { Locale } from '@/i18n/config';
import { commonDict } from '@/i18n/dictionaries/common';
import { homeDict } from '@/i18n/dictionaries/home';
import { useLocale, useT } from '@/i18n/LocaleProvider';
import { useStillness } from '@/lib/use-stillness';
import { cn } from '@/lib/utils';
import styles from './HeroSection.module.css';
import { RotatingWord } from './RotatingWord';

/* WebGL-heavy and useless during SSR, so it loads on the client only. */
const AuroraBeam = dynamic(() => import('@/components/react-bits/aurora-beam'), {
  ssr: false,
});

interface HeroSetting {
  /** Size, leading and tracking of the headline. */
  headline: string;
  /** The element that sets the hackathon apart in the sentence under the headline. */
  accent: string;
}

/*
  Where the two languages cannot share the hero's type.

  Chinese runs a size smaller with more leading. Every character fills its whole
  square, so at the English size a line overruns the column beside the avatar —
  and, cut a character at a time, the overflow can strand a comma on a line of
  its own — while at 0.95 the lines touch.

  Each line enters whole. The last line is painted with `background-clip:
  text`, and splitting it into pieces that move on their own broke that in
  Chromium one way or another: as one inline-block per character the line
  painted nothing at all, and as a row of words the gradient ignored the
  words' fade and showed before the rest of the headline.

  Its accent is colour alone. Chinese has no italic, and a Song face dropped into
  a sans sentence reads as a font that failed to load rather than as emphasis.
  The accent is a link, underlined, so the 着重号 the site gives Chinese
  emphasis are left off it: dots under an underline read as noise.

  Malay is set like English: the same alphabet, words of much the same length.

  Tamil runs smaller still, with the most leading of the four. Its words are
  long — one word often carries what English spreads over three — and its vowel
  signs reach well above and below the letters, so at 0.95 one line's marks
  collide with the next. Like Chinese it has no italic, so its accent is colour.

  Every size also has a ceiling set by the screen's height (svh), which only
  bites on short screens: a laptop browser window, a phone held sideways. Sized
  by width alone, the headline pushed the buttons under the fold there. Under
  500px of height, a phone on its side, the floor comes down as well, and the
  lines before the last share a row (SHARE_ROW).
*/
const SETTING: Record<Locale, HeroSetting> = {
  en: {
    headline:
      'text-[clamp(2.5rem,min(9vw,12svh),5.5rem)] [@media(max-height:500px)]:text-[clamp(2rem,10svh,5.5rem)] leading-[0.95] tracking-[-0.03em]',
    accent: 'font-serif text-foreground',
  },
  zh: {
    headline:
      'text-[clamp(2.25rem,min(7.5vw,10svh),4.25rem)] [@media(max-height:500px)]:text-[clamp(1.75rem,9svh,4.25rem)] leading-[1.15]',
    accent: 'not-italic text-foreground [text-emphasis:none]!',
  },
  ms: {
    headline:
      'text-[clamp(2.5rem,min(9vw,12svh),5.5rem)] [@media(max-height:500px)]:text-[clamp(2rem,10svh,5.5rem)] leading-[0.95] tracking-[-0.03em]',
    accent: 'font-serif text-foreground',
  },
  ta: {
    headline:
      'text-[clamp(1.875rem,min(7vw,6.5svh),3.75rem)] [@media(max-height:500px)]:text-[clamp(1.5rem,7.5svh,3.75rem)] leading-[1.3]',
    accent: 'not-italic text-foreground',
  },
};

/*
  The outlined line: no fill, the stroke carries it. At 1px and 35% white the
  stroke came to 2.8:1 against the page, less over the aurora; at 1.5px and 65%
  it is about 7:1 and still reads as an outline beside the solid line above.
*/
const OUTLINED = 'text-transparent [-webkit-text-stroke:1.5px_rgb(233_236_239/0.65)]';

/*
  On a phone held sideways (under 500px of height), the headline's lines before
  the last share a row: "Full-stack developer," over "UX designer.". The width
  is there and the height is not. Where the two do not fit on one row, the
  second wraps under the first as before. Chinese has two lines, so it is
  unchanged.
*/
const SHARE_ROW = '[@media(max-height:500px)]:inline-block';

/** The treatment `homeDict.hero.headline` describes: plain, outlined, then the gradient. */
function lineTone(index: number, count: number): string {
  if (index === count - 1) return 'text-gradient-lime';
  return index === 0 ? '' : OUTLINED;
}

export function HeroSection() {
  const setting = SETTING[useLocale()];
  const t = useT(homeDict).hero;
  const { bookSession } = useT(commonDict).header;
  const { profile, heroRotation } = useT(profileContent);
  const still = useStillness();

  /*
    A phone held sideways (under 500px of height) gets a compact hero: it starts
    just under the header (64px tall below 768px wide, 80px above), its gaps
    close up, the headline's first lines share a row and the intro is set at
    the language's normal leading rather than its relaxed one. Set for an
    upright screen, the first button sat under the fold in Malay (by 12px at
    800x360) and in Tamil (by 19 to 51px at 915x412, 844x390 and 800x360).
  */
  return (
    <section
      id="hero"
      className="relative flex min-h-[100svh] items-center overflow-hidden pt-24 md:pt-[clamp(5.5rem,14svh,7rem)] max-md:[@media(max-height:500px)]:pt-18 md:[@media(max-height:500px)]:pt-21"
    >
      <div className="absolute inset-0 -z-10">
        {/* Unmounts once the hero scrolls away, freeing its WebGL context. */}
        <InViewMount rootMargin="200px">
          <div className={cn('size-full', styles.aurora)}>
            <AuroraBeam
              color="#b4ff39"
              midColor="#39ffd8"
              deepColor="#0b1f14"
              backgroundColor="#05070a"
              speed={0.35}
              sheets={3}
              amplitude={0.5}
              opacity={0.55}
              grain={0.06}
              adaptiveQuality
              targetFps={45}
              // Reduced motion: one still frame of it, drawn once.
              paused={still}
              className="size-full"
            />
          </div>
        </InViewMount>
        {/* Keeps the headline readable wherever the aurora happens to be bright. */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#05070a]/40 via-[#05070a]/55 to-[#05070a]" />
      </div>

      {/*
        On a short screen the text column is set from the top rather than
        centred on the avatar's taller column, so the buttons stay above the
        fold.
      */}
      <div className="wrap grid w-full items-center gap-12 pb-[clamp(2rem,9svh,5rem)] lg:grid-cols-[1.25fr_1fr] lg:gap-16 lg:[@media(max-height:800px)]:items-start">
        <div>
          <p
            className={cn(
              styles.eyebrow,
              'eyebrow mb-[clamp(0.75rem,3svh,1.5rem)] flex items-center gap-2 [@media(max-height:500px)]:mb-2',
            )}
          >
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-lime opacity-70" />
              <span className="relative inline-flex size-1.5 rounded-full bg-lime" />
            </span>
            {profile.role} · {profile.location}
          </p>

          <h1 className={`font-heading font-extrabold ${setting.headline}`}>
            {t.headline.map((line, index) => {
              const last = index === t.headline.length - 1;
              return (
                <Fragment key={line}>
                  {/* The space between lines that share a row. Between blocks it takes no room. */}
                  {index > 0 && !last ? ' ' : null}
                  <span
                    className={cn('block', !last && SHARE_ROW, styles.line, lineTone(index, t.headline.length))}
                  >
                    {line}
                  </span>
                </Fragment>
              );
            })}
          </h1>

          <p
            className={cn(
              styles.copy,
              'mt-[clamp(0.75rem,3.5svh,1.75rem)] max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[clamp(1rem,2.6svh,1.125rem)] [@media(max-height:500px)]:mt-2.5 [@media(max-height:500px)]:max-w-none [@media(max-height:500px)]:leading-normal',
            )}
          >
            {t.intro(
              (stop) => <RotatingWord words={heroRotation} after={stop} className="text-lime" />,
              (text) => (
                /*
                  The hackathon is the strongest thing on the page, and its case
                  study is five screens down: the same words, as a way there.
                */
                <Link
                  href="/work/smartrecap"
                  className="underline decoration-lime/50 decoration-1 underline-offset-[0.25em] transition-colors hover:decoration-lime"
                >
                  <em className={setting.accent}>{text}</em>
                </Link>
              ),
            )}
          </p>

          <div
            className={cn(
              styles.actions,
              'mt-[clamp(1rem,4.5svh,2.25rem)] flex flex-wrap items-center gap-3 [@media(max-height:500px)]:mt-3',
            )}
          >
            <Link
              href="/work"
              className="group inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3.5 font-mono text-xs uppercase tracking-widest text-black transition-transform hover:scale-[1.03]"
            >
              {t.viewWork}
              <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>

            <Link
              href="/book"
              className="group inline-flex items-center gap-2 rounded-full border border-hairline px-6 py-3.5 font-mono text-xs uppercase tracking-widest transition-colors hover:border-lime/40 hover:bg-lime/5"
            >
              {bookSession}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>

            <a
              href={profile.resume}
              download
              className="group inline-flex items-center gap-2 px-2 py-3.5 font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground"
            >
              <Download className="size-4" />
              <span className="link-underline">{t.resume}</span>
            </a>
          </div>
        </div>

        <div className={cn(styles.stage, 'flex justify-center lg:justify-end')}>
          <AvatarStage />
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-6 left-1/2 hidden -translate-x-1/2 md:block">
        <span className="font-mono text-[0.6rem] uppercase tracking-[0.3em] text-muted-foreground">
          {t.scroll}
        </span>
      </div>
    </section>
  );
}
