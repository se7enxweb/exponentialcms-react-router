// The parts of React Router 7, Remix 2 and an app's own modules the documentation's code blocks use. Neither router
// is a dependency of this package (its types are structural), so the doc check declares what the blocks need.
declare module 'react-router' {
  export interface LoaderFunctionArgs {
    request: Request;
    params: Record<string, string | undefined>;
    context: unknown;
  }
  export type ActionFunctionArgs = LoaderFunctionArgs;
  export interface HeadersArgs {
    loaderHeaders: Headers;
    parentHeaders: Headers;
    actionHeaders: Headers;
    errorHeaders: Headers | undefined;
  }
  export type HeadersFunction = (args: HeadersArgs) => Headers | HeadersInit;
  export interface DataWithResponseInit<D> {
    type: 'DataWithResponseInit';
    data: D;
    init: ResponseInit | null;
  }
  export function data<D>(value: D, init?: number | ResponseInit): DataWithResponseInit<D>;
  export function redirect(url: string, init?: number | ResponseInit): Response;
  export function useLoaderData<T = unknown>(): T;
}

declare module '@remix-run/node' {
  export type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from 'react-router';
  export function json<D>(value: D, init?: number | ResponseInit): Response;
}

declare module '~/lib/exponential.server' {
  import type { ExponentialClient } from '@exponentialcms/client';
  export const client: ExponentialClient;
}
