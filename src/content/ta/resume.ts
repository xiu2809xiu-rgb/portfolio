import * as en from '../resume';
import type { Achievement, ExperienceEntry, ProcessStep, SkillGroup, Testimonial } from '../types';

/**
 * The résumé, in Tamil as written in Singapore.
 *
 * Modern standard written Tamil, in the register of Tamil Murasu and Singapore
 * school Tamil. Richie speaks as நான்; the SmartRecap team, which the reader is
 * not part of, as நாங்கள். Rihan's quote refers to Richie as அவர், with the
 * respectful reflexive தம்.
 *
 * Only what a person reads is restated. Periods, years, icons, the avatar path
 * and the `featured` / `minor` flags are spread in from the English entries, so
 * a fact is corrected in one place and the languages cannot disagree on it.
 *
 * Three kinds of name stay in Latin script on purpose, as in the Chinese:
 *
 *   · technologies, which are searched for and recognised in that spelling;
 *   · a certificate issued by a company — its title is what is printed on the
 *     certificate and what anyone checking it would look up, so only the
 *     description beside it is translated;
 *   · people, companies and the hackathon team. SenseTime keeps its Latin
 *     name: the Chinese gives the company's Chinese name, which Tamil has no
 *     counterpart for.
 *
 * Course names are the opposite case. They describe a subject rather than
 * identify a document, so they are translated; inside a sentence they sit in
 * “ ” followed by பாடம், as Tamil writes a course title.
 *
 * Other choices a reviewer should know:
 *
 *   · Numbers the English spells out are spelled out (ஒன்பது பங்கேற்பாளர்கள்,
 *     மூன்று திரைகள்); the Chinese uses digits there.
 *   · The process steps state each principle with -வேண்டும் where the English
 *     has a bare imperative. A polite command (-உங்கள்) would read as an
 *     instruction to the visitor rather than a description of how Richie works.
 *   · A Tamil verb must say who did something; the English often does not.
 *     Where it leaves the doer out and the work may have been a team's (the
 *     4th-place hackathon), the Tamil uses a participle, which names no one,
 *     rather than claiming the work for நான் or நாங்கள்.
 *   · "Director’s List" is glossed in Latin once, in the diploma entry, as the
 *     Chinese does. Riverside Secondary School is written in Tamil script, as
 *     the Singapore Tamil press writes a school's name.
 *   · Breadboards have no established Tamil name, so the Latin word stands
 *     with a Tamil noun after it (breadboard மின்சுற்றுப் பலகைகள்), the way
 *     "Figma கருவி" carries a name. Cloud "free tiers" are இலவசச் சேவைத்
 *     திட்டங்கள், free service plans.
 */

/*
  Every name the English module exports is redefined below, so today this line
  forwards nothing. It is there for a name added to the English file later,
  which then renders in English here until its translation is written, instead
  of breaking the build.
*/
export * from '../resume';

/**
 * The English entry that a Tamil one is laid over.
 *
 * Found by the value of a field rather than by position, so an entry added to
 * or moved within the English list cannot leave a translation sitting under
 * someone else's dates. A miss throws: spreading `undefined` is legal, and the
 * result would be a card with its Tamil text and no icon or period, which is
 * far easier to publish by accident than a build that fails.
 */
function englishEntry<T, K extends keyof T>(entries: readonly T[], key: K, value: T[K]): T {
  const entry = entries.find((candidate) => candidate[key] === value);
  if (!entry) {
    throw new Error(`ta/resume: no English entry whose ${String(key)} is “${String(value)}”`);
  }
  return entry;
}

/**
 * The skills that are ordinary words rather than product names.
 *
 * Every group's list goes through this, so a technology added to the English
 * file shows up here as it is, without this file being touched. Only a new
 * plain-language skill needs a line.
 */
