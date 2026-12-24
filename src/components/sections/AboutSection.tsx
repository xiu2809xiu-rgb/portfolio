'use client';

import dynamic from 'next/dynamic';
import { MapPin } from 'lucide-react';
import BlurHighlight from '@/components/react-bits/blur-highlight';
import { Reveal } from '@/components/common/Reveal';
import { SectionHeading } from '@/components/common/SectionHeading';
import { profileContent } from '@/content/localized/profile';
import { homeDict } from '@/i18n/dictionaries/home';
import { useT } from '@/i18n/LocaleProvider';

const PixelReveal = dynamic(() => import('@/components/react-bits/pixel-reveal'), {
  ssr: false,
  loading: () => (
    <div className="aspect-[4/5] w-full animate-pulse rounded-2xl border border-hairline bg-white/[0.03]" />
  ),
});

/*
  The bio sharpens once and then stays sharp. BlurHighlight's own default
  re-blurs its text whenever less than half of it sits inside the middle 60% of
  the screen, which is most of the time a paragraph spends being read, and on a
  phone all of it: the whole Tamil bio is taller than that band, so it could
  never count as being in view.
*/
const BIO_REVEAL = { once: true, amount: 0.3 };

export function AboutSection() {
  const t = useT(homeDict).about;
  const { profile } = useT(profileContent);

  return (
    <section id="about" className="scroll-mt-24 py-20 md:py-28">
      <div className="wrap">
        <SectionHeading index="01" title={t.title} />

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,22rem)_1fr] lg:gap-16">
          <Reveal>
            {/*
              Capped below lg, where the column is the full width of the page: a
              4:5 portrait across a tablet would be taller than its screen.
            */}
            <div className="relative max-w-sm lg:max-w-none">
              {/*
                The ratio is what gives the box a height. Its only child is the
                canvas, which is absolutely positioned, so without one the box
                collapses to nothing, the reveal never fires and the photo is
                never even requested. 4:5 is also the loading placeholder's
                shape, so nothing moves when the canvas replaces it.
              */}
              <PixelReveal
                imageSrc={profile.photo}
                width="100%"
                height="auto"
                gridSize={26}
                transitionColor="#b4ff39"
                duration={1.1}
                direction="up"
                autoTrigger
                triggerOnce
                borderRadius={16}
                className="aspect-[4/5] w-full"
              />
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-hairline bg-black/60 px-3 py-1.5 font-mono text-[0.6rem] uppercase tracking-widest backdrop-blur">
                <MapPin className="size-3 text-lime" />
                {profile.location}
              </span>
            </div>
          </Reveal>

          <div>
            <Reveal delay={0.1}>
              {/*
                One BlurHighlight per paragraph. It flattens whatever it is given
                into a single run of text, so the bio handed over whole read as
                one block of nine lines. Each highlight phrase sits inside one
                paragraph in every language, so every paragraph is given the
                whole list and finds its own.
              */}
              <div className="space-y-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
                {profile.bio.map((paragraph) => (
                  <p key={paragraph}>
                    <BlurHighlight
                      highlightedBits={t.highlights}
                      highlightColor="rgba(180,255,57,0.22)"
                      blurAmount={3}
                      inactiveOpacity={0.45}
                      viewportOptions={BIO_REVEAL}
                    >
                      {paragraph}
                    </BlurHighlight>
                  </p>
                ))}
              </div>
            </Reveal>

            <Reveal delay={0.25}>
              <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-hairline pt-7 sm:grid-cols-4">
                {profile.facts.map((fact) => (
                  <div key={fact.label}>
                    <dt className="eyebrow">{fact.label}</dt>
                    <dd className="mt-1.5 text-sm font-medium">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>

            <Reveal delay={0.3}>
              <div className="mt-8">
                <p className="eyebrow mb-3">{t.exploring}</p>
                <ul className="flex flex-wrap gap-2">
                  {profile.exploring.map((topic) => (
                    <li
                      key={topic}
                      className="rounded-full border border-aqua/25 bg-aqua/[0.06] px-3 py-1.5 font-mono text-[0.68rem] text-aqua"
                    >
                      {topic}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
