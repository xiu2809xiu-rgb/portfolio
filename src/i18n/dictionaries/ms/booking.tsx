import type { ReactNode } from 'react';
import type { DateTime } from 'luxon';
import type { ApiError, ApiIssue, BookingStep, SlotState } from '@/components/booking/types';
import { intlLocale } from '../../config';
import type { BookingStrings } from '../booking';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

/**
 * Strings for /book: the page around the flow, the three steps, and every
 * message the flow can show when something goes wrong.
 *
 * Three things here are not plain strings, for reasons that only show up in
 * the second language:
 *
 *   · Errors. The API answers in English, with a stable `error` code beside the
 *     sentence. The English page shows the server's sentence, as it always has —
 *     it was written for this form and is more specific than the code. The
 *     Chinese page cannot show it, so it picks its own words by code, and by
 *     field for a form the server rejected.
 *   · Dates and times. Each language formats its own, so the Chinese page reads
 *     11 月 20 日星期五 09:00 rather than an English date with Chinese around it.
 *   · How to address the visitor. English thanks them by first name; a Chinese
 *     name is not a first name followed by a surname.
 *
 * Not here, and staying English on purpose: the owner's approval page under
 * /book/requests, the booking emails, and the calendar event a visitor saves.
 */

/** Wraps part of a sentence in whatever element the component styles it with. */
type Wrap = (text: string) => ReactNode;
/** What the confirmation screen says was requested. */
interface HeldRequest {
  /** As the visitor typed it. */
  name: string;
  minutes: number;
  /** The start, in the visitor's zone. */
  when: string;
  /** The same start in Richie's zone, when the two differ. */
  ownerTime: string | null;
}
/**
 * Every English date on this page has always come out in en-US: the times set
 * it explicitly, and luxon's `toFormat` falls back to it wherever no locale is
 * given. `intlLocale.en` is en-SG, which would print "2:30 pm" for "2:30 PM",
 * so English keeps the locale it shipped with.
 */
const EN = 'en-US';

