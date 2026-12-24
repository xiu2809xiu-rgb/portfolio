import type { Metadata } from 'next';
import Image from 'next/image';
import { Link } from '@/i18n/Link';
import { ArrowUpRight, Trophy } from 'lucide-react';
import { Reveal } from '@/components/common/Reveal';
import { MetricValue } from '@/components/work/MetricValue';
import { projectsContent } from '@/content/localized/projects';
import type { Locale } from '@/i18n/config';
import { workDict } from '@/i18n/dictionaries/work';
import { getLocale, pageMetadata } from '@/i18n/server';
import { nameGap, projectName } from '@/lib/project-name';
import { cn } from '@/lib/utils';

/*
  Tamil names its projects in the longest words on the site, so three settings
  here are Tamil's alone.

  · The heading's smallest size is 1.5rem rather than 2.25rem, and below about
    515px it follows the screen's width. Its gradient phrase ran 19px off a
    320px screen.
  · A card's title is a size smaller on a phone. இணையமின்றியும் is 266px at
    1.5rem, and beside the arrow a 360px phone leaves its title 236px.
  · From 1024px a card is split in two, and its half fits four metrics only
    about 82px apiece until the screen reaches 1280. Tamil labels such as
    பங்கேற்பாளர்கள் are wider than that, and ran into the next metric, so
    there they sit two to a row.
*/
const HEADING_SIZE: Partial<Record<Locale, string>> = {
  ta: 'text-[clamp(1.5rem,7vw,4.5rem)]',
};
const CARD_TITLE_SIZE: Partial<Record<Locale, string>> = {
  ta: 'text-xl sm:text-3xl',
};
const METRIC_COLUMNS: Partial<Record<Locale, string>> = {
  ta: 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4',
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = workDict[locale].meta;

  return pageMetadata(locale, '/work', t);
}

export default async function WorkPage() {
  const locale = await getLocale();
  const t = workDict[locale];
  const { projects } = projectsContent[locale];

  return (
    <div className="wrap pb-24 pt-32 md:pt-40">
      <header className="max-w-3xl">
        <p className="eyebrow">~/richie/work</p>
        <h1
          className={cn(
            'mt-4 font-heading font-extrabold leading-[1.02] tracking-[-0.03em]',
            HEADING_SIZE[locale] ?? 'text-[clamp(2.25rem,7vw,4.5rem)]',
          )}
        >
          {t.index.heading((words) => (
            <span className="text-gradient-lime">{words}</span>
          ))}
        </h1>
        <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t.index.lede}
        </p>
      </header>

      <ul className="mt-16 space-y-6">
        {projects.map((project, index) => (
          <Reveal as="li" key={project.slug} delay={index * 0.08}>
            {/*
              One column stated outright below lg. Left implicit, it is as wide
              as the longest word in the card, and in Tamil that made it wider
              than the card itself, which cut the text off at the right edge.
            */}
            <Link
              href={`/work/${project.slug}`}
              className="group glass glass-hover grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-3xl lg:grid-cols-[1.1fr_1fr]"
            >
              <div
                className={cn(
                  'relative overflow-hidden bg-black/40 lg:min-h-[22rem]',
                  // A screenshot needs a shape to fill; the stand-in sizes itself.
                  project.screenshots.length ? 'aspect-[16/10] lg:aspect-auto' : null,
                )}
              >
                {project.screenshots.length ? (
                  <>
                    {/*
                      The frame is narrower than the 2.09:1 capture, so the crop
                      keeps the top left, where each screenshot carries its
                      product's name. Centred, it read "nk" for Singink and "YP
                      Table Tennis".
                    */}
                    <Image
                      src={project.screenshots[0].src}
                      alt={projectName(project)}
                      fill
                      sizes="(max-width: 1024px) 100vw, 55vw"
                      className="origin-top-left object-cover object-top-left transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                      priority={index === 0}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#05070a]/80 via-transparent to-transparent" />
                  </>
                ) : (
                  /*
                    No screenshots yet. Repeating the name here read as a
                    placeholder, since the heading beside it already says it,
                    so the frame shows what the text does not: the stack, under
                    the index set large, as the home carousel's cards do. It is
                    hidden from screen readers, which would otherwise hear a
                    list of technologies as the start of the link's name.
                  */
                  <div
                    aria-hidden
                    className="flex size-full flex-col justify-between gap-10 bg-[radial-gradient(ellipse_at_30%_20%,rgba(180,255,57,0.10),transparent_60%)] p-6 sm:p-8"
                  >
                    <span className="font-heading text-7xl font-black leading-none text-lime/20 lg:text-8xl">
                      {project.index}
                    </span>
                    <div>
                      <p className="eyebrow">{t.caseStudy.builtWith}</p>
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {project.stack.map((tech) => (
                          <li
                            key={tech}
                            className="rounded-full border border-lime/20 px-2.5 py-1 font-mono text-[0.65rem] uppercase tracking-widest text-muted-foreground"
                          >
                            {tech}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {project.award ? (
                  <span className="absolute left-5 top-5 inline-flex items-center gap-1.5 rounded-full border border-lime/50 bg-lime/15 px-3 py-1 font-mono text-[0.62rem] uppercase tracking-widest text-lime backdrop-blur">
                    <Trophy className="size-3" />
                    {project.award}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-col justify-center p-7 sm:p-10">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono text-xs text-lime">{project.index}</span>
                  <span className="font-mono text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                    {project.role}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 font-mono text-[0.6rem] uppercase tracking-widest text-success">
                    <span className="size-1.5 rounded-full bg-success" />
                    {project.status === 'completed' ? t.status.completed : t.status.inProgress}
                  </span>
                </div>

                <h2
                  className={cn(
                    'mt-3 flex items-start gap-2 font-heading font-extrabold tracking-tight',
                    CARD_TITLE_SIZE[locale] ?? 'text-2xl sm:text-3xl',
                  )}
                >
                  {/* A word too long for the narrowest phones breaks rather than run out of the card. */}
                  <span className="wrap-anywhere">
                    {project.title}
                    {nameGap(project.title, project.titleAccent)}
                    <span className="text-lime">{project.titleAccent}</span>
                  </span>
                  <ArrowUpRight className="mt-1.5 size-5 shrink-0 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-lime" />
                </h2>

                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {project.module}
                  {project.term ? ` · ${project.term}` : ''}
                </p>
                {project.team ? (
                  <p className="mt-1 font-mono text-xs text-muted-foreground">{project.team}</p>
                ) : null}

                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  {project.summary}
                </p>

                <ul
                  className={cn(
                    'mt-6 grid gap-4 border-t border-hairline pt-5',
                    METRIC_COLUMNS[locale] ?? 'grid-cols-2 sm:grid-cols-4',
                  )}
                >
                  {project.metrics.map((metric) => (
                    <li key={metric.label}>
                      <p className="font-heading text-lg font-extrabold text-lime">
                        <MetricValue metric={metric} unitClassName="text-[0.65em]" />
                      </p>
                      {/* A label word wider than its column, as Tamil's are on a 320px phone, breaks rather than run into the next. */}
                      <p className="mt-0.5 font-mono text-[0.58rem] uppercase tracking-wider text-muted-foreground wrap-break-word">
                        {metric.label}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </Link>
          </Reveal>
        ))}
      </ul>
    </div>
  );
}
