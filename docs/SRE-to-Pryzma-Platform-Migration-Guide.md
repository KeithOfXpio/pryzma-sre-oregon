# SRE Migration Guide — Railway POC → Pryzma Platform (AWS)

**For:** Jeff (Pryzma Platform Engineering)
**From:** Thad Dickson
**Date:** March 21, 2026

---

## Executive Summary

The Pryzma State Reporting Engine (SRE) is a self-contained Next.js application currently deployed on Railway for demo/testing. It needs to move into the Pryzma Platform monorepo on AWS. The good news: the SRE already follows the same pattern as `apps/ehr-service` — it uses raw `pg` for database access, not Prisma. This means **no ORM rewrite, no schema migration into the platform Prisma schema, and no architectural changes to the business logic.**

**Estimated effort:** 1-2 days for a working deployment, 1 additional day for polish.

---

## Recommended Approach: Standalone Service (like `ehr-service`)

**Do NOT merge the SRE into the main Next.js app or Prisma schema.**

Instead, deploy it as a separate ECS service with its own database — identical to how `apps/ehr-service` is structured.

### Why

- The SRE uses raw `pg` queries (600+ SQL statements in `lib/db.ts`). Rewriting these to Prisma would take weeks and introduce bugs in a system that is currently tested and working against DBHDS production.
- The SRE has its own database schema (20+ tables: patients, visits, zaa_segments, validation_rules, etc.) that has no overlap with the platform schema.
- The SRE is single-tenant per deployment (one CSB per instance). The Pryzma Platform handles multi-tenancy. These are different concerns.
- `apps/ehr-service` already proves this pattern works — Express + raw `pg` + its own Dockerfile + its own ECS task.

---

## Step-by-Step Migration

### Step 1: Create the app directory

```
apps/state-reporting-service/
├── Dockerfile           # Copy from apps/ehr-service/Dockerfile, adjust
├── package.json         # Next.js dependencies
├── next.config.mjs
├── tsconfig.json
├── app/                 # Copy from SRE app/ (API routes + pages)
├── lib/                 # Copy from SRE lib/ (ALL business logic)
├── components/          # Copy from SRE components/
├── database/            # Copy from SRE database/ (schema + migrations)
└── public/
```

### Step 2: Copy the SRE source

```bash
# From the SRE repo root
cp -r app/ <monorepo>/apps/state-reporting-service/app/
cp -r lib/ <monorepo>/apps/state-reporting-service/lib/
cp -r components/ <monorepo>/apps/state-reporting-service/components/
cp -r database/ <monorepo>/apps/state-reporting-service/database/
cp -r public/ <monorepo>/apps/state-reporting-service/public/
cp next.config.mjs tsconfig.json <monorepo>/apps/state-reporting-service/
```

### Step 3: Create `package.json`

```json
{
  "name": "@workspace/state-reporting-service",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "dev": "next dev --port 3200",
    "build": "next build",
    "start": "next start --port 3200",
    "lint": "next lint"
  },
  "dependencies": {
    "next": "^15.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "pg": "^8.11.0"
  }
}
```

The SRE has minimal dependencies — Next.js, React, `pg`, and a few utilities (openpyxl for fix files is runtime Python, not Node). Check the existing `package.json` in the SRE repo for the full list.

### Step 4: Create Dockerfile

Copy `apps/ehr-service/Dockerfile` and modify:

```dockerfile
FROM --platform=linux/amd64 node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@latest --activate

FROM base AS deps
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./
COPY apps/state-reporting-service/package.json ./apps/state-reporting-service/
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY apps/state-reporting-service ./apps/state-reporting-service
RUN cd apps/state-reporting-service && pnpm build

FROM --platform=linux/amd64 node:20-alpine AS runner
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nodejs

COPY --from=builder --chown=nodejs:nodejs /app/apps/state-reporting-service/.next ./.next
COPY --from=builder --chown=nodejs:nodejs /app/apps/state-reporting-service/public ./public
COPY --from=builder --chown=nodejs:nodejs /app/apps/state-reporting-service/package.json ./package.json
COPY --from=builder --chown=nodejs:nodejs /app/apps/state-reporting-service/database ./database

ENV NODE_ENV=production
ENV PORT=3200
USER nodejs
EXPOSE 3200

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3200/api/pipeline || exit 1

CMD ["pnpm", "start"]
```

### Step 5: Provision AWS Resources

| Resource | Config |
|----------|--------|
| **RDS PostgreSQL** | Dedicated instance for SRE (not shared with platform DB). `db.t3.medium` is sufficient for Fairfax volume. |
| **ECS Service** | Fargate task running the Dockerfile above. 1 task (no auto-scaling needed for single CSB). |
| **ALB Target Group** | Route traffic to the ECS task on port 3200. |
| **Route** | Either a subdomain (`sre.pryzmaplatform.com`) or path prefix on the existing ALB. |
| **Security Group** | Allow inbound 3200 from ALB only. Allow outbound to RDS (5432) and DBHDS API (443). |

### Step 6: Set Environment Variables (ECS Task Definition)

