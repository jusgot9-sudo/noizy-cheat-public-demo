# NOIZY CHEAT Store

A violet-and-magenta themed Sri Lankan mobile-panel storefront with a role-protected admin panel. Customers can browse panels with LKR prices, manage verified accounts and private support tickets, and place orders through WhatsApp.

**Developed by Tharusha Denuwan Mihiran**

Copyright © 2026 Tharusha Denuwan Mihiran. All rights reserved. See [LICENSE](LICENSE). This public demo repository does not grant permission to reuse, modify, or redistribute the source without the owner's written permission.

## Stack

React 19, Vite, Tailwind CSS v4, and wouter on the client; tRPC v11, Express, and Drizzle ORM on the server; plus managed MySQL and image-storage integrations.

## Local commands

- `pnpm dev` — start the development server on port 3000.
- `pnpm build` and `pnpm start` — build and start the production server.
- `pnpm check` — run the TypeScript check.
- `pnpm db:push` — generate and apply schema changes.
- `pnpm db:seed` — seed the store (the server also runs the idempotent seed on boot).

## Admin access

Open `/admin2010` and sign in using the configured, approved Google/Manus identity. Access is enforced on the server through the deliberately configured owner identity (`OWNER_OPEN_ID`) or an active account in the `admins` table.

On a fresh database, the automatically bootstrapped owner is the email configured by `PRIMARY_OWNER_EMAIL`. The sample/demo owner email is not hardcoded. Existing admin roles and disabled-account decisions are preserved across server restarts. The primary owner cannot be demoted or removed through the account-management API.

| Role | Permissions |
| --- | --- |
| Owner | Full access, admin account approvals, and backup restore |
| Admin | Manage products, storefront content, settings, orders, and support replies; cannot manage admin accounts or restore backups |
| Staff | Read orders and support conversations; update order status; cannot change store content or send support replies |

## Configuration

Copy `.env.example` to a local `.env` or deployment secret manager and provide real values. Never commit secrets. In production, set `PUBLIC_ORIGIN` to the exact HTTPS site origin, configure Google OAuth with `${PUBLIC_ORIGIN}/api/oauth/google/callback` as an authorized redirect URI, and supply the required Turnstile, database, identity/storage-provider, and verified email-sender credentials. Set `TRUST_PROXY_HOPS` only to the known reverse-proxy depth. Review `PROFESSIONAL_AUDIT.md` for the deployment checklist and verification boundaries.

## Storefront and admin features

The admin manages panels (photos, galleries, durations, LKR prices and visibility), home-page content, announcement bar, logo, reviews, FAQs, orders, support replies, contact links, maintenance mode, and JSON backup/export or restore.

The overview provides a store control center for maintenance and storefront sections, including the announcement bar, ticker, hero, catalog, benefits, reviews, FAQ, contact section, and WhatsApp bubble. Home-page edits can be drafted, and visibility controls are available for products, reviews, and FAQ entries. Storefront settings include animated loading, seasonal effects, ticker copy, motion speed, and editable section headings and descriptions.

Images uploaded in the admin are resized in the browser (maximum 1200 px JPEG) and stored through the configured managed storage integration. The order log records each WhatsApp buy-button tap; payment takes place in WhatsApp.

## Backup format

Settings → Backup & restore exports a JSON file with `noizyBackup`, `exportedAt`, and `store` (settings, products, reviews, FAQs). Restoring replaces those four sections; photos stay in storage and are linked by URL. This JSON export does not include customer accounts, order history, support tickets/messages, verification records, or private attachment blobs; use a protected database snapshot for full disaster recovery.

## Visitor IP log and IP verification

- Page visits are stored in `site_visits` (IP, time, page, country, device, and bot flag) for 90 days. Apply the migration `drizzle/0009_site_visits.sql` with `pnpm db:push` or your normal migration command.
- Admin → Security → **Website visitors** shows unique IPs, first/last seen (Sri Lanka time), the live log, and a one-click IP ban.
- The first-load screen calls `/api/visitor-check` and shows the IP seen by the server. It appears once per browser session and completes after six seconds.
- Configure `TRUST_PROXY_HOPS` correctly (for example, `1` when Cloudflare is directly in front). With `0` behind a proxy, the logged IP may be the proxy's address.
- Tell visitors in the privacy policy that IP addresses are logged for security.

## Demo and deployment

This repository contains demo source, not production credentials or a ready-to-use production database. Configure the required environment variables and services before running or deploying it. Admin access, email verification, OAuth, database, and storage credentials must be set up separately.
