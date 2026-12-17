# Product requirements

NOIZY CHEAT is a mobile-first Sri Lankan panel storefront with a private admin route. The public home page must not expose Admin navigation, while approved admin accounts retain direct access at `/admin2010`.

The selected violet/magenta visual theme applies consistently across the public storefront, product and account routes, first-visit/loading screens, and the admin panel. Keep the layout responsive and text readable, use saved brand colors where supported, and avoid leaving old red accents on individual surfaces.

The storefront supports live product/catalog controls, maintenance reopening timers, seasonal snowfall across the public storefront, Santa motion, a logo loader, reduced animation speed, WhatsApp ordering, SEO metadata, and full admin on/off controls. Seasonal effects must be pointer-transparent, subtle behind text, and must not obscure product information or cover controls while users scroll. Respect reduced-motion preferences.

The admin experience includes a dedicated Maintenance navigation tab for pausing the public storefront, editing the visitor message, and setting an automatic reopen time. Maintenance remains off unless an authorized admin explicitly enables it; the admin route remains available while the storefront is paused.

The admin experience includes a secure Manus AI Copy Desk. Approved owner/admin users can select a saved panel, choose a language and tone, generate draft short description/details/WhatsApp text from server-side Manus AI, copy each result, or explicitly apply the description and details to that panel. The browser must never receive the Manus API key, and AI output must not be presented as guaranteed stock, features, results, or pricing beyond saved panel facts.

The public storefront includes an AI assistant in the floating circle. It answers concise product, price, device, duration, FAQ, and ordering questions from the current saved catalog through a rate-limited server-side Manus AI procedure. The assistant must keep WhatsApp as the human-support fallback, never expose credentials or internal prompts, and never promise stock or payment outcomes beyond saved facts.

The AI assistant must ask the customer to choose Sinhala or English before accepting a question. After selection, the server validates the language and the assistant replies exclusively in that selected language until the chat is reopened in a new page session. Sinhala answers use Sinhala script, not Latin transliteration.

The public home and catalog remain viewable without signing in. A customer with a Google-linked account, verified email, and completed profile has no cumulative or per-chat AI message-count cap. Preserve fair-use protection against rapid automated requests (30 requests per account per minute and 60 per IP per minute); anonymous visitors retain the existing 8-per-minute IP limit. Google sign-in does not bypass the owner's platform-wide AI allowance or balance limits. The assistant offers a link to the existing customer Google sign-in and profile-completion flow.

Direct Google OAuth admin login uses the real Google OAuth Web Client ID and Client Secret supplied through secure configuration. The server performs the authorization-code exchange and verified-profile lookup, maps the Google subject into the existing application session, and preserves the same approved-admin checks. Existing Manus OAuth remains available as a second login option.


## Responsive storefront acceptance criteria

- Catalog cards render two per row at phone widths and continue in rows below; each product's category/tag remains editable in the admin product editor, and catalog filters reflect the saved product categories, including VPN PANEL. Admins can choose each product's iOS, Android, both, or external platform badge using the existing compatibility field; badges remain visible and contained within the product image on mobile and desktop.
- Selecting/tapping a product card, name, or image opens its dedicated, directly addressable `/product/:slug` full-screen page through same-tab SPA navigation, without a document refresh; the product page always starts at the top, while browser Back returns to the catalog with search/category filters and scroll position preserved, and without replaying the initial loader. The page shows its saved name, category, description, compatibility, complete detail text, images, and package options/prices; the Buy Now action sits alongside the product name rather than at the bottom and opens the existing WhatsApp order flow.
- Optional genuine product-specific review video URLs are managed in the product editor and displayed only when configured. Admins can either enter an HTTPS link or upload approved MP4/WebM review footage (maximum 24 MB); uploads require writer-level Admin authorization, server-side format/signature/size validation, unique public-storage keys, and are displayed only after the product is saved.
- The home Reviews section can display an optional admin-managed review video. Admins can enter an HTTPS link or upload an approved MP4/WebM file through the same authorized 24 MB upload flow. Do not invent customer reviews, video URLs, or footage; empty settings render no video.
- Admin users can edit product descriptions/details and categories along with the optional review video URL/file, and can configure the home review video and seasonal message/effects.
- Each admin product row exposes an immediate Online/Offline toggle; Offline panels remain visible only when not hidden and show a disabled/unavailable purchase state on the storefront.
- Seasonal motion remains enabled when configured, snowfall is lightweight and staggered on an approximately 18–24-second cycle across the storefront, and it never intercepts or visually covers catalog controls.
- Always show the genuine cartoon Santa illustration on the public home page, including its initial loading screen and hero, regardless of the saved Santa toggle. Keep the snowfall and the rest of the design intact, and respect reduced-motion preferences.
- Mobile floating assistant and sound controls respect device safe areas, stay separated from one another, and do not cover product cards or purchase CTAs.
- Store sound volume follows the selected slider value and the sound-off preference survives refresh and re-entry using local persistence with cookie fallback.
- Admin section changes must not reload the document or discard in-progress editor state; restore the last selected section in the same browser session. Explicitly saved changes remain server-persisted across refreshes.
- Each package may optionally store an original/compare-at price greater than its current price. The current price is the discounted customer/order price shown in WhatsApp, order records and AI catalog answers; existing packages remain unchanged unless an administrator edits them.
- Product photos should use the existing approved NOIZY assets and show a graceful branded/text fallback rather than a broken-image icon. Header, admin and loading-screen logos must handle invalid stored image URLs.
- Configured YouTube product review videos must wait for a buyer to choose “Play product video”; empty or unconfigured video fields display nothing.
- When enabled, the storefront's first-visit loading splash remains for 6 seconds, then the storefront opens; returning from a product page does not replay it in the same browser session.
- The supplied screenshots are layout references only. Do not import Cosmos/demo-store names, product listings, prices, logos, or photos into NOIZY CHEAT; do not remove real catalog rows without identifying and confirming the specific records first.


