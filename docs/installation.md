# Installation

**What this is.** How to add `@exponentialcms/react-router` to an app with each package manager, what it needs, and
which versions of React Router and Remix it works with. **When to use it.** Setting up a project.

Quick example:

```bash
npm install @exponentialcms/client @exponentialcms/react-router
```

## Package managers

| Tool | Command |
|---|---|
| npm | `npm install @exponentialcms/client @exponentialcms/react-router` |
| pnpm | `pnpm add @exponentialcms/client @exponentialcms/react-router` |
| Yarn | `yarn add @exponentialcms/client @exponentialcms/react-router` |
| Bun | `bun add @exponentialcms/client @exponentialcms/react-router` |
| Deno | `deno add npm:@exponentialcms/client npm:@exponentialcms/react-router` |

### Before the first npm release

Install both from GitHub. Both packages build themselves on install (their `prepare` scripts):

```bash
npm install github:se7enxweb/exponentialcms-client github:se7enxweb/exponentialcms-react-router
```

Pin commits for reproducible builds (`github:se7enxweb/exponentialcms-react-router#<commit>`).

## Dependencies

| Package | Kind | Version |
|---|---|---|
| `@exponentialcms/client` | peer | `^1.0.0`; use a current one (it brings the body limit and raw-byte signature check of the webhook receiver, and the 503 of the preview check) |
| `react-router` / `@remix-run/*` | none | not imported: the types are structural, so any version whose loader argument has `request` works |

## Compatibility

| | Supported | Tested in CI |
|---|---|---|
| Node.js (server) | 20, 22, 24 | yes, every push |
| React Router 7, framework mode | yes | no (the package does not import it; examples use a stand-in that follows its rules) |
| Remix 2 | yes ([remix.md](remix.md)) | no |
| React Router 7 data/library mode | the helpers work in any loader that gets a Web `Request` | no |
| Deployment adapters: Node, Vercel, Netlify, Cloudflare Workers | yes: only Web APIs are used | no |
| Module formats | ESM and CommonJS, typed | yes (`check:cjs`, `npm pack --dry-run`) |

## TypeScript

Works with `moduleResolution` `bundler` (React Router's default template) and `node16`/`nodenext`. With React Router's
typegen, pass the generated `Route.LoaderArgs` as they are: they fit `LoaderArgsLike`.

## Checking the installation

```bash
node --input-type=module -e "import('@exponentialcms/react-router').then(m => console.log(m.tagHeaderName('cloudflare')))"
# Cache-Tag
```
