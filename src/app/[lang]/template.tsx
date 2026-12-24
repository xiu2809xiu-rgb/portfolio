'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

/**
 * Whether the page the browser opened has mounted yet.
 *
 * Module state, not React state, because it has to outlive the component: a
 * template is unmounted and mounted again on every navigation, and only the
 * very first mount — the one hydrating the server's HTML — is different.
 */
let documentMounted = false;

/**
 * Route transition wrapper.
 *
 * `template.tsx` rather than `layout.tsx` on purpose: Next remounts a template on
 * every navigation, which is exactly what gives each route a fresh enter
 * animation. A layout persists, so the animation would run once and never again.
 *
 * The movement is small and quick — 12px over 0.4s. Awwwards juries reward
 * "continuous, directed" transitions, but a portfolio is read, not watched, and
 * a long curtain between pages becomes a tax the second time someone navigates.
 *
 * Only navigations inside the site animate. The page a visitor arrives on is
 * drawn as it is in the server's HTML, at full opacity from the first paint.
 * It used to fade in like the others, and the fade could only start once the
 * scripts had loaded and the page had hydrated: on a mid-range phone that
 * left the server's finished page invisible for one to three seconds after the
 * browser could have painted it. Server and hydration both see the first mount
 * as the first, so both render the same visible element and nothing
 * mismatches; every later mount starts from the faded, lowered state.
 *
 * Reduced motion is honoured in CSS, not here: `.route-enter` is pinned to its
 * finished state under `prefers-reduced-motion` (globals.css), so those visitors
 * get each new page at once.
 *
 * This used to return the children without the wrapper when the preference was
 * set. The preference is only known once the page has hydrated, so the wrapper
 * was rendered, hydrated and then taken away — and taking away an element this
 * high in the tree unmounts everything under it. For exactly the visitors who
 * asked for less movement, the whole page was torn down and built a second time,
 * every client component mounting twice. The element must be the same on both
 * sides of hydration; only how it looks may differ.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  // Read once per mount: a re-render must not turn the arrival into a transition.
  const [arriving] = useState(() => !documentMounted);

  useEffect(() => {
    documentMounted = true;
  }, []);

  return (
    <motion.div
      className="route-enter"
      initial={arriving ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}
