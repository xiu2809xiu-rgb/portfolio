import { vehicles as en, type Vehicle } from '../drive-vehicles';

/* Types and the default id come straight through; only the picker's words differ. */
export * from '../drive-vehicles';

const base = (id: string) => en.find((vehicle) => vehicle.id === id)!;

/**
 * The cars, in Tamil as written in Singapore.
 *
 * Bodywork, tuning and engine note are spread in from the English list, so a car
 * drives and sounds the same whichever language it was picked in. What is
 * restated is the three lines the picker shows.
 *
 * The English names are body styles, not model names, so each is the everyday
 * Tamil word for that kind of car and no badge is invented: ஹேட்ச்பேக், வேன்
 * and பிக்அப் in Tamil script, as Singapore Tamil writes them, and திறந்த கூரைக்
 * கார் for the roadster, which has no such loanword. The plates (RK 01–RK 04)
 * are spread in and stay as they are.
 *
 * The lines stay as short and dry as the English. Car words are the plain ones:
 * கூரை (roof), முன்கண்ணாடி (windscreen), ஓட்டுநர் அறை (cab), சரக்குத் தளம்
 * (tray). "Short overhangs" is said in words, as little body reaching past the
 * wheels, because Tamil has no everyday term for it. The van's "Still perfectly
 * happy" keeps the English personification: the van itself is content.
 */
export const vehicles: readonly Vehicle[] = [
  {
    ...base('hatch'),
    name: 'ஹேட்ச்பேக்',
    blurb: 'எடை குறைவு, சக்கரங்களுக்கு முன்னும் பின்னும் நீட்சி குறைவு, விரைவாகத் திசை மாறும்.',
    character: 'துடிப்பானது, ஓட்ட எளிது. வழிகளைப் பழகிக்கொள்ள இதுவே ஏற்றது.',
  },
  {
    ...base('van'),
    name: 'வேன்',
    blurb: 'உயரமானது, சதுரமானது, முழுக்கக் கூரைதான்.',
    character: 'கிளம்பவும் நிற்கவும் கூடுதல் நேரம் எடுக்கும். இருந்தாலும் அது மகிழ்ச்சியாகவே இருக்கிறது.',
  },
  {
    ...base('roadster'),
    name: 'திறந்த கூரைக் கார்',
    blurb: 'கூரை இல்லை, தாழ்வான முன்கண்ணாடி, உங்கள் தலைக்குப் பின்னால் எதுவும் இல்லை.',
    character: 'இங்குள்ளவற்றில் இதுவே மிக வேகமானது; மிகச் சட்டென்று நிற்பதும் இதுதான்.',
  },
  {
    ...base('pickup'),
    name: 'பிக்அப்',
    blurb: 'முன்னால் ஓட்டுநர் அறை, பின்னால் சரக்குத் தளம். பின்பகுதியில் பெட்டிகள் வைக்க இடம் உண்டு.',
    character: 'நிதானமானது, நிலையானது. உறுமும்.',
  },
];

export function vehicleById(id: string | null | undefined): Vehicle {
  return vehicles.find((v) => v.id === id) ?? vehicles[0];
}
