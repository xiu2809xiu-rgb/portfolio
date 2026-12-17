/*
  The chassis and the wheel layout, in a module that imports nothing.

  Car builds the physics from these, and CarBody seats the contact shadow on
  the wheels with them. While they lived in Car.tsx, CarBody had to import the
  module that renders it, and could only read them inside functions: a read as
  the module loaded would have found them not yet defined. A module that
  imports nothing cannot be caught in a cycle.
*/

export const CHASSIS = { halfWidth: 0.78, halfHeight: 0.3, halfLength: 1.7 };
export const WHEEL = { radius: 0.34, halfTrack: 0.86, front: 1.22, back: -1.22, mount: -0.16 };
