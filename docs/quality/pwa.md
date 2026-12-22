# Installable storefront and offline shell

The customer storefront is an installable progressive web app. It does not replace the web checkout, and it does not cache account, cart, order or support pages.

## Files

- `apps/web/public/manifest.webmanifest`: name, colours, icons, shortcuts to search, orders and support.
- `apps/web/public/sw.js`: service worker. It precaches the offline page, manifest and icons, and uses cache-first for same-origin CSS, JavaScript, fonts and images.
- `apps/web/public/icons/`: 192 px and 512 px icons, a maskable 512 px icon and an Apple touch icon.
- `apps/web/src/pages/offline.astro`: the page shown when a navigation has no network.
- `apps/web/src/components/InstallPrompt.astro`: a dismissible install card. It uses `beforeinstallprompt`, hides after installation and remembers a dismissal for 30 days.
- `apps/web/src/layouts/Base.astro`: links the manifest and icons, sets the theme colour and registers the service worker.

## Privacy rule

The service worker never stores HTML responses. Pages can contain a cart count, account details or a support conversation, and a shared device must not show one person's page to another. Offline navigation always falls back to the static `/offline` page.

Only public static assets are cached. API requests are never cached, and non-GET requests are ignored.

## Caching and updates

The cache name is versioned (`csms-v1`). A new service worker activates immediately, deletes old caches and claims open clients. Static assets are served from the cache and refreshed in the background. The offline page, manifest and icons are precached at install.

## Limits

The app shell is offline-capable, but prices, stock, quotes, checkout, lender decisions and support replies need the network. The offline page says so and offers a retry button.

## Verification

`e2e/pwa.spec.ts` checks the manifest, icon MIME type, theme colour, offline page and service-worker control. It also takes the browser offline and confirms `/offline` still loads.
