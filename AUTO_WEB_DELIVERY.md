# Auto Web Delivery Deployment Guide

PassDesk is structured so multi-domain deployment runs with zero code refactoring and zero runtime DDL.

## Placeholders in `wrangler.template.toml`
| Placeholder | Purpose |
| --- | --- |
| `__WORKER_NAME__` | Target Cloudflare Worker service name |
| `__D1_NAME__` | Cloudflare D1 database name |
| `__D1_ID__` | D1 database UUID returned by Wrangler |
| `__CUSTOM_DOMAIN__` | Domain mapped to this storefront instance |
| `__R2_PREFIX__` | Optional centralized R2 CDN base URL (leave blank to serve bundled `/src/assets/images/...`) |

## Provisioning Flow
1. Render `wrangler.toml` from `wrangler.template.toml` by substituting placeholders.
2. Apply schema and optional starter seed:
   - `wrangler d1 migrations apply __D1_NAME__ --remote`
   - (No `CREATE TABLE` statements execute inside API routes.)
3. Set secrets via `wrangler secret put SESSION_SECRET` and `wrangler secret put ADMIN_PASSCODE`.
4. Deploy the Worker (`worker/index.ts`) and Next.js/Vite frontend assets.
5. Configure store payment numbers (`bkash_number`, `nagad_number`, `rocket_number`) from `/admin`.
