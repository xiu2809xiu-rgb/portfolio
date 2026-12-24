import { rebootSteps as en, type RebootStep } from '../reboot';

export * from '../reboot';

/**
 * The reboot log, in Malay: standard Malay as Singapore writes it (Dewan
 * Bahasa dan Pustaka spelling), lowercase as a terminal prints it.
 *
 * It is a terminal talking, so what a terminal would print in Latin anywhere
 * stays as it is and is simply inherited from the English line: the file name,
 * the token and shader names, the `~48 MB VRAM` estimate and the `ready` it
 * ends on. Only the prose around them is restated. "Shader" has no Malay term
 * a developer would recognise and stays in English; "compile" is "kompil",
 * after Dewan Bahasa's "pengkompil" (compiler); React's hydration borrows the
 * chemistry word, "menghidratkan". "free/busy only" is "lapang/sibuk sahaja",
 * the booking page's term for what the calendar shares.
 *
 * Keyed by the English label and laid over the English list, so every
 * language plays the same lines in the same order with the same timing — which
 * is also why `REBOOT_TOTAL_MS` from the star export is already right here.
 *
 * The figures are restated by hand. When a measurement changes in `reboot.ts`,
 * the line here has to change with it, or this log stops being true.
 */
const inMalay: Readonly<Record<string, Partial<Pick<RebootStep, 'label' | 'detail'>>>> = {
  'resolving design tokens': { label: 'menyelesaikan token reka bentuk' },
  'mounting avatar.glb': { label: 'memasang avatar.glb', detail: '2.09 MB · 7 klip' },
  'warming WebGL context': { label: 'memanaskan konteks WebGL' },
  'compiling shaders': { label: 'mengkompil shader' },
  'hydrating routes': { label: 'menghidratkan laluan', detail: '44 statik' },
  'checking calendar': { label: 'menyemak kalendar', detail: 'lapang/sibuk sahaja' },
  ready: { detail: 'selamat kembali' },
};

export const rebootSteps: readonly RebootStep[] = en.map((step) => ({
  ...step,
  ...inMalay[step.label],
}));
