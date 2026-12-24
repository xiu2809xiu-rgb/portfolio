import { marqueeTerms as marqueeTermsEn, profile as en } from '../profile';
import type { HeadlineStat, Profile } from '../types';

/**
 * The profile, in Tamil as written in Singapore.
 *
 * Only the prose is restated. Name, email, photo, résumé path and timezone are
 * spread in from the English object, so the two can never drift apart on a fact.
 * The name stays in Latin script, as everywhere on the site: a transliteration
 * would be a guess at a name he does not use.
 *
 * `role` and `location` are printed by other files through a variable (the site
 * title, the footer), so they are plain nouns that need no case ending.
 *
 * The bio carries the five About highlights (`about.highlights` in
 * `i18n/dictionaries/ta/home.tsx`) word for word, each ending on a word boundary;
 * they are found by substring, so a phrase changed here has to change there.
 * "Specialising in Full-Stack Development and Digital UX Design" is one
 * specialisation with two halves, so it is சிறப்புப் பிரிவு in the singular.
 */
export const profile: Profile = {
  ...en,
  role: 'இளநிலை மென்பொருள் உருவாக்குநர்',
  tagline: 'முழு அடுக்கு மென்பொருள் உருவாக்குநர், UX வடிவமைப்பாளர்.',
  location: 'சிங்கப்பூர்',
  bio: [
    'முழு அமைப்பையும் நானே உருவாக்குகிறேன் — இடைமுகம், அதன் பின்னால் உள்ள API, இவை இரண்டும் என்ன செய்ய வேண்டும் என்பதைத் தீர்மானிக்கும் ஆய்வு ஆகிய அனைத்தையும். நன்யாங் பலதுறைத் தொழிற்கல்லூரியின் தகவல் தொழில்நுட்பப் பட்டயப் படிப்பில், முழு அடுக்கு மென்பொருள் உருவாக்கம், மின்னிலக்க UX வடிவமைப்பு ஆகியவற்றைச் சிறப்புப் பிரிவாகப் பயில்கிறேன்.',
    'CertAIn திட்டத்தில், ஒன்பது பங்கேற்பாளர்களுடன் நெறிப்படுத்தப்பட்ட பயன்பாட்டுத்திறன் ஆய்வு ஒன்றை நடத்தினேன். அவர்களுக்குத் தேவையான வழியை மறைத்தபடி வரைபடத்தில் மேல்தோன்றிய ஒரு சாளரம் அவர்களில் ஐந்து பேரைத் தடுத்து நிறுத்தியது — அதை உருவாக்கியபோது எங்களில் யாருமே கவனிக்காத குறைபாடு அது; ஏனெனில், வழி எங்கே இருக்கிறது என்பது எங்களுக்கு ஏற்கெனவே தெரிந்திருந்தது. முன்பின் அறியாதவர்களைக் கொண்டு சோதிக்க வேண்டும் என்பதற்கான வாதம் இதுதான்; அதனால்தான் இப்போது ஆய்வை, உருவாக்கத்துக்குப் பிறகு வரும் ஒரு படியாக அல்லாமல், உருவாக்கத்தின் ஒரு பகுதியாகவே கருதுகிறேன்.',
    'மிக அண்மையில்: NYP × AWS ஹேக்கத்தான் 2026 போட்டியில் முதலிடம் — SmartRecap செயலியின் முன்முனை முழுவதையும் ஒரே இரவில் இடைவிடாமல் உருவாக்கினேன். சிங்கப்பூரில் 2027ஆம் ஆண்டுக்கான மென்பொருள் பொறியியல் உள்ளகப் பயிற்சி ஒன்றைத் தேடுகிறேன்.',
  ],
  facts: [
    { label: 'கல்வி', value: 'தகவல் தொழில்நுட்பப் பட்டயம் — NYP' },
    { label: 'சிறப்புப் பிரிவு', value: 'முழு அடுக்கு மென்பொருள் உருவாக்கம், மின்னிலக்க UX வடிவமைப்பு' },
    { label: 'படிப்பு நிறைவு', value: '2028' },
    { label: 'மொழிகள்', value: 'ஆங்கிலம், மாண்டரின்' },
  ],
  exploring: ['React', 'Next.js', 'மீட்டெடுத்த ஆதாரங்களைச் சார்ந்த இடைமுகங்கள்', 'வடிவமைப்பு அமைப்புகள்'],
  socials: en.socials.map((social) =>
    social.icon === 'mail' ? { ...social, label: 'மின்னஞ்சல்' } : social,
  ),
};

/**
 * Thought bubbles above the avatar, in the first person because the avatar is
 * saying them. Five Tamil words at most: the bubble is set on one line above a
 * moving head, and Tamil words run long, so a longer thought spreads well past
 * the model. That is also why the first one says 2027 rather than the prose
 * form 2027ஆம் ஆண்டு. Emoji and arrows stay.
 */
export const avatarThoughts: readonly string[] = [
  '2027 உள்ளகப் பயிற்சிக்குத் தயார் 👀',
  'SmartRecap பற்றி என்னிடம் கேளுங்கள்',
  'NYP × AWS 2026 போட்டியில் முதலிடம்',
  'இந்தத் தளம் திறந்த மூலமானது',
  'கீழுள்ள அட்டையை இழுத்துப் பாருங்கள் ↓',
  'இதை அடித்தளத்திலிருந்து உருவாக்கினேன்',
];

/**
 * The two halves of the specialisation, cycling in the hero sentence. Each is
 * dropped into a slot, so each is a bare noun phrase.
 */
export const heroRotation: readonly string[] = [
  'முழு அடுக்கு மென்பொருள் உருவாக்கம்',
  'மின்னிலக்க UX வடிவமைப்பு',
];

/** Technology names are not translated; only the one plain-language term is. */
export const marqueeTerms: readonly string[] = marqueeTermsEn.map((term) =>
  term === 'USABILITY TESTING' ? 'பயன்பாட்டுத்திறன் சோதனை' : term,
);

export const headlineStats: readonly HeadlineStat[] = [
  { value: 6, suffix: '', label: 'வெளியிட்ட திட்டங்கள்' },
  { value: 30, suffix: '+', label: 'பயன்படுத்திய தொழில்நுட்பங்கள்' },
  { value: 7, suffix: '', label: 'விருதுகளும் சான்றிதழ்களும்' },
  { value: 2028, suffix: '', label: 'படிப்பு நிறைவு' },
];
