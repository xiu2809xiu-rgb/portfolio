'use client';

import { SectionHeading } from '@/components/common/SectionHeading';
import { ScrollStack } from '@/components/react-bits/scroll-stack';
import { resumeContent } from '@/content/localized/resume';
import { sectionsDict } from '@/i18n/dictionaries/sections';
import { useT } from '@/i18n/LocaleProvider';
import { iconFor } from './section-icons';

/**
 * The working process, as a sticky card stack you scroll through.
 *
 * The five steps are inherently sequential, which is what ScrollStack is good at —
 * each card pins, then gives way to the next. Custom children rather than the
 * component's `items` prop: its built-in card face bottom-aligns short copy and
 * leaves most of the card empty, which read as a bug rather than a layout.
 *
 * The stack is rendered with the rest of the page, not loaded after it. It is
 * several screens of scrolling, and when it arrived late, in place of a 70vh
 * placeholder, the page grew by three screens underneath a jump that was
 * already on its way: the menu's Contact, from another page, stopped 2,700px
 * short, on Achievements.
 */
export function ProcessSection() {
  const t = useT(sectionsDict).process;
  const { processSteps } = useT(resumeContent);

  return (
    <section id="process" className="scroll-mt-24 pt-20 md:pt-28">
      <div className="wrap">
        <SectionHeading index="05" title={t.title} description={t.description} />
      </div>

      <ScrollStack
        variant="stack"
        /*
          Three quarters of a screen of scrolling per step from md up, half a
          screen on a phone. Three quarters made the five steps 4.3 screens
          long there, the longest stretch of a 23-screen page, and a swipe on
          a phone travels further than a wheel notch does.
        */
        scrollLength={0.75}
        className="[--scroll-stack-length:0.5] md:[--scroll-stack-length:0.75]"
        peek={26}
        scaleStep={0.045}
        blur={2}
        dim={0.25}
        cardWidth={860}
        cardHeight={0.52}
        /*
          The site header, the only header placed directly in the body. The
          stack measures it rather than going by the page's scroll padding,
          which adds a margin for anchor jumps on top of the header's height.
        */
        cover="body > header"
        borderRadius={24}
        perspective={1600}
        showProgress
        showCounter
        ariaLabel={t.stackLabel}
      >
        {processSteps.map((step) => {
          const Icon = iconFor(step.icon);
          return (
            <article
              key={step.index}
              className="flex size-full flex-col justify-between overflow-hidden rounded-3xl border border-hairline bg-[#0b0e13] p-8 sm:p-12"
            >
              <header className="flex items-start justify-between gap-6">
                <span className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-lime">
                  {t.step(step.index)}
                </span>
                <Icon className="size-9 shrink-0 text-aqua sm:size-12" strokeWidth={1.5} aria-hidden />
              </header>

              <div>
                <h3 className="font-heading text-3xl font-extrabold tracking-tight sm:text-5xl">
                  {step.title}
                </h3>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                  {step.body}
                </p>

                {/* The worked example. A step without one is just an assertion. */}
                {step.evidence ? (
                  <p className="mt-5 max-w-xl border-l-2 border-lime/40 pl-4 text-sm leading-relaxed text-foreground/80">
                    {step.evidence}
                  </p>
                ) : null}
              </div>

              {/* Progress rail: fills as the steps advance. The margin is the
                  least space above it: a card sized to its own text, the
                  tallest in the stack or any card in the list, has no spare
                  height for justify-between to put there. */}
              <div className="mt-5 flex items-center gap-1.5" aria-hidden>
                {processSteps.map((other) => (
                  <span
                    key={other.index}
                    className={
                      other.index <= step.index
                        ? 'h-0.5 w-8 rounded-full bg-lime'
                        : 'h-0.5 w-8 rounded-full bg-white/12'
                    }
                  />
                ))}
              </div>
            </article>
          );
        })}
      </ScrollStack>
    </section>
  );
}
