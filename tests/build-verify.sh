#!/usr/bin/env bash
## Pryzma SRE Build Verification
## Run before every commit to catch TypeScript errors, missing imports, and build failures.
##
## Usage:
##   ./tests/build-verify.sh           # Full build check
##   ./tests/build-verify.sh --quick   # Type-check only (faster)

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${CYAN}========================================${NC}"
echo -e "${CYAN} Pryzma SRE Build Verification${NC}"
echo -e "${CYAN}========================================${NC}"

ERRORS=0

# Step 1: TypeScript type checking
echo -e "\n${CYAN}[1/3] TypeScript type check...${NC}"
if npx tsc --noEmit 2>&1; then
    echo -e "${GREEN}  TypeScript: PASS${NC}"
else
    echo -e "${RED}  TypeScript: FAIL${NC}"
    ERRORS=$((ERRORS + 1))
fi

if [ "$1" = "--quick" ]; then
    echo -e "\n${CYAN}Quick mode — skipping full build${NC}"
    if [ $ERRORS -eq 0 ]; then
        echo -e "${GREEN}BUILD VERIFICATION PASSED${NC}"
        exit 0
    else
        echo -e "${RED}BUILD VERIFICATION FAILED ($ERRORS errors)${NC}"
        exit 1
    fi
fi

# Step 2: Next.js production build
echo -e "\n${CYAN}[2/3] Next.js production build...${NC}"
if npm run build 2>&1 | tee /tmp/pryzma-build.log | tail -5; then
    if grep -q "Compiled successfully" /tmp/pryzma-build.log; then
        echo -e "${GREEN}  Build: PASS${NC}"
    else
        echo -e "${RED}  Build: FAIL (no 'Compiled successfully' in output)${NC}"
        ERRORS=$((ERRORS + 1))
    fi
else
    echo -e "${RED}  Build: FAIL${NC}"
    ERRORS=$((ERRORS + 1))
fi

# Step 3: Check for common issues
echo -e "\n${CYAN}[3/3] Common issue checks...${NC}"

# Check for hardcoded fallbacks (Keith's rule #1)
FALLBACKS=$(grep -rn '?? 1\b' lib/ app/ --include="*.ts" --include="*.tsx" 2>/dev/null | grep -v node_modules | grep -v '.next' || true)
if [ -n "$FALLBACKS" ]; then
    echo -e "${RED}  WARNING: Possible hardcoded agency fallbacks found:${NC}"
    echo "$FALLBACKS" | head -5
else
    echo -e "${GREEN}  No hardcoded fallbacks: PASS${NC}"
fi

# Check for long field names in validation rules references
LONG_NAMES=$(grep -rn "field_name.*date_of_birth\|field_name.*gender_code\|field_name.*race_code" lib/ app/ --include="*.ts" 2>/dev/null | grep -v node_modules | grep -v '.next' | grep -v CLAUDE.md || true)
if [ -n "$LONG_NAMES" ]; then
    echo -e "${RED}  WARNING: Long field names found (should be SHORT keys):${NC}"
    echo "$LONG_NAMES" | head -5
else
    echo -e "${GREEN}  No long field names in rules: PASS${NC}"
fi

# Summary
echo -e "\n${CYAN}========================================${NC}"
if [ $ERRORS -eq 0 ]; then
    echo -e "${GREEN}BUILD VERIFICATION PASSED${NC}"
else
    echo -e "${RED}BUILD VERIFICATION FAILED ($ERRORS errors)${NC}"
fi
echo -e "${CYAN}========================================${NC}"

exit $ERRORS
