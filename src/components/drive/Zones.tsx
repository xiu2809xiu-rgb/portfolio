/*
  The zone state, where the page imports it from.

  Nothing but re-exports, on purpose. The page builds its zone state before the
  scene exists, so whatever this module pulls in loads with the start card, and
  with every page that prefetches /drive. The state itself lives in a leaf that
  reads only map data. The tracker that keeps it current runs in the scene's
  frame loop and lives in ZoneTracker.tsx: when it sat here, it brought React
  Three Fiber along to the start card even though the page used none of it.
*/

export {
  loadDrive,
  makeZoneState,
  resumeZone,
  saveDrive,
  type SavedDrive,
  type ZoneState,
} from './zone-state';
