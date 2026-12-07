// Ambient names the documentation's code blocks may use without setting them up first (scripts/check-doc-blocks.mjs
// type-checks every block with these files). Each stands for something your own application has.
import type { ExponentialClient } from '@exponentialcms/client';
import type { ReactNode } from 'react';
import type { ActionFunctionArgs, HeadersFunction as RouterHeadersFunction, LoaderFunctionArgs } from 'react-router';

declare global {
  /** The client of your site, from your server-only module (app/lib/exponential.server.ts). */
  const client: ExponentialClient;
  /** The Web Request a loader or action received. */
  const request: Request;
  /** Your CDN's purge API (Cloudflare, Fastly, Netlify, Akamai ...), as your application wraps it. */
  const cdn: { purgeTags(tags: string[]): Promise<void> };
  /**
   * The route types React Router's typegen writes for each route (`import type { Route } from './+types/<route>'`).
   * A relative import cannot be compiled outside an app, so the docs' blocks show that import as a comment and get
   * the same names from here.
   */
  namespace Route {
    type LoaderArgs = LoaderFunctionArgs;
    type ActionArgs = ActionFunctionArgs;
    type HeadersFunction = RouterHeadersFunction;
  }
  /** The page query of the README's examples. */
  const PAGE: string;
  /** The preview query of the README's examples. */
  const PREVIEW: string;
  /** React Router's Link (`import { Link } from 'react-router'`), reduced to the props the docs use. */
  function RouterLinkTo(props: { to: string; title?: string; children?: ReactNode }): ReactNode;
  /** A component of your application that shows an embedded object by its id. */
  function EmbeddedObject(props: { id: number | undefined }): ReactNode;
  /** A link component of your router (Next.js Link, React Router Link). */
  function RouterLink(props: { href: string; children?: ReactNode }): ReactNode;
}

export {};