const plainSkills: ReadonlyMap<string, string> = new Map([
  ['Schema design', 'அட்டவணைக் கட்டமைப்பு வடிவமைப்பு'],
  ['Normalisation', 'தரவுத்தள இயல்பாக்கம்'],
  ['REST APIs', 'REST API'],
  ['Session & token auth', 'அமர்வு, டோக்கன் அடிப்படையிலான அடையாளச் சரிபார்ப்பு'],
  ['Agile & Scrum', 'Agile, Scrum'],
  ['User stories', 'பயனர் கதைகள்'],
  ['Test planning', 'சோதனைத் திட்டமிடல்'],
  ['Usability testing', 'பயன்பாட்டுத்திறன் சோதனை'],
  ['Journey mapping', 'பயனர் பயண வரைபடம்'],
  ['Personas', 'பயனர் உருவகங்கள்'],
  ['Hypothesis testing', 'கருதுகோள் சோதனை'],
]);

const group = (name: string): SkillGroup => {
  const base = englishEntry(en.skillGroups, 'name', name);
  return { ...base, items: base.items.map((item) => plainSkills.get(item) ?? item) };
};

export const skillGroups: readonly SkillGroup[] = [
  { ...group('Languages'), name: 'நிரலாக்க மொழிகள்', blurb: 'நான் முதலில் கையில் எடுப்பவை.' },
  { ...group('Frontend'), name: 'முன்முனை', blurb: 'பயனர்கள் உண்மையில் தொடும் பகுதி.' },
  {
    ...group('Backend'),
    name: 'பின்முனை',
    blurb: 'வழித்தட அமைப்பு, அடையாளச் சரிபார்ப்பு, அவற்றின் பின்னால் உள்ள தரவு.',
  },
  { ...group('Data'), name: 'தரவு', blurb: 'அட்டவணைக் கட்டமைப்புகள், வினவல்கள், சேமிப்பகம்.' },
  { ...group('Cloud & DevOps'), name: 'மேகக் கணிமை, DevOps', blurb: 'படைப்புகள் வெளியிடப்படும் விதம்.' },
  {
    ...group('Testing & research'),
    name: 'சோதனையும் ஆய்வும்',
    blurb: 'படைப்புகளைச் சரிபார்த்தல் — கருவிகளைக் கொண்டும், மனிதர்களைக் கொண்டும்.',
  },
];

/** NYP module names, in the order the English file lists them. */
const courseNames: ReadonlyMap<string, string> = new Map([
  ['Full Stack Application Development', 'முழு அடுக்குச் செயலி உருவாக்கம்'],
  ['Digital User Experience Design', 'மின்னிலக்கப் பயனர் அனுபவ வடிவமைப்பு'],
  ['Agile Development Process with DevOps', 'DevOps சார்ந்த Agile உருவாக்கச் செயல்முறை'],
  ['Data Structures & Algorithms', 'தரவுக் கட்டமைப்புகளும் படிமுறைகளும்'],
  ['Cloud Computing', 'மேகக் கணிமை'],
  ['Database Design & Administration', 'தரவுத்தள வடிவமைப்பும் நிர்வாகமும்'],
  ['Statistical Research Methods', 'புள்ளியியல் ஆய்வு முறைகள்'],
  ['Cybersecurity Technologies & Ethics', 'இணையப் பாதுகாப்புத் தொழில்நுட்பங்களும் நெறிமுறைகளும்'],
]);

/*
  Two parts of an entry are not prose, and are put into Tamil here for every
  entry rather than in each one: a role that is still running has a word in its
  period (இன்றுவரை, "to date"), and course names go through the table above.
  An entry added later gets both without anyone having to remember.
*/
const role = (title: string): ExperienceEntry => {
  const base = englishEntry(en.experience, 'title', title);
  return {
    ...base,
    period: base.period.replace('Present', 'இன்றுவரை'),
    ...(base.coursework && {
      coursework: base.coursework.map((course) => courseNames.get(course) ?? course),
    }),
  };
};

