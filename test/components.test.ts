import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as react from '@exponentialcms/react/server';
import { ExpImage, RichText, routerLink, safeImageUrl, type ImageValue } from '../src/index.js';

/** A stand-in for React Router's Link: what it renders shows which branch was taken. */
const Link = ({ to, title, children }: { to: string; title?: string; children?: ReactNode }) => createElement('a', { href: to, title, 'data-router': '' }, children);

test('RichText, ExpImage and safeImageUrl are the server components of @exponentialcms/react', () => {
  assert.equal(RichText, react.RichText);
  assert.equal(ExpImage, react.ExpImage);
  assert.equal(safeImageUrl, react.safeImageUrl);
});

test('routerLink: site paths through Link, everything else as a plain <a>, unsafe links as text', () => {
  const xml =
    '<section><paragraph>' +
    '<link node_id="60" title="About">in</link> ' +
    '<link href="https://e.example/">out</link> ' +
    '<link href="/doc.pdf" target="_blank">new</link> ' +
    '<link href="//evil.example/">proto</link> ' +
    '<link href="javascript:alert(1)">bad</link> ' +
    '<link href="mailto:a@example.com">mail</link>' +
    '</paragraph></section>';
  const html = renderToStaticMarkup(createElement(RichText, { xml, link: routerLink(Link), resolveLink: (l) => (l.nodeId ? `/node/${l.nodeId}` : undefined) }));
  assert.equal(
    html,
    '<p><a href="/node/60" title="About" data-router="">in</a> ' +
      '<a href="https://e.example/">out</a> ' +
      '<a href="/doc.pdf" target="_blank" rel="noopener noreferrer">new</a> ' +
      'proto ' +
      'bad ' +
      '<a href="mailto:a@example.com">mail</a></p>',
  );
});

test('ExpImage renders a safe image alias with width, height, srcset and lazy loading', () => {
  const image: ImageValue = {
    alt: 'Harbour',
    variations: [
      { alias: 'small', url: '/s.jpg', width: 300, height: 200 },
      { alias: 'large', url: '/l.jpg', width: 1200, height: 800 },
      { alias: 'evil', url: 'data:image/png;base64,AAAA', width: 10, height: 10 },
    ],
  };
  assert.equal(
    renderToStaticMarkup(createElement(ExpImage, { image, alias: 'large', srcSetAliases: ['small', 'large'], sizes: '100vw' })),
    '<img src="/l.jpg" width="1200" height="800" alt="Harbour" srcSet="/s.jpg 300w, /l.jpg 1200w" sizes="100vw" loading="lazy" decoding="async"/>',
  );
  assert.equal(renderToStaticMarkup(createElement(ExpImage, { image, alias: 'evil' })), '');
});
