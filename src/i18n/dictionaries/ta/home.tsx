import type { ReactNode } from 'react';
import type { AvatarClipId } from '@/components/three/avatarClips';
import type { HomeStrings } from '../home';

/*
  The top half of the home page, in Tamil as written in Singapore: the hero, the
  stats band's name, About, the avatar's controls and the lanyard badge.

  The headline is set in three lines, as the English is. முழு அடுக்கு
  மென்பொருள் உருவாக்குநர் is too long for one line at headline size, and with
  "software" already in the role above it the headline can say முழு அடுக்கு
  உருவாக்குநர். It ends on UX வடிவமைப்பாளர், the phrase the English accents.

  The rotating specialism is a slot in the hero sentence, so no case ending can
  follow it; the sentence is built as சிறப்புப் பிரிவு: {specialism('.')}, the
  slot carrying the full stop. The hackathon is accented as a name, with
  போட்டியில் after it outside the wrap, so the wrap never cuts a Tamil word.

  The five About highlights are the exact phrases `content/ta/profile.ts` uses
  in the bio; they are matched by substring, so the two files change together.
*/

/** Wraps part of a sentence in whatever element the component styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: HomeStrings = {
  hero: {
    /**
     * The headline, one entry per line. The last line takes the lime gradient
     * and any line between the first and the last is outlined.
     */
    headline: ['முழு அடுக்கு', 'உருவாக்குநர்,', 'UX வடிவமைப்பாளர்.'],
    /**
     * `specialism` is the rotating phrase, handed the full stop that ends its
     * sentence (see the English); `accent` sets the hackathon apart.
     */
    intro: (specialism: (stop: string) => ReactNode, accent: Wrap): ReactNode => (
      <>
        நன்யாங் பலதுறைத் தொழிற்கல்லூரியில் தகவல் தொழில்நுட்பப் பட்டயப் படிப்பில் பயில்கிறேன்;
        சிறப்புப் பிரிவு: {specialism('.')} {accent('NYP × AWS ஹேக்கத்தான் 2026')} போட்டியில்
        முதலிடம். சிங்கப்பூரில் 2027ஆம் ஆண்டுக்கான மென்பொருள் பொறியியல் உள்ளகப் பயிற்சியைத்
        தேடுகிறேன்.
      </>
    ),
    viewWork: 'என் படைப்புகளைப் பாருங்கள்',
    resume: 'சுயவிவரக் குறிப்பு',
    scroll: 'கீழே உருட்டுங்கள்',
  },

  stats: {
    /** Screen-reader name for the band of headline numbers. */
    label: 'ஒரே பார்வையில்',
  },

  about: {
    title: 'என்னைப் பற்றி',
    exploring: 'தற்போது ஆராய்ந்து வருபவை',
    /** Each must exist verbatim in `profile.bio` in `content/ta/profile.ts`. */
    highlights: [
      'இடைமுகம், அதன் பின்னால் உள்ள API, இவை இரண்டும் என்ன செய்ய வேண்டும் என்பதைத் தீர்மானிக்கும் ஆய்வு',
      'முழு அடுக்கு மென்பொருள் உருவாக்கம், மின்னிலக்க UX வடிவமைப்பு',
      'வரைபடத்தில் மேல்தோன்றிய ஒரு சாளரம் அவர்களில் ஐந்து பேரைத் தடுத்து நிறுத்தியது',
      'NYP × AWS ஹேக்கத்தான் 2026 போட்டியில் முதலிடம்',
      '2027ஆம் ஆண்டுக்கான மென்பொருள் பொறியியல் உள்ளகப் பயிற்சி',
    ],
  },

  /** The 3D avatar beside the headline, and the chips that pick its animation. */
  avatar: {
    /** Shown in place of the canvas when the browser cannot give it WebGL. */
    unavailable: (lineBreak: ReactNode): ReactNode => (
      <>
        3D முன்னோட்டத்துக்கு WebGL தேவை.{lineBreak}உங்கள் உலாவி அல்லது GPU அதை
        முடக்கியுள்ளது.
      </>
    ),
    controlsLabel: 'அவதார் அசைவூட்டம்',
    auto: 'தானியங்கி',
    /** Tooltip on the Auto chip. It names what pressing it will do. */
    autoTitle: (cycling: boolean): string =>
      cycling ? 'அசைவூட்டச் சுழற்சியை நிறுத்துங்கள்' : 'அசைவூட்டங்களை ஒன்றன்பின் ஒன்றாக இயக்குங்கள்',
    /** One word each: the chips are small, and set in the mono face. */
    clips: {
      idle: 'ஓய்வு',
      wave: 'கையசைப்பு',
      greet: 'வணக்கம்',
      talk: 'பேச்சு',
      cheer: 'ஆரவாரம்',
      sway: 'அசைந்தாடல்',
      dance: 'நடனம்',
    } satisfies Record<AvatarClipId, string>,
  },

  /** The draggable ID badge in the contact section. */
  badge: {
    dragHint: 'அட்டையை இழுத்துப் பாருங்கள்',
    /**
     * The still image that touch and reduced-motion visitors get instead. It
     * describes the badge as printed, which says "Software Developer".
     */
    alt: 'அடையாள அட்டை: Richie Koh — மென்பொருள் உருவாக்குநர், நன்யாங் பலதுறைத் தொழிற்கல்லூரி',
  },
};
