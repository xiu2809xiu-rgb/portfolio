'use client';

import { useEffect, useRef, useState } from 'react';
import { useBarePathname } from '@/i18n/LocaleProvider';

/**
 * The three-layer cursor from the original site, rebuilt for React.
 *
 * Ported verbatim in behaviour from the old `index.html`:
 *
 *   .cur    16px lime dot, mix-blend-mode: difference, follows at 0.2 lerp,
 *           grows to 60px at 0.6 opacity over anything interactive
 *   .cur-t  40px outlined ring trailing at 0.08, grows to 80px and fades its
 *           border on hover
 *   .cur-g  300px radial glow drifting behind the content at 0.04
 *
 * Three things differ from the original, all deliberate:
 *
 * 1. Hover state is detected by delegation on `document` rather than by binding
 *    listeners to every element once at load. The original bound them a single
 *    time, so anything rendered afterwards never triggered the grow — which on a
 *    React site would be most of the page.
 * 2. It renders nothing at all for coarse pointers or reduced-motion, instead of
 *    hiding with CSS, so their machines never run the animation loop.
 * 3. Nothing shows, and the system pointer is not hidden, until the mouse first
 *    moves; the layers then appear exactly where it is. Starting them in the
 *    middle of the screen left a stray dot over the hero for anyone whose
 *    mouse was still, with no pointer anywhere, and the first move drew all
 *    three across the page from the centre. The same happens again whenever
 *    the pointer comes back into the window.
 */

/** Anything that should make the dot grow. */
const INTERACTIVE = 'a, button, [role="button"], input, textarea, select, summary, .hov';

/*
  Routes that take over the whole viewport and bring their own pointer language.
  The custom cursor is a decoration for reading pages; over a driving game or a
  page whose whole point is a slider you drag, it is a stray dot floating on top
  of the thing you are trying to use.
*/
const FULL_SCREEN_ROUTES = ['/drive', '/pitch'];

export function CursorLayer() {
  // Without the language prefix, so `/zh/drive` is recognised as `/drive`.
  const pathname = useBarePathname();
  const [enabled, setEnabled] = useState(false);
  /*
    The route is part of whether the cursor runs, not only of whether it is
    drawn: arriving on /pitch from another page has to stop the loop and give
    the system pointer back, or the page is left with no pointer at all.
  */
  const active = enabled && !FULL_SCREEN_ROUTES.some((route) => pathname.startsWith(route));

  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pointer = window.matchMedia('(pointer: fine)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-width: 769px)');

    const sync = () => setEnabled(pointer.matches && wide.matches && !motion.matches);
    sync();

    for (const query of [pointer, motion, wide]) query.addEventListener('change', sync);
    return () => {
      for (const query of [pointer, motion, wide]) query.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    if (!active) return;

    const dot = dotRef.current;
    const ring = ringRef.current;
    const glow = glowRef.current;
    if (!dot || !ring || !glow) return;

    let mouseX = 0;
    let mouseY = 0;
    let dotX = 0;
    let dotY = 0;
    let ringX = 0;
    let ringY = 0;
    let glowX = 0;
    let glowY = 0;
    // Whether the layers are placed and showing; false until the pointer moves.
    let tracking = false;

    const setVisible = (visible: boolean) => {
      for (const node of [dot, ring, glow]) node.style.opacity = visible ? '' : '0';
    };

    // The original set left/top; transform keeps the work on the compositor.
    let frame = 0;
    const draw = () => {
      dot.style.transform = `translate(${dotX}px, ${dotY}px) translate(-50%, -50%)`;
      ring.style.transform = `translate(${ringX}px, ${ringY}px) translate(-50%, -50%)`;
      glow.style.transform = `translate(${glowX}px, ${glowY}px) translate(-50%, -50%)`;
    };
    const tick = () => {
      dotX += (mouseX - dotX) * 0.2;
      dotY += (mouseY - dotY) * 0.2;
      ringX += (mouseX - ringX) * 0.08;
      ringY += (mouseY - ringY) * 0.08;
      glowX += (mouseX - glowX) * 0.04;
      glowY += (mouseY - glowY) * 0.04;
      draw();
      frame = requestAnimationFrame(tick);
    };

    const onMove = (event: MouseEvent) => {
      mouseX = event.clientX;
      mouseY = event.clientY;
      if (tracking) return;

      // First sight of the pointer: put all three layers on it, no glide.
      tracking = true;
      dotX = ringX = glowX = mouseX;
      dotY = ringY = glowY = mouseY;
      draw();
      setVisible(true);
      // Only hide the system pointer once the custom one is there to replace it.
      document.documentElement.classList.add('has-custom-cursor');
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const setHover = (hovering: boolean) => {
      dot.classList.toggle('is-hover', hovering);
      ring.classList.toggle('is-hover', hovering);
    };

    const onOver = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.(INTERACTIVE)) setHover(true);
    };
    const onOut = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.(INTERACTIVE)) setHover(false);
      // Left the window: hide, and place afresh wherever the pointer comes back.
      if (!event.relatedTarget) {
        tracking = false;
        setVisible(false);
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    document.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mouseout', onOut, true);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseover', onOver, true);
      document.removeEventListener('mouseout', onOut, true);
      document.documentElement.classList.remove('has-custom-cursor');
    };
  }, [active]);

  if (!active) return null;

  // Transparent until the pointer is seen (see note 3 above).
  return (
    <>
      <div ref={dotRef} className="cur" style={{ opacity: 0 }} aria-hidden="true" />
      <div ref={ringRef} className="cur-t" style={{ opacity: 0 }} aria-hidden="true" />
      <div ref={glowRef} className="cur-g" style={{ opacity: 0 }} aria-hidden="true" />
    </>
  );
}
