import type { ChromeStrings } from '../chrome';

/*
  Tamil, as written in Singapore, for the chrome around every page. Actions are
  polite imperatives (திறங்கள், நகலெடுங்கள்); group headings and screen-reader
  names are short nouns (செல்லுமிடம், பரிந்துரைகள்); done messages are past
  passives (நகலெடுக்கப்பட்டது); a failure says “… முடியவில்லை” and then why.

  The word "clipboard" has no everyday Tamil equivalent, so the failure says
  what the browser stopped — copying — rather than naming the clipboard. iOS’s
  Low Power Mode keeps its English name: it is the label on the setting most
  readers here will see.
*/

export const ta: ChromeStrings = {
  /**
   * What the shadcn primitives say when a caller gives them nothing of its own:
   * the close button of a dialog or sheet, and a command dialog's title and
   * description for screen readers.
   */
  primitives: {
    close: 'மூடுங்கள்',
    commandTitle: 'கட்டளைப் பலகை',
    commandDescription: 'இயக்க வேண்டிய கட்டளையைத் தேடுங்கள்…',
  },

  palette: {
    open: 'கட்டளைப் பலகையைத் திறங்கள்',
    title: 'கட்டளைப் பலகை',
    description: 'இந்தத் தளத்தில் எங்கு வேண்டுமானாலும் தேடிச் செல்லுங்கள்',
    placeholder: 'பக்கம், திட்டம் அல்லது கட்டுரைக்குச் செல்லுங்கள்…',
    empty: 'பொருந்தும் எதுவும் இல்லை.',
    /** Screen-reader name of the list under the input. */
    results: 'பரிந்துரைகள்',

    groups: {
      goTo: 'செல்லுமிடம்',
      caseStudies: 'திட்ட அலசல்கள்',
      writing: 'கட்டுரைகள்',
      actions: 'செயல்கள்',
    },

    copyEmail: 'மின்னஞ்சல் முகவரியை நகலெடுங்கள்',
    downloadResume: 'சுயவிவரக் குறிப்பைப் பதிவிறக்குங்கள்',
    rssFeed: 'RSS ஊட்டம்',
    sendEmail: 'மின்னஞ்சல் அனுப்புங்கள்',

    emailCopied: 'மின்னஞ்சல் முகவரி நகலெடுக்கப்பட்டது',
    copyFailed: 'நகலெடுக்க முடியவில்லை',
    copyFailedDetail: 'உங்கள் உலாவி நகலெடுப்பதைத் தடுத்துவிட்டது.',

    /**
     * When the palette's code fails to download on first use: the connection
     * dropped, or the site was updated while the page stood open, and after an
     * update only a reload reaches the new files.
     */
    unavailable: 'கட்டளைப் பலகையைத் திறக்க முடியவில்லை',
    unavailableDetail:
      'அதன் ஒரு பகுதி வந்து சேரவே இல்லை. பக்கத்தை மீண்டும் ஏற்றினால், அது மறுபடியும் பதிவிறக்கப்படும்.',

    /*
      Tamil only, each word set off by a space so it scores as the start of a
      word. Anything in Latin script belongs in the English list, which is
      matched on this site too. Synonyms are added freely — வீடு beside முகப்பு,
      வேலை beside படைப்புகள் — because a reader types the first word that
      comes to mind; GitHub and LinkedIn are also given as the Tamil press
      spells them.
    */
    search: {
      home: 'முகப்பு முகப்புப் பக்கம் தொடக்கம் வீடு',
      work: 'படைப்புகள் திட்டங்கள் திட்ட அலசல்கள் வேலை',
      blog: 'வலைப்பதிவு கட்டுரைகள் எழுத்து பதிவுகள்',
      uses: 'கருவிகள் அமைப்பு சாதனங்கள் உபகரணங்கள் தொழில்நுட்ப அடுக்கு',
      book: 'சந்திப்பு முன்பதிவு நாள்காட்டி அட்டவணை நேரம் அழைப்பு உரையாடல்',
      drive: 'கார் சவாரி ஓட்டுதல் விளையாட்டு இயற்பியல் ஆராய்தல் நகரம் உலகம்',
      pitch: 'சுய விளம்பரம் அதிரடி விற்பனை நகர்த்தி பணியமர்த்துங்கள் வேலை நகைச்சுவை வேடிக்கை',
      copyEmail: 'நகலெடு மின்னஞ்சல் முகவரி தொடர்பு',
      resume: 'சுயவிவரக் குறிப்பு சுயவிவரம் பதிவிறக்கம்',
      rss: 'ஊட்டம் சந்தா பின்தொடர் புதுப்பிப்புகள்',
      github: 'கிட்ஹப் குறியீடு களஞ்சியம் மூலக் குறியீடு',
      linkedin: 'லிங்க்ட்இன் சுயவிவரம் தொழில்முறை',
      sendEmail: 'மின்னஞ்சல் அஞ்சல் எழுது செய்தி கடிதம்',
    },
  },

  audio: {
    muteSfx: 'இடைமுக ஒலிகளை அடக்குங்கள்',
    unmuteSfx: 'இடைமுக ஒலிகளை இயக்குங்கள்',
    pauseMusic: 'இசையை இடைநிறுத்துங்கள்',
    playMusic: 'பின்னணி இசையை இயக்குங்கள்',
    nextTrack: 'அடுத்த இசைத்துண்டு',
    blocked: 'ஒலி இயக்கம் தடுக்கப்பட்டது',
    blockedDetail:
      'உங்கள் உலாவி ஒலியை இயக்க மறுத்துவிட்டது. பொதுவாக iOS-இன் Low Power Mode இதற்குக் காரணம்.',
  },

  reboot: {
    /** The overlay's name for a screen reader. The log itself is in `content/ta/reboot.ts`. */
    label: 'தளம் மீண்டும் உருவாகிறது',
    skip: 'தவிர்க்க எங்கு வேண்டுமானாலும் சொடுக்குங்கள்',
  },
};
