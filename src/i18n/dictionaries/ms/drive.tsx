import type { ReactNode } from 'react';
import type { QualityId } from '@/components/drive/quality';
import type { DriveStrings } from '../drive';

/*
  The drive, in Malay: standard Malay as Singapore writes it (Dewan Bahasa dan
  Pustaka spelling, the plain register of Berita Harian). The reader is "anda",
  Richie is "saya". Only what is drawn in HTML is here; the lettering in the
  world (the plaza letters, the boards over the gates, KM/H on the cockpit
  dial) stays English.

  These are game labels on small pedals, pills and key-cap rows, so where two
  words are both right the shorter one wins. The gas pedal is "Minyak", the
  everyday word (tekan minyak), not the formal "pemecut": the English says
  "Gas", not "Accelerator". Holding a pedal is "Tekan dan tahan", the usual
  words for a long press. The speed unit is km/j (kilometer sejam).

  "Bloom" stays in English; Malay has no term for it in use. Where the panel
  names the tier the graphics dropped to, "tahap" goes before it (diturunkan
  ke tahap Seimbang): a bare adjective does not read as a name the way the
  English capital makes "Balanced" one. The scene is "adegan", the 3D context
  "konteks 3D", the default "tetapan lalai".
*/

/** Wraps part of a sentence in whatever element the component styles it with. */
type Wrap = (text: string) => ReactNode;

export const ms: DriveStrings = {
  meta: {
    title: 'Pandu',
    description:
      'Sudut portfolio yang boleh dipandu. Fizik kenderaan sebenar, dataran untuk anda redah ke sana ke mari dan hasil kerja saya yang diletakkan di sekelilingnya.',
  },

  /** The way out, which this route has to bring itself — it covers the header. */
  backToSite: 'Kembali ke laman web',

  startCard: {
    title: (accent: Wrap) => <>Bawa {accent('kereta')} bersiar-siar</>,
    lede: 'Sebuah pekan dengan jalan lingkaran, kitaran siang dan malam yang sebenar, serta hasil kerja saya di sebalik enam pintu gerbang. Semua ini tidak berada di laluan kritikal portfolio — hanya dimuatkan jika anda minta.',
    pickBody: 'Pilih badan kereta',
    eachDiffers: 'Setiap satu ada rentak, brek dan bunyi enjinnya sendiri',
    graphics: 'Grafik',
    engineSound: (on: boolean): string => (on ? 'Bunyi enjin: hidup' : 'Bunyi enjin: mati'),
    start: 'Hidupkan enjin',
  },

  /** Keyed by tier id, so a tier added to `quality.ts` fails to compile until it is named. */
  quality: {
    high: {
      name: 'Tinggi',
      blurb: 'Bayang lembut, bloom, resolusi penuh. Memerlukan GPU diskret.',
    },
    balanced: {
      name: 'Seimbang',
      blurb: 'Bayang lembut pada separuh resolusi. Tetapan lalai.',
    },
    safe: {
      name: 'Selamat',
      blurb: 'Tanpa pascapemprosesan, bayang keras. Untuk komputer riba dan GPU lama.',
    },
  } satisfies Record<QualityId, { name: string; blurb: string }>,

  /**
   * What each key does. The key caps themselves are written in the components:
   * a key is called what is printed on it, in any language. Space is the one
   * exception, because in Malay, as in Chinese, that key has a name: "Bar ruang".
   */
  controls: {
    space: 'Bar ruang',
    drive: 'Pandu',
    handbrake: 'Brek tangan',
    horn: 'Hon',
    changeView: 'Tukar pandangan',
    openProject: 'Buka projek',
    openChapter: 'Buka bab',
    reset: 'Set semula',
  },

  /**
   * Phones and tablets, which have no keys: the names of the on-screen
   * controls, and the list that takes the key list's place on the start card
   * and in the HUD. Horn, view and reset reuse the names under `controls`.
   */
  touch: {
    /** The pad under the left thumb, named for screen readers. */
    steer: 'Stereng',
    /** Printed on the two pedals, which makes it their names too. */
    gas: 'Minyak',
    brake: 'Brek',
    /** [control, what it does], in the order they sit on the screen. */
    hints: [
      ['Stereng', 'Leret ke kiri atau kanan'],
      ['Minyak', 'Tekan dan tahan untuk memandu'],
      ['Brek', 'Tekan dan tahan untuk berhenti, kemudian undur'],
      ['Butang', 'Hon, pandangan, set semula'],
    ],
  },

  /** Shown while the physics engine and the renderer download. */
  loading: 'Memanaskan enjin',

  /** The mute button once driving. It names the state it is in, not the one it leads to. */
  sound: {
    on: 'Bunyi hidup',
    muted: 'Disenyapkan',
  },

  hud: {
    next: (position: number, total: number) => `Seterusnya · ${position} daripada ${total}`,
    allFound: (total: number) => `Kesemua ${total} ditemui`,
    allDone: 'Pandulah sepuas hati.',
    allWork: 'Lihat semua hasil kerja',
    distance: (metres: number) => `${metres} m`,
    speedUnit: 'km/j',
    /** How long a full day and night takes, in real minutes. */
    dayLength: (minutes: number) => `Sehari ${minutes} minit`,
    timeOfDay: 'Waktu dalam sehari',
    clockHolding: 'Masa terhenti',
    clockRunning: 'Masa berjalan',
    open: 'Tekan E untuk membuka',
    /** The same link on a touch screen, where there is no E to press: a button that says what it does. */
    openTouch: 'Buka',
  },

  reducedMotion: {
    heading: 'Di sini, semuanya bergerak',
    body: 'Sistem anda meminta gerakan dikurangkan, sedangkan permainan memandu sememangnya gerakan kamera yang berterusan — tiada versi lebih tenang yang berbaloi dilancarkan. Semua yang dipautkannya ada di halaman biasa.',
    seeWork: 'Lihat hasil kerja sahaja',
  },

  contextLost: {
    heading: 'Grafik kehabisan ruang',
    cause:
      'Pelayar anda telah melepaskan konteks 3D, sesuatu yang dilakukannya apabila GPU diminta lebih daripada yang ada padanya. Tiada apa-apa yang rosak dan tiada apa-apa yang hilang — cuma ia tidak dapat diteruskan dari sini.',
    turnedDown: (tier: string, accent: Wrap) => (
      <>Grafik telah diturunkan ke tahap {accent(tier)}. Jika dimulakan semula, ia sepatutnya bertahan.</>
    ),
    restart: 'Mula semula',
  },

  /** When the scene's code fails to download after Start. Only a reload fetches it again. */
  downloadFailed: {
    heading: 'Adegan tidak selesai dimuat turun',
    body: 'Sebahagian daripadanya tidak pernah sampai, jadi ia tidak dapat bermula. Jika halaman dimuat semula, ia akan dimuat turun sekali lagi.',
    reload: 'Muat semula halaman',
  },
};
