'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface SceneBoundaryProps {
  children: ReactNode;
  /** Told once, so the page around the scene can show its still instead. */
  onError: (error: unknown) => void;
}

/**
 * Keeps a failed 3D scene inside its own box.
 *
 * React Three Fiber hands an error from inside its canvas — a model or a light
 * map that failed to download, a shader the GPU refused — back to the React
 * tree at the canvas, as an ordinary render error. With nothing to catch it on
 * the way up, React takes down everything above it, and one missing file
 * replaced the whole home page with the browser's "This page couldn't load".
 *
 * This catches it at the canvas and renders nothing in its place; the owner
 * (`onError`) decides what the visitor sees instead. A class component, because
 * that is still the only way React offers to catch a render error.
 */
export class SceneBoundary extends Component<SceneBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    if (process.env.NODE_ENV !== 'production') console.warn('3D scene failed', error, info.componentStack);
    this.props.onError(error);
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
