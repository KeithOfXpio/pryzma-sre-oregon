# Pryzma SRE Demo - Claude Code Instructions

## Project Overview
Pryzma State Reporting Engine (SRE) - Healthcare data submission system for Virginia DBHDS.
- Next.js 14 application with PostgreSQL database
- HL7 v2.8 ADT message processing
- Pre-flight validation and state NAK (rejection) handling

## Debugging Railway Deployments

When a deployment fails after `git push`, automatically check Railway logs:

```bash
# Check deployment status
railway status

# View recent deployment logs
railway logs --deployment

# View build logs (if build failed)
railway logs --build

# Stream live logs
railway logs
```

### Common Railway Issues

1. **Build Failures**
   - Check for TypeScript errors: `npm run build`
   - Missing dependencies: Check `package.json`
   - Environment variables: Verify in Railway dashboard

2. **Runtime Errors**
   - Database connection: Check `DATABASE_URL` env var
   - Missing env vars: `railway variables`

3. **Health Check Failures**
   - Ensure `/api/health` endpoint returns 200
   - Check startup time (Railway has 5min timeout)

### Environment
- Production environment linked
- PostgreSQL database provisioned
- Auto-deploys on `main` branch push

## Key Files

| File | Purpose |
|------|---------|
| `lib/db.ts` | PostgreSQL connection and queries |
| `lib/nak-parser.ts` | Parse DBHDS NAK responses |
| `lib/fix-file-generator.ts` | Generate XLSX fix files |
| `lib/validation-engine.ts` | Pre-flight validation rules |
| `app/api/pipeline/nak/route.ts` | NAK ingestion API |
| `app/api/pipeline/preflight/route.ts` | Pre-flight validation API |
| `app/preflight/page.tsx` | Pre-flight dashboard UI |

## Database Schema

Key tables:
- `patients` - Patient demographics
- `patient_visits` - Visit records (A01/A03/A08)
- `rejection_queue` - Validation errors (`error_source`: preflight/state_nak)
- `hl7_ack_responses` - State ACK/NAK responses
- `preflight_batches` - Batch validation runs

## API Endpoints

### Pre-flight Validation
- `POST /api/pipeline/preflight` - Run validation
- `GET /api/pipeline/preflight?id={id}` - Get batch status

### NAK Ingestion
- `POST /api/pipeline/nak` - Ingest state NAK response
- `GET /api/pipeline/nak` - List recent NAKs

### Rejections
- `GET /api/rejections?error_source=preflight` - Pre-flight errors
- `GET /api/rejections?error_source=state_nak` - State NAK errors
- `GET /api/rejections?summary=true` - Stats with source breakdown
