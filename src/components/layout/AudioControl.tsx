'use client';

import { Music, Pause, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { playlist } from '@/content/audio';
import { chromeDict } from '@/i18n/dictionaries/chrome';
import { useT } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';
import { useAudio } from './AudioProvider';

/**
 * The sound and music toggles.
 *
 * In the header's actions, beside the language menu, wherever the header has
 * room for its full row of links; at the top of the menu everywhere else.
 * SiteHeader places both copies and shows one. They used to float over the
 * bottom-left corner of every page, and below about 1380px that corner is
 * where lines of text begin: the control covered their first letters as they
 * scrolled past, and on a phone it covered the start of every line. Audio is a
 * preference, not something to watch, so it goes where people look for
 * settings.
 *
 * The header's copy is the two toggles and nothing more. That row is full in
 * every language, in Malay and Tamil to within a few pixels, and the
 * next-track button and the track's title that join the toggles while music
 * plays pushed its links and buttons onto two lines; there the title is in
 * the pause button's tooltip instead, and the next track comes when this one
 * ends. The menu has room for all of it.
 *
 * Marked `data-no-sound` so the click-sound delegation ignores it — playing a
 * click while muting is a small absurdity.
 */
export function SoundControls({ placement }: { placement: 'header' | 'menu' }) {
  const { sfxEnabled, musicPlaying, trackIndex, hasMusic, toggleSfx, toggleMusic, nextTrack } =
    useAudio();
  const t = useT(chromeDict).audio;

  const track = playlist[trackIndex];
  const full = placement === 'menu';
  // Each button names what pressing it will do, as its tooltip and to a screen reader.
  const sfxLabel = sfxEnabled ? t.muteSfx : t.unmuteSfx;
  const musicLabel = musicPlaying ? t.pauseMusic : t.playMusic;

  /*
    Header buttons match the language menu's height beside them, and grow to a
    full fingertip on a touch screen. In the menu they are always that size:
    whoever opens the menu is most likely holding a phone.
  */
  const button = full ? 'size-11' : 'size-8 pointer-coarse:size-11';

  return (
    <div
      data-no-sound
      className={cn(
        'flex items-center gap-px rounded-full border border-hairline',
        // Free to narrow on the smallest phones, where a long title is what gives.
        full && 'min-w-0 bg-white/[0.02] p-0.5',
      )}
    >
      <button
        type="button"
        onClick={toggleSfx}
        aria-pressed={sfxEnabled}
        title={sfxLabel}
        className={cn(
          'grid shrink-0 place-items-center rounded-full transition-colors',
          button,
          sfxEnabled
            ? 'bg-lime/12 text-lime'
            : 'text-muted-foreground hover:bg-white/[0.06] hover:text-foreground',
        )}
      >
        {sfxEnabled ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
        <span className="sr-only">{sfxLabel}</span>
      </button>

      {hasMusic ? (
        <>
          <span className="h-4 w-px shrink-0 bg-hairline" aria-hidden />

          <button
            type="button"
            onClick={toggleMusic}
            aria-pressed={musicPlaying}
            title={musicPlaying && track ? `${musicLabel} · ${track.title}` : musicLabel}
            className={cn(
              'grid shrink-0 place-items-center rounded-full transition-colors',
              button,
              musicPlaying
                ? 'bg-lime/12 text-lime'
                : 'text-muted-foreground hover:bg-white/[0.06] hover:text-foreground',
            )}
          >
            {musicPlaying ? <Pause className="size-3.5" /> : <Music className="size-3.5" />}
            <span className="sr-only">{musicLabel}</span>
          </button>

          {full && musicPlaying && track ? (
            <>
              <span className="min-w-0 max-w-[11rem] truncate px-1 font-mono text-label text-muted-foreground">
                {track.title}
              </span>

              {playlist.length > 1 ? (
                <button
                  type="button"
                  onClick={nextTrack}
                  title={t.nextTrack}
                  className={cn(
                    'grid shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground',
                    button,
                  )}
                >
                  <SkipForward className="size-3.5" />
                  <span className="sr-only">{t.nextTrack}</span>
                </button>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/**
 * Mounted by the root layout after the footer, where the floating control used
 * to be. The controls are drawn by SiteHeader now (see SoundControls above), so
 * this renders nothing; it stays exported until the layout stops mounting it.
 */
export function AudioControl() {
  return null;
}
