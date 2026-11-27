# DW Transport Pilot — Supabase Connection Setup (`dw-transport-dev-test`)

> [!IMPORTANT]
> **Configuration Only — No Database Mutations Performed**
> Target project `dw-transport-dev-test` already contains 97 public tables, 22 applied baseline migrations (Migration 023 unapplied), and existing DW Transport tables (`customers`, `jobs`, `vehicles`, `invoices`, `payments`). No SQL migrations, DDL changes, seed scripts, or data writes were executed against the live project; only the read-only `testSupabaseConnection()` check (`SELECT id FROM tenants LIMIT 1`) was verified.

---

## 1. Audited Client Implementation & Package Status

| Component | Path | Status & Behavior |
| --- | --- | --- |
| Package Manifest | [package.json](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/package.json) | Declares `"@supabase/supabase-js": "^2.50.0"` (updated from `^2.39.0` for native `sb_publishable_...` / `sb_secret_...` support). No `@supabase/server` package added. |
| Config & Env Loader | [env.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/src/env.js) | `loadEnvFiles()`, `getDatabaseConfig()`, `validateSupabaseConfig()`, `isPlaceholderValue()`, and `getKeyFormat()` validate mode, URL, placeholders, and key roles (`publishable` vs `secret`). |
| CommonJS Client Factory | [client.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/src/client.js) | Exposes `createBrowserClient`, `createUserClient`, `createAdminClient`, and `testSupabaseConnection`. Uses `@supabase/supabase-js` when installed, or falls back to built-in `SupabaseRestClient`. |
| TypeScript Client Factory | [client.ts](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/src/client.ts) | Exposes `createBrowserClient`, `createUserClient`, `createMobileClient`, and `createAdminClient` with browser/mobile secret-key guards. |
| Built-in REST Fallback | [supabase-http-client.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/src/supabase-http-client.js) | `SupabaseRestClient` + `isOpaqueSupabaseKey()` detect `sb_publishable_...` / `sb_secret_...` keys and send them only in the `apikey` header (omitting `Authorization` unless a user JWT is present, preventing PostgREST `PGRST301` errors). |
| Env Template | [.env.example](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/.env.example) | Updated with placeholder variables only (`DW_STORAGE_MODE=memory`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). |
| Git Ignore Policy | [.gitignore](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/.gitignore) | Excludes `.env`, `.env.local`, `.env.development.local`, `.env.test.local`, `.env.production.local`, and `*.env` (verified via `git check-ignore -v .env` so local `.env` remains untracked). |

---

## 2. Exact Environment Variables Expected

`getDatabaseConfig()` in [env.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/src/env.js) reads the following variables:

