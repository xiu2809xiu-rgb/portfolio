/*
  The camera views, in a module that imports nothing.

  The list used to live in FollowCamera.tsx, inside a cycle: the camera imported
  the car, the car imported the cockpit and the body, and those two read the
  list as they loaded. Only the car being evaluated first kept that working. Had
  anything loaded the camera or the cockpit first, they would have read the list
  before it existed, and the page would have failed to start with "Cannot access
  'VIEWS' before initialization". A module that imports nothing cannot be caught
  in a cycle.
*/

/** Cycled by V, in this order. */
export const VIEWS = ['Chase', 'Cockpit', 'Front'] as const;
export type ViewName = (typeof VIEWS)[number];

/** The driver's-eye view: the camera moves inside and the body hides itself. */
export const COCKPIT_VIEW = VIEWS.indexOf('Cockpit');

/** Ahead of the car, looking back at it. */
export const FRONT_VIEW = VIEWS.indexOf('Front');
