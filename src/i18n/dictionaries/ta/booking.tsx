import type { DateTime } from 'luxon';
import type { ApiIssue } from '@/components/booking/types';
import { calendarDate, intlLocale } from '../../config';
import type { BookingStrings } from '../booking';

/**
 * Strings for /book, in Tamil as written in Singapore.
 *
 * Modern standard written Tamil. The visitor is addressed as நீங்கள், with
 * polite imperatives (தேர்ந்தெடுங்கள், மீண்டும் முயலுங்கள்). Richie speaks as நான்
 * on the page; on the confirmation screen the site speaks for him, as the
 * English does ("I’ve asked Richie… he confirms"), so there he is அவர். Labels
 * that name a step or a state are nouns (நேரம், விவரங்கள், காலி, நிரம்பியது).
 *
 * The three things the Chinese explains are handled the same way here:
 *
 *   · Errors. The API answers in English, with a stable `error` code beside the
 *     sentence. This page cannot show that sentence, so it picks its own words
 *     by code, and by field for a form the server rejected.
 *   · Dates and times are assembled from numbers rather than asked of `Intl`
 *     (see the note above the helpers).
 *   · The visitor is thanked by the whole name, as the Chinese does. A Tamil
 *     name in Singapore does not split into a first name and a surname the way
 *     "Jamie Tan" does: the second word of கவிதா ராஜன் is a father's name, and
 *     the same person may write R. கவிதா, so the first word is not reliably
 *     the one to thank someone by.
 *
 * And three that are Tamil's own:
 *
 *   · No case ending is ever glued onto a variable: the value may be Tamil,
 *     Latin or a number, and `${zone}இல்` would print a word nobody writes.
 *     A separate word follows instead — `{when} மணிக்கு` (at), `{by} மணிக்குள்`
 *     (by), `உங்கள் நேரப்படி {time}` (your time).
 *   · A Tamil time-zone name is a whole phrase that already ends in நேரம்
 *     (சிங்கப்பூர் நேரம், யுனைடெட் கிங்டம் நேரம்), or else an offset such as
 *     GMT+00:00, so no sentence adds நேரம் after a zone; a colon introduces
 *     it instead.
 *   · The one-tap topics are sent exactly as written, so Richie receives them
 *     in Tamil. The placeholder name is an example in Tamil script, not a person.
 *
 * Not here, and staying English on purpose: the owner's approval page under
 * /book/requests, the booking emails, and the calendar event a visitor saves.
 */

/*
  Tamil dates and times are assembled here from numbers, not asked of `Intl`.
  The calendar's month and its day names are in the server's HTML and rendered
  again in the browser; the two must produce the same characters, and `Intl`
  only promises that when both sides carry the same locale data. It would also
  print a US-style date with Tamil words in it (நவம்பர் 20, வெள்ளி), which is
  not how this site writes one. `calendarDate` gives day, month, year.
*/

/** Indexed by luxon's weekday, which counts from Monday as 1. */
const TA_WEEKDAYS = [
  'திங்கட்கிழமை',
  'செவ்வாய்க்கிழமை',
  'புதன்கிழமை',
  'வியாழக்கிழமை',
  'வெள்ளிக்கிழமை',
  'சனிக்கிழமை',
  'ஞாயிற்றுக்கிழமை',
];

/** வெள்ளிக்கிழமை, 20 நவம்பர் */
const taDay = (day: DateTime): string =>
  `${TA_WEEKDAYS[day.weekday - 1]}, ${calendarDate('ta', { month: day.month, day: day.day })}`;

/** வெள்ளிக்கிழமை, 20 நவம்பர் 2026 */
const taDayWithYear = (day: DateTime): string =>
  `${TA_WEEKDAYS[day.weekday - 1]}, ${calendarDate('ta', { year: day.year, month: day.month, day: day.day })}`;

/**
 * The part of the day that comes before a time. Singapore Tamil writes a time
 * on the 12-hour clock with this word in front — காலை 9:00, பிற்பகல் 2:30 —
 * rather than with AM/PM after it, or on the 24-hour clock the Chinese uses.
 */
