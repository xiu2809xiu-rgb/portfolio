import type { Metadata } from 'next';
import Image from 'next/image';
import { Link } from '@/i18n/Link';
import { ArrowUpRight, Trophy } from 'lucide-react';
import { Reveal } from '@/components/common/Reveal';
import { projectsContent } from '@/content/localized/projects';
import { workDict } from '@/i18n/dictionaries/work';
import { getLocale, pageMetadata } from '@/i18n/server';
import { nameGap, projectName } from '@/lib/project-name';
import { cn } from '@/lib/utils';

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
        <h1 className="mt-4 font-heading text-[clamp(2.25rem,7vw,4.5rem)] font-extrabold leading-[1.02] tracking-[-0.03em]">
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
            <Link
              href={`/work/${project.slug}`}
              className="group glass glass-hover grid overflow-hidden rounded-3xl lg:grid-cols-[1.1fr_1fr]"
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

                <h2 className="mt-3 flex items-start gap-2 font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">
                  <span>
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

                <ul className="mt-6 grid grid-cols-2 gap-4 border-t border-hairline pt-5 sm:grid-cols-4">
                  {project.metrics.map((metric) => (
                    <li key={metric.label}>
                      <p className="font-heading text-lg font-extrabold text-lime">
                        {metric.value}
                        {metric.suffix ?? ''}
                      </p>
                      <p className="mt-0.5 font-mono text-[0.58rem] uppercase tracking-wider text-muted-foreground">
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
