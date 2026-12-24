"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

export type ScrollStackVariant =
  "stack" | "deck" | "fade" | "flip" | "zoom" | "reveal";

export interface ScrollStackItem {
  /** Small kicker printed above the heading */
  eyebrow?: string;
  /** Card heading */
  title?: string;
  /** Supporting line under the heading */
  body?: string;
  /** Background image URL */
  image?: string;
  /** Colour used for the kicker and the matching progress tick */
  accent?: string;
}

export interface ScrollStackProps {
  /** Cards rendered by the built-in layout */
  items?: ScrollStackItem[];
  /** Custom cards, one per child, replacing the built-in layout */
  children?: ReactNode;
  /** Which stacking animation to run */
  variant?: ScrollStackVariant;
  /**
   * Viewport heights of scrolling assigned to each card. A
   * `--scroll-stack-length` custom property on the stack overrides it, for a
   * length that changes with the breakpoint.
   */
  scrollLength?: number;
  /** Pixels a covered card slides up so its edge peeks out */
  peek?: number;
  /** How much a covered card shrinks per step from 0 to 1 */
  scaleStep?: number;
  /** Maximum blur in pixels applied to covered cards */
  blur?: number;
  /** How far covered cards darken from 0 to 1 */
  dim?: number;
  /** Scroll follow damping from 0 for instant to 1 for very loose */
  smooth?: number;
  /** How many covered cards stay mounted behind the active one */
  depth?: number;
  /** Maximum card width in pixels */
  cardWidth?: number;
  /**
   * Card height as a fraction of the viewport. Every card grows past it when
   * one card's content needs more room, and the stack becomes a plain list when
   * even that cannot fit on the screen.
   */
  cardHeight?: number;
  /**
   * CSS selector for what the page keeps fixed over the top of the screen,
   * such as its header. The front card, and the edge of the card behind it,
   * have to show below it, or the stack becomes a list. Without one, the
   * page's scroll-padding-top stands in for it.
   */
  cover?: string;
  /** Corner radius of the cards in pixels */
  borderRadius?: number;
  /** Perspective depth in pixels used by the turning variants */
  perspective?: number;
  /** Show the segmented progress rail */
  showProgress?: boolean;
  /** Show the numeric counter */
  showCounter?: boolean;
  /** Fired whenever the frontmost card changes */
  onIndexChange?: (index: number) => void;
  /** Extra classes for the outer section */
  className?: string;
  /** Accessible name of the scrolling region, in the reader's language */
  ariaLabel?: string;
}

const DEFAULT_ITEMS: ScrollStackItem[] = [
  {
    eyebrow: "01. Survey",
    title: "Read the site before it exists",
    body: "Sightlines, prevailing wind and the path of the sun set the footprint long before a wall is drawn.",
    image:
      "https://images.unsplash.com/photo-1487958449943-2429e8be8625?q=80&w=1200&auto=format&fit=crop",
    accent: "#9bd1ff",
  },
  {
    eyebrow: "02. Massing",
    title: "Volume answers to light",
    body: "Blocks are pushed and pulled until every occupied room borrows daylight from two directions.",
    image:
      "https://images.unsplash.com/photo-1518005020951-eccb494ad742?q=80&w=1200&auto=format&fit=crop",
    accent: "#ffd9a0",
  },
  {
    eyebrow: "03. Structure",
    title: "A grid you can feel",
    body: "The frame is tuned so the span reads as calm repetition rather than raw engineering.",
    image:
      "https://images.unsplash.com/photo-1449157291145-7efd050a4d0e?q=80&w=1200&auto=format&fit=crop",
    accent: "#c7b8ff",
  },
  {
    eyebrow: "04. Envelope",
    title: "Skin that keeps its temper",
    body: "Glass, shade and thermal mass are balanced until the building holds steady without working hard.",
    image:
      "https://images.unsplash.com/photo-1470075801209-17f9ec0cada6?q=80&w=1200&auto=format&fit=crop",
    accent: "#a8e6cf",
  },
  {
    eyebrow: "05. Detail",
    title: "The last millimetre",
    body: "Reveals, shadow gaps and junctions decide whether the whole thing looks considered or merely finished.",
    image:
      "https://images.unsplash.com/photo-1511818966892-d7d671e672a2?q=80&w=1200&auto=format&fit=crop",
    accent: "#ffb3ba",
  },
];

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/**
 * Pixels by which the cards must fit inside the limit again before a list
 * turns back into a stack. Without it, a card within a pixel or two of the
 * limit could flip the layout back and forth as fonts load.
 */
const SLACK = 24;

