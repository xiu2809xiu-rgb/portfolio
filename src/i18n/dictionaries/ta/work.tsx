import type { ReactNode } from 'react';
import type { WorkStrings } from '../work';

/*
  The frame around the work index and the case studies, in Tamil as written in
  Singapore. The project prose itself is in `content/ta/projects.ts`.

  Section headings on a case study are nouns (திட்ட அலசல், கட்டமைப்பு, நான்
  கற்றுக்கொண்டவை); the gallery's controls are polite imperatives or plain
  names. "Shipped" is வெளியிட்ட — released to real users — throughout, and a
  case study is a திட்ட அலசல், never an ஆய்வு, which this site keeps for
  research. "Next: ${project}" keeps the project's name after a colon, so no
  case ending ever lands on it.
*/

/** Wraps part of a sentence in whatever element the page styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: WorkStrings = {
  meta: {
    title: 'படைப்புகள்',
    description:
      'வெளியிட்ட படைப்புகளின் திட்ட அலசல்கள் — SmartRecap (முதலிடம், NYP × AWS ஹேக்கத்தான் 2026), CertAIn, Singink, SwapLah, ABC Retail, வரைச்சட்டம் முதல் இணையத்தில் வெளியிடுவது வரை உருவாக்கிய ஓர் இணைப்பாட நடவடிக்கை (CCA) இணையத்தளம்.',
  },

  index: {
    heading: (accent: Wrap): ReactNode => <>நான் {accent('உண்மையில் வெளியிட்டவை')}</>,
    lede: 'முழுமையான திட்ட அலசல்கள். என்னிடம் ஒப்படைக்கப்பட்ட சிக்கல், நான் உருவாக்கியது, நான் செய்த சமரசங்கள், அதன் விளைவாக மாறியவை ஆகியவற்றை ஒவ்வொன்றும் விவரிக்கிறது — வெறும் ஒரு திரைப்பிடிப்பும் தொழில்நுட்பப் பட்டியலும் அல்ல.',
  },

  status: {
    completed: 'நிறைவடைந்தது',
    inProgress: 'நடைபெறுகிறது',
  },

  /** Section headings on a case study, in the order they appear. */
  caseStudy: {
    allWork: 'எல்லாப் படைப்புகளும்',
    whatItDoes: 'இது என்ன செய்கிறது',
    builtWith: 'பயன்படுத்திய தொழில்நுட்பங்கள்',
    walkthrough: 'படிப்படியான விளக்கம்',
    walkthroughHint: 'உருவாக்கத்தைத் திரை திரையாகப் பின்தொடர உருட்டுங்கள்.',
    theCaseStudy: 'திட்ட அலசல்',
    architecture: 'கட்டமைப்பு',
    code: 'குறியீட்டின் ஒரு பகுதி',
    demo: 'செயல்விளக்கம்',
    /** The video's accessible name. */
    demoTitle: (project: string) => `${project} செயல்விளக்கம்`,
    takeaways: 'நான் கற்றுக்கொண்டவை',
    next: (project: string) => `அடுத்து: ${project}`,
  },

  gallery: {
    expand: 'பெரிதாக்குங்கள்',
    /** Name of the row of thumbnails. */
    screenshots: 'திரைப்பிடிப்புகள்',
    close: 'மூடுங்கள்',
    previous: 'முந்தைய திரைப்பிடிப்பு',
    next: 'அடுத்த திரைப்பிடிப்பு',
  },
};
