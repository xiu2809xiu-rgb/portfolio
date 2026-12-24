import type { ErrorStrings } from '../errors';

/*
  The error pages, in Tamil as written in Singapore: modern standard written
  Tamil, in the register of Tamil Murasu. The reader is நீங்கள், and each
  button is a polite imperative in -உங்கள்.

  "Something went wrong" is ஏதோ சிக்கல் ஏற்பட்டது, with சிக்கல் rather than the
  Sanskrit-leaning பிரச்சினை. A failure is said the way the rest of the site
  says one, with … முடியவில்லை. A network problem is a problem with the
  internet connection (இணைய இணைப்பில்), the phrase a reader would use.
  "Try again" and "Back home" are the same words as everywhere else on the
  site.
*/

export const ta: ErrorStrings = {
  page: {
    heading: 'இங்கே ஏதோ சிக்கல் ஏற்பட்டது',
    body: 'இந்தப் பக்கத்தின் ஒரு பகுதியை ஏற்ற முடியவில்லை. இணைய இணைப்பில் ஏற்பட்ட தற்காலிகச் சிக்கல் என்றால், மீண்டும் முயன்றால் சரியாகிவிடும்.',
  },
  site: {
    title: 'ஏதோ சிக்கல் ஏற்பட்டது',
    heading: 'ஏதோ சிக்கல் ஏற்பட்டது',
    body: 'இந்தத் தளத்தைச் சரியாக ஏற்ற முடியவில்லை. இணைய இணைப்பில் ஏற்பட்ட தற்காலிகச் சிக்கல் என்றால், மீண்டும் முயன்றால் சரியாகிவிடும்.',
  },
  retry: 'மீண்டும் முயலுங்கள்',
  backHome: 'முகப்புக்குத் திரும்புங்கள்',
};