/** Space between the cards when the stack is a list, in pixels. */
const LIST_GAP = 24;

const glide = (t: number) => t * t * (3 - 2 * t);

interface Shot {
  transform: string;
  opacity: number;
  filter: string;
  clip: string;
}

interface Recipe {
  peek: number;
  scaleStep: number;
  blur: number;
  dim: number;
  radius: number;
  enter: number;
}

const shade = (v: number, dim: number, blur: number) => {
  const parts: string[] = [];
  if (blur > 0.01) parts.push(`blur(${(v * blur).toFixed(2)}px)`);
  if (dim > 0.001) parts.push(`brightness(${(1 - v * dim).toFixed(3)})`);
  return parts.length ? parts.join(" ") : "none";
};

const pose = (
  variant: ScrollStackVariant,
  offset: number,
  index: number,
  cfg: Recipe,
): Shot => {
  const full = `inset(0 0 0 0 round ${cfg.radius}px)`;
  const lean = index % 2 === 0 ? 1 : -1;

  if (offset < 0) {
    const u = clamp(offset + 1, 0, 1);
    const e = glide(u);
    switch (variant) {
      case "fade":
        return {
          transform: `translate3d(0,0,0) scale(${(1.06 - 0.06 * e).toFixed(4)})`,
          opacity: e,
          filter: "none",
          clip: full,
        };
      case "flip":
        return {
          transform: `translate3d(0,${((1 - e) * 26).toFixed(2)}%,0) rotateX(${((1 - e) * -72).toFixed(2)}deg)`,
          opacity: clamp(e * 1.6, 0, 1),
          filter: "none",
          clip: full,
        };
      case "zoom":
        return {
          transform: `translate3d(0,0,0) scale(${(0.52 + 0.48 * e).toFixed(4)})`,
          opacity: clamp(e * 1.4, 0, 1),
          filter:
            cfg.blur > 0.01
              ? `blur(${((1 - e) * cfg.blur).toFixed(2)}px)`
              : "none",
          clip: full,
        };
      case "reveal":
        return {
          transform: "translate3d(0,0,0)",
          opacity: 1,
          filter: "none",
          clip: `inset(${((1 - u) * 100).toFixed(2)}% 0 0 0 round ${cfg.radius}px)`,
        };
      case "deck":
        return {
          transform: `translate3d(0,${((1 - u) * (cfg.enter + 6)).toFixed(2)}%,0) rotate(${((1 - e) * 4 * lean).toFixed(2)}deg)`,
          opacity: 1,
          filter: "none",
          clip: full,
        };
      default:
        return {
          transform: `translate3d(0,${((1 - u) * cfg.enter).toFixed(2)}%,0)`,
          opacity: 1,
          filter: "none",
          clip: full,
        };
    }
  }

  const v = offset;
  const e = glide(clamp(v, 0, 1));
  switch (variant) {
    case "fade":
      return {
        transform: `translate3d(0,0,0) scale(${(1 - e * 0.06).toFixed(4)})`,
        opacity: 1 - e,
        filter: shade(e, cfg.dim, cfg.blur),
        clip: full,
      };
    case "flip":
      return {
        transform: `translate3d(0,${(-e * 26).toFixed(2)}%,0) rotateX(${(e * 72).toFixed(2)}deg)`,
        opacity: 1 - e,
        filter: shade(e, cfg.dim, 0),
        clip: full,
      };
    case "zoom":
      return {
        transform: `translate3d(0,0,0) scale(${(1 + e * 0.42).toFixed(4)})`,
        opacity: 1 - e,
        filter:
          cfg.blur > 0.01
            ? `blur(${(e * cfg.blur * 1.4).toFixed(2)}px)`
            : "none",
        clip: full,
      };
    case "reveal":
      return {
        transform: `translate3d(0,${(-v * cfg.peek * 0.5).toFixed(2)}px,0) scale(${(1 - v * cfg.scaleStep * 0.7).toFixed(4)})`,
        opacity: 1,
        filter: shade(v, cfg.dim, cfg.blur),
        clip: full,
      };
    case "deck":
      return {
        transform: `translate3d(0,${(-v * cfg.peek * 0.75).toFixed(2)}px,0) rotate(${(v * 4.5 * lean).toFixed(2)}deg) scale(${(1 - v * cfg.scaleStep * 0.85).toFixed(4)})`,
        opacity: 1,
        filter: shade(v, cfg.dim, cfg.blur),
        clip: full,
      };
    default:
      return {
        transform: `translate3d(0,${(-v * cfg.peek).toFixed(2)}px,0) scale(${(1 - v * cfg.scaleStep).toFixed(4)})`,
        opacity: 1,
        filter: shade(v, cfg.dim, cfg.blur),
        clip: full,
      };
  }
};

