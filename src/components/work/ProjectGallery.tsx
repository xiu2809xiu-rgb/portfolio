'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Screenshot } from '@/content/types';
import { workDict } from '@/i18n/dictionaries/work';
import { useT } from '@/i18n/LocaleProvider';

interface ProjectGalleryProps {
  screenshots: readonly Screenshot[];
}

/**
 * Browser-chrome gallery with a keyboard-navigable lightbox.
 *
 * Written by hand rather than reaching for a carousel component: these are UI
 * screenshots that need to be read, so a fake address bar and a legible active
 * frame beat a 3D effect that distorts them.
 */
export function ProjectGallery({ screenshots }: ProjectGalleryProps) {
  const t = useT(workDict).gallery;
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  /** Where a one-finger touch on the lightbox began, to tell a swipe from a tap. */
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  /** Whether the reader has pinched into the lightbox to read a screenshot. */
  const [zoomed, setZoomed] = useState(false);

  const current = screenshots[active];

  const step = useCallback(
    (delta: number) => setActive((index) => (index + delta + screenshots.length) % screenshots.length),
    [screenshots.length],
  );

  useEffect(() => {
    if (!lightbox) return;

    /*
      Tab goes round the dialog's buttons and no further. Past the last one it
      used to reach the links on the page behind, under an overlay that hides
      them, so focus went where nobody could see it. A native modal <dialog>
      would hold focus by itself, but it draws in the top layer, above the
      site's own cursor, and with that cursor running the system pointer is
      hidden: over the lightbox there would be no pointer at all.
    */
    const keepFocusInside = (event: KeyboardEvent) => {
      const box = dialog.current;
      const buttons = box?.querySelectorAll<HTMLButtonElement>('button');
      if (!box || !buttons?.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      const inside = box.contains(document.activeElement);
      if (event.shiftKey && (!inside || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightbox(false);
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'Tab') keepFocusInside(event);
    };

    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [lightbox, step]);

  /*
    Focus goes into the dialog when it opens and back to the screenshot when it
    closes, so a keyboard or screen-reader user is not left on a page that is
    covered, and lands where they were afterwards.
  */
  useEffect(() => {
    if (!lightbox) return;
    closer.current?.focus({ preventScroll: true });
    const back = opener.current;
    return () => back?.focus({ preventScroll: true });
  }, [lightbox]);

  /*
    On a phone the lightbox shows a screenshot about 360px wide, so reading
    one means pinching into it, and then a one-finger drag has to move around
    the picture. Zoomed in, the browser may pan in every direction and a drag
    no longer steps to another screenshot; back at normal size, a sideways
    swipe steps again.

    Panning sideways brings back Chrome's gesture for Back: a drag that goes
    on past the left edge of the zoomed picture left the page. While the
    lightbox is open, the page's sideways overscroll is turned off, which is
    what that gesture starts from.
  */
  useEffect(() => {
    if (!lightbox) return;
    const root = document.documentElement;
    root.style.overscrollBehaviorX = 'none';
    const viewport = window.visualViewport;
    const onResize = () => setZoomed((viewport?.scale ?? 1) > 1.01);
    onResize();
    viewport?.addEventListener('resize', onResize);
    return () => {
      root.style.overscrollBehaviorX = '';
      viewport?.removeEventListener('resize', onResize);
    };
  }, [lightbox]);

  return (
    <>
      <figure className="overflow-hidden rounded-2xl border border-hairline bg-[#0b0e13]">
        <div className="flex items-center gap-2 border-b border-hairline px-4 py-3">
          <span className="size-2.5 rounded-full bg-[#ff5f56]" />
          <span className="size-2.5 rounded-full bg-[#ffbd2e]" />
          <span className="size-2.5 rounded-full bg-[#27c93f]" />
          <span className="ml-3 truncate rounded-md bg-white/[0.05] px-3 py-1 font-mono text-[0.65rem] text-muted-foreground">
            {current.url}
          </span>
        </div>

      {/* The source screenshots are 1909x915 (~2.09:1). Matching that exactly
          means the whole UI is visible — a 16:10 frame with object-cover was
          silently cropping about a quarter of the width off the sides, which on
          a walkthrough hides the very thing being described. */}
        <div className="relative aspect-[1909/915] bg-black">
          <Image
            key={current.src}
            src={current.src}
            alt={current.title}
            fill
            sizes="(max-width: 1024px) 100vw, 70vw"
            className="object-contain"
            priority
          />
          {/*
            The whole screenshot opens the lightbox, not just the label in its
            corner. The label appears on hover and on keyboard focus, and stays
            on a screen with no hover at all: a phone has no way to reveal it,
            and a tap on the picture used to do nothing.
          */}
          <button
            ref={opener}
            type="button"
            onClick={() => setLightbox(true)}
            className="group absolute inset-0 flex cursor-zoom-in items-end justify-end p-3"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-black/70 px-3 py-1.5 font-mono text-[0.62rem] uppercase tracking-widest opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
              <Expand className="size-3" />
              {t.expand}
            </span>
          </button>
        </div>

        <figcaption className="sr-only">{current.title}</figcaption>
      </figure>

      <div
        className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6"
        role="tablist"
        aria-label={t.screenshots}
      >
        {screenshots.map((shot, index) => (
          <button
            key={shot.src}
            type="button"
            role="tab"
            aria-selected={index === active}
            onClick={() => setActive(index)}
            className={cn(
              'group overflow-hidden rounded-lg border transition-all',
              index === active
                ? 'border-lime/60 ring-1 ring-lime/30'
                : 'border-hairline opacity-60 hover:opacity-100',
            )}
          >
            <span className="relative block aspect-[16/10] bg-black">
              <Image
                src={shot.src}
                alt=""
                fill
                sizes="120px"
                className="object-cover object-top"
              />
            </span>
            {/*
              Two lines rather than one cut short: a caption that fits in
              English runs half as long again in Malay and twice as long in
              Tamil, and "Bahagian Hero La…" names nothing.
            */}
            <span className="line-clamp-2 px-1.5 py-1 text-left text-[0.6rem] leading-snug text-muted-foreground">
              {shot.title}
            </span>
          </button>
        ))}
      </div>

      {lightbox ? (
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label={current.title}
          className={cn(
            'fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/95 p-4 backdrop-blur-sm',
            zoomed ? 'touch-auto' : 'touch-pan-y touch-pinch-zoom',
          )}
          onClick={(event) => {
            if (event.target === event.currentTarget) setLightbox(false);
          }}
          /*
            A sideways swipe steps through the screenshots, as it does in every
            phone's photo viewer. One finger only, so a pinch to zoom is left
            alone, and mostly sideways, so a vertical drag is not read as one.
            The browser is told it may pan up and down and zoom here but not
            pan sideways; otherwise Chrome read a swipe to the right as its
            gesture for Back and left the page. Once the reader has zoomed in,
            a drag moves around the picture instead, in any direction.
          */
          onTouchStart={(event) => {
            const finger = event.touches[0];
            touchStart.current =
              event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY } : null;
          }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            touchStart.current = null;
            const finger = event.changedTouches[0];
            if (!start || !finger || (window.visualViewport?.scale ?? 1) > 1.01) return;
            const dx = finger.clientX - start.x;
            const dy = finger.clientY - start.y;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
          }}
        >
          {/*
            The three buttons sit above the picture. Previous comes before it in
            the source, and the picture's positioned box painted over it, so on
            a phone, where the two overlap, a tap on Previous hit the image.
          */}
          <button
            ref={closer}
            type="button"
            onClick={() => setLightbox(false)}
            className="absolute right-5 top-5 z-10 grid size-10 place-items-center rounded-full border border-hairline transition-colors hover:border-lime/40"
            aria-label={t.close}
          >
            <X className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => step(-1)}
            className="absolute left-3 z-10 grid size-11 place-items-center rounded-full border border-hairline bg-black/60 transition-colors hover:border-lime/40 sm:left-8"
            aria-label={t.previous}
          >
            <ChevronLeft className="size-5" />
          </button>

          <div className="relative max-h-[80vh] w-full max-w-6xl">
            <Image
              src={current.src}
              alt={current.title}
              width={1920}
              height={1200}
              className="max-h-[80vh] w-full rounded-xl object-contain"
            />
          </div>

          <button
            type="button"
            onClick={() => step(1)}
            className="absolute right-3 z-10 grid size-11 place-items-center rounded-full border border-hairline bg-black/60 transition-colors hover:border-lime/40 sm:right-8"
            aria-label={t.next}
          >
            <ChevronRight className="size-5" />
          </button>

          <p className="mt-4 font-mono text-xs text-muted-foreground">
            {current.title} · {active + 1}/{screenshots.length}
          </p>
        </div>
      ) : null}
    </>
  );
}
