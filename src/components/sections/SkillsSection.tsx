import { Reveal } from '@/components/common/Reveal';
import { SectionHeading } from '@/components/common/SectionHeading';
import { resumeContent } from '@/content/localized/resume';
import { sectionsDict } from '@/i18n/dictionaries/sections';
import { getLocale } from '@/i18n/server';
import { iconFor } from './section-icons';

/**
 * Grouped technology list.
 *
 * The proficiency bars that used to sit here are gone: self-assessed percentages
 * are unverifiable and needed a disclaimer that conceded as much. What each of
 * these was actually used for is in the case studies, which is a better answer.
 */
export async function SkillsSection() {
  const locale = await getLocale();
  const t = sectionsDict[locale].skills;
  const { skillGroups } = resumeContent[locale];

  return (
    <section id="skills" className="scroll-mt-24 py-20 md:py-28">
      <div className="wrap">
        <SectionHeading index="02" title={t.title} description={t.description} />

        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skillGroups.map((group, index) => {
            const Icon = iconFor(group.icon);
            return (
              <Reveal as="li" key={group.name} delay={index * 0.06}>
                <div className="glass glass-hover flex h-full flex-col rounded-2xl p-6">
                  <Icon className="size-6 text-lime" strokeWidth={1.75} aria-hidden />
                  <h3 className="mt-3 font-heading text-lg font-bold tracking-tight">
                    {group.name}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">{group.blurb}</p>

                  <ul className="mt-4 flex flex-wrap gap-1.5">
                    {group.items.map((item) => (
                      <li
                        key={item}
                        className="rounded-full border border-hairline px-2.5 py-1 font-mono text-[0.65rem] text-muted-foreground"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
