import type { ChromeStrings } from '../chrome';

/*
  The command palette, the sound control and the reboot overlay, in Malay:
  standard Malay as Singapore writes it (Dewan Bahasa dan Pustaka spelling, the
  plain register of Berita Harian). The reader is "anda", Richie is "saya".

  Buttons and commands take the bare verb ("Salin e-mel", "Jeda muzik"), never
  the meN- form. "Command Palette" keeps the English's title case where the
  English has it, for the dialog primitive's fallback title. The ellipsis is
  one character, even where the English types three dots. "Playback" is "main
  balik" and Low Power Mode is "Mod Kuasa Rendah", Apple's own Malay name for it.
*/

export const ms: ChromeStrings = {
  /**
   * What the shadcn primitives say when a caller gives them nothing of its own:
   * the close button of a dialog or sheet, and a command dialog's title and
   * description for screen readers.
   */
  primitives: {
    close: 'Tutup',
    commandTitle: 'Palet Arahan',
    commandDescription: 'Cari arahan untuk dijalankan…',
  },

  palette: {
    open: 'Buka palet arahan',
    title: 'Palet arahan',
    description: 'Cari dan lompat ke mana-mana bahagian laman ini',
    placeholder: 'Lompat ke halaman, projek atau artikel…',
    empty: 'Tiada apa-apa yang sepadan.',
    /** Screen-reader name of the list under the input. */
    results: 'Cadangan',

    groups: {
      goTo: 'Pergi ke',
      caseStudies: 'Kajian kes',
      writing: 'Tulisan',
      actions: 'Tindakan',
    },

    copyEmail: 'Salin e-mel',
    downloadResume: 'Muat turun resume',
    rssFeed: 'Suapan RSS',
    sendEmail: 'Hantar e-mel',

    emailCopied: 'Alamat e-mel disalin',
    copyFailed: 'Tidak dapat menyalin',
    copyFailedDetail: 'Pelayar anda menyekat akses ke papan keratan.',

    /**
     * When the palette's code fails to download on first use: the connection
     * dropped, or the site was updated while the page stood open, and after an
     * update only a reload reaches the new files.
     */
    unavailable: 'Tidak dapat membuka palet arahan',
    unavailableDetail:
      'Sebahagian daripadanya tidak pernah sampai. Jika halaman dimuat semula, ia akan dimuat turun sekali lagi.',

    /*
      Malay words only, each set off by a space so it scores as the start of a
      word. The palette matches every language's list on every site, so a word
      spelt the same in English (blog, resume, rss, 3d) is already found
      through the English list and is not repeated here.
    */
    search: {
      home: 'utama laman mula permulaan',
      work: 'hasil kerja projek kajian kes karya',
      blog: 'tulisan artikel catatan penulisan',
      uses: 'peralatan alatan perkakasan persediaan gabungan teknologi',
      book: 'tempah tempahan jadual kalendar mesyuarat panggilan temu janji sesi',
      drive: 'pandu memandu kereta permainan fizik main teroka pekan',
      pitch: 'promosi diri agresif penggelongsor ambil bekerja jenaka lawak',
      copyEmail: 'salin e-mel alamat hubungi',
      resume: 'riwayat hidup muat turun',
      rss: 'suapan langgan langganan',
      github: 'kod repositori sumber',
      linkedin: 'profil profesional kerjaya',
      sendEmail: 'e-mel mel tulis mesej hantar',
    },
  },

  audio: {
    muteSfx: 'Senyapkan bunyi antara muka',
    unmuteSfx: 'Hidupkan bunyi antara muka',
    pauseMusic: 'Jeda muzik',
    playMusic: 'Mainkan muzik latar',
    nextTrack: 'Lagu seterusnya',
    blocked: 'Main balik disekat',
    blockedDetail:
      'Pelayar anda enggan memulakan audio. Biasanya ini berpunca daripada Mod Kuasa Rendah pada iOS.',
  },

  reboot: {
    /** The overlay's name for a screen reader. The log itself is in `content/ms/reboot.ts`. */
    label: 'Membina semula laman ini',
    skip: 'Klik di mana-mana untuk melangkau',
  },
};
