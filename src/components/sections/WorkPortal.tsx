'use client';

import { useCallback, useEffect, useId, useRef, useState, type FocusEvent } from 'react';
import Image, { getImageProps } from 'next/image';
import { Link } from '@/i18n/Link';
import { ArrowUpRight } from 'lucide-react';
import {
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { projectsContent } from '@/content/localized/projects';
import type { Project } from '@/content/types';
import { sectionsDict } from '@/i18n/dictionaries/sections';
import { useT } from '@/i18n/LocaleProvider';
import { useStillness } from '@/lib/use-stillness';
import { cn } from '@/lib/utils';
import { projectName } from '@/lib/project-name';

/**
 * Scroll-driven work reveal, in three phases inside one pinned viewport.
 *
 *   0.00 → 0.30   a pill-shaped hole in a lime field opens until it fills the screen
 *   0.22 → 0.55   the word WORK, stacked vertically, multiplies sideways
 *   0.52 → 1.00   the letter field parallaxes left while the projects track through
 *
 * The phases deliberately overlap: the letters start spreading before the hole
 * has finished opening, so the transitions read as one continuous move rather
 * than three cuts.
 *
 * The mask is a `clip-path: inset(… round …)` on the dark layer rather than a
 * scaled element — scaling would blur the edge and drag the grid behind it,
 * whereas insetting redraws the aperture crisply at every frame and composites
 * on the GPU.
 */

/** Vertical offsets the track cycles through, low to high, in steps of the rise. */
const RISE = [1, 0, -1] as const;
/** The furthest a card climbs or drops from the middle, as a share of the screen. */
const RISE_SHARE = 0.1;
/** The least space kept between a card and the section's number, or the bottom. */
const RISE_GAP = 16;

const LETTERS = ['W', 'O', 'R', 'K'] as const;
/** Copies per letter, centred on zero, e.g. -6 … +6. */
const COPIES = 13;

export function WorkPortal() {
  const t = useT(sectionsDict).work;
  const { projects } = useT(projectsContent);
  const reduced = useStillness();
  const hostRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const headingId = useId();

  /*
    Every reel runs at once, which is the point of the section — but only while
    the section is anywhere near the viewport. Three decoders left running at the
    bottom of the page is a battery cost with nothing on screen to justify it.
  */
  const inView = useInView(hostRef, { margin: '30% 0px 30% 0px' });

  /*
    The section sits several screens below the fold, and most visits never reach
    it, so nothing of the reels loads until it is within a screen of the
    viewport. Before that, the three posters and the start of three videos were
    fetched on every visit to the home page. Once fetched they stay, so
    scrolling away and back does not load them twice.
  */
  const nearby = useInView(hostRef, { once: true, margin: '100% 0px 100% 0px' });
  const load = nearby || inView;

  const { scrollYProgress } = useScroll({
    target: hostRef,
    offset: ['start start', 'end end'],
  });

  // ── Phase A: the aperture ────────────────────────────────────────────────
  // Vertical inset shrinks faster than horizontal, so the pill grows into a
  // portrait slot before it becomes the full frame — the reference's shape.
  const insetY = useTransform(scrollYProgress, [0, 0.3, 1], ['8vh', '0vh', '0vh']);
  const insetX = useTransform(scrollYProgress, [0, 0.3, 1], ['42vw', '0vw', '0vw']);
  const radius = useTransform(scrollYProgress, [0, 0.3, 1], ['22vw', '0vw', '0vw']);
  const clipPath = useTransform(
    [insetY, insetX, radius] as MotionValue<string>[],
    ([y, x, r]: string[]) => `inset(${y} ${x} ${y} ${x} round ${r})`,
  );

  /*
    The lime field falls away once the hole has swallowed it.

    Every range below is written to span the full 0 → 1 of the scroll, holding
    its end value rather than stopping at the last interesting stop. That is not
    style. A transform that reads scroll progress directly gets handed to the
    compositor as a scroll-timeline animation, and WAAPI synthesises an implicit
    keyframe at any uncovered end — taking the value back to the element's
    underlying style. A fade written as [0.26, 0.34] → [1, 0] therefore drops to
    zero on cue and then climbs back to 1 across the rest of the section, which
    is exactly the lime field reappearing over the project cards. Stating the
    endpoints explicitly leaves nothing for the browser to infer.
  */
  const fieldOpacity = useTransform(scrollYProgress, [0, 0.26, 0.34, 1], [1, 1, 0, 0]);

  // ── Phase B: the letters ─────────────────────────────────────────────────
  const spread = useTransform(scrollYProgress, [0.22, 0.55, 1], [0, 1, 1]);
  const letterScale = useTransform(scrollYProgress, [0, 0.22, 0.55, 1], [0.42, 0.58, 1.18, 1.18]);
  const lettersX = useTransform(scrollYProgress, [0, 0.52, 1], ['0%', '0%', '-22%']);
  const lettersFade = useTransform(scrollYProgress, [0, 0.52, 0.66, 1], [1, 1, 0.08, 0.08]);
  // The section's number arrives as the letters give way to the track.
  const labelOpacity = useTransform(scrollYProgress, [0, 0.48, 0.56, 1], [0, 0, 1, 1]);

  // ── Phase C: the track ───────────────────────────────────────────────────
  /*
    The track is driven in pixels rather than percentages. A percentage on `x`
    resolves against the track's own width, so the distance the cards travel
    would change with the number of cards and with the breakpoint — the last
    card would either stop short or fly off past the left edge. Measuring gives
    the exact travel: start one viewport off to the right, end with the final
    card resting at the left.
  */
  const trackX = useMotionValue(0);
  const travel = useRef({ start: 0, end: 0 });
  const labelRef = useRef<HTMLParagraphElement>(null);

  const measure = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const vw = window.innerWidth;
    travel.current = { start: vw, end: -Math.max(el.scrollWidth - vw, 0) };

    /*
      The cards climb and drop a tenth of the screen from the middle, but the
      highest has to stay clear of the section's number under the header. On
      a short laptop screen, 1366 by 657, a tenth took the top of the third
      card 17px over the "03". So the climb is fitted to the band between the
      number and the bottom of the panel: the track first moves down within
      that band, and only a band too short for the whole climb flattens it.
      A card taller than the band stays centred, as before.
    */
    const label = labelRef.current;
    if (!label || !el.children.length) return;
    const height = el.clientHeight;
    const card = Math.max(...Array.from(el.children, (li) => (li as HTMLElement).offsetHeight));
    const top = label.offsetTop + label.offsetHeight + RISE_GAP;
    const room = height - RISE_GAP - top - card;
    const rise = room > 0 ? Math.min(height * RISE_SHARE, room / 2) : 0;
    const drop = room > 0 ? Math.max(0, top + rise - (height - card) / 2) : 0;
    el.style.setProperty('--rise', `${Math.round(rise)}px`);
    el.style.setProperty('--drop', `${Math.round(drop)}px`);
  }, []);

  const apply = useCallback(
    (value: number) => {
      const p = Math.min(Math.max((value - 0.52) / 0.48, 0), 1);
      const { start, end } = travel.current;
      trackX.set(start + (end - start) * p);
    },
    [trackX],
  );

  useEffect(() => {
    if (reduced) return;
    measure();
    apply(scrollYProgress.get());

    const observer = new ResizeObserver(() => {
      measure();
      apply(scrollYProgress.get());
    });
    const track = trackRef.current;
    if (track) {
      observer.observe(track);
      // Each card as well: a caption that wraps differently once its font has
      // loaded changes the card's height, and the climb is fitted to it.
      for (const card of Array.from(track.children)) observer.observe(card);
    }
    if (labelRef.current) observer.observe(labelRef.current);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [apply, measure, reduced, scrollYProgress]);

  useMotionValueEvent(scrollYProgress, 'change', apply);

  /*
    Keyboard focus has to bring a card into view, and the browser cannot do that
    by itself here: the cards are placed by the scroll position, not by layout,
    so the only way to reach one is to scroll the page to where the track has
    carried it to the middle of the screen. This inverts `apply`: find the
    track offset that centres the card, then the progress that produces it.

    Only for focus the reader can see, which means the keyboard. A mouse or a
    finger focuses the card it is pressing, and moving the page under the
    pointer between press and release would land the click somewhere else.

    And only when focus has just moved to the card. A card keeps focus while
    the reader scrolls on past the carousel, and when the window or the tab
    comes back to the front, the browser focuses that card again, with no
    element it came from. Revealing it then pulled the page back up to the
    carousel. Focus that arrives from nowhere still counts when Tab sent it:
    after a click on an empty part of the page, the next Tab starts there.
  */
  const tabbing = useRef(false);

  useEffect(() => {
    if (reduced) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') tabbing.current = event.type === 'keydown';
    };
    const onBlur = () => {
      tabbing.current = false;
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [reduced]);

  const revealCard = useCallback((event: FocusEvent<HTMLAnchorElement>) => {
    const host = hostRef.current;
    const card = event.currentTarget.closest('li');
    if (!host || !card || !event.currentTarget.matches(':focus-visible')) return;
    if (!event.relatedTarget && !tabbing.current) return;

    const { start, end } = travel.current;
    if (start === end) return;
    const panel = host.getBoundingClientRect();
    const offset = panel.width / 2 - (card.offsetLeft + card.offsetWidth / 2);
    const p = Math.min(Math.max((offset - start) / (end - start), 0), 1);
    const progress = 0.52 + 0.48 * p;

    window.scrollTo({
      top: panel.top + window.scrollY + progress * (host.offsetHeight - window.innerHeight),
      behavior: 'instant',
    });
  }, []);

  /*
    Reduced motion gets the same content as an ordinary grid. The whole point of
    the section is the movement, so there is nothing to preserve by animating it
    slowly — a static, readable list is the honest equivalent.
  */
  if (reduced) {
    return (
      <section id="work" ref={hostRef} className="scroll-mt-24 py-20 md:py-28">
        <div className="wrap">
          <p className="eyebrow">{t.eyebrow('03')}</p>
          <h2 className="mt-4 font-heading text-4xl font-extrabold tracking-tight sm:text-5xl">
            {t.title}
          </h2>
          {/*
            One column stated outright on a phone. Left implicit, the column is
            as wide as the widest thing in it that cannot wrap, and a card's
            caption once made it 405px on a 390px screen, which zoomed the
            whole page out.
          */}
          <ul className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project, index) => (
              <li key={project.slug}>
                <ProjectCard
                  project={project}
                  index={index}
                  load={load}
                  playing={false}
                  animated={false}
                />
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  return (
    <section
      id="work"
      ref={hostRef}
      className="relative scroll-mt-24"
      // Four screens of scroll: roughly one per phase, plus one for the track.
      style={{ height: '420vh' }}
      aria-labelledby={headingId}
    >
      {/*
        The giant letters are the section's title to the eye, but they are
        decoration to everything else. Without a real heading the projects were
        missing from the page's outline, and heading navigation went straight
        from Skills to the next section.
      */}
      <h2 id={headingId} className="sr-only">
        {t.title}
      </h2>

      {/*
        Clipped rather than hidden. An `overflow: hidden` box is still a scroll
        container, so focusing a card off to the side made the browser scroll
        the panel itself sideways to show it, which shoved the whole scene out
        of register and left it there for the rest of the visit. `clip` cuts the
        overflow off the same way and gives focus nothing to scroll.
      */}
      <div className="sticky top-0 h-screen w-full overflow-clip bg-[#05070a]">
        {/* ── The lime field, with its grid ── */}
        <motion.div
          aria-hidden
          style={{ opacity: fieldOpacity }}
          className="absolute inset-0 bg-lime"
        >
          <div
            className="absolute inset-0 opacity-70"
            style={{
              backgroundImage:
                'linear-gradient(#05070a 1px, transparent 1px), linear-gradient(90deg, #05070a 1px, transparent 1px)',
              backgroundSize: '9.09% 11.11%',
            }}
          />
          <p className="absolute inset-x-0 bottom-8 text-center font-mono text-[0.62rem] uppercase tracking-[0.3em] text-[#05070a]">
            {t.scrollHint}
          </p>
        </motion.div>

        {/* ── The aperture: everything below is seen through the hole ── */}
        <motion.div style={{ clipPath }} className="absolute inset-0 bg-[#05070a]">
          {/* Dotted texture, matching the reference's interior */}
          <div
            aria-hidden
            className="absolute inset-0 opacity-[0.18]"
            style={{
              backgroundImage: 'radial-gradient(#b4ff39 1px, transparent 1px)',
              backgroundSize: '26px 26px',
            }}
          />

          {/* Letters */}
          <motion.div
            aria-hidden
            style={{ x: lettersX, opacity: lettersFade }}
            className="absolute inset-0 flex flex-col items-center justify-center"
          >
            <motion.div style={{ scale: letterScale }} className="flex flex-col items-center">
              {LETTERS.map((letter, row) => (
                <LetterRow key={letter} letter={letter} row={row} spread={spread} />
              ))}
            </motion.div>
          </motion.div>

          {/* Project track */}
          <motion.ul
            ref={trackRef}
            style={{ x: trackX }}
            className="absolute inset-y-0 left-0 flex w-max items-center gap-[4vw] pl-[8vw] pr-[14vw]"
          >
            {projects.map((project, index) => (
              <li
                key={project.slug}
                className="w-[min(78vw,30rem)] shrink-0"
                /*
                  The cards climb rather than sitting on one line. A flat row
                  reads as a filmstrip; staggering the baseline makes the eye
                  travel diagonally and gives the giant letters behind somewhere
                  to show through between cards. Three steps then reset, so the
                  rise repeats instead of walking off the top of the viewport.
                  The step and the track's offset are set by `measure`; until
                  then the step is a tenth of the screen.
                */
                style={{
                  transform: `translateY(calc(var(--drop, 0px) + var(--rise, 10vh) * ${RISE[index % RISE.length]}))`,
                }}
              >
                <ProjectCard
                  project={project}
                  index={index}
                  load={load}
                  playing={inView}
                  animated
                  onFocus={revealCard}
                />
              </li>
            ))}
          </motion.ul>
        </motion.div>

        {/*
          The number every other section prints above its title, so the page
          counts 01, 02, 03, 04 rather than skipping one. Set under the header,
          on the content column's edge, and only once the panel has gone dark:
          over the lime field it would be grey on green.
        */}
        <motion.p
          ref={labelRef}
          aria-hidden
          style={{ opacity: labelOpacity }}
          className="pointer-events-none absolute inset-x-0 top-20 md:top-24"
        >
          <span className="wrap eyebrow block">{t.eyebrow('03')}</span>
        </motion.p>

        {/* Progress rail, so the pinned section reads as finite */}
        <motion.div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-gradient-to-r from-lime to-aqua"
          style={{ scaleX: scrollYProgress }}
        />
      </div>
    </section>
  );
}

/**
 * One letter, repeated across the width.
 *
 * Copies fan out from the centre as `spread` goes 0 → 1. The vertical stretch is
 * what turns four ordinary glyphs into the tall, condensed slab the reference
 * uses.
 */
function LetterRow({
  letter,
  row,
  spread,
}: {
  letter: string;
  row: number;
  spread: MotionValue<number>;
}) {
  const half = Math.floor(COPIES / 2);

  return (
    <div className="relative flex h-[15vh] items-center sm:h-[17vh]">
      {Array.from({ length: COPIES }, (_, i) => {
        const offset = i - half;
        return (
          <Copy
            key={i}
            letter={letter}
            offset={offset}
            row={row}
            spread={spread}
            isCentre={offset === 0}
          />
        );
      })}
    </div>
  );
}

function Copy({
  letter,
  offset,
  row,
  spread,
  isCentre,
}: {
  letter: string;
  offset: number;
  row: number;
  spread: MotionValue<number>;
  isCentre: boolean;
}) {
  // Each row fans at a slightly different rate, which keeps the field from
  // looking like a single rigid grid sliding apart.
  const rate = 8.4 + row * 0.6;
  const x = useTransform(spread, (value) => `${offset * value * rate}vw`);
  // Outer copies arrive late and stay dimmer, so the centre letter still reads.
  const opacity = useTransform(spread, [0, 0.35, 1], [isCentre ? 1 : 0, isCentre ? 1 : 0.55, 1]);

  return (
    <motion.span
      style={{ x, opacity }}
      className="absolute left-1/2 -translate-x-1/2 select-none font-heading font-black leading-none text-lime"
    >
      {/*
        Stretched vertically and squeezed horizontally. The reference's letters
        are a condensed slab; Outfit on its own is too wide to read that way, and
        a transform is cheaper than shipping a second display face.
      */}
      <span className="block origin-center scale-x-[0.8] scale-y-[1.3] text-[12vh] sm:text-[14vh]">
        {letter}
      </span>
    </motion.span>
  );
}

/**
 * The card's moving image.
 *
 * Reels are silent, looping, and all run together while the section is on
 * screen. The first screenshot is the poster, so the card is never blank while
 * the file loads and the fallback is a real frame rather than a grey box.
 *
 * The screenshots are wider than the card, and each has its product's name at
 * the top left. Where the poster is the card's only picture, with reduced
 * motion or when the reel fails, the crop keeps that corner: a centred crop
 * cut the Singink logo to "nk". Where the reel runs, the poster is cut the way
 * the reel is. scripts/build-previews.mjs cuts each reel's frames to the
 * card's shape from the middle of its screenshots, so a poster kept at the
 * left shifted sideways, 70px on a desktop card, the moment its reel took
 * over. The two have to agree: if the reels are ever cut from the left, the
 * poster goes with them.
 */
function ProjectPreview({
  src,
  poster,
  alt,
  load,
  playing,
  animated,
}: {
  src: string;
  poster?: string;
  alt: string;
  /** Whether the section is near enough for the reel and its poster to load. */
  load: boolean;
  playing: boolean;
  /** Whether the reel runs here at all; with reduced motion it never does. */
  animated: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  /*
    A video's poster bypasses next/image, so it is asked for at the size the
    card needs: the card is at most 30rem wide, and this returns the optimiser's
    URL for twice that, about 1080px of WebP rather than the 1909px JPEG
    capture, a fifth of the bytes or less.
  */
  const still = poster
    ? getImageProps({ src: poster, alt: '', width: 480, height: 300 }).props.src
    : undefined;

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (playing && load) {
      /*
        A rejected play() is normal — a browser can refuse before any user
        gesture, and a muted video is usually but not always exempt. The poster
        stays up, which is a reasonable still fallback.
      */
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [load, playing]);

  if (failed && poster) {
    return (
      <Image
        src={poster}
        alt={alt}
        fill
        sizes="(max-width: 768px) 78vw, 30rem"
        className="object-cover object-top-left"
      />
    );
  }

  /*
    No source and no poster until the section is near, and then no preloading
    either: play() fetches what it needs, and a reel that never plays (reduced
    motion shows the poster alone) never downloads.
  */
  return (
    <video
      ref={ref}
      src={load ? src : undefined}
      poster={load ? still : undefined}
      muted
      loop
      playsInline
      preload="none"
      aria-label={alt}
      onError={() => setFailed(true)}
      className={cn(
        'absolute inset-0 size-full object-cover',
        animated ? 'object-top' : 'object-top-left',
      )}
    />
  );
}

function ProjectCard({
  project,
  index,
  load,
  playing,
  animated,
  onFocus,
}: {
  project: Project;
  index: number;
  load: boolean;
  playing: boolean;
  animated: boolean;
  onFocus?: (event: FocusEvent<HTMLAnchorElement>) => void;
}) {
  const t = useT(sectionsDict).work;
  const { projects } = useT(projectsContent);
  const shot = project.screenshots[0];

  return (
    <Link
      href={`/work/${project.slug}`}
      onFocus={onFocus}
      /*
        A black matte around the media, not a coloured outline. The frame's job
        is to separate a bright preview from a near-black page — which black does
        by holding a hard edge against the video, while a lime rule just drew a
        decorative line. The thin outer ring keeps the card from dissolving into
        the background where the video happens to be dark.
      */
      className="group block rounded-[4px] border border-white/10 bg-black p-2.5 shadow-[0_30px_70px_-25px_rgba(0,0,0,0.95)] transition-colors hover:border-white/25"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-black">
        {project.preview ? (
          <ProjectPreview
            src={project.preview}
            poster={shot?.src}
            alt={t.previewAlt(projectName(project))}
            load={load}
            playing={playing}
            animated={animated}
          />
        ) : shot ? (
          <Image
            src={shot.src}
            alt={projectName(project)}
            fill
            sizes="(max-width: 768px) 78vw, 30rem"
            className="origin-top-left object-cover object-top-left transition-transform duration-[1.2s] ease-out group-hover:scale-[1.05]"
          />
        ) : (
          /*
            No imagery yet. The card footer already carries the title, so the
            frame shows what the footer cannot — the index as a numeral and the
            stack — rather than printing the same words twice.
          */
          <div className="flex size-full flex-col justify-between bg-[radial-gradient(ellipse_at_30%_20%,rgba(180,255,57,0.12),transparent_60%)] p-6">
            <span className="font-heading text-6xl font-black leading-none text-lime/20">
              {project.index}
            </span>
            <ul className="flex flex-wrap gap-1.5">
              {project.stack.slice(0, 5).map((tech) => (
                <li
                  key={tech}
                  className="rounded-full border border-lime/20 px-2.5 py-1 font-mono text-[0.58rem] uppercase tracking-widest text-muted-foreground"
                >
                  {tech}
                </li>
              ))}
            </ul>
          </div>
        )}

        {project.award ? (
          <span className="absolute left-3 top-3 rounded-full bg-lime px-2.5 py-1 font-mono text-[0.58rem] uppercase tracking-widest text-black">
            {project.award}
          </span>
        ) : null}
      </div>

      {/*
        Caption rail, not a card footer. Inside the matte the label reads as
        engraving on the mount — which is how the reference labels each project —
        rather than as a second panel stacked under the media.
      */}
      {/*
        The name may take a second line rather than be cut short: at the rail's
        width "SMARTRECAP CITED CLASS…" was all a phone showed in English, and in
        Malay and Tamil, whose names run longer, rather less. On a phone the
        tracking is tighter and the serial gives way, since the index beside the
        name already says where this card sits.
      */}
      <div className="flex items-baseline justify-between gap-3 px-1 pb-0.5 pt-2.5">
        <p className="flex min-w-0 items-baseline gap-2 font-mono text-[0.62rem] uppercase tracking-[0.1em] sm:tracking-[0.18em]">
          <span className="text-lime">
            {project.index ?? String(index + 1).padStart(2, '0')}
          </span>
          <span className="line-clamp-2 text-foreground/85">
            {projectName(project)}
          </span>
        </p>
        {/*
          A short serial rather than the role. The role is a sentence — it either
          truncates to nonsense or pushes the title out of the rail — and the
          reference labels each mount with a code, not a job description.
        */}
        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[0.62rem] uppercase tracking-[0.18em] text-muted-foreground">
          <span className="hidden sm:inline">
            {`${project.index ?? String(index + 1).padStart(2, '0')}/${String(projects.length).padStart(2, '0')}`}
          </span>
          <ArrowUpRight
            className={cn(
              'size-3.5 transition-transform',
              'group-hover:-translate-y-0.5 group-hover:translate-x-0.5',
            )}
          />
        </span>
      </div>
    </Link>
  );
}
