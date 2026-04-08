# Pryzma SRE — Git Workflow

## One Repo, Feature Branches

We work in **one repository**: `thaddickson/pryzma-sre-demo`. No forks.

Keith: your fork at `KeithOfXpio/pryzma-sre-demo` has been fully merged into master. **Stop using the fork.** Clone the main repo directly and work on feature branches.

## Setup (one time)

```bash
# Clone the main repo (not your fork)
git clone https://github.com/thaddickson/pryzma-sre-demo.git
cd pryzma-sre-demo
```

If you already have the fork cloned, switch your origin:
```bash
git remote set-url origin https://github.com/thaddickson/pryzma-sre-demo.git
git fetch origin
git checkout master
git reset --hard origin/master
```

## Feature Development

All new work goes on feature branches:

```bash
# Always start from current master
git checkout master
git pull origin master

# Create your feature branch
git checkout -b feature/hold-queue-ui
# ... do work, commit as you go ...
git push origin feature/hold-queue-ui
```

When done, open a PR from `feature/hold-queue-ui` → `master` for review. Or tell Thad to merge it directly.

**Never commit directly to master.** Feature branches only.

## What Lives Where

| Area | Owner | Examples |
|------|-------|---------|
| UI components, pages | Keith | `app/pending/`, `components/ui/`, page layouts |
| API routes (NextGen, webhook) | Thad | `app/api/webhook/`, NextGen API integration |
| VIDES pipeline | Keith | `app/api/*/vides/`, `lib/submission/vides-*` |
| Database migrations | Both | `database/migrations/` — coordinate on numbering (currently at 019) |
| Architecture docs | Thad | `docs/`, PPT files, spec JSON |
| `CLAUDE.md` | Both | Keith: UI patterns. Thad: API/architecture notes |
| `lib/db.ts`, `tailwind.config.ts` | Keith (UI config) | Thad will avoid touching these |

## Rules

1. **No forks** — one repo, feature branches
2. **Never force-push master**
3. **Never commit directly to master** — feature branches + PR or merge
4. **Pull before branching** — `git pull origin master` before creating a feature branch
5. **Database migrations** — use sequential numbers, check what exists before creating new ones (currently at 019)
6. **Name branches clearly** — `feature/thing`, `fix/thing`, `docs/thing`
