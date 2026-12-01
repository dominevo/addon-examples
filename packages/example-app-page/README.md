# @dominevo/addon-example-app-page

An **app page**: one addon that adds a page and an app to the admin shell, and answers the one
backend route the page calls. It has no settings and no devices.

| Piece | Where |
| --- | --- |
| The page, a Module Federation remote | `src/page.tsx`, built by `vite.page.config.ts` into `dist/remoteEntry.js`; declared in `pages[]` of the manifest and in `PAGES` (a spec keeps the two equal) |
| The page as an app in the shell drawer | `app-source` capability, `src/app-source.ts` |
| The route the page calls | `ctx.dataPlane.serve({ prefix: 'backend', access: 'authenticated' })`, handler in `src/info-route.ts`, reached at `/addon/example-app-page/backend/info` behind the hub login. `ctx.dataPlane.proxy` is the variant for a backend you run elsewhere |
| Styles | Library components and theme tokens only (`PageShell`, `Card`, `Badge`, `Button`, `EmptyState`): no hex, no palette class. The page is outside the admin-ui Tailwind scan, so `npm run build:css` writes `dist/page.utilities.css` and the page declares it as `utilitiesCss` |
| Strings | `src/i18n/{en,it}.json` for the page, `i18n/{en,it}.json` for the manifest name and the app label; the same keys in both languages |
| What it needs | `dominevo.requires.server` is `>=0.1.30`, the first `@dominevo/server` that pins `@dominevo/types` 0.1.20 and `@dominevo/ui-library` 0.1.14, the floors of the peers |

## Run

```bash
npm install
npm run build        # server bundle + page remote + dist/page.utilities.css
npm test
npm run dev:page     # the page alone in a browser, proxied to a running hub (see below)
npm run deploy       # `dominevo deploy .`; log in first with `dominevo login <host>`
```

`npm run dev:page` serves the page with Vite on port 3100 and proxies `/trpc` and `/api` to
`https://localhost:4443`. The addon's own route (`/addon/...`) is not proxied by that config: edit
`vite.page.config.ts` to point it at your hub, or deploy and open the page in the admin UI.

See [CHANGELOG.md](./CHANGELOG.md) for what changed in each version.
