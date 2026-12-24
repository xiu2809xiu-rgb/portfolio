import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getLocaleOrDefault, notFoundMetadata } from '@/i18n/server';

/*
  Catches every path that no other route under `[lang]` claims.

  The root layout lives under `[lang]`, so the framework's built-in 404 has no
  layout to render in and falls back to a bare white page. This route is what
  keeps a mistyped URL inside the site: the request reaches a real page, which
  immediately says "not found", and that is caught by `[lang]/not-found.tsx` —
  inside the header and footer, in the reader's language, with a 404 status.

  That 404 is drawn by the browser, not by the server, and so it appears only
  once the scripts have run. A notFound() thrown while the server renders
  escapes the whole render, and Next answers with an empty shell
  (`<html id="__next_error__">`) carrying the page's data, from which the
  browser draws the layout and the not-found page. Catching it lower, inside a
  Suspense boundary, would let the server draw the frame, but by then the
  response has started and can no longer say 404: Next sends 200. The one 404
  the server draws whole is the routing-level `global-not-found.js`
  (experimental in Next 16), which sits outside `[lang]`, so it would need the
  site's frame and the reader's language rebuilt around it.
*/

export async function generateMetadata(): Promise<Metadata> {
  return notFoundMetadata(await getLocaleOrDefault());
}

export default function CatchAll() {
  notFound();
}
