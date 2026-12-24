import type { DateTime } from 'luxon';
import type { ApiIssue } from '@/components/booking/types';
import { calendarDate, intlLocale } from '../../config';
import type { BookingStrings } from '../booking';

/*
  The /book page, in Malay: standard Malay as Singapore writes it (Dewan Bahasa
  dan Pustaka spelling, the plain register of Berita Harian). The visitor is
  "anda"; where the page speaks for Richie he is "saya", and on the
  confirmation screen, which talks about him as the English does, he is "dia".

    · Errors. The API answers in English, so like the Chinese page this one
      never repeats the server's sentence. It picks its own by `error` code, and
      by field and zod issue code for a form the server rejected. A rate limit
      gets a Malay sentence too.
    · The visitor is thanked by the whole name as typed. The first word is
      the wrong one for many names written in Singapore: Muhammad, Nur and Siti
      open a great many Malay names, and a Chinese name opens with the surname.
    · Dates and times are assembled from numbers: the weekday names here, the
      month names from `calendarDate`. What `Intl` prints for ms-SG depends on
      the locale data of whichever engine runs it, and the calendar is rendered
      on the server and again in the browser. Times keep the English page's
      12-hour clock, written the Malay way with PG (pagi) and PTG (petang):
      9:30 PG, 2:30 PTG, and 12:00 PTG at noon.
    · A slot that is free is "kosong"; Richie being free is "lapang".
      "Free/busy" is "lapang/sibuk", and a held slot is "dikhaskan".
    · The placeholder name is a Malay one, Nur Aisyah, at the same company.com.
*/

/** Indexed by luxon's weekday, which counts from Monday as 1. */
const MS_WEEKDAYS = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'];

const weekday = (day: DateTime): string => MS_WEEKDAYS[day.weekday - 1];

/** 20 November */
const dayMonth = (day: DateTime): string => calendarDate('ms', { month: day.month, day: day.day });

/** Jumaat, 20 November */
const msDay = (day: DateTime): string => `${weekday(day)}, ${dayMonth(day)}`;

/** 9:30 PG, 2:30 PTG. Noon is 12:00 PTG, midnight 12:00 PG. */
const msClock = (at: DateTime): string =>
  `${at.hour % 12 || 12}:${String(at.minute).padStart(2, '0')} ${at.hour < 12 ? 'PG' : 'PTG'}`;

/**
 * Richie's zone is the one named on the server as well as in the browser —
 * beside the calendar, and under the chosen slot — so its names are fixed here
 * rather than looked up.
 */
const FIXED_ZONES: Record<string, { short: string; full: string }> = {
  'Asia/Singapore': { short: 'Singapura', full: 'Waktu Singapura' },
};

/** The place in a zone's id: Asia/Kuala_Lumpur gives Kuala Lumpur. */
const place = (zone: string): string => (zone.split('/').pop() ?? zone).replace(/_/g, ' ');

const zoneShort = (zone: string): string => FIXED_ZONES[zone]?.short ?? place(zone);

/**
 * A zone's Malay name: Waktu Pasifik, Waktu United Kingdom. The generic name
 * rather than the seasonal one, so a footnote does not change its wording when
 * daylight saving starts. A visitor's own zone is only ever named in the
 * browser, so `Intl` is safe to ask there. A browser without Malay names, or a
 * zone it does not know, gets the place instead: Waktu London.
 */
function zoneFull(zone: string): string {
  const fixed = FIXED_ZONES[zone];
  if (fixed) return fixed.full;
  try {
    const formatter = new Intl.DateTimeFormat(intlLocale.ms, {
      timeZone: zone,
      timeZoneName: 'longGeneric',
    });
    const name = formatter.formatToParts(new Date()).find((part) => part.type === 'timeZoneName');
    if (name && formatter.resolvedOptions().locale.startsWith('ms')) return name.value;
  } catch {
    /* A zone this engine does not know: fall through to its place name. */
  }
  return `Waktu ${place(zone)}`;
}

const msInvalidRequest = 'Ada maklumat yang tidak betul. Sila semak borang dan hantar semula.';

/*
  Chosen by field and zod's issue code, the two parts of a rejection that are not
  English. `too_big` is a value over its limit; anything else wrong with a name
  means it is missing or too short.
*/
const msField = ({ field, code }: ApiIssue): string => {
  switch (field) {
    case 'name':
      return code === 'too_big'
        ? 'Nama ini terlalu panjang. Sila pendekkan.'
        : 'Sila masukkan nama anda.';
    case 'email':
      return 'Sila masukkan alamat e-mel yang sah.';
    default:
      return msInvalidRequest;
  }
};