export const experience: readonly ExperienceEntry[] = [
  {
    ...role('Diploma in Information Technology'),
    title: 'தகவல் தொழில்நுட்பப் பட்டயம்',
    organisation: 'நன்யாங் பலதுறைத் தொழிற்கல்லூரி',
    description:
      'முழு அடுக்கு மென்பொருள் உருவாக்கம், மின்னிலக்க UX வடிவமைப்பு ஆகியவற்றைச் சிறப்புப் பிரிவுகளாகப் பயில்கிறேன். 2026/27 கல்வியாண்டின் முதல் பருவத்தில் 4.0 பருவ GPA-யுடன் இயக்குநர் சிறப்புப் பட்டியலில் (Director’s List) இடம்பிடித்தேன்; “தரவுக் கட்டமைப்புகளும் படிமுறைகளும்”, “வணிகப் புத்தாக்கமும் தொழில்முனைப்பும்” ஆகிய பாடங்களில் சிறப்புத் தேர்ச்சியும் பெற்றேன்.',
  },
  {
    ...role('Private Tutor — Mathematics & Chinese'),
    title: 'தனிப்பட்ட துணைப்பாட ஆசிரியர் — கணிதம், சீன மொழி',
    organisation: 'சுயமாகத் தேடிப் பெற்ற வாய்ப்புகள், சிங்கப்பூர்',
    description:
      'வெவ்வேறு திறன் நிலைகளில் இருந்த 10க்கும் மேற்பட்ட மாணவர்களுக்குக் கற்பித்தேன்; நிலையான பாடத்திட்டத்தைப் பின்பற்றாமல், ஒவ்வொரு மாணவரும் மிகவும் பலவீனமாக இருந்த பகுதிகளை மையமாக வைத்து வகுப்புகளைத் திட்டமிட்டேன். விளக்கம் புரிந்திருக்கும் என்று எடுத்துக்கொள்ளாமல், அது உண்மையில் புரிந்ததா என்று சரிபார்க்கும் பழக்கம்தான் பயன்பாட்டுத்திறன் சோதனையையும் பலனுள்ளதாக்குகிறது.',
  },
  {
    ...role('Assistant Class Representative'),
    title: 'துணை வகுப்புப் பிரதிநிதி',
    organisation: 'நன்யாங் பலதுறைத் தொழிற்கல்லூரி, தகவல் தொழில்நுட்பப் பள்ளி',
    description:
      'சக மாணவர்களால் தேர்ந்தெடுக்கப்பட்டேன். 30க்கும் மேற்பட்ட வகுப்புத் தோழர்களுக்கும் விரிவுரையாளர்களுக்கும் இடையே தகவல் தொடர்பை ஒருங்கிணைத்து, சிக்கல்களைத் தீர்த்து வைத்தேன்.',
  },
  {
    ...role('Overseas Education & Learning Programme (OELP-ACI)'),
    title: 'வெளிநாட்டுக் கல்வி, கற்றல் திட்டம் (OELP-ACI)',
    organisation: 'நன்யாங் பலதுறைத் தொழிற்கல்லூரி',
    description:
      'ஆசியான், சீனா, இந்தியா ஆகியவற்றுக்குச் செல்லும் NYP-யின் வெளிநாட்டுக் கல்வி, கற்றல் திட்டத்தை நிறைவு செய்தேன்.',
  },
];

/** Secondary-school entries, kept as a single line rather than full entries. */
export const earlierExperience: string =
  'முன்னதாக: ரிவர்சைட் உயர்நிலைப் பள்ளியின் இயந்திரனியல் மன்றச் செயற்குழுவில் இருந்தேன் — Scratch, breadboard மின்சுற்றுப் பலகைகள், LEGO Mindstorms ஆகியவற்றுடன் பணியாற்றினேன்; First LEGO League போட்டியில் பங்கேற்பு விருதும் கிடைத்தது.';

const step = (index: string) => englishEntry(en.processSteps, 'index', index);

/**
 * Each step keeps the two halves the English has: the principle in `body`, and
 * in `evidence` the instance that shows the principle was actually followed.
 */
