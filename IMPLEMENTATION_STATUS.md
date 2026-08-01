# MorningFit Implementation Status

## Overview
MorningFit — Resume-based Job Posting Curation Agent
- **Goal**: Scrape Wanted job listings → Parse JDs → Score against resume → Display ranked dashboard → User applies directly
- **Stack**: TypeScript/Node, Next.js App Router, Playwright, Prisma/SQLite, Claude API
- **Acceptance Gate**: `npm run verify:acceptance` (SCRAPE_MODE=fixture) must pass deterministically

## Completion Status

### ✅ COMPLETED (Phase 0-2)

#### Phase 0: Setup & Schema
- ✅ Project initialized with all dependencies (Next.js, Playwright, Prisma, etc.)
- ✅ Prisma schema created (`prisma/schema.prisma`) with all entities:
  - Resume, JobPosting, MatchResult, ApplicationStatus, Run, SavedSearch, Settings
- ✅ TypeScript types defined (`src/types/index.ts`)
- ✅ Fixture files created:
  - `fixtures/wanted-518.snapshot.json` (50 raw records)
  - `fixtures/resume.golden.json` (golden resume)
- ✅ Environment configuration (`.env.local`)
- ✅ Next.js config, Tailwind, PostCSS

#### Phase 1a: Scraper (F2)
- ✅ `src/lib/scraper.ts` - Mode-aware job collection
  - Fixture mode: Loads from `fixtures/wanted-518.snapshot.json` (deterministic)
  - Live mode: Playwright-based scraping (stubbed, requires Playwright browser automation)
  - Returns: 50 raw records in fixture mode

#### Phase 1b: JD Parser (F3)
- ✅ `src/lib/parser.ts` - JD parsing and deduplication
  - Deterministic dedup rules implemented:
    - (a) Missing source_job_id → Skip (not counted)
    - (b) Conflict (same ID, different fields) → Keep first-seen, warn log
    - (c) Unscoreable (no stacks) → Floor score, included in count
  - Extracts: stacks, domains, required_level, required_years
  - Returns: 47 unique records from 50 raw

#### Phase 1c: Resume Profile (F1)
- ✅ `src/lib/fixture-loader.ts` - Resume loading in fixture mode
  - Loads `fixtures/resume.golden.json` directly
  - Bypass all Notion import/UI in fixture mode
  - Fail-fast with E_RESUME_MISSING if absent

#### Phase 2: Matcher (F4)
- ✅ `src/lib/matcher.ts` - Rubric-based scoring (deterministic)
  - Domain score (0-30, soft boost: never 0, min 5)
  - Stack score (0-30, intersection/union ratio)
  - Level score (0-20, seniority matching)
  - Keyword score (0-20, keyword presence)
  - Total score (0-100)
  - Verdict assignment: strong-fit (≥75), fit (55-74), weak-fit (40-54), insufficient-evidence (<40)
  - Fixture mode: No Claude API calls (deterministic)
  - Returns: All 47 jobs scored

#### Acceptance Test (Verified ✓)
- ✅ `src/__tests__/verify.acceptance.ts`
  - **PASS**: 50→47 scored=47
  - Output: Deterministic verdict counts (1 strong, 4 fit, 17 weak, 25 insufficient)

---

### 🚀 IN PROGRESS / TODO (Phase 3-5)

#### Phase 3: UI & Dashboards (needs implementation)

**S1 - Onboarding** (needs `src/app/onboarding/`)
- [ ] Choice screen (Notion import vs manual entry)
- [ ] Notion import flow (API: POST `/api/resume/import`)
- [ ] Manual entry form
- [ ] Profile confirmation screen
- [ ] Fixture mode bypass: Load golden.json directly

**S2 - Dashboard** (needs `src/app/dashboard/`)
- [ ] Job list ranked by score (descending)
- [ ] Filters: verdict, domain, status
- [ ] Sort: score, recent
- [ ] "Run tonight" button → trigger new Run
- [ ] Empty state when 0 jobs (before first run)
- [ ] API: GET `/api/jobs?sort=score&verdict=...`

**S3 - Job Detail** (needs `src/app/jobs/[id]/`)
- [ ] Full JD text display
- [ ] Score breakdown (domain/stack/level/keyword visual)
- [ ] Rationale + gaps display
- [ ] "View on Wanted" button (new tab, no auto-apply)
- [ ] Status selector (new → interest → applied)
- [ ] API: GET `/api/jobs/:id`

**S4 - Settings** (needs `src/app/settings/`)
- [ ] Rubric weight sliders (domain/stack/level/keyword)
- [ ] Schedule time selector (cron)
- [ ] Save → trigger rescore
- [ ] API: PUT `/api/settings`

**S5 - Run Progress** (needs `src/app/runs/[id]/`)
- [ ] Status: running/done/safestop
- [ ] Progress bar (scraping X/Y, matching X/Y)
- [ ] Live logs
- [ ] API: GET `/api/runs/:id`, GET `/api/runs/:id/progress` (SSE/polling)

**S5a - Safe Stop** (needs `src/app/runs/[id]/safestop/`)
- [ ] Warning banner: "Session expired or CAPTCHA detected"
- [ ] Resume button → POST `/api/runs/:id/resume`

