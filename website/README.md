# UnificaMail Website & User Guide

Source for `unificamail.invalid`: Astro pages with Starlight documentation, built as static files and deployed to Cloudflare Workers.

| Location | Contents |
| --- | --- |
| `src/pages/<locale>/` | Home, download, and changelog pages; one directory per locale, with implementations in `src/components/` |
| `src/i18n/<locale>.ts` | Website copy. Written for everyone, without protocol names or jargon |
| `../docs/guides/<locale>/` | User guides, read directly at build time; add new pages in both locales and register them in `src/lib/sidebar.mjs` |
| `../docs/assets/screenshots/<locale>/` | Screenshots, referenced directly |
| `worker/` | Selects the locale for addresses without one (`/`, `/download/`, `/docs/…`) |
| `public/_redirects` | Redirects for renamed pages; published documentation links must keep working |

Locale directories, URLs, and cookies use `pt-BR` (default) and `en`, defined in `src/lib/locale.mjs`. Brand assets are copied from `branding/` and `frontend/public/` before build by `scripts/sync-assets.mjs` and are not committed. The download page reads the latest GitHub Release at build time and the changelog reads the root `CHANGELOG.md`, so version numbers are never hardcoded.

## Commands (run from the repository root)

- `bun run site:dev`: local preview.
- `bun run site:check`: type checking and tests.
- `bun run site:build`: build to `website/dist`.
- `bun run site:preview`: build and preview with the Workers runtime, including language redirects.

Pull requests are checked and built by the `Website` job in `.github/workflows/ci.yml`. `.github/workflows/website.yml` deploys only `main` commits whose CI succeeded: when CI passes on the latest `main` commit, or on a published Release / manual dispatch (which requires CI to have passed on the latest `main` commit). Deployment requires the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.