```
DATABASE_URL=postgresql://user:pass@sre-rds-instance:5432/pryzma_sre
SSL_CERT_PATH=/app/rds-ca-bundle.pem  (bake into Docker image)

DBHDS_DIRECT_ENABLED=true
DBHDS_AUTH_ENDPOINT=https://biapiauthp.dbhds.virginia.gov/auth   (PRODUCTION)
DBHDS_API_ENDPOINT=https://biapip.dbhds.virginia.gov/adt-hl7-file-upload/adt-hl7-submit  (PRODUCTION)
DBHDS_CLIENT_ID=<from DBHDS>
DBHDS_CLIENT_SECRET=<from DBHDS>
DBHDS_USERNAME=<from DBHDS>
DBHDS_REFRESH_TOKEN=<from DBHDS — include trailing backslash>
DBHDS_TIMEOUT_MS=45000
DBHDS_CHUNK_SIZE=15

PRYZMA_ENV_MODE=production
ANTHROPIC_API_KEY=<for AI fix suggestions>
NEXT_PUBLIC_APP_URL=https://sre.pryzmaplatform.com
```

### Step 7: Initialize Database

Run the seed endpoint once after deploying:

```bash
curl -X POST https://sre.pryzmaplatform.com/api/admin/seed
```

This creates all tables (via schema auto-init on first query) and seeds agencies, customers, code tables, and validation rules. It's idempotent.

Then run migrations for v2.2:

```bash
curl -X POST https://sre.pryzmaplatform.com/api/admin/run-migration \
  -H "Content-Type: application/json" -d '{"migration": "013_v22_zaa_rename"}'

curl -X POST https://sre.pryzmaplatform.com/api/admin/run-migration \
  -H "Content-Type: application/json" -d '{"migration": "014_v22_expansion_columns"}'
```

### Step 8: Connect the Platform UI (Optional)

The existing `apps/state-reporting/` micro-frontend shell can make API calls to the SRE service URL instead of rendering its own views. Add the SRE URL as an environment variable in the main app:

```
STATE_REPORTING_SERVICE_URL=https://sre.pryzmaplatform.com
```

The SRE already serves both API routes and UI pages from the same Next.js app, so the micro-frontend can either:
- **Option A:** iframe the SRE UI directly (simplest)
- **Option B:** Proxy API calls through the platform and render custom UI components

---

## What Does NOT Need to Change

| Component | Why It Works As-Is |
|-----------|-------------------|
| `lib/db.ts` | Uses raw `pg` Pool, not Prisma. Already has SSL_CERT_PATH support for RDS. |
| `lib/dbhds-auth.ts` | Pure fetch-based auth, no platform dependencies. |
| `lib/dbhds-client.ts` | Pure fetch-based submission, no platform dependencies. |
| `lib/dbhds-pre-ingestion.ts` | Pure validation logic, zero dependencies. |
| `lib/validation-engine-db.ts` | Reads rules from DB, pure logic. |
| `lib/submission/hl7-builder.ts` | Pure HL7 generation, zero dependencies. |
| `lib/ack-parser.ts` | Pure parsing, zero dependencies. |
| `app/api/v1/extract/route.ts` | EHR ingestion API with API key auth. |
| `app/api/pipeline/route.ts` | Pipeline orchestration, submits to DBHDS API (no filesystem writes). |
| `app/api/feedback/route.ts` | Flat JSON endpoint for Mirth/NextGen feedback loop. |
| All 20+ UI pages | Next.js App Router pages, self-contained. |

## What DOES Need Attention

| Item | Action | Effort |
|------|--------|--------|
| `package.json` | Adapt for pnpm monorepo workspace | 30 min |
| Dockerfile | Create per ehr-service pattern | 30 min |
| ECS task definition | Copy from ehr-service, change ports/env | 30 min |
| RDS instance | Provision via Terraform or console | 30 min |
| ALB routing | Add target group for port 3200 | 15 min |
| Environment variables | Set in ECS task definition | 15 min |
| DBHDS production credentials | Request from Vikas Mehta (separate from test) | External dependency |
| Zscaler whitelist | Fairfax IT must whitelist the AWS endpoint for Mirth outbound | External dependency |

---

## Production Checklist

- [ ] RDS PostgreSQL provisioned
- [ ] Dockerfile builds successfully in CI
- [ ] ECS service deployed and healthy
- [ ] `POST /api/admin/seed` returns success
- [ ] Migrations 013 + 014 applied
- [ ] `GET /api/dbhds/test-connection?forceFresh=true` returns `connected: true`
- [ ] `POST /api/v1/extract` accepts a test record
- [ ] `POST /api/pipeline` submits to DBHDS and gets AA
- [ ] `GET /api/feedback` returns results
- [ ] Production DBHDS credentials configured (swap test → prod URLs)
- [ ] Fairfax Mirth can reach the endpoint (Zscaler whitelisted)

---

## Questions for Jeff

1. Does the platform ALB support path-based routing to a second service, or do we need a separate subdomain?
2. Is there a Terraform module for provisioning new RDS instances, or should this be manual?
3. Does the CI/CD pipeline support building multiple Dockerfiles from the monorepo?
4. Should the SRE service register in the platform's service registry, or operate independently?