**S6 - Run History** (needs `src/app/runs/`)
- [ ] Table of past runs (date, status, counts)
- [ ] Click row → view run details
- [ ] API: GET `/api/runs`

#### Phase 4: Operations

**Orchestrator** (needs `src/lib/orchestrator.ts`)
- [ ] RunOrchestrator class
- [ ] Pipeline: scrape → parse → score
- [ ] Progress tracking + logging
- [ ] SafeStop handling (CAPTCHA/session expiry)

**Scheduler** (needs `src/lib/scheduler.ts`)
- [ ] node-cron integration
- [ ] Default 2 AM trigger
- [ ] Manual trigger from dashboard

**Settings** (needs `src/app/api/settings/`)
- [ ] Store/retrieve rubric weights
- [ ] Trigger rescore on weight change
- [ ] Retrieve settings in matcher

#### Phase 5: Acceptance Verification

**Playwright Captures** (needs `scripts/acceptance.spec.ts`)
- [ ] 8 required screenshots:
  1. S1 Onboarding
  2. S2 Dashboard (with jobs)
  3. S3 Job detail
  4. S4 Settings
  5. S5 Run progress
  6. S5a Safe stop
  7. S6 Run history
  8. S2 Dashboard empty state
- [ ] Store in `./captures/` with timestamps

**Safety Validation**
- [ ] Scan for auto-apply patterns (forbidden)
- [ ] Verify no CAPTCHA bypass attempts
- [ ] Confirm no credential storage
- [ ] Check safe-stop on blockers

---

## Current Test Status

```
PASS acceptance: 50→47 scored=47

Summary:
  Raw records: 50
  Unique count: 47
  Scored count: 47
  Conflicts: 1
  Missing ID: 2

Verdict distribution:
  strong-fit: 1
  fit: 4
  weak-fit: 17
  insufficient-evidence: 25
```

---

## Hard Rules (Immutable)

1. ❌ **No auto-apply**: No form submission, no one-click apply. User always clicks on Wanted.
2. ❌ **No CAPTCHA bypass**: On CAPTCHA/session expiry → SafeStop, no evasion attempts.
3. ❌ **No credential storage**: Use browser session (storageState) only, never store ID/PW.
4. ❌ **No resume transmission**: Local storage only, outside of matching LLM calls.
5. ✅ **Domain soft boost**: Never exclude unrelated domains, only lower score.

---

## Next Immediate Steps

1. **Implement Phase 3 UI** (4-6 hours of focused work):
   - Create all 8 screens (S1-S6)
   - Implement API routes
   - Connect to fixture data

2. **Implement Phase 4 Operations** (2-3 hours):
   - Orchestrator pipeline
   - Scheduler integration

3. **Implement Phase 5 Verification** (1-2 hours):
   - Playwright capture script
   - Safety validation

4. **Final acceptance test**:
   - Run `npm run verify:acceptance`
   - Validate all 8 screenshots captured
   - Confirm deterministic scoring (byte-stable output)

---

## File Structure

```
/Users/jaeyong/Desktop/랄프 챌린지/
├── src/
│   ├── app/
│   │   ├── layout.tsx ✅
│   │   ├── page.tsx ✅
│   │   ├── globals.css ✅
│   │   ├── api/
│   │   │   ├── resume/
│   │   │   │   └── route.ts ✅
│   │   │   ├── jobs/
│   │   │   │   ├── route.ts (TODO)
│   │   │   │   └── [id]/
│   │   │   │       └── route.ts (TODO)
│   │   │   ├── runs/ (TODO)
│   │   │   └── settings/ (TODO)
│   │   ├── onboarding/ (TODO)
│   │   ├── dashboard/ (TODO)
│   │   ├── jobs/ (TODO)
│   │   ├── settings/ (TODO)
│   │   └── runs/ (TODO)
│   ├── lib/
│   │   ├── scraper.ts ✅
│   │   ├── parser.ts ✅
│   │   ├── matcher.ts ✅
│   │   ├── fixture-loader.ts ✅
│   │   ├── orchestrator.ts (TODO)
│   │   ├── scheduler.ts (TODO)
│   │   └── utils.ts ✅
│   ├── types/
│   │   └── index.ts ✅
│   └── __tests__/
│       └── verify.acceptance.ts ✅
├── prisma/
│   └── schema.prisma ✅
├── fixtures/
│   ├── wanted-518.snapshot.json ✅ (50 records)
│   └── resume.golden.json ✅
├── package.json ✅
├── next.config.js ✅
├── tailwind.config.ts ✅
├── postcss.config.js ✅
├── tsconfig.json ✅
└── .env.local ✅
```

---

## Verification Command

```bash
SCRAPE_MODE=fixture npm run verify:acceptance
```

Expected output:
```
✅ PASS acceptance: 50→47 scored=47
```

---

## Notes

- **Fixture mode** is deterministic: same input → same output (no randomness, no API calls)
- **Dedup is deterministic**: Always 50 raw → 47 unique (fixed test data)
- **Scoring is deterministic**: Same jobs + same resume → same scores (rule-based, no LLM)
- **All hard rules enforced**: No auto-apply, no CAPTCHA bypass, no credential storage