| Variable | Accepted Aliases | Required When `DW_STORAGE_MODE=supabase` | Expected Format & Notes |
| --- | --- | --- | --- |
| `DW_STORAGE_MODE` | — | Optional (defaults to `memory`) | `memory` (Demo mode) or `supabase` (PostgreSQL mode). Invalid values throw `ConfigurationError`. |
| `DW_TENANT_ID` | — | Optional | Pilot tenant UUID override when resolving single-tenant context on startup. |
| `SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_URL` | **Yes** | `https://<your-project-ref>.supabase.co` from Supabase Dashboard -> Settings -> Data API / API. |
| `SUPABASE_ANON_KEY` | `SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Yes** | Modern `sb_publishable_...` publishable key (or legacy JWT anon key). Throws `SECURITY_VIOLATION` if `sb_secret_...` is placed here. |
| `SUPABASE_SERVICE_ROLE_KEY` | `SUPABASE_SECRET_KEY` | **Optional** (Server only) | Modern `sb_secret_...` secret key (or legacy JWT service_role key). Leave blank unless running trusted server admin tasks. |

### `sb_publishable_...` vs `sb_secret_...` Security Rules

- **Normal Admin Web, Driver Mobile, and Admin Mobile API flows:** Only `SUPABASE_URL` + `SUPABASE_ANON_KEY` (`sb_publishable_...`) are required. User logins in [server.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/apps/admin-web/server.js) exchange credentials via Supabase Auth for a user JWT and instantiate `createUserClient()`, so PostgreSQL `FORCE ROW LEVEL SECURITY` enforces tenant and role isolation on every query.
- **When `sb_secret_...` (`SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY`) IS required:** Only for trusted backend administrative actions outside user RLS sessions — specifically `executeServerAccountBlock()` in [security.ts](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/src/security.ts) (calls `adminClient.auth.admin.updateUserById`) or non-user server/CLI scripts.
- **Strict Code Guardrails:**
  - `validateSupabaseConfig()`, `createBrowserClient()`, `createUserClient()`, and `createMobileClient()` throw `SECURITY_VIOLATION` / `FATAL SECURITY VIOLATION` if `sb_secret_...` is supplied as a public key or `NEXT_PUBLIC_*` variable.
  - `createAdminClient()` throws `FATAL SECURITY VIOLATION` if called when `typeof window !== 'undefined'` and rejects `sb_publishable_...` keys.
  - `createUserClient()` and `SupabaseRestClient.auth.getUser()` reject opaque `sb_publishable_...` / `sb_secret_...` strings used in place of a user JWT.
  - Never paste or commit real Supabase keys in chat, source code, `.env.example`, or public `/api/health` responses.

---

## 3. Local `.env` Configuration Template

Create `.env` in the repository root (`c:\Users\PC Headquarters\Desktop\dw transport\.env` — ignored by `.gitignore`) using your values from the `dw-transport-dev-test` Supabase Dashboard (**never commit `.env` or paste keys into chat**):

```dotenv
# Operational Storage Mode: "memory" (demo) or "supabase" (persistent PostgreSQL)
DW_STORAGE_MODE=supabase
DW_TENANT_ID=

# Supabase Project URL (Dashboard -> Settings -> Data API / API)
SUPABASE_URL=https://your-project-ref.supabase.co

# Publishable Key (Dashboard -> Settings -> API Keys -> sb_publishable_...)
# Alias SUPABASE_PUBLISHABLE_KEY is also accepted; leave SUPABASE_SERVICE_ROLE_KEY empty unless needed server-side.
SUPABASE_ANON_KEY=sb_publishable_your_publishable_key_here

# Trusted Server-Only Secret Key (sb_secret_...) — leave blank unless running server admin actions
SUPABASE_SERVICE_ROLE_KEY=
```

*(Note: Placeholder strings like `your-project-ref` and `sb_publishable_your_...` are intentionally rejected by `validateSupabaseConfig()` until replaced with real values in your local `.env`.)*

---

## 4. Install Dependencies & Safe Read-Only Connection Test

### Step 1 — Install `@supabase/supabase-js`

`@supabase/supabase-js` (`2.119.2` matching `^2.50.0`) has been installed in the workspace via:

```bash
npm.cmd install --workspace=packages/database
```

If `@supabase/supabase-js` is unavailable on another machine, [client.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/src/client.js) automatically falls back to the built-in `SupabaseRestClient` HTTP client.

### Step 2 — Run the Next Safe Read-Only Connection Test

After populating your local `.env`, run this read-only check. It loads `.env`, validates key formats (`publishable` / `secret`), and issues a single read-only `SELECT id FROM tenants LIMIT 1` request without modifying tables, running migrations, or writing rows:

```bash
node -e "const env = require('./packages/database/src/env'); env.loadEnvFiles(); const cfg = env.getDatabaseConfig(process.env); console.log({ storageMode: cfg.storageMode, urlSet: Boolean(cfg.supabaseUrl), publicKeyFormat: env.getKeyFormat(cfg.supabaseAnonKey), secretKeyFormat: env.getKeyFormat(cfg.supabaseServiceRoleKey) }); require('./packages/database/src/client').testSupabaseConnection().then(r => { console.log(r); process.exit(r.ok ? 0 : 1); });"
```
