'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { DAY_LENGTH_SECONDS, daylightAt, elevationAt, paletteAt, type DayNight } from './useDayNight';

/*
  The scene's side of the day clock: the colours the sky, the sun and the fog
  are painted from, and the step that moves the clock on each frame.

  Apart from the clock itself because it is the one part that needs three, for
  those colours. The clock comes with the start card, which loads no three;
  only the scene imports this, and the scene loads three anyway.
*/

/**
 * Takes the clock ref rather than owning it: the HUD lives outside the canvas
 * and needs to read the same object, and the scrubber writes to it.
 */
export function useDayNight(state: React.RefObject<DayNight>) {
  const colours = useMemo(
    () => ({
      sky: new THREE.Color(),
      fog: new THREE.Color(),
      sun: new THREE.Color(),
      ambient: new THREE.Color(),
    }),
    [],
  );

  /*
    Mutates the clock in place, by design: it is read from the render loop and
    from the HUD's own animation frame, neither of which should re-render.
  */
  /* eslint-disable react-hooks/immutability */
  const advance = (delta: number) => {
    const s = state.current;
    if (s.scrub === null) s.t = (s.t + delta / DAY_LENGTH_SECONDS) % 1;
    else s.t = s.scrub;

    s.elevation = elevationAt(s.t);
    s.daylight = daylightAt(s.elevation);
    s.lampsOn = s.daylight < 0.45;
    paletteAt(s.t, colours);
    return s;
  };
  /* eslint-enable react-hooks/immutability */

  return { colours, advance };
}