function dayPart(hour: number): string {
  if (hour === 0) return 'நள்ளிரவு';
  if (hour < 6) return 'அதிகாலை';
  if (hour < 12) return 'காலை';
  if (hour === 12) return 'நண்பகல்';
  if (hour < 16) return 'பிற்பகல்';
  if (hour < 19) return 'மாலை';
  return 'இரவு';
}

/** பிற்பகல் 2:30 */
const taClock = (at: DateTime): string =>
  `${dayPart(at.hour)} ${at.hour % 12 || 12}:${String(at.minute).padStart(2, '0')}`;

/**
 * The one zone named on the server as well as in the browser — Richie's, in the
 * line above the calendar — so its name is fixed here rather than looked up.
 * Shorter than `Intl`'s சிங்கப்பூர் நிலையான நேரம், and the form the rest of the
 * Tamil site uses.
 */
const TA_ZONE_NAMES: Record<string, string> = { 'Asia/Singapore': 'சிங்கப்பூர் நேரம்' };

/**
 * A zone's Tamil name — யுனைடெட் கிங்டம் நேரம், இந்திய நிலையான நேரம். The generic
 * name rather than the seasonal one, so a footnote does not change its wording
 * when daylight saving starts. A visitor's own zone is only ever named in the
 * browser, so `Intl` is safe to ask there. Falls back to the id for a zone it
 * does not know.
 */
function zoneName(zone: string): string {
  const fixed = TA_ZONE_NAMES[zone];
  if (fixed) return fixed;
  try {
    const formatter = new Intl.DateTimeFormat(intlLocale.ta, {
      timeZone: zone,
      timeZoneName: 'longGeneric',
    });
    const name = formatter.formatToParts(new Date()).find((part) => part.type === 'timeZoneName');
    return name?.value ?? zone;
  } catch {
    return zone;
  }
}

const taInvalidRequest = 'சில விவரங்கள் சரியாக இல்லை. சரிபார்த்து மீண்டும் சமர்ப்பியுங்கள்.';

/*
  Chosen by field and zod's issue code, the two parts of a rejection that are not
  English. `too_big` is a value over its limit; anything else wrong with a name
  means it is missing or too short.
*/
const taField = ({ field, code }: ApiIssue): string => {
  switch (field) {
    case 'name':
      return code === 'too_big'
        ? 'பெயர் மிக நீளமாக உள்ளது. சுருக்கி எழுதுங்கள்.'
        : 'உங்கள் பெயரை உள்ளிடுங்கள்.';
    case 'email':
      return 'சரியான மின்னஞ்சல் முகவரியை உள்ளிடுங்கள்.';
    default:
      return taInvalidRequest;
  }
};

