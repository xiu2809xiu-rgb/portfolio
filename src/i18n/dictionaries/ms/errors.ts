import type { ErrorStrings } from '../errors';

/*
  The error pages, in Malay: standard Malay as Singapore writes it (Dewan
  Bahasa dan Pustaka spelling, the plain register of Berita Harian). The reader
  is "anda", Richie is "saya".

  "Something went wrong" is "Ada sesuatu yang tidak kena", the everyday way to
  say it. The button is the bare "Cuba lagi", as every Malay button is, and
  the sentence before it uses "mencuba", never the Indonesian "mencoba". A
  network is "rangkaian"; "Back home" is the same "Kembali ke laman utama" as
  the 404 page.
*/

export const ms: ErrorStrings = {
  page: {
    heading: 'Ada sesuatu yang tidak kena di sini',
    body: 'Sebahagian halaman ini gagal dimuatkan. Jika puncanya hanya gangguan rangkaian seketika, mencuba sekali lagi akan membetulkannya.',
  },
  site: {
    title: 'Ada sesuatu yang tidak kena',
    heading: 'Ada sesuatu yang tidak kena',
    body: 'Laman ini gagal dimuatkan dengan betul. Jika puncanya hanya gangguan rangkaian seketika, mencuba sekali lagi akan membetulkannya.',
  },
  retry: 'Cuba lagi',
  backHome: 'Kembali ke laman utama',
};
