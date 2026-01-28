---
description: Build and type-check the project
---

# Build Check

!`npm run build 2>&1 | tail -30`

## Results

- **Build succeeded** = Safe to commit
- **Build failed** = Fix TypeScript errors first

If errors, run `npx tsc --noEmit` to see full error list.
