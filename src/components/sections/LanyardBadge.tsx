'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { homeDict } from '@/i18n/dictionaries/home';
import { useT } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';
import { hasWebGL } from './webgl';

/**
 * Rapier ships a WebAssembly physics engine, so this is the heaviest component on
 * the site by a wide margin. It loads only on the client, and only once the
 * badge is actually near the viewport.
 */
const Lanyard = dynamic(() => import('@/components/react-bits/lanyard'), { ssr: false });

const FRONT = '/img/lanyard/badge-front.png';
const BACK = '/img/lanyard/badge-back.png';

/**
 * Draggable ID badge on a lanyard.
 *
 * Only rendered for fine-pointer devices that have not asked for reduced motion.
 * On touch, dragging a physics object competes with scrolling — and the WASM
 * download is a real cost on mobile data — so those visitors get the same badge
 * as a still image instead. Same content either way, no dead space. A browser
 * without WebGL gets the still image too: the canvas could draw nothing, and
 * left the column empty beside the heading.
 */
export function LanyardBadge({ className }: { className?: string }) {
  const t = useT(homeDict).badge;
  const hostRef = useRef<HTMLDivElement>(null);
  const [interactive, setInteractive] = useState(false);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const pointer = window.matchMedia('(pointer: fine)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-width: 768px)');

    /* WebGL is asked about last: the other answers cost nothing, and a context does. */
    const sync = () =>
      setInteractive(pointer.matches && wide.matches && !motion.matches && hasWebGL());
    sync();

    for (const query of [pointer, motion, wide]) query.addEventListener('change', sync);
    return () => {
      for (const query of [pointer, motion, wide]) query.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => setNear(entries[0]?.isIntersecting ?? false),
      { rootMargin: '300px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={hostRef}
      className={cn('relative h-[34rem] w-full sm:h-[38rem] lg:h-[44rem]', className)}
    >
      {interactive ? (
        near ? (
          <>
            {/*
              The strap hangs from a point above the canvas, so it used to begin
              at the canvas's top edge with a flat cut, in mid-air beside the
              heading. Fading the top of the canvas lets it come down out of
              nowhere instead. A mask does not change hit-testing, so the badge
              can still be grabbed anywhere.
            */}
            <div className="size-full [mask-image:linear-gradient(to_bottom,transparent,#000_12%)]">
              <Lanyard
                /*
                  Closer than the component's default. At 13 the badge sat small
                  in its container and the card text — which is a real name,
                  course and contact details — was too fine to read without
                  leaning in.
                */
                position={[0, 0, 10]}
                gravity={[0, -40, 0]}
                fov={20}
                transparent
                frontImage={FRONT}
                backImage={BACK}
                imageFit="cover"
              />
            </div>
            <p className="pointer-events-none absolute inset-x-0 bottom-0 text-center font-mono text-[0.62rem] uppercase tracking-[0.25em] text-muted-foreground">
              {t.dragHint}
            </p>
          </>
        ) : (
          <div className="grid size-full place-items-center">
            <div className="size-6 animate-spin rounded-full border-2 border-hairline border-t-lime" />
          </div>
        )
      ) : (
        <div className="grid size-full place-items-center">
          <Image
            src={FRONT}
            alt={t.alt}
            width={660}
            height={1000}
            className="h-full w-auto rounded-2xl border border-hairline object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