export const ta: BookingStrings = {
  meta: {
    title: 'சந்திப்பு முன்பதிவு',
    description:
      'என் நாள்காட்டியில் 15, 30, 45 அல்லது 60 நிமிடச் சந்திப்புக்கு ஒரு நேரத்தைத் தேர்ந்தெடுங்கள். எனக்கு நேரம் இருக்கிறதா இல்லையா என்பது மட்டுமே காட்டப்படும் — நான் உண்மையில் என்ன செய்கிறேன் என்பது ஒருபோதும் காட்டப்படாது.',
  },

  page: {
    /* The doubled க் of the sandhi belongs to the first word, so it sits inside the wrapper. */
    heading: (accent) => <>{accent('ஒரு நேரத்தைக்')} கண்டுபிடிப்போம்</>,
    lede: (live) =>
      `உள்ளகப் பயிற்சி வாய்ப்புகள், திட்டங்கள் பற்றிய கேள்விகள், குறியீட்டு மதிப்பாய்வு அல்லது உருவாக்குவது பற்றிய ஒரு சிறு உரையாடல். ${
        live
          ? 'கால அளவையும் நேரத்தையும் தேர்ந்தெடுங்கள். அந்த நேரம் உடனே உங்களுக்காக ஒதுக்கி வைக்கப்படும்; நானே அதை உறுதிசெய்வேன் — எப்படியானாலும் உங்களுக்குப் பதில் கிடைக்கும்.'
          : 'கால அளவையும் நேரத்தையும் தேர்ந்தெடுங்கள் — இந்த நாள்காட்டி தற்போது செயல்விளக்கப் பயன்முறையில் உள்ளது; எனவே மின்னஞ்சல் வழியாக உறுதிசெய்வேன்.'
      }`,
    assurances: {
      held: {
        title: 'நான் பதிலளிக்கும் வரை ஒதுக்கி வைக்கப்படும்',
        body: 'நீங்கள் சமர்ப்பித்த உடனேயே உங்கள் நேரம் ஒதுக்கி வைக்கப்படும்; அதை நானே உறுதிசெய்வேன் — பொதுவாக அதே நாளில்.',
      },
      byEmail: {
        title: 'மின்னஞ்சல் வழியாக உறுதிசெய்யப்படும்',
        body: 'நாள்காட்டி இப்போது செயல்விளக்கப் பயன்முறையில் உள்ளது; எனவே ஒவ்வொரு கோரிக்கையையும் நானே மின்னஞ்சல் வழியாக உறுதிசெய்வேன்.',
      },
      freeBusy: {
        title: 'காலி/நிரம்பியது மட்டும்',
        body: 'எனக்கு நேரம் இருக்கிறதா என்பதை நாள்காட்டி காட்டும் — நிகழ்வுத் தலைப்புகளையோ, விருந்தினர்களையோ, நான் என்ன செய்கிறேன் என்பதையோ ஒருபோதும் காட்டாது.',
      },
      timezone: {
        title: 'உங்கள் நேர மண்டலம்',
        body: 'எல்லா நேரங்களும் என் நேரப்படியும் உங்கள் நேரப்படியும் காட்டப்படுகின்றன; யாரும் மனக்கணக்குப் போட வேண்டியதில்லை.',
      },
    },
    emailInstead: (link) => (
      <>மின்னஞ்சல்தான் வசதியா? {link} என்ற முகவரியில் என்னைத் தொடர்புகொள்ளுங்கள்.</>
    ),
  },

  steps: {
    progress: 'முன்பதிவு நிலை',
    names: {
      when: 'நேரம்',
      details: 'விவரங்கள்',
      done: 'முடிந்தது',
    },
  },

  when: {
    lengthGroup: 'சந்திப்பின் கால அளவு',
    demoNotice:
      'மாதிரி நேரங்கள் காட்டப்படுகின்றன. Google நாள்காட்டி இணைக்கப்பட்டதும், எனக்கு உண்மையில் நேரம் இருக்கிறதா இல்லையா என்பதை மட்டுமே இந்த அட்டவணை காட்டும் — நான் என்ன செய்கிறேன் என்பதை ஒருபோதும் காட்டாது.',
  },

  calendar: {
    previousMonth: 'முந்தைய மாதம்',
    nextMonth: 'அடுத்த மாதம்',
    grid: 'தேதியைத் தேர்ந்தெடுங்கள்',
    /* "Free slots: 3" rather than "3 free slots", so one slot reads as well as five. */
    dayLabel: (date, freeSlots) =>
      freeSlots === null
        ? `${date} — முன்பதிவு செய்ய இயலாது`
        : `${date} — காலி நேரங்கள்: ${freeSlots}`,
    checking: 'நாள்காட்டியைச் சரிபார்க்கிறது…',
  },

  slots: {
    pickDate: 'எந்த நேரங்கள் காலியாக உள்ளன என்று பார்க்க, ஒரு தேதியைத் தேர்ந்தெடுங்கள்.',
    emptyDay:
      'இந்த நாளில் முன்பதிவுக்கு நேரம் எதுவும் இல்லை — வார இறுதிகளை நான் காலியாக வைத்திருக்கிறேன். ஒரு வார நாளைத் தேர்ந்தெடுத்துப் பாருங்கள்.',
    freeCount: (count) => `${count} காலி`,
    list: 'கிடைக்கும் நேரங்கள்',
    yourTime: (time) => `உங்கள் நேரப்படி ${time}`,
    zoneNote: (owner, viewer) => `காட்டப்படும் நேரம்: ${owner} · உங்கள் நேர மண்டலம்: ${viewer}`,
    legend: {
      free: { label: 'காலி', description: 'காலியாக உள்ளது — தேர்ந்தெடுத்தால் உங்களுடையது.' },
      busy: {
        label: 'நிரம்பியது',
        description: 'ஏற்கெனவே முன்பதிவாகிவிட்டது, அல்லது என் நாள்காட்டியில் மூடப்பட்டுள்ளது.',
      },
      notice: {
        label: 'அவகாசம் போதாது',
        description: 'என் குறைந்தபட்ச முன்னறிவிப்புக் காலத்துக்குள் உள்ளது.',
      },
      past: { label: 'கடந்தது', description: 'இந்த நேரம் ஏற்கெனவே கடந்துவிட்டது.' },
    },
    unavailableReason: {
      busy: 'ஏற்கெனவே முன்பதிவாகிவிட்டது',
      past: 'இந்த நேரம் கடந்துவிட்டது',
      notice: 'குறைந்தபட்ச முன்னறிவிப்புக் காலத்துக்குள் உள்ளது',
    },
  },

  details: {
    sessionLength: (minutes) => `${minutes} நிமிடச் சந்திப்பு`,
    /* The zone's name already ends in நேரம், so nothing is added after it. */
    zoneLine: (ownerZone, viewerWhen) =>
      `${ownerZone}${viewerWhen ? ` · உங்கள் நேரப்படி ${viewerWhen}` : ''}`,
    nameLabel: 'பெயர்',
    namePlaceholder: 'கவிதா ராஜன்',
    emailLabel: 'மின்னஞ்சல்',
    emailPlaceholder: 'kavitha@company.com',
    topicLabel: 'இது எதைப் பற்றியது?',
    topicPlaceholder: 'உள்ளகப் பயிற்சி வாய்ப்பு',
    topics: ['உள்ளகப் பயிற்சி வாய்ப்பு', 'திட்டக் கூட்டுப்பணி', 'குறியீட்டு மதிப்பாய்வு', 'ஒரு சிறு உரையாடல்'],
    noteLabel: 'நான் முன்கூட்டியே படிக்க வேண்டியது ஏதேனும் உள்ளதா?',
    notePlaceholder: 'ஓர் இணைப்பு, சில பின்னணி விவரங்கள் அல்லது நீங்கள் பதில் பெற விரும்பும் கேள்வி.',
    honeypot: 'நிறுவனம் (காலியாக விடுங்கள்)',
    back: 'நேரத்தை மாற்றுங்கள்',
    submitting: 'உறுதிசெய்கிறது…',
    submit: 'முன்பதிவை உறுதிசெய்யுங்கள்',
    privacy:
      'உங்கள் விவரங்கள் நாள்காட்டி அழைப்பை உருவாக்க மட்டுமே பயன்படுத்தப்படும்; வேறு எதற்கும் அல்ல. அஞ்சல் பட்டியல் இல்லை, செய்தி மடல் இல்லை, மூன்றாம் தரப்பினரும் இல்லை.',
  },

  unavailable: {
    heading: 'நாள்காட்டி கிடைக்கவில்லை',
    retry: 'மீண்டும் முயலுங்கள்',
    emailMe: 'மாறாக எனக்கு மின்னஞ்சல் அனுப்புங்கள்',
    emailSubject: 'சந்திப்பு முன்பதிவு',
  },

  confirmation: {
    heading: 'உங்கள் நேரம் ஒதுக்கி வைக்கப்பட்டுள்ளது',
    /*
      The whole name, as the Chinese does: see the note at the top of the file.
      `when` ends in a time, so மணிக்கு ("at") follows it as a word of its own.
    */
    thanks: (strong, { name, minutes, when, ownerTime }) => (
      <>
        நன்றி, {name.trim()}. {strong(when)} மணிக்கு
        {ownerTime ? ` (அவருடைய நேரப்படி ${ownerTime})` : ''} {minutes} நிமிடம் ஒதுக்க
        முடியுமா என்று Richie-யிடம் கேட்டிருக்கிறேன். அவர் முடிவு செய்யும் வரை, அந்த நேரத்தை
        வேறு யாரும் எடுத்துக்கொள்ள முடியாது.
      </>
    ),
    hearBack: (strong, by) => (
      <>
        ஒவ்வொரு சந்திப்பையும் அவரே உறுதிசெய்வார்; எனவே எப்படியானாலும்
        {by ? <> {strong(by)} மணிக்குள்</> : null} உங்களுக்குப் பதில் கிடைக்கும். அவர் சரி என்று
        சொன்னதும் நாள்காட்டி அழைப்பு வந்து சேரும்.
      </>
    ),
    demo: 'செயல்விளக்கப் பயன்முறை — இந்தத் தளத்தில் உங்கள் நேரம் ஒதுக்கி வைக்கப்பட்டுள்ளது; ஆனால் Google அணுகல் விவரங்கள் இன்னும் அமைக்கப்படாததால், நாள்காட்டி அழைப்பு அனுப்பப்படவில்லை.',
    reference: 'முன்பதிவு எண்',
    copyReference: 'முன்பதிவு எண்ணை நகலெடுங்கள்',
    downloadIcs: '.ics கோப்பைப் பதிவிறக்குங்கள்',
    addToGoogle: 'Google நாள்காட்டியில் சேருங்கள்',
    join: 'சந்திப்பில் சேருங்கள்',
    bookAnother: 'இன்னொரு சந்திப்பை முன்பதிவு செய்யுங்கள்',
  },

  errors: {
    network: 'சேவையகத்தை அணுக முடியவில்லை. உங்கள் இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள்.',
    availability: {
      calendarDown:
        'இப்போது என் நாள்காட்டியை அணுக முடியவில்லை; அதனால் எந்த நேரங்கள் காலியாக உள்ளன என்று காட்ட முடியவில்லை. ஒரு நிமிடம் கழித்து மீண்டும் முயலுங்கள், அல்லது எனக்கு நேரடியாக மின்னஞ்சல் அனுப்புங்கள்.',
      /* The server's sentence is English, so this page says it in its own words. */
      rateLimited: () =>
        'குறுகிய நேரத்தில் பல கோரிக்கைகள் வந்துவிட்டன. சற்றுப் பொறுத்து மீண்டும் முயலுங்கள்.',
      generic: 'கிடைக்கும் நேரங்களை ஏற்ற முடியவில்லை. மீண்டும் முயலுங்கள்.',
    },
    /* A refused form is explained by its first bad field, as the server's English sentence is. */
    submit: (error) => {
      const first = error.issues?.[0];
      if (first) return taField(first);
      switch (error.error) {
        case 'invalid_request':
          return taInvalidRequest;
        case 'rate_limited':
          return 'முன்பதிவு செய்ய மிகப் பல முறை முயன்றுவிட்டீர்கள். சில நிமிடங்கள் கழித்து மீண்டும் முயலுங்கள்.';
        case 'slot_unavailable':
          return 'அந்த நேரத்தை இப்போது முன்பதிவு செய்ய இயலாது. வேறொரு நேரத்தைத் தேர்ந்தெடுங்கள்.';
        case 'slot_already_booked':
          return 'அந்த நேரத்தை இப்போதுதான் வேறொருவர் முன்பதிவு செய்துவிட்டார். வேறொரு நேரத்தைத் தேர்ந்தெடுத்து மீண்டும் முயலுங்கள்.';
        case 'calendar_unavailable':
          return 'இப்போது என் நாள்காட்டியை அணுக முடியவில்லை; அதனால் உங்கள் முன்பதிவைச் சமர்ப்பிக்க முடியவில்லை. சிறிது நேரம் கழித்து மீண்டும் முயலுங்கள், அல்லது எனக்கு நேரடியாக மின்னஞ்சல் அனுப்புங்கள்.';
        default:
          return 'முன்பதிவை முடிக்க முடியவில்லை. மீண்டும் முயலுங்கள்.';
      }
    },
    field: taField,
  },

  format: {
    monthTitle: (month) => calendarDate('ta', { year: month.year, month: month.month }),
    /* Sunday first, as the grid is laid out. */
    weekdayInitials: ['ஞா', 'தி', 'செ', 'பு', 'வி', 'வெ', 'ச'],
    dayName: taDay,
    dayHeading: taDay,
    time: taClock,
    dateTime: (at) => `${taDay(at)}, ${taClock(at)}`,
    fullDateTime: (at) => `${taDayWithYear(at)}, ${taClock(at)}`,
    zoneShort: zoneName,
    zoneFull: zoneName,
  },
};
