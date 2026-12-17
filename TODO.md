# NOIZY CHEAT — TODO

## Storefront home page
- [x] Red-and-black NOIZY CHEAT home page with the real brush logo, sticky header, scrolling brand ticker, hero with live stats, and responsive mobile navigation.
- [x] Live catalog of all 13 panels loaded from the database: product cards with photo, category tag, online badge, description, device compatibility, package/duration dropdown that updates the LKR price, and a WhatsApp buy button with a prefilled order message.
- [x] Category chips and instant search filter panels by name, type, description or device.
- [x] Customer trust sections rendered from editable content: benefits, buyer reviews with stars, FAQ accordion, and WhatsApp/Telegram contact cards with the support note.
- [x] Announcement bar when enabled, maintenance mode that pauses the storefront with a custom message, and a footer with the admin link.

## Admin panel
- [x] Secure admin sign-in using the Manus session for approved store accounts; unapproved accounts see a clear "not approved" state; owner/admin/staff roles.
- [x] Admin dashboard with panel counts, live/hidden products, store open/paused status, new-order count and recent order activity.
- [x] Panel manager: create, edit, reorder, hide and delete products with photo + gallery upload and multiple duration/price options.
- [x] Home page editor: hero text, tagline, announcement bar, logo upload, and benefits editor with add/remove/reorder.
- [x] Reviews and FAQ managers with add/edit/hide/delete and ordering.
- [x] Orders log with status tracking (new → contacted → done), filtering and deletion.
- [x] Store settings: WhatsApp number, Telegram, store name, footer note, support note, maintenance mode + message, and JSON backup/export & restore.
- [x] Account access (owner only): approve a Manus account by email, assign owner/admin/staff roles, disable or remove accounts; the primary owner cannot be removed.

## Platform and delivery
- [x] Database schema + migration for products, packages, settings, reviews, FAQ, orders and admin accounts; seeded with the current catalog and prices.
- [x] Route manifest, page metadata, logo config, TypeScript checks, production build and a saved checkpoint.
