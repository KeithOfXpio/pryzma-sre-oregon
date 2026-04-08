# Pryzma SRE — Git Workflow

## Repository Setup

- **Upstream (Thad):** `thaddickson/pryzma-sre-demo` — production master, API logic, architecture docs
- **Fork (Keith):** `KeithOfXpio/pryzma-sre-demo` — UI features, pending workflow, clinician dashboard

## For Keith: Working on Features

### Initial Setup (one time)

```bash
# Add upstream remote to your fork
git remote add upstream https://github.com/thaddickson/pryzma-sre-demo.git
git fetch upstream
```

### Before Starting New Work

Always sync your fork with upstream first:

```bash
git checkout master
git fetch upstream
git merge upstream/master
git push origin master
```

This pulls in any API logic or architecture changes from upstream without overwriting your work.

### Feature Development

Work on feature branches, not master:

```bash
git checkout -b feature/hold-queue-ui
# ... do work ...
git commit -m "feat: hold queue management page"
git push origin feature/hold-queue-ui
```

### Getting Your Work Into Upstream

Option A — **Pull Request** (preferred for review):
```bash
# Push your feature branch to your fork
git push origin feature/hold-queue-ui
# Open PR from KeithOfXpio:feature/hold-queue-ui → thaddickson:master
```

Option B — **Thad merges directly** (for quick integration):
Thad runs:
```bash
git fetch keith
git merge keith/master
```

### Staying Current

Sync weekly (or before starting new work):
```bash
git fetch upstream
git merge upstream/master
```

If there are conflicts (unlikely — we're working on different files):
```bash
# Git will tell you which files conflict
# Edit them, then:
git add <resolved-files>
git commit
```

## What Lives Where

| Area | Owner | Examples |
|------|-------|---------|
| UI components, pages | Keith | `app/pending/`, `components/ui/`, page layouts |
| API routes (NextGen, webhook) | Thad | `app/api/webhook/`, NextGen API integration |
| Database migrations | Both | `database/migrations/` — coordinate on numbering |
| Architecture docs | Thad | `docs/`, PPT files, spec JSON |
| `CLAUDE.md` | Both | Keith: UI patterns. Thad: API/architecture notes |
| `lib/db.ts`, `tailwind.config.ts` | Keith (UI config) | Thad will avoid touching these |

## Rules

1. **Never force-push master** — either fork
2. **Feature branches for all new work** — merge to master when done
3. **Sync before starting** — `git fetch upstream && git merge upstream/master`
4. **Database migrations** — use sequential numbers, check what exists before creating new ones (Keith is at 018)
5. **If in doubt, PR it** — PRs give us a chance to review before merging
