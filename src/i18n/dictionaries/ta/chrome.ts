import type { ChromeStrings } from '../chrome';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

export const ta: ChromeStrings = {
  /**
   * What the shadcn primitives say when a caller gives them nothing of its own:
   * the close button of a dialog or sheet, and a command dialog's title and
   * description for screen readers.
   */
  primitives: {
    close: 'Close',
    commandTitle: 'Command Palette',
    commandDescription: 'Search for a command to run...',
  },

  palette: {
    open: 'Open command palette',
    title: 'Command palette',
    description: 'Search and jump anywhere on this site',
    placeholder: 'Jump to a page, project, or post…',
    empty: 'Nothing matches that.',
    /** Screen-reader name of the list under the input. */
    results: 'Suggestions',

    groups: {
      goTo: 'Go to',
      caseStudies: 'Case studies',
      writing: 'Writing',
      actions: 'Actions',
    },

    copyEmail: 'Copy email',
    downloadResume: 'Download résumé',
    rssFeed: 'RSS feed',
    sendEmail: 'Send an email',

    emailCopied: 'Email address copied',
    copyFailed: 'Could not copy',
    copyFailedDetail: 'Your browser blocked clipboard access.',

    /**
     * Words each fixed entry answers to, beyond its label.
     *
     * The one thing in a dictionary that is not picked by the page's language:
     * the palette matches every entry against both lists at once. Someone who
     * reads both languages types whichever word comes to mind first, so `作品`
     * has to find Work on the English site and `work` has to find 作品 on the
     * Chinese one.
     */
    search: {
      home: 'home start',
      work: 'work projects case studies',
      blog: 'blog writing posts articles',
      uses: 'uses tools setup gear stack',
      book: 'book schedule calendar meeting call',
      drive: 'drive car game 3d physics play explore town',
      pitch: 'pitch hard sell slider hire me joke',
      copyEmail: 'copy email address contact',
      resume: 'resume cv download pdf',
      rss: 'rss feed subscribe',
      github: 'github code repos source',
      linkedin: 'linkedin profile professional',
      sendEmail: 'email mail write message',
    },
  },

  audio: {
    muteSfx: 'Mute interface sounds',
    unmuteSfx: 'Unmute interface sounds',
    pauseMusic: 'Pause music',
    playMusic: 'Play background music',
    nextTrack: 'Next track',
    blocked: 'Playback was blocked',
    blockedDetail:
      'Your browser refused to start audio. Low Power Mode on iOS is the usual cause.',
  },

  reboot: {
    /** The overlay's name for a screen reader. The log itself is in `content/reboot.ts`. */
    label: 'Rebuilding the site',
    skip: 'Click anywhere to skip',
  },
};
