import { cn } from '@/lib/utils';

interface SectionHeadingProps {
  /** Two-digit section number, e.g. "03". */
  index?: string;
  title: string;
  description?: string;
  className?: string;
  as?: 'h1' | 'h2';
}

/**
 * The numbered rule-and-title used at the top of every section.
 *
 * One component rather than repeated markup, so the vertical rhythm and the
 * hairline treatment stay identical everywhere.
 *
 * The title may break inside a word when a single word is wider than the line.
 * That only happens with the text enlarged: at 200% on a 390px phone the
 * one-word "Achievements" ran out to 485px, and a heading that cannot wrap
 * widens the whole page, so the browser zooms out and undoes the larger text
 * the reader asked for.
 *
 * The space before the hairline is drawn as the start of the hairline, not
 * left as a gap, so a long title can use it once the hairline has shrunk to
 * nothing. As a gap it kept 1rem empty beside the title even then, and on a
 * 320px phone the Tamil Process heading's பணியாற்றும், 241px wide, was split
 * across two lines to fit the 234px left.
 */
export function SectionHeading({
  index,
  title,
  description,
  className,
  as: Tag = 'h2',
}: SectionHeadingProps) {
  return (
    <div className={cn('mb-10 md:mb-14', className)}>
      <div className="flex items-center">
        {index ? <span className="eyebrow mr-4 shrink-0">{index}</span> : null}
        <Tag className="min-w-0 font-heading text-3xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-4xl md:text-5xl">
          {title}
        </Tag>
        <div className="h-px flex-1 bg-[linear-gradient(to_right,transparent_1rem,var(--color-hairline)_1rem,transparent)]" />
      </div>
      {description ? (
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}