export const ms: BookingStrings = {
  meta: {
    title: 'Book a session',
    description:
      'Pick a 15, 30, 45, or 60 minute slot on my calendar. Only my free/busy is shown — never what I am actually doing.',
  },

  page: {
    /** `accent` wraps the words set in the lime gradient. */
    heading: (accent: Wrap): ReactNode => <>Let’s find {accent('a time')}</>,
    /** Promises only what the running calendar can keep: `live` is false in demo mode. */
    lede: (live: boolean): string =>
      `Internships, project questions, a code review, or just a conversation about building things. ${
        live
          ? 'Pick a length and a slot. It is held for you straight away, and I’ll confirm it myself — you’ll hear back either way.'
          : 'Pick a length and a slot — this calendar is in demo mode at the moment, so I’ll confirm by email.'
      }`,
    assurances: {
      held: {
        title: 'Held while I answer',
        body: 'Your slot is reserved the moment you submit, and I confirm it myself — usually the same day.',
      },
      /** Takes `held`'s place in demo mode. */
      byEmail: {
        title: 'Confirmed by email',
        body: 'The calendar is in demo mode right now, so I confirm each request by email myself.',
      },
      freeBusy: {
        title: 'Free/busy only',
        body: 'The grid shows whether I am free — never event titles, guests, or what I am doing.',
      },
      timezone: {
        title: 'Your timezone',
        body: 'Every slot is shown in my time and yours, so nobody does mental arithmetic.',
      },
    },
    /** `link` is the mailto link, already rendered. */
    emailInstead: (link: ReactNode): ReactNode => <>Prefer email? Reach me at {link}.</>,
  },

  steps: {
    progress: 'Booking progress',
    names: {
      when: 'When',
      details: 'Details',
      done: 'Done',
    } satisfies Record<BookingStep, string>,
  },

  /** Step one, around the calendar. Durations are `commonDict.minutes`. */
  when: {
    lengthGroup: 'Session length',
    demoNotice:
      'Showing demo availability. Once Google Calendar is connected this grid reflects my real free/busy — only whether I am free, never what I am doing.',
  },

  calendar: {
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    grid: 'Choose a date',
    /** A day cell's name for a screen reader. `freeSlots` is null when it cannot be booked. */
    dayLabel: (date: string, freeSlots: number | null): string =>
      freeSlots === null ? `${date} — unavailable` : `${date} — ${freeSlots} slots free`,
    checking: 'Checking calendar…',
  },

  slots: {
    pickDate: 'Pick a date to see what is open.',
    emptyDay: 'Nothing on this day — I keep weekends clear. Try a weekday.',
    freeCount: (count: number) => `${count} free`,
    list: 'Available times',
    /** Under a slot, when the visitor is in another time zone. */
    yourTime: (time: string) => `${time} your time`,
    zoneNote: (owner: string, viewer: string) => `Times shown in ${owner} · your zone is ${viewer}`,
    /** The legend, keyed by state. `description` is its tooltip. */
    legend: {
      free: { label: 'Free', description: 'Open — pick it and it is yours.' },
      busy: { label: 'Busy', description: 'Already booked or blocked on my calendar.' },
      notice: { label: 'Too soon', description: 'Inside my minimum notice window.' },
      past: { label: 'Past', description: 'This time has already gone.' },
    } satisfies Record<SlotState, { label: string; description: string }>,
    /** Tooltip on a slot that cannot be taken. */
    unavailableReason: {
      busy: 'Already booked',
      past: 'This time has passed',
      notice: 'Inside the minimum-notice window',
    } satisfies Record<Exclude<SlotState, 'free'>, string>,
  },

  details: {
    sessionLength: (minutes: number) => `${minutes} minute session`,
    /** Under the chosen slot. `viewerWhen` is that moment in the visitor's zone, if it differs. */
    zoneLine: (ownerZone: string, viewerWhen: string | null): string =>
      `${ownerZone} time${viewerWhen ? ` · ${viewerWhen} your time` : ''}`,
    nameLabel: 'Name',
    namePlaceholder: 'Jamie Tan',
    emailLabel: 'Email',
    emailPlaceholder: 'jamie@company.com',
    topicLabel: 'What is it about?',
    topicPlaceholder: 'Internship opportunity',
    /**
     * One-tap topics. A pick is sent exactly as written, so Richie receives it in the language
     * the visitor was reading.
     */
    topics: ['Internship opportunity', 'Project collaboration', 'Code review', 'Just a chat'],
    noteLabel: 'Anything I should read first?',
    notePlaceholder: 'A link, some context, or a question you want answered.',
    /** The honeypot's label. Hidden from people; a bot reads it like any other field. */
    honeypot: 'Company (leave blank)',
    back: 'Change time',
    submitting: 'Confirming…',
    submit: 'Confirm booking',
    privacy:
      'Your details are used to create the calendar invite and nothing else. No list, no newsletter, no third parties.',
  },

  /** In place of the calendar when availability cannot be read at all. */
  unavailable: {
    heading: 'Calendar unavailable',
    retry: 'Try again',
    emailMe: 'Email me instead',
    /** Subject line of the email that button starts. */
    emailSubject: 'Booking a session',
  },

  confirmation: {
    heading: 'Your slot is held',
    thanks: (strong: Wrap, { name, minutes, when, ownerTime }: HeldRequest): ReactNode => (
      <>
        Thanks {name.split(/\s+/)[0]} — I’ve asked Richie about {minutes} minutes on {strong(when)}
        {ownerTime ? ` (${ownerTime} his time)` : ''}. Nobody else can take that time while he
        decides.
      </>
    ),
    /** `by` is when the hold lapses, in the visitor's zone. */
    hearBack: (strong: Wrap, by: string | null): ReactNode => (
      <>
        He confirms each session himself, so you’ll hear back either way
        {by ? <> by {strong(by)}</> : null}. The calendar invitation arrives once he says yes.
      </>
    ),
    demo: 'Demo mode — the slot is held on this site, but no calendar invite was sent because Google credentials are not configured yet.',
    reference: 'Reference',
    copyReference: 'Copy reference',
    downloadIcs: 'Download .ics',
    addToGoogle: 'Add to Google',
    join: 'Join link',
    bookAnother: 'Book another session',
  },

  errors: {
    /** No response arrived at all. */
    network: 'Could not reach the server. Check your connection and try again.',
    /**
     * Loading availability failed. Upstream text is never shown here — Google's
     * reasons read like "invalid_grant" — except a rate limit, which English has
     * always repeated from the server.
     */
    availability: {
      calendarDown:
        "I can't reach my calendar right now, so I can't show what's free. Try again in a minute, or just email me.",
      rateLimited: (serverMessage: string): string => serverMessage,
      generic: 'Could not load availability. Please try again.',
    },
    /** The booking was refused. Shown above the form, and as a toast when the slot went. */
    submit: (error: ApiError): string =>
      error.message || 'Could not complete the booking. Please try again.',
    /** One field the server rejected, shown under that field. */
    field: (issue: ApiIssue): string => issue.message,
  },

  /** Every date and time on the page. Each takes a DateTime already in the zone it describes. */
  format: {
    monthTitle: (month: DateTime) => month.setLocale(EN).toFormat('LLLL yyyy'),
    /** Column heads, Sunday first, as the grid is laid out. */
    weekdayInitials: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    /** A day cell's date, for its screen-reader name. */
    dayName: (day: DateTime) => day.setLocale(EN).toFormat('cccc d LLLL'),
    /** Above the slots for one day. */
    dayHeading: (day: DateTime) => day.setLocale(EN).toFormat('cccc, d LLLL'),
    time: (at: DateTime) => at.setLocale(EN).toFormat('h:mm a'),
    dateTime: (at: DateTime) => at.setLocale(EN).toFormat("cccc d LLLL 'at' h:mm a"),
    fullDateTime: (at: DateTime) => at.setLocale(EN).toFormat("cccc d LLLL yyyy 'at' h:mm a"),
    /** A zone in a few words: "Singapore". */
    zoneShort: (zone: string) => zone.split('/')[1]?.replace('_', ' ') ?? zone,
    /** A zone named in full: "Asia/Singapore". */
    zoneFull: (zone: string) => zone.replace('_', ' '),
  },
};
