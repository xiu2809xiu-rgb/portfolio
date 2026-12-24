import Image from 'next/image';
import { Quote } from 'lucide-react';
import { Reveal } from '@/components/common/Reveal';
import { SectionHeading } from '@/components/common/SectionHeading';
import { resumeContent } from '@/content/localized/resume';
import { sectionsDict } from '@/i18n/dictionaries/sections';
import { getLocale } from '@/i18n/server';
import { cn } from '@/lib/utils';

export async function TestimonialsSection() {
  const locale = await getLocale();
  const t = sectionsDict[locale].testimonials;
  const { testimonials } = resumeContent[locale];
  /*
    One quote is set as a pull quote: larger, and as wide as a comfortable
    line rather than half of a two-column grid with nothing in the other half.
    The grid comes back when there is a second quote to fill it.
  */
  const single = testimonials.length === 1;

  return (
    <section id="testimonials" className="scroll-mt-24 py-20 md:py-28">
      <div className="wrap">
        <SectionHeading index="07" title={t.title} />

        <ul className={cn('grid grid-cols-1 gap-4', single ? 'max-w-3xl' : 'md:grid-cols-2')}>
          {testimonials.map((testimonial, index) => (
            <Reveal as="li" key={testimonial.name} delay={index * 0.1}>
              <figure
                className={cn(
                  'glass glass-hover flex h-full flex-col rounded-2xl',
                  single ? 'p-7 md:p-10' : 'p-7',
                )}
              >
                <Quote className="size-6 text-lime/50" aria-hidden />

                <blockquote
                  className={cn(
                    'mt-4 flex-1 text-foreground/90',
                    single ? 'text-xl leading-snug md:text-2xl' : 'text-base leading-relaxed',
                  )}
                >
                  {testimonial.quote}
                </blockquote>
                {/* Someone else's words, read in a language they did not write
                    them in, should say so. Empty — and absent — in English. */}
                {t.translationNote ? (
                  <p className="mt-3 font-mono text-[0.6rem] text-muted-foreground">
                    {t.translationNote}
                  </p>
                ) : null}

                <figcaption className="mt-6 flex items-center gap-3 border-t border-hairline pt-5">
                  {testimonial.avatar ? (
                    <Image
                      src={testimonial.avatar}
                      alt=""
                      width={44}
                      height={44}
                      className="size-11 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-full border border-hairline text-lg"
                      aria-hidden
                    >
                      {testimonial.emoji}
                    </span>
                  )}
                  <div>
                    <p className="text-sm font-semibold">{testimonial.name}</p>
                    <p className="font-mono text-[0.65rem] text-muted-foreground">
                      {testimonial.title}
                    </p>
                  </div>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
