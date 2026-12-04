/**
 * A stand-in for the part of React Router 7 (framework mode) that matters to this package: `data()` and the way the
 * server builds the headers of a document request from the matched routes. React Router is not a dependency of the
 * package (its types are structural), so the examples use this instead. It follows React Router's rules: every
 * matched route's loader runs; the headers of the response come from the `headers` export of the deepest route that
 * has one, called with that route's loader headers and the headers its parents produced.
 */
import type { LoaderArgsLike } from '@exponentialcms/react-router';

/** What `data(value, init)` of react-router returns. */
export interface DataWithInit<D> {
  type: 'DataWithResponseInit';
  data: D;
  init: ResponseInit | null;
}

/** react-router's `data()`: a value with a status and headers for the response. */
export function data<D>(value: D, init?: number | ResponseInit): DataWithInit<D> {
  return { type: 'DataWithResponseInit', data: value, init: typeof init === 'number' ? { status: init } : (init ?? null) };
}

export interface HeadersArgs {
  loaderHeaders: Headers;
  parentHeaders: Headers;
}

/** One matched route: its loader and its `headers` export, both optional. */
export interface RouteModule {
  loader?: (args: LoaderArgsLike) => Promise<unknown>;
  headers?: (args: HeadersArgs) => Headers | HeadersInit;
}

/** Runs the loaders of the matched routes (root first) and builds the response headers as React Router does. */
export async function handleDocumentRequest(request: Request, matches: RouteModule[]): Promise<{ status: number; headers: Headers; data: unknown[] }> {
  const loaderHeaders: Headers[] = [];
  const values: unknown[] = [];
  let status = 200;
  for (const route of matches) {
    let value: unknown;
    try {
      value = route.loader ? await route.loader({ request, params: {} }) : undefined;
    } catch (thrown) {
      // a thrown data() is an error response with its own headers
      if (isData(thrown)) {
        status = thrown.init?.status ?? 500;
        loaderHeaders.push(new Headers(thrown.init?.headers));
        values.push(thrown.data);
        continue;
      }
      throw thrown;
    }
    if (isData(value)) {
      loaderHeaders.push(new Headers(value.init?.headers));
      values.push(value.data);
    } else {
      loaderHeaders.push(new Headers());
      values.push(value);
    }
  }
  let parentHeaders = new Headers();
  matches.forEach((route, i) => {
    const own = loaderHeaders[i] ?? new Headers();
    parentHeaders = route.headers ? new Headers(route.headers({ loaderHeaders: own, parentHeaders })) : parentHeaders;
  });
  return { status, headers: parentHeaders, data: values };
}

function isData(value: unknown): value is DataWithInit<unknown> {
  return typeof value === 'object' && value !== null && (value as { type?: unknown }).type === 'DataWithResponseInit';
}