export const processSteps: readonly ProcessStep[] = [
  {
    ...step('01'),
    title: 'ஆய்வு',
    body: 'பயனர்கள் உண்மையில் என்ன செய்கிறார்கள், உண்மையான கட்டுப்பாடுகள் எவை என்பதைக் கண்டறிய வேண்டும் — ஊகத்தை மையமாக வைத்து எதுவும் வடிவமைக்கப்படுவதற்கு முன்பே.',
    evidence:
      'நிகழ்விடங்களில்தான் இணைய இணைப்பு கிடைக்காமல் போகிறது; அதனால்தான் CertAIn, இணையமின்றியும் இயங்குவதற்கு முன்னுரிமை கொடுத்து உருவாக்கப்பட்டது. அது தொடக்கத்திலேயே கண்டறியப்பட்ட கட்டுப்பாடு; பின்னர் சேர்க்கப்பட்ட அம்சம் அல்ல.',
  },
  {
    ...step('02'),
    title: 'வடிவமைப்பு',
    body: 'முதலில் வரைச்சட்டங்களும் உயர் துல்லிய முன்மாதிரியும். ஒரு பொத்தானை Figma கருவியில் நகர்த்துவதற்கு ஆகும் செலவு, மூன்று திரைகள் அது இருந்த இடத்தைச் சார்ந்து அமைந்த பிறகு நகர்த்துவதைவிட மிகக் குறைவு.',
    evidence:
      'பயனர் ஓட்டங்கள் சோதிக்கப்படுவதற்கு முன்பே, CertAIn-இன் உயர் துல்லிய முன்மாதிரி Figma கருவியில் தயாராக இருந்தது; அதனால்தான் சோதனையே சாத்தியமானது.',
  },
  {
    ...step('03'),
    title: 'உருவாக்கம்',
    body: 'காலக்கெடு உண்மையில் அனுமதிக்கும் அளவுக்கு வரம்பு வகுக்கப்பட்ட, இயங்கும் மென்பொருள். எதை உருவாக்க வேண்டாம் என்று தேர்வு செய்வதும் உருவாக்கத்தின் ஒரு பகுதிதான்.',
    evidence:
      'SmartRecap: 25 பக்கக் கூறுகள், மேற்கோள் வாசிப்பான், 3D செயலாக்க வழிகாட்டி, அமர்வு மேலாண்மை — கால அட்டவணையை நாங்கள் தவறாகப் படித்துவிட்ட பிறகு, ஒரே இரவில் இடைவிடாமல் உருவாக்கப்பட்டவை.',
  },
  {
    ...step('04'),
    title: 'சோதனை',
    body: 'முன்பின் அறியாதவர்களுடன், அவர்கள் உரக்கச் சிந்தித்தபடி. நாமே உருவாக்கிய இடைமுகத்தை நம்மால் தெளிவாகப் பார்க்க முடியாது, ஏனெனில் எது எங்கே இருக்கிறது என்பது நமக்கு ஏற்கெனவே தெரியும்.',
    evidence:
      'ஒன்பது பங்கேற்பாளர்கள், மூன்று சூழ்நிலைகள், சராசரி SUS மதிப்பெண் 74.2 — அத்துடன், வழியை மறைத்தபடி வரைபடத்தில் மேல்தோன்றிய ஒரு சாளரம் அவர்களில் ஐந்து பேரைத் தடுத்து நிறுத்தியது; உருவாக்கும்போது எங்களில் யாருமே அதைக் கவனித்திருக்கவில்லை.',
  },
  {
    ...step('05'),
    title: 'வெளியீடு',
    body: 'உருவாக்கியதை மக்கள் முன் வைத்து, அது எந்த நிலையில் இருக்கிறது என்பதை வெளிப்படையாகச் சொல்ல வேண்டும். நேர்மையான எச்சரிக்கைக் குறிப்புடன் கூடிய செயல்விளக்கம், சத்தமில்லாமல் தோல்வியடையும் செயல்விளக்கத்தைவிட மதிப்புமிக்கது.',
    evidence:
      'ஹேக்கத்தானின் AWS சூழல் காலாவதியாகிவிட்டதால், SmartRecap செயல்விளக்கம் இப்போது இலவசச் சேவைத் திட்டங்களில் இயங்குகிறது. மெதுவான முதல் ஏற்றமே அதைச் சொல்லட்டும் என்று விட்டுவிடாமல், திட்ட அலசல் அதைத் தெரிவிக்கிறது.',
  },
];

const award = (title: string) => englishEntry(en.achievements, 'title', title);

