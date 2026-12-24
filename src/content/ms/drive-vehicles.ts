import { vehicles as en, type Vehicle } from '../drive-vehicles';

/*
  The cars, in Malay: standard Malay as Singapore writes it (Dewan Bahasa dan
  Pustaka spelling, the plain register of Berita Harian). The reader is "anda".

  The English names are body styles, not model names, so each is the everyday
  Malay word for that kind of car, with no article: Hatchback, Van, Roadster
  and Pikap. "Roadster" stays as it is; Malay has no everyday word of its own
  for it, and the blurb under it says what it is. The plates (RK 01 to RK 04)
  are codes, not words, and come through from the English list unchanged.

  "Short overhangs" is said plainly ("hujung depan dan belakang pendek") rather
  than with an engineering term a reader would have to look up. The pickup's
  tray is "ruang muatan" and its crates are "peti kayu".
*/

/* Types and the default id come straight through; only the picker's words differ. */
export * from '../drive-vehicles';

const base = (id: string) => en.find((vehicle) => vehicle.id === id)!;

/**
 * The cars, in Malay.
 *
 * Bodywork, tuning and engine note are spread in from the English list, so a car
 * drives and sounds the same whichever language it was picked in. What is
 * restated is the three lines the picker shows.
 */
export const vehicles: readonly Vehicle[] = [
  {
    ...base('hatch'),
    name: 'Hatchback',
    blurb: 'Ringan, hujung depan dan belakang pendek, pantas bertukar arah.',
    character: 'Bersemangat dan mudah dipandu. Inilah kereta untuk mengenali peta.',
  },
  {
    ...base('van'),
    name: 'Van',
    blurb: 'Tinggi, bersegi dan bumbung belaka.',
    character: 'Lebih lambat memecut dan lebih lambat berhenti. Namun ia tetap gembira.',
  },
  {
    ...base('roadster'),
    name: 'Roadster',
    blurb: 'Tanpa bumbung, cermin depan rendah, tiada apa-apa di belakang kepala anda.',
    character: 'Paling pantas di sini dan paling kuat breknya.',
  },
  {
    ...base('pickup'),
    name: 'Pikap',
    blurb: 'Kabin di hadapan, ruang muatan di belakang. Peti kayu muat di situ.',
    character: 'Tidak tergesa-gesa dan kukuh di jalan. Menderum.',
  },
];

export function vehicleById(id: string | null | undefined): Vehicle {
  return vehicles.find((v) => v.id === id) ?? vehicles[0];
}
