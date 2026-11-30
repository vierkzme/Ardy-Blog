# Ardy Nugroho Blog

A lightweight, fast, SEO-friendly, and security-hardened full-stack personal IT Support blog owned by **Ardy Nugroho** (IT Informatics graduate), built with **Astro SSR**, **TypeScript (strict mode)**, **Tailwind CSS v4**, **Drizzle ORM**, and **LibSQL / SQLite**.

## Key Features

- **Public Reading Experience (100% English)**:
  - Minimalist, typography-first design with FOUC-free Dark / Light mode toggle.
  - Homepage (`/`) with 5 latest published articles.
  - Full archive (`/blog`) with database-backed pagination, exact tag filtering, and parameterized search.
  - Article detail (`/blog/[slug]`) with automatic Table of Contents, reading-time estimate, server-sanitized Markdown, and **Copy Code** buttons.
  - Tag directory (`/tags` & `/tags/[tag]`), About page (`/about`), dynamic `/rss.xml`, dynamic `/sitemap.xml`, and `/robots.txt`.
- **Admin Dashboard & CMS**:
  - Sign In page (`/admin/login`) — no public `/register` endpoint.
  - Articles Dashboard (`/admin`) with stats, filtering, quick Draft/Publish toggle, and delete confirmation dialog.
  - Full Markdown editor (`/admin/new` & `/admin/edit/[id]`) with auto-slug, tag preview, formatting toolbar, and server-sanitized Split-Screen / Tab Live Preview.
- **Application Security Standards**:
  - Password hashing with `node:crypto` `scrypt` + random 16-byte salt + `timingSafeEqual` (plus constant-time dummy verification).
  - Database-backed sessions using 32-byte cryptographic random tokens (stored as SHA-256 hashes in DB) with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` (production) cookies.
  - Centralized middleware (`src/middleware.ts`) protecting `/admin/*` and `/api/posts/*`, enforcing CSRF `Origin` checks alongside Astro's `security.checkOrigin: true`, and applying strict HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, nonce-based `Content-Security-Policy`, and HSTS on production HTTPS).
  - Strict Markdown XSS sanitization with `sanitize-html` (blocking `<script>`, `<iframe>`, `<object>`, `on*` handlers, and `javascript:` URIs).
  - Login brute-force rate limiting (max 5 failed attempts per IP within 15 minutes).
  - Strict `zod` input validation and 100% parameterized Drizzle ORM queries.

## Quick Start (Local Development & Production)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and set a strong `ADMIN_PASSWORD`:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### 3. Run Database Migrations

```bash
npm run db:migrate
```

*(If you modify `src/db/schema.ts` in the future, run `npm run db:generate` first to create a new SQL migration file.)*

### 4. Seed the Admin Account (and Sample IT Support Posts)

```bash
npm run seed
```

This creates the initial admin user defined by `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env` and populates 3 sample English IT Support articles if the `posts` table is empty. Re-running `npm run seed` is idempotent.

### 5. Run the Server

Development mode:

```bash
npm run dev
```

Production build & standalone Node server:

```bash
npm run build
npm run start
```

Open `http://localhost:4321` for the public blog and `http://localhost:4321/admin/login` for the admin dashboard.

> **Note for testing production builds locally over plain HTTP:**
> Session cookies enforce the `Secure` flag by default in production (`npm run start`). Modern browsers treat `http://localhost` as a secure context, but if you test via plain HTTP on a non-localhost IP or CLI HTTP client without TLS, set `COOKIE_SECURE="false"` temporarily in `.env` (never disable `Secure` in real HTTPS production).

## Deploying to Turso / VPS / Cloudflare / Vercel

- **Turso (Managed LibSQL)**: Set `DATABASE_URL="libsql://your-db.turso.io"` and `DATABASE_AUTH_TOKEN="your-token"` in `.env`, then run `npm run db:migrate` and `npm run seed`.
- **Reverse Proxy (Nginx / Caddy / Cloudflare)**: Set `TRUST_PROXY="true"` and `SITE_URL="https://yourdomain.com"` so client IP rate limiting and origin checks work accurately behind HTTPS termination.
- **Adapter Portability**: Swap `@astrojs/node` in `astro.config.mjs` with `@astrojs/vercel` or `@astrojs/cloudflare` if you prefer serverless deployment.