## Product availability and scheduled storefront behavior

- Every catalog card shows only the product photo, product name, and one Online / Maintenance / Offline status; selecting it opens the product page for details, package options, and order/contact actions.
- Product availability is a persisted three-state admin setting. Maintenance and Offline products cannot create orders; legacy `inStock` values are preserved during migration.
- Admins can switch a small “Wallet Coming Soon” notice on or off; it is hidden by default and does not change existing catalog or product-page layouts.
- Storewide touch/click sound is controlled by a persisted Admin toggle and must work without a missing external audio asset.
- Admins can enable New Year mode, set its message, and schedule start/end date-times. The schedule is opt-in, uses the configured date/time window, and supports a start 19 days before New Year without hard-coded annual dates.
- Keep the health endpoint and managed platform recovery configuration intact. Do not promise continuous always-on uptime or an automatic restart guarantee that the selected plan/runtime does not provide.


## Customer accounts and private support (in progress)

- Customer identity and sessions are separate from the existing Google OAuth admin identity and approved-admin allowlist.
- Customer account creation collects a display name and integer age; age threshold remains unresolved between prior requests for under-13 exclusion and age-over-10 eligibility. Do not present a final age policy until reconciled; current implementation must use a conservative threshold and mark it for review.
- Email/password and Google customer sign-in are supported. Email verification is required before account actions or support tickets. Account deletion requires a one-time email code; forgotten passwords can be reset through a generic-response, rate-limited, 10-minute one-time email link, and resetting revokes all customer sessions. New email verification uses a signed, one-time, ten-minute link as the primary flow; clicking it verifies automatically, and no password or login credential is emailed. Verification state survives refresh. The new-account interface does not ask for a verification code; the link is the only user-facing verification method. Use secure, HttpOnly, SameSite cookies and CSRF protection; never expose tokens to browser JavaScript. Account deep links and an open support conversation must survive page refresh without losing saved messages or attachments.
- Cloudflare Turnstile is required on login/signup and verified server-side through Siteverify. Missing configuration fails closed.
- Private support tickets are visible only to their customer and authorized admins. Admin-only ticket closure; staff may be read-only. New customer tickets and follow-up customer messages send a notification to the designated support mailbox. Messages support text, photos, videos, and microphone-recorded voice. Store only private object keys in DB and return short-lived signed media URLs after authorization.
- New support/account UI should be additive and mobile responsive, preserving existing storefront/admin design.
- Email sending accepted a test request, but mailbox delivery was not independently verified. Turnstile previously returned a preview-domain authorization error; validate it on the published domain. Never commit secrets or run production database migrations without review.

## Private security monitoring

- Add a private, read-only Security center to the admin panel for non-staff administrators. It must show the application protections and service configuration presence without exposing secret values, plus current manual bans and recent admin audit actions.
- Clearly distinguish administrative audit actions from suspicious/blocked request events. Do not claim that attacks are absent when no persistent threat-event log exists. Rate limits are process-local until a shared backend is intentionally added.
- The supplied archive contains 44 independent security projects, not drop-in patches. Do not publish them as storefront items, execute archive code, or copy whole repositories into the runtime. Show that archive tools are not integrated unless a separate compatible deployment is actually configured.
- No product/catalog records or production database schema changes are part of the Security center feature. A future persistent security-event log requires a reviewed migration and separate verification.