export const ScrollStack = ({
  items = DEFAULT_ITEMS,
  children,
  variant = "stack",
  scrollLength = 1,
  peek = 26,
  scaleStep = 0.07,
  blur = 4,
  dim = 0.28,
  smooth = 0.16,
  depth = 3,
  cardWidth = 880,
  cardHeight = 0.68,
  cover,
  borderRadius = 22,
  perspective = 1400,
  showProgress = true,
  showCounter = true,
  onIndexChange,
  className,
  ariaLabel = "Scrolling card stack",
}: ScrollStackProps) => {
  const custom = useMemo(
    () => Children.toArray(children).filter((node) => isValidElement(node)),
    [children],
  );
  const cards = custom.length > 0 ? custom : items;
  const count = cards.length;

  const rootRef = useRef<HTMLElement | null>(null);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLSpanElement | null>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const railRef = useRef<HTMLSpanElement | null>(null);
  const shown = useRef(0);
  const beat = useRef(0);
  const spin = useRef(0);
  const live = useRef(false);
  const seen = useRef(-1);
  const report = useRef(onIndexChange);

  const [lead, setLead] = useState(0);
  const [calm, setCalm] = useState(false);
  const [fits, setFits] = useState(true);

  useEffect(() => {
    report.current = onIndexChange;
  }, [onIndexChange]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setCalm(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const recipe = useMemo<Recipe>(
    () => ({
      peek: Math.max(0, peek),
      scaleStep: clamp(scaleStep, 0, 0.4),
      blur: calm ? 0 : Math.max(0, blur),
      dim: clamp(dim, 0, 1),
      radius: Math.max(0, borderRadius),
      enter: ((1 + 1 / clamp(cardHeight, 0.2, 0.95)) / 2) * 100 + 3,
    }),
    [peek, scaleStep, blur, dim, borderRadius, calm, cardHeight],
  );

  /*
    All cards share one height: the cardHeight share of the screen, or more when
    a card's content needs it (a longer language, a larger text setting). The
    stack sits in the middle of the screen, with as much room above the front
    card as below it. Above it, the edge of the card behind has to show below
    whatever the page keeps fixed over the top of the screen (the cover); below
    it there is only the progress rail, which needs less. When the front card
    and that edge do not both fit, the stack gives way to a plain list of the
    same cards: a card cut off inside a pinned panel has no way to show the
    rest of itself.

    The cards further back, darker and more blurred, may slip under the cover
    on a short screen. Requiring their edges too, and taking the page's anchor
    clearance (its scroll-padding-top, 96px) for the header (81px), turned the
    English stack into a list on a 1366x768 laptop for want of 15px.

    Measured before paint, and again whenever the cards or the screen change
    size. In a list each card is measured at its own height, at the same width
    the stack gives it, so both layouts reach the same verdict.
  */
  useLayoutEffect(() => {
    const deck = deckRef.current;
    const probe = screenRef.current;
    if (!deck || !probe) return;
    const doc = deck.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;

    const check = () => {
      const screen = probe.offsetHeight;
      if (screen <= 0) return;
      const tallest = fits
        ? deck.offsetHeight
        : Math.max(0, ...slotRefs.current.slice(0, count).map((slot) => slot?.offsetHeight ?? 0));
      const card = Math.max(tallest, clamp(cardHeight, 0.2, 0.95) * screen);
      /* How far the card behind the front one rises above it. */
      const lift =
        count < 2
          ? 0
          : variant === "stack"
            ? Math.max(0, recipe.peek - (card * recipe.scaleStep) / 2)
            : recipe.peek;
      const bar = cover ? doc.querySelector(cover) : null;
      const top = bar
        ? Math.max(0, bar.getBoundingClientRect().bottom)
        : parseFloat(view.getComputedStyle(doc.documentElement).scrollPaddingTop) || 0;
      const room = screen - 2 * (top + lift);
      if (fits && card > room) {
        /*
          The stack takes the list's height at once, before the list renders,
          so nothing below it moves in between. This runs before the router's
          own scroll on arriving at an anchor further down, which is aimed when
          this commit finishes; left to the re-render, the list landed a jump
          to #contact 1,400px short. Each card's own height is read by letting
          it stop stretching to the tallest for a moment.
        */
        const root = rootRef.current;
        if (root) {
          const own = slotRefs.current.slice(0, count).map((slot) => {
            if (!slot) return 0;
            slot.style.alignSelf = "start";
            const height = slot.offsetHeight;
            slot.style.alignSelf = "";
            return height;
          });
          const list = own.reduce((sum, height) => sum + height, 0) + LIST_GAP * Math.max(0, count - 1);
          root.style.height = `${list}px`;
        }
        setFits(false);
      } else if (!fits && card < room - SLACK) setFits(true);
    };

    check();
    const watch = new ResizeObserver(check);
    watch.observe(deck);
    view.addEventListener("resize", check);
    return () => {
      watch.disconnect();
      view.removeEventListener("resize", check);
    };
  }, [fits, count, cardHeight, cover, variant, recipe.peek, recipe.scaleStep]);

  const paint = useCallback(
    (progress: number) => {
      const keep = Math.max(1, Math.round(depth));
      for (let i = 0; i < count; i += 1) {
        const slot = slotRefs.current[i];
        if (!slot) continue;
        const offset = progress - i;
        if (offset < -1.0005 || offset > keep) {
          if (slot.style.visibility !== "hidden") {
            slot.style.visibility = "hidden";
          }
          continue;
        }
        if (slot.style.visibility === "hidden") slot.style.visibility = "";
        const shot = pose(variant, offset, i, recipe);
        slot.style.transform = shot.transform;
        slot.style.opacity = shot.opacity.toFixed(4);
        slot.style.filter = shot.filter;
        slot.style.clipPath = shot.clip;
      }
      if (railRef.current && count > 1) {
        const ratio = clamp(progress / (count - 1), 0, 1);
        railRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      const front = clamp(Math.round(progress), 0, count - 1);
      if (front !== seen.current) {
        seen.current = front;
        setLead(front);
        report.current?.(front);
      }
    },
    [count, depth, recipe, variant],
  );

  const measure = useCallback(() => {
    const root = rootRef.current;
    if (!root || count < 1) return 0;
    const view = root.ownerDocument.defaultView;
    const tall = view ? view.innerHeight : 0;
    const box = root.getBoundingClientRect();
    const span = box.height - tall;
    if (span <= 0) return 0;
    return clamp(-box.top / span, 0, 1) * (count - 1);
  }, [count]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !fits) return;
    const doc = root.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;

    const ease = calm ? 0 : clamp(smooth, 0, 0.95);

    const step = (stamp: number) => {
      const last = beat.current || stamp;
      const delta = Math.min(0.05, Math.max(0, (stamp - last) / 1000));
      beat.current = stamp;

      const target = measure();
      const from = shown.current;
      const pull = ease > 0 ? 1 - Math.pow(1 - ease, delta * 60) : 1;
      const next = from + (target - from) * pull;
      shown.current = next;
      paint(next);

      if (Math.abs(target - next) > 0.0004) {
        spin.current = view.requestAnimationFrame(step);
      } else {
        shown.current = target;
        paint(target);
        live.current = false;
      }
    };

    const wake = () => {
      if (live.current) return;
      live.current = true;
      beat.current = 0;
      spin.current = view.requestAnimationFrame(step);
    };

    shown.current = measure();
    paint(shown.current);

    view.addEventListener("scroll", wake, { passive: true });
    doc.addEventListener("scroll", wake, { passive: true, capture: true });
    view.addEventListener("resize", wake);

    const watch = new ResizeObserver(wake);
    watch.observe(root);

    return () => {
      view.cancelAnimationFrame(spin.current);
      live.current = false;
      view.removeEventListener("scroll", wake);
      doc.removeEventListener("scroll", wake, { capture: true });
      view.removeEventListener("resize", wake);
      watch.disconnect();
    };
  }, [measure, paint, smooth, calm, fits]);

  /*
    The runway is left to CSS, so a page can vary the scroll per card by
    breakpoint and the server still renders the right height for every screen.
    measure() works from the height that results.
  */
  const reach = Math.max(0.2, scrollLength);
  const runway = `calc(100vh + ${Math.max(0, count - 1)} * var(--scroll-stack-length, ${reach}) * 100vh)`;
  const width = `${Math.max(200, cardWidth)}px`;

  const face = (card: ReactNode | ScrollStackItem, index: number) =>
    custom.length > 0 ? (
      (card as ReactNode)
    ) : (
      <Face item={card as ScrollStackItem} index={index} total={count} radius={recipe.radius} />
    );

  /*
    100vh in pixels, for the fit check. Steadier than innerHeight, which on a
    phone changes as the address bar comes and goes, and the same unit the
    cards' own height is given in.
  */
  const probe = (
    <span
      ref={screenRef}
      aria-hidden
      className="pointer-events-none invisible absolute left-0 top-0 h-screen w-px"
    />
  );

  if (!fits) {
    return (
      <section ref={rootRef} className={cn("relative w-full px-4 sm:px-8", className)}>
        {probe}
        <div
          ref={deckRef}
          className="mx-auto flex w-full flex-col"
          style={{ maxWidth: width, gap: LIST_GAP }}
        >
          {cards.map((card, index) => (
            <div
              key={index}
              ref={(node) => {
                slotRefs.current[index] = node;
              }}
            >
              {face(card, index)}
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={rootRef}
      aria-label={ariaLabel}
      className={cn("relative w-full", className)}
      style={{ height: runway }}
    >
      {probe}
      <div
        className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden px-4 sm:px-8"
        style={{ perspective: `${Math.max(200, perspective)}px` }}
      >
        {/*
          The cards share one grid cell rather than being positioned over one
          another, so the cell, and with it every card, is as tall as the
          tallest card's content, and never shorter than cardHeight.
        */}
        <div
          ref={deckRef}
          className="grid w-full"
          style={{
            maxWidth: width,
            gridTemplateRows: `minmax(${clamp(cardHeight, 0.2, 0.95) * 100}vh, auto)`,
          }}
        >
          {cards.map((card, index) => (
            <div
              key={index}
              ref={(node) => {
                slotRefs.current[index] = node;
              }}
              className="[grid-area:1/1] [backface-visibility:hidden] [transform-style:preserve-3d] [will-change:transform,opacity]"
              /*
                Only the front card shows until the first paint() places the
                rest. The stack can be rendered on the server, and there every
                card would otherwise sit in the same place, with the last one,
                highest in the stack, covering the first until the script ran.
              */
              style={{ zIndex: index, visibility: index === 0 ? undefined : "hidden" }}
            >
              {face(card, index)}
            </div>
          ))}
        </div>

        {(showProgress || showCounter) && count > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 flex items-center justify-center gap-4 px-6 sm:bottom-8">
            {showProgress && (
              <span className="relative h-px w-28 overflow-hidden bg-current/20 sm:w-44">
                <span
                  ref={railRef}
                  className="absolute inset-0 origin-left bg-current"
                  style={{ transform: "scaleX(0)" }}
                />
              </span>
            )}
            {showCounter && (
              <span className="text-[11px] font-medium tabular-nums tracking-widest opacity-60">
                {String(lead + 1).padStart(2, "0")} /{" "}
                {String(count).padStart(2, "0")}
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

const Face = ({
  item,
  index,
  total,
  radius,
}: {
  item: ScrollStackItem;
  index: number;
  total: number;
  radius: number;
}) => (
  <article
    className="relative flex h-full w-full flex-col justify-end overflow-hidden border border-neutral-200 bg-neutral-100 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.45)] dark:border-neutral-800 dark:bg-neutral-900"
    style={{ borderRadius: `${radius}px` }}
  >
    {item.image && (
      <>
        <img
          src={item.image}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />
      </>
    )}

    <span
      className={cn(
        "absolute right-5 top-5 text-[11px] font-medium tabular-nums tracking-widest sm:right-7 sm:top-7",
        item.image ? "text-white/55" : "text-neutral-400 dark:text-neutral-500",
      )}
    >
      {String(index + 1).padStart(2, "0")}/{String(total).padStart(2, "0")}
    </span>

    <div className="relative flex flex-col gap-3 p-6 sm:gap-4 sm:p-9">
      {item.eyebrow && (
        <span
          className={cn(
            "text-[11px] font-medium uppercase tracking-[0.2em]",
            !item.accent &&
              (item.image
                ? "text-white/70"
                : "text-neutral-500 dark:text-neutral-400"),
          )}
          style={item.accent ? { color: item.accent } : undefined}
        >
          {item.eyebrow}
        </span>
      )}
      {item.title && (
        <h3
          className={cn(
            "max-w-[22ch] text-balance text-2xl font-medium leading-[1.15] tracking-tight sm:text-3xl md:text-4xl",
            item.image ? "text-white" : "text-neutral-900 dark:text-white",
          )}
        >
          {item.title}
        </h3>
      )}
      {item.body && (
        <p
          className={cn(
            "max-w-[46ch] text-sm leading-relaxed sm:text-base",
            item.image
              ? "text-white/70"
              : "text-neutral-600 dark:text-neutral-400",
          )}
        >
          {item.body}
        </p>
      )}
    </div>
  </article>
);

export default ScrollStack;
