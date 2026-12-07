/**
 * Rich text and images in React Router 7 and Remix. `RichText`, `ExpImage` and `safeImageUrl` are the components of
 * `@exponentialcms/react`, taken from its server entry (no context, no hooks), so they render in route components,
 * on the server and in the browser alike. `routerLink` turns React Router's `Link` into the link component of
 * `RichText`, so links into the site navigate on the client.
 */

import { createElement, type ComponentType, type ReactNode } from 'react';
import type { RichTextComponents } from '@exponentialcms/react/server';

export { ExpImage, RichText, safeImageUrl } from '@exponentialcms/react/server';
export type { ExpImageProps, ImageValue, RichTextComponents, RichTextProps } from '@exponentialcms/react/server';

/**
 * What `routerLink` needs of a link component: React Router's (or Remix's) `Link`, which takes `to`. The type is
 * structural, so react-router is not a dependency.
 *
 * @example
 * ```tsx
 * import type { RouterLinkComponent } from '@exponentialcms/react-router';
 *
 * // React Router's Link fits as it is; a stand-in for tests:
 * export const TestLink: RouterLinkComponent = ({ to, children }) => <a href={to} data-router="">{children}</a>;
 * ```
 */
export type RouterLinkComponent = ComponentType<{ to: string; title?: string; children?: ReactNode }>;

/**
 * The `link` option of `RichText` for React Router: a path of this site (`/about`, `/news?page=2`, `/a#part`) renders
 * your `Link` with `to`, so it navigates without a full page load; anything else (`https://...`, `mailto:`, `tel:`,
 * an anchor of the page, and every link with `target="_blank"`) renders a plain `<a>`, with
 * `rel="noopener noreferrer"` when it opens a new window. The address has already passed `safeHref` in `RichText`.
 *
 * @param Link - React Router's `Link` (from `react-router`, or `@remix-run/react`).
 * @returns The function to pass as `link` to `RichText`.
 *
 * @example
 * ```tsx
 * import { RichText, routerLink } from '@exponentialcms/react-router';
 *
 * // RouterLinkTo stands for Link of react-router: import { Link as RouterLinkTo } from 'react-router';
 * const link = routerLink(RouterLinkTo);
 *
 * export function Body({ xml }: { xml: string | null }) {
 *   return <RichText xml={xml} link={link} resolveLink={(l) => (l.nodeId ? `/node/${l.nodeId}` : undefined)} />;
 * }
 * ```
 */
export function routerLink(Link: RouterLinkComponent): NonNullable<RichTextComponents['link']> {
  return ({ href, target, title, children }) => {
    const internal = href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/\\');
    if (internal && target !== '_blank') {
      return createElement(Link, title === undefined ? { to: href } : { to: href, title }, children);
    }
    return createElement('a', { href, target, rel: target === '_blank' ? 'noopener noreferrer' : undefined, title }, children);
  };
}
