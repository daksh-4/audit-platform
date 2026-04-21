# TODOS

## Infrastructure

### Migrate off local SQLite to hosted DB before any user-serving deploy

**What:** Replace `DATABASE_URL="file:./dev.db"` with a persistent hosted DB (Turso libsql, Neon Postgres, Supabase, or Fly Postgres with volume).

**Why:** SQLite file storage evaporates on redeploy on Vercel/Netlify and most modern serverless hosts. Any real-user deploy with local SQLite will lose patient data on the next `git push`.

**Context:** Current plan keeps SQLite for local dev speed. `prisma/schema.prisma` uses `provider = "sqlite"`. For Turso, swap to `@libsql/client` adapter (minimal change). For Postgres, change provider + update any SQLite-specific column types. Migration path: keep local dev on SQLite, add a second datasource for prod, or just use Turso for both (local file mode + remote mode). Rate-limiter (P0 Pre-pilot compliance below) likely wants a shared store too.

**Effort:** M
**Priority:** P0 (before any deploy that serves real users)
**Depends on:** Deploy target decision

### Pre-pilot compliance gate (encryption, access log, retention, DPIA)

**What:** Before any deployment that handles real patient responses, implement: encryption-at-rest on the DB, admin access log on `/builder/[id]/responses` page views, written data retention policy, and DPIA / DPA review per jurisdiction.

**Why:** Patient responses in a clinical context are PII (identifiable or quasi-identifiable). MVP ships without these because it's a dev/internal tool, but piloting with real patients is blocked without them.

**Context:** Add an `AdminAccessLog` model (id, userId, auditId, action, timestamp). Log every GET on `/builder/[id]/responses` and every CSV download. Encryption-at-rest depends on DB choice: Turso supports encryption, Postgres supports TDE, SQLite needs disk-level encryption. Retention: discuss with clinical stakeholders; default 12 months post-audit-completion. DPIA is a legal review, not code.

**Effort:** L
**Priority:** P0 (before real-patient pilot)
**Depends on:** Hosted DB migration, deploy target decision

## Security

### Screen-reader walkthrough of patient form with real assistive tech

**What:** Walk through `/audit/[id]/respond` end-to-end with VoiceOver (iPhone) and TalkBack (Android). Verify every question, every block type (OPTIONS_SINGLE, OPTIONS_MULTIPLE, DATE, NUMBER, YES_NO, SHORT_TEXT, LONG_TEXT, ADDRESS), progress bar announcement, error state announcement, thank-you screen.

**Why:** The plan specifies `role="progressbar"`, `aria-valuenow`, `aria-describedby`, `role="alert"`, but no one has actually tested the live flow with assistive tech. Clinical audits include disabled patients by definition. Bugs here are exclusion.

**Context:** shadcn components are baseline-ARIA-correct, so most issues will be in our custom code: the question transition (announce the new question after slide?), progress bar announcement on advance, "Why we ask" collapsible, error inline message. Target: 44px+ touch targets verified, focus order logical top-to-bottom, no traps. Include one colorblind pass (simulate deuteranopia) to verify error states aren't color-only.

**Effort:** S (1–2 hours with both devices)
**Priority:** P2 (before real-patient pilot, after functional completion)
**Depends on:** Patient flow functionally complete

### Turnstile / hCaptcha on patient form submit

**What:** Add a Cloudflare Turnstile (or hCaptcha) widget to the patient form, verify server-side before accepting the response.

**Why:** IP rate limiting (planned) handles bots in a single session. CAPTCHA handles distributed bots coming from many IPs. Clinical audits will be spammed by bored actors if the link leaks.

**Context:** `@marsidev/react-turnstile` has a small React wrapper. Server action verifies the token via Cloudflare's verify endpoint. Skip if rate limit turns out to be sufficient after real traffic. Takes ~30 min with CC.

**Effort:** S
**Priority:** P2 (revisit if abuse surfaces)
**Depends on:** None
