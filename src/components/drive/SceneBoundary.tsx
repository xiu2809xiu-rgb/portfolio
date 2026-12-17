'use client';

import { Component, type ReactNode } from 'react';

/**
 * Catches anything the 3D scene throws.
 *
 * The scene runs a physics engine compiled to WebAssembly, and the failure mode
 * that prompted this was a rigid body being freed on the Rust side while a
 * JavaScript reference to it was still live — which traps in wasm rather than
 * raising anything a normal guard would see coming. That specific bug is fixed
 * at its source, but the class of bug is not one a visitor should ever meet as a
 * stack trace over the page.
 *
 * The fallback is handed what was thrown, because one failure needs saying
 * differently: the scene's files not arriving at all (see isDownloadFailure).
 *
 * A class component because that is still the only way to implement a React
 * error boundary; there is no hook equivalent.
 */
export class SceneBoundary extends Component<
  { children: ReactNode; fallback: (reset: () => void, error: unknown) => ReactNode },
  { failed: boolean; error: unknown }
> {
  state = { failed: false, error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }

  componentDidCatch(error: unknown) {
    /* Left in deliberately: if this ever fires in the wild, the console is the
       only place the cause can be recovered from. */
    console.error('drive: scene failed', error);
  }

  reset = () => this.setState({ failed: false, error: null });

  render() {
    if (this.state.failed) return this.props.fallback(this.reset, this.state.error);
    return this.props.children;
  }
}

/**
 * Whether the scene failed because its code never arrived: the connection
 * dropped, or the files are gone. The bundler names that error the same way
 * whichever file it was.
 */
export function isDownloadFailure(error: unknown): boolean {
  return error instanceof Error && error.name === 'ChunkLoadError';
}