export const achievements: readonly Achievement[] = [
  {
    ...award('1st Place — NYP × AWS Hackathon'),
    title: 'முதலிடம் — NYP × AWS ஹேக்கத்தான்',
    organisation: 'நன்யாங் பலதுறைத் தொழிற்கல்லூரி × AWS',
    body: 'போட்டிச் சவால் 1: தானியங்கி வகுப்புச் சுருக்க உருவாக்கி. நான்கு பேர் கொண்ட Stay Grounded குழுவாக SmartRecap செயலியை உருவாக்கினோம்; முன்முனைப் பொறுப்பாளராக, முன்முனை முழுவதையும் ஒரே இரவில் இடைவிடாமல் உருவாக்கினேன்.',
  },
  {
    ...award('Director’s List'),
    title: 'இயக்குநர் சிறப்புப் பட்டியல்',
    organisation: 'நன்யாங் பலதுறைத் தொழிற்கல்லூரி',
    body: '2026/27 கல்வியாண்டின் முதல் பருவம் — பருவ GPA 4.0, அத்துடன் “தரவுக் கட்டமைப்புகளும் படிமுறைகளும்”, “வணிகப் புத்தாக்கமும் தொழில்முனைப்பும்” ஆகிய பாடங்களில் சிறப்புத் தேர்ச்சி.',
  },
  {
    ...award('Python Hackathon — RGB Face Filter'),
    body: 'கணினிப் பார்வையில் செய்முறைப் பயிற்சி: Python மொழியில் உருவாக்கிய RGB முக வடிகட்டி.',
  },
  {
    ...award('AI Fluency: Framework & Foundation'),
    body: 'பொறுப்பான செயற்கை நுண்ணறிவு உருவாக்கத்துக்கான வழிகாட்டு நெறிமுறைகளும், நவீன மென்பொருளில் நடைமுறைப் பயன்பாடுகளும்.',
  },
  {
    ...award('UX Design Fundamentals'),
    body: 'ஆய்வு, வரைச்சட்டம் வரைதல், மதிப்பீடு ஆகியவற்றை ஒரு கட்டமாக அல்லாமல், ஒரு துறையாக அணுகுதல்.',
  },
  {
    ...award('Web Development Basics (MDLPT-268)'),
    body: 'HTML, CSS, JavaScript ஆகியவற்றுடன், நவீன மென்பொருள் உருவாக்கப் பணிமுறைகளும்.',
  },
  {
    ...award('Assistant Class Representative'),
    title: 'துணை வகுப்புப் பிரதிநிதி',
    organisation: 'நன்யாங் பலதுறைத் தொழிற்கல்லூரி',
    body: '30க்கும் மேற்பட்ட வகுப்புத் தோழர்களுக்கும் விரிவுரையாளர்களுக்கும் இடையிலான தகவல் தொடர்பை ஒருங்கிணைக்கச் சக மாணவர்களால் தேர்ந்தெடுக்கப்பட்டேன்.',
  },
  {
    ...award('Hackathon — 4th Place'),
    title: 'ஹேக்கத்தான் — நான்காம் இடம்',
    organisation: 'பள்ளி அளவிலான போட்டி',
    /*
      The English does not say who built it, and a hackathon is usually a team
      effort, so the Tamil uses a participle, which names no one.
    */
    body: 'கடுமையான நேரக் கட்டுப்பாடுகளுக்குள் உருவாக்கப்பட்ட, இயங்கும் முன்மாதிரி.',
  },
];

/**
 * Someone else's words, so this is a translation and not a rewrite: nothing
 * added, nothing sharpened.
 */
export const testimonials: readonly Testimonial[] = [
  {
    ...englishEntry(en.testimonials, 'name', 'Rihan Iqbal'),
    quote:
      'Richie நுணுக்கங்களில் மிகுந்த கவனத்தையும், தம் குழு உறுப்பினர்களுக்கு மனதார உதவும் மனப்பான்மையையும் தொடர்ந்து வெளிப்படுத்தி வருகிறார். அவருடைய டிக்கெட் அமைப்பு, எங்கள் ஆண்டு மாணவர்களிடையே மிக நேர்த்தியான அமைப்புகளில் ஒன்றாக இருந்தது.',
    title: 'Singink, SmartRecap (NYP × AWS 2026) ஆகிய திட்டங்களில் குழு உறுப்பினர்',
  },
];