export const ms: BookingStrings = {
  meta: {
    title: 'Tempah sesi',
    description:
      'Pilih slot 15, 30, 45 atau 60 minit dalam kalendar saya. Hanya waktu lapang/sibuk saya yang dipaparkan — bukan apa yang sebenarnya sedang saya lakukan.',
  },

  page: {
    heading: (accent) => <>Mari kita cari {accent('masa yang sesuai')}</>,
    lede: (live) =>
      `Latihan industri, pertanyaan tentang projek, semakan kod atau sekadar berbual tentang membina sesuatu. ${
        live
          ? 'Pilih tempoh sesi dan slot. Slot itu terus dikhaskan untuk anda, dan saya akan mengesahkannya sendiri — walau apa pun keputusannya, anda akan dimaklumkan.'
          : 'Pilih tempoh sesi dan slot — kalendar ini dalam mod demo buat masa ini, jadi saya akan mengesahkannya melalui e-mel.'
      }`,
    assurances: {
      held: {
        title: 'Dikhaskan sementara saya menjawab',
        body: 'Slot anda dikhaskan sebaik sahaja anda menghantarnya, dan saya mengesahkannya sendiri — biasanya pada hari yang sama.',
      },
      byEmail: {
        title: 'Disahkan melalui e-mel',
        body: 'Kalendar ini dalam mod demo sekarang, jadi setiap permintaan saya sahkan sendiri melalui e-mel.',
      },
      freeBusy: {
        title: 'Lapang/sibuk sahaja',
        body: 'Grid ini hanya menunjukkan sama ada saya lapang — bukan tajuk acara, tetamu atau apa yang sedang saya lakukan.',
      },
      timezone: {
        title: 'Zon waktu anda',
        body: 'Setiap slot dipaparkan mengikut waktu saya dan waktu anda, jadi tiada sesiapa perlu mencongak.',
      },
    },
    emailInstead: (link) => <>Lebih suka e-mel? Hubungi saya di {link}.</>,
  },

  steps: {
    progress: 'Kemajuan tempahan',
    names: {
      when: 'Masa',
      details: 'Butiran',
      done: 'Selesai',
    },
  },

  when: {
    lengthGroup: 'Tempoh sesi',
    demoNotice:
      'Memaparkan slot demo. Setelah Google Calendar disambungkan, grid ini akan menunjukkan waktu lapang/sibuk saya yang sebenar — hanya sama ada saya lapang, bukan apa yang sedang saya lakukan.',
  },

  calendar: {
    previousMonth: 'Bulan sebelumnya',
    nextMonth: 'Bulan seterusnya',
    grid: 'Pilih tarikh',
    dayLabel: (date, freeSlots) =>
      freeSlots === null ? `${date} — tidak tersedia` : `${date} — ${freeSlots} slot kosong`,
    checking: 'Menyemak kalendar…',
  },

  slots: {
    pickDate: 'Pilih tarikh untuk melihat slot yang kosong.',
    emptyDay: 'Tiada slot pada tarikh ini — saya mengosongkan hujung minggu. Cuba pilih hari bekerja.',
    freeCount: (count) => `${count} slot kosong`,
    list: 'Masa yang tersedia',
    yourTime: (time) => `${time} waktu anda`,
    zoneNote: (owner, viewer) => `Masa dipaparkan mengikut ${owner} · zon waktu anda: ${viewer}`,
    legend: {
      free: {
        label: 'Kosong',
        description: 'Masih kosong — pilih slot ini dan ia menjadi milik anda.',
      },
      busy: { label: 'Sibuk', description: 'Sudah ditempah atau disekat dalam kalendar saya.' },
      notice: { label: 'Terlalu hampir', description: 'Dalam tempoh notis minimum saya.' },
      past: { label: 'Sudah berlalu', description: 'Masa ini sudah pun berlalu.' },
    },
    unavailableReason: {
      busy: 'Sudah ditempah',
      past: 'Masa ini telah berlalu',
      notice: 'Dalam tempoh notis minimum',
    },
  },

  details: {
    sessionLength: (minutes) => `Sesi ${minutes} minit`,
    zoneLine: (ownerZone, viewerWhen) =>
      `Waktu ${ownerZone}${viewerWhen ? ` · ${viewerWhen} waktu anda` : ''}`,
    nameLabel: 'Nama',
    namePlaceholder: 'Nur Aisyah',
    emailLabel: 'E-mel',
    emailPlaceholder: 'aisyah@company.com',
    topicLabel: 'Apa topiknya?',
    topicPlaceholder: 'Peluang latihan industri',
    /* Sent exactly as written, so Richie receives the topic in Malay. */
    topics: ['Peluang latihan industri', 'Kerjasama projek', 'Semakan kod', 'Sekadar berbual'],
    noteLabel: 'Ada apa-apa yang patut saya baca dahulu?',
    notePlaceholder: 'Pautan, sedikit konteks atau soalan yang anda mahukan jawapannya.',
    honeypot: 'Syarikat (biarkan kosong)',
    back: 'Tukar masa',
    submitting: 'Mengesahkan…',
    submit: 'Sahkan tempahan',
    privacy:
      'Butiran anda hanya digunakan untuk membuat jemputan kalendar, bukan untuk tujuan lain. Tiada senarai mel, tiada surat berita, tiada pihak ketiga.',
  },

  unavailable: {
    heading: 'Kalendar tidak tersedia',
    retry: 'Cuba lagi',
    /* Not "E-mel saya", which reads as "my email". */
    emailMe: 'Hantar e-mel kepada saya',
    emailSubject: 'Tempahan sesi',
  },

  confirmation: {
    heading: 'Slot anda telah dikhaskan',
    /*
      The request is put in the passive, as the Chinese puts it without a
      subject: a "saya" here would read as Richie, who is "dia" in the same
      breath. The details follow a colon so that "dia" in the bracket comes
      after his name. Nobody else can "menempah" that time: "mengambil masa"
      is the idiom for something taking a long time.
    */
    thanks: (strong, { name, minutes, when, ownerTime }) => (
      <>
        Terima kasih, {name.trim()}. Permintaan anda telah dihantar kepada Richie: {minutes} minit
        pada {strong(when)}
        {ownerTime ? ` (${ownerTime} waktu dia)` : ''}. Tiada orang lain boleh menempah masa itu
        sementara dia membuat keputusan.
      </>
    ),
    hearBack: (strong, by) => (
      <>
        Dia sendiri mengesahkan setiap sesi, jadi walau apa pun keputusannya, anda akan menerima
        jawapan{by ? <> selewat-lewatnya pada {strong(by)}</> : null}. Jemputan kalendar akan tiba
        sebaik sahaja dia bersetuju.
      </>
    ),
    demo: 'Mod demo — slot ini dikhaskan di laman ini, tetapi tiada jemputan kalendar dihantar kerana kelayakan Google belum dikonfigurasikan.',
    reference: 'Rujukan',
    copyReference: 'Salin rujukan',
    downloadIcs: 'Muat turun .ics',
    addToGoogle: 'Tambah ke Google',
    join: 'Pautan mesyuarat',
    bookAnother: 'Tempah sesi lain',
  },

  errors: {
    network: 'Tidak dapat menghubungi pelayan. Sila semak sambungan anda dan cuba lagi.',
    availability: {
      calendarDown:
        'Kalendar saya tidak dapat dihubungi buat masa ini, jadi slot yang kosong tidak dapat dipaparkan. Sila cuba semula sebentar lagi atau hantar sahaja e-mel kepada saya.',
      rateLimited: () =>
        'Terlalu banyak permintaan dalam masa yang singkat. Sila tunggu sebentar dan cuba lagi.',
      generic: 'Slot yang tersedia tidak dapat dimuatkan. Sila cuba lagi.',
    },
    /* A refused form is explained by its first bad field, as the server's English sentence is. */
    submit: (error) => {
      const first = error.issues?.[0];
      if (first) return msField(first);
      switch (error.error) {
        case 'invalid_request':
          return msInvalidRequest;
        case 'rate_limited':
          return 'Terlalu banyak cubaan menempah. Sila cuba lagi dalam beberapa minit.';
        case 'slot_unavailable':
          return 'Slot ini tidak dapat ditempah sekarang. Sila pilih masa lain.';
        case 'slot_already_booked':
          return 'Slot ini baru sahaja ditempah oleh orang lain. Sila pilih slot lain dan cuba lagi.';
        case 'calendar_unavailable':
          return 'Kalendar saya tidak dapat dihubungi buat masa ini, jadi tempahan anda tidak dapat dihantar. Sila cuba lagi nanti atau hantar sahaja e-mel kepada saya.';
        default:
          return 'Tempahan tidak dapat diselesaikan. Sila cuba lagi.';
      }
    },
    field: msField,
  },

  format: {
    monthTitle: (month) => calendarDate('ms', { year: month.year, month: month.month }),
    /* Sunday first, as the grid is laid out. Unique, as each is also a React key. */
    weekdayInitials: ['Ah', 'Is', 'Se', 'Ra', 'Kh', 'Ju', 'Sa'],
    dayName: (day) => `${weekday(day)} ${dayMonth(day)}`,
    dayHeading: msDay,
    time: msClock,
    dateTime: (at) => `${msDay(at)}, pukul ${msClock(at)}`,
    fullDateTime: (at) =>
      `${weekday(at)}, ${calendarDate('ms', { year: at.year, month: at.month, day: at.day })}, pukul ${msClock(at)}`,
    zoneShort,
    zoneFull,
  },
};
