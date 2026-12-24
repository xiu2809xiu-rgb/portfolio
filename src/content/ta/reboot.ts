import { rebootSteps as en, type RebootStep } from '../reboot';

export * from '../reboot';

/**
 * The reboot log, in Tamil as written in Singapore.
 *
 * It is a terminal talking, so what a terminal would print in Latin anywhere
 * stays as it is and is simply inherited from the English line: the file name,
 * the token and shader names, and the `ready` it ends on. Only the prose around
 * them is restated. Each step is a verbal noun in -தல் (ஷேடர்களைத் தொகுத்தல்,
 * "compiling shaders"), the way a log names what it is doing; the figures keep
 * their digits and units, with சுமார் for the English "~".
 *
 * Keyed by the English label and laid over the English list, so every language
 * plays the same lines in the same order with the same timing — which is also
 * why `REBOOT_TOTAL_MS` from the star export is already right here.
 *
 * The figures are restated by hand. When a measurement changes in `reboot.ts`,
 * the line here has to change with it, or this log stops being true.
 */
const ta: Readonly<Record<string, Partial<Pick<RebootStep, 'label' | 'detail'>>>> = {
  'resolving design tokens': { label: 'வடிவமைப்பு டோக்கன்களைத் தீர்மானித்தல்' },
  'mounting avatar.glb': { label: 'avatar.glb கோப்பைப் பொருத்துதல்', detail: '2.09 MB · 7 அசைவூட்டங்கள்' },
  'warming WebGL context': { label: 'WebGL சூழலைத் தயார்படுத்துதல்', detail: 'சுமார் 48 MB VRAM' },
  'compiling shaders': { label: 'ஷேடர்களைத் தொகுத்தல்' },
  'hydrating routes': { label: 'வழித்தடங்களுக்கு உயிரூட்டல்', detail: '44 நிலையானவை' },
  'checking calendar': { label: 'நாள்காட்டியைச் சரிபார்த்தல்', detail: 'காலி/நிரம்பியது மட்டும்' },
  ready: { detail: 'மீண்டும் நல்வரவு' },
};

export const rebootSteps: readonly RebootStep[] = en.map((step) => ({
  ...step,
  ...ta[step.label],
}));
