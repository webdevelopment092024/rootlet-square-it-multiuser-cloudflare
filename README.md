# Rootlet Square IT — Multi-user Cloudflare starter

This is a Cloudflare Workers + D1 starter with a shared online database, login, role-aware API access, and a minimal web client.

## 1. Install and prepare
- Install Node.js 20+ and Wrangler: `npm install -g wrangler`
- Login: `wrangler login`
- Create database: `wrangler d1 create rootlet-square-it`
- Paste returned database ID into `wrangler.toml`.
- Create D1 tables: `wrangler d1 execute rootlet-square-it --file=worker/schema.sql`
- Set secrets:
  - `wrangler secret put JWT_SECRET` (use a long random secret)
  - `wrangler secret put BOOTSTRAP_SECRET` (another long random secret)
- Set `ALLOWED_ORIGIN` in wrangler.toml to your final deployed site origin.
- Deploy: `wrangler deploy`

## 2. Create first Super Admin
After deployment, call the one-time endpoint:
`POST https://YOUR-WORKER.workers.dev/api/bootstrap`
Headers: `Content-Type: application/json`, `X-Bootstrap-Secret: YOUR_BOOTSTRAP_SECRET`
Body: `{"name":"Your Name","email":"you@company.com","password":"a-long-password-at-least-12-chars"}`
Bootstrap only works while users table is empty. Keep the bootstrap secret private and rotate/remove it after setup.

## 3. Frontend
The `public/index.html` page is served as the Workers static asset. It uses same-origin `/api` calls.
Deploy again after updating files. Login then allows shared project/task/client operations across devices and team accounts.

## 4. Roles
- super_admin: all listed modules, delete permission
- project_manager: projects, tasks, clients
- accountant: payroll and transactions
- member: task endpoints (extend to enforce own-task visibility before production)

## 5. Important limitations / security checklist
This is a development starter, not a fully audited production system. Before real company use:
- Add an admin-only user-management endpoint/UI to invite team accounts and assign roles.
- Add strict per-record authorization (members should only see assigned tasks; managers only their projects).
- Add rate limiting, login lockout, MFA, password reset, session revocation, audit-log viewer and automated backups.
- Validate all fields and relationships server-side; add pagination and request size limits.
- Set a strict exact CORS origin; do not use wildcard in production.
- Add tests, monitoring, privacy policy and disaster recovery.
- The current demo frontend exposes basic project/task/client operations only. Payroll and transaction tables/API are present but payment workflow screens and approval process still need to be built.
- bKash/Nagad/Bank gateways are not connected. Payment records do not transfer money. Real transfers need approved merchant/bank integrations and verified server-side callbacks.
- Use integer paisa for BDT amounts in the database.

## API overview
- `GET /api/health`
- `POST /api/bootstrap` (one-time)
- `POST /api/login`
- `GET /api/me`
- `GET /api/summary`
- `GET|POST /api/projects`, `PATCH|DELETE /api/projects/:id`
- same pattern for tasks, clients, payroll, transactions
