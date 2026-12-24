import type { Metric } from '@/content/types';

/** A figure, a space, then a unit written as a word: "16.5 小时", "16.5 jam". */
const FIGURE_AND_UNIT = /^(\S+)\s+(\S.*)$/u;

interface MetricValueProps {
  metric: Metric;
  /** The unit word's size, relative to the figure's. */
  unitClassName: string;
}

/**
 * A metric's figure, with a unit written out as a word set smaller than it.
 *
 * Most values are numbers, or carry a sign such as the "+" of "12+" or the "h"
 * of "16.5h". Chinese, Malay and Tamil spell that one unit out as a word, and
 * the Tamil word, மணிநேரம், is wider than a metric's column at the figure's
 * size: on a case study it ran past its column, into the next metric, at
 * every width from 320 to 1024px. At the size of a unit rather than of a
 * number it fits, and it reads as the unit it is.
 */
export function MetricValue({ metric, unitClassName }: MetricValueProps) {
  const parts = typeof metric.value === 'string' ? FIGURE_AND_UNIT.exec(metric.value) : null;

  return (
    <>
      {parts ? (
        <>
          {parts[1]} <span className={unitClassName}>{parts[2]}</span>
        </>
      ) : (
        metric.value
      )}
      {metric.suffix ?? ''}
    </>
  );
}
