/** Whether this browser can give a page WebGL 2; asked once a page load. */
let webgl: boolean | undefined;

/**
 * Cheap WebGL probe for the canvases below the hero, the About photo's pixel
 * reveal and the Contact badge, so that without WebGL each shows a still image
 * instead of an empty box. Like the avatar stage's probe, it asks for a
 * context, notes whether one came back, and lets it go at once rather than
 * leave it to be collected. Only WebGL 2 counts, as three.js has drawn with
 * nothing else since r163.
 *
 * Client only: it needs a document.
 */
export function hasWebGL(): boolean {
  if (webgl === undefined) {
    try {
      const context = document.createElement('canvas').getContext('webgl2');
      webgl = context !== null;
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webgl = false;
    }
  }
  return webgl;
}
