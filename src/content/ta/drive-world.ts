import { districts as en, type District } from '../drive-world';

/*
  Geometry is not restated. The constants, the gate maths and `onRoad` come
  straight through from the English module, as they do for Chinese, so every
  language drives on the same tarmac. `onRoad` and `inDistrict` read only
  bearings and radii, which are spread in below unchanged.
*/
export * from '../drive-world';

const base = (id: string) => en.find((district) => district.id === id)!;

/**
 * The six chapters, in Tamil as written in Singapore.
 *
 * Only what the HUD prints is restated: the name, the line above it and the
 * line below. Project names stay in Latin script, as everywhere else on the
 * site, so SmartRecap and CertAIn keep their English entry outright, and
 * "Singink & SwapLah" takes a comma, the style guide's rule for "&" between
 * Latin names. Where the English spells a number out, so does the Tamil
 * (இருபத்தைந்து, ஒன்பது, பன்னிரண்டு…); years and the SUS score stay digits.
 *
 * Several lines are fixed phrases shared with other Tamil files and copied from
 * the glossary character for character: the diploma and "Out in 2028", the
 * hackathon kicker, the mean SUS score, "in one overnight sitting", the Singink
 * line about the server, the club's name and its group chat, and the internship.
 *
 * The boards over the gates are painted from the English list on purpose and
 * stay English: they belong to the world rather than to the interface.
 */
export const districts: readonly District[] = [
  {
    ...base('campus'),
    name: 'நன்யாங் பலதுறைத் தொழிற்கல்லூரி',
    kicker: 'எல்லாம் இங்கேதான் தொடங்கியது',
    blurb: 'தகவல் தொழில்நுட்பப் பட்டயம். 2028இல் படிப்பை முடிப்பேன்.',
  },
  {
    ...base('arena'),
    kicker: 'முதலிடம் · NYP × AWS 2026',
    blurb: 'ஒரே இரவில் இடைவிடாமல் உருவாக்கிய இருபத்தைந்து பக்கக் கூறுகள். முதலிடம் பிடித்தது.',
  },
  {
    ...base('studio'),
    kicker: 'சராசரி SUS மதிப்பெண் 74.2',
    blurb: 'ஒன்பது பங்கேற்பாளர்கள், மூன்று சூழ்நிலைகள், அவர்களில் ஐந்து பேரைத் தடுத்து நிறுத்திய ஒரு மேல்தோன்றும் சாளரம்.',
  },
  {
    ...base('workshop'),
    name: 'Singink, SwapLah',
    kicker: 'Flask, டிக்கெட்டுகள், பயனர் மேலாண்மை',
    blurb: 'பன்னிரண்டு வழித்தடங்கள், ஆறு அட்டவணைகள், பதினைந்து சரிபார்ப்பு விதிகள் — சேவையகத்தில்; அங்குதான் அவை செல்லுபடியாகும்.',
  },
  {
    ...base('court'),
    name: 'மேசைப்பந்து மன்றம்',
    kicker: 'வரைச்சட்டம் முதல் இயங்கும் பதிப்பு வரை',
    blurb: 'மன்றம் ஒரு குழு அரட்டைக்குள்ளேயே இருந்தது. மாறாக, அதற்கு ஒரு வீடு கிடைத்தது.',
  },
  {
    ...base('lookout'),
    name: 'வணக்கம் சொல்லுங்கள்',
    kicker: '2027ஆம் ஆண்டு உள்ளகப் பயிற்சிக்குத் தயார்',
    blurb: 'இதற்குப் பின்னால் ஓர் உண்மையான நாள்காட்டி இருக்கிறது. ஒரு நேரத்தைத் தேர்ந்தெடுங்கள்.',
  },
];
