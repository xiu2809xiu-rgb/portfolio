'use client';

import { useEffect, useState } from 'react';
import { useStillness } from '@/lib/use-stillness';
import styles from './RotatingWord.module.css';

interface RotatingWordProps {
  words: readonly string[];
  /**
   * What follows every phrase in its sentence (a full stop), set in the
   * phrase's own box so it stays against the phrase. Left after the box, it
   * would sit where the longest phrase ends, a gap away from a shorter one.
   */
  after?: string;
  intervalMs?: number;
  /** Styles the phrases, not `after`, which keeps the sentence's own style. */
  className?: string;
}

/**
 * Cycles through a list of phrases in place.
 *
 * Rendered inline inside a sentence, as an inline grid with every phrase in its
 * one cell (RotatingWord.module.css): the box is always as wide as the widest
 * phrase, so the sentence around it never re-wraps as the phrase changes. Only
 * the current phrase is exposed to assistive technology.
 *
 * For reduced-motion visitors it shows the first phrase and stops.
 */
export function RotatingWord({ words, after, intervalMs = 2600, className }: RotatingWordProps) {
  const still = useStillness();
  /** How many times the phrase has changed; 0 until the first change. */
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    if (still || words.length <= 1) return;
    const timer = setInterval(() => setTurn((value) => value + 1), intervalMs);
    return () => clearInterval(timer);
  }, [words.length, intervalMs, still]);

  const current = turn % words.length;
  const previous = turn === 0 ? -1 : (turn - 1) % words.length;

  return (
    <span className="relative inline-grid max-w-full overflow-hidden align-bottom">
      {words.map((word, index) => (
        <span
          key={word}
          aria-hidden={index !== current}
          data-state={
            index === current ? (turn === 0 ? 'shown' : 'in') : index === previous ? 'out' : 'waiting'
          }
          className={styles.word}
        >
          <span className={className}>{word}</span>
          {after}
        </span>
      ))}
    </span>
  );
}
