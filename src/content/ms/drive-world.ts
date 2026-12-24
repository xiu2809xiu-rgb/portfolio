import { districts as en, type District } from '../drive-world';

/*
  The six chapters, in Malay: standard Malay as Singapore writes it (Dewan
  Bahasa dan Pustaka spelling, the plain register of Berita Harian). The reader
  is "anda", Richie is "saya".

  Geometry is not restated. The constants, the gate maths and `onRoad` come
  straight through from the English module, so the map is laid out once and
  every language drives on the same tarmac. `onRoad` and `inDistrict` read only
  bearings and radii, which are spread in below unchanged.

  Numbers are words where the English spells them out. Three lines are shared
  with other pages and must stay word for word the same as there: "Tamat
  pengajian pada 2028." (the pitch page), the workshop blurb (pitch line 26,
  where the link sits on "di pelayan") and "Kelab itu bertapak dalam sembang
  kumpulan" (the heading in the Table Tennis CCA case study).
*/
export * from '../drive-world';

const base = (id: string) => en.find((district) => district.id === id)!;

/**
 * The six chapters, in Malay.
 *
 * Only what the HUD prints is restated: the name, the line above it and the
 * line below. Project names stay as they are written everywhere else on the
 * site, so SmartRecap, CertAIn and Singink & SwapLah keep their English names
 * outright.
 *
 * The boards over the gates are painted from the English list on purpose —
 * they are part of the world rather than part of the interface, and the 3D
 * components keep importing `../drive-world` directly.
 */
export const districts: readonly District[] = [
  {
    ...base('campus'),
    name: 'Politeknik Nanyang',
    kicker: 'Di sinilah bermulanya',
    blurb: 'Diploma Teknologi Maklumat. Tamat pengajian pada 2028.',
  },
  {
    ...base('arena'),
    kicker: 'Tempat pertama · NYP × AWS 2026',
    blurb: 'Dua puluh lima komponen halaman dalam satu sesi semalam suntuk. Hasilnya: tempat pertama.',
  },
  {
    ...base('studio'),
    kicker: 'Purata SUS 74.2',
    blurb: 'Sembilan peserta, tiga senario dan satu tetingkap timbul yang menyekat lima daripada mereka.',
  },
  {
    ...base('workshop'),
    kicker: 'Flask, tiket, pengurusan pengguna',
    blurb: 'Dua belas laluan, enam jadual, lima belas peraturan pengesahan — di pelayan, tempat ia benar-benar bermakna.',
  },
  {
    ...base('court'),
    name: 'CCA Tenis Meja',
    kicker: 'Daripada wireframe kepada binaan yang berfungsi',
    blurb: 'Kelab itu bertapak dalam sembang kumpulan. Kini ia ada rumah sendiri.',
  },
  {
    ...base('lookout'),
    name: 'Sapa saya',
    kicker: 'Sedia untuk latihan industri pada 2027',
    blurb: 'Ada kalendar sebenar di sebalik ini. Pilih satu slot.',
  },
];
