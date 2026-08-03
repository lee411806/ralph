# 레쥬메치 — 이력서 맞춤 채용 큐레이터

> Sleep while we find your perfect job. Review curated matches in the morning. Apply directly on Wanted.

**레쥬메치** automatically scrapes Wanted job listings, matches them against your resume using an intelligent rubric, and presents a ranked dashboard so you can focus on what matters: reviewing relevant opportunities and applying directly.

## 🎬 Demo

![레쥬메치 데모](./demo/demo.gif)

> 대시보드(원티드 실공고 594개, 이력서 적합도순) → 공고 상세(도메인/스택/경력/키워드 점수 + 매칭 근거) 흐름

## 🌐 Live Demo

**임시 데모 URL (Cloudflare 터널):** https://uri-compounds-ways-needed.trycloudflare.com
바로 대시보드 → https://uri-compounds-ways-needed.trycloudflare.com/dashboard

> ⚠️ 이 URL은 로컬에서 실행 중인 앱을 Cloudflare 터널로 **임시 공개**한 거예요. 호스트 PC와 서버가 켜져 있을 때만 접속되고, 재시작하면 주소가 바뀝니다. (오프라인이면 아래 "로컬 실행" 참고)

**현재 상태 (PoC):** 원티드 개발 직무(경력 0–3년) **실제 공고 594개**를 수집해 이력서와 매칭한 상태가 시연됩니다. **이력서 PDF 업로드**(`/analyze`) → 자동 파싱 → 594개 재매칭 → 대시보드 큐레이션, 각 공고는 **실제 원티드 원문으로 바로 링크**됩니다.

## 🚢 Deployment

| 방식 | 설명 | 지속성 |
|---|---|---|
| **Cloudflare 터널** | `cloudflared tunnel --url http://localhost:3000` — 로컬 앱을 그대로 임시 공개. 앱 전체(스크래핑·PDF파싱) 작동 | PC 켜져 있는 동안 |
| **Vercel** | 이 GitHub 레포를 [vercel.com/new](https://vercel.com/new)에 import → 자동 빌드·배포 → `프로젝트.vercel.app` | 영구 (단 SQLite·파일쓰기·`pdftotext` 바이너리는 서버리스용 조정 필요) |
| **GitHub Pages** | 매칭이 룰 기반이라 클라이언트 사이드로 정적화하면 배포 가능 | 영구·무료 (정적화 작업 필요) |

## 🎯 Core Idea

1. **오버나잇 자동 수집**: Playwright로 Wanted 공고를 끝까지 스크롤하여 수집
2. **이력서 기반 매칭**: 도메인/스택/경력/키워드 4축 루브릭 (30/30/20/20) 스코어링
3. **지능형 큐레이션**: 점수순 정렬 + 매칭 근거/부족점 표시
4. **안전한 지원**: 사람이 원티드에서 직접 지원 (자동지원 금지)

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
git clone https://github.com/lee411806/ralph.git
cd ralph

# Install dependencies
npm install

# Setup database
npm run db:generate  # Prisma client setup

# Run acceptance test (fixture mode)
npm run verify:acceptance
```

### Development

```bash
# Start dev server (fixture mode)
SCRAPE_MODE=fixture npm run dev

# Open browser to http://localhost:3000
```

### Production

```bash
# Live mode with real Wanted scraping
SCRAPE_MODE=live npm run build
npm start
```

## 📋 Architecture

```
┌─────────────────────────────────────────┐
│  User (Morning)                         │
│  - View dashboard                       │
│  - Click "View on Wanted"               │
│  - Apply directly on Wanted             │
└──────────────┬──────────────────────────┘
               │
        ┌──────▼─────────┐
        │  Dashboard UI  │ (S2-S6)
        │  (Next.js)     │
        └──────┬─────────┘
               │
     ┌─────────▼──────────────┐
     │   API Layer            │
     │ - GET /api/jobs        │
     │ - PUT /jobs/:id/status │
     │ - POST /api/runs       │
     └─────────┬──────────────┘
               │
      ┌────────▼────────────────────┐
      │   Core Logic (lib/)         │
      │ - Scraper (F2)              │
      │ - Parser (F3)               │
      │ - Matcher (F4)              │
      │ - Orchestrator (pipeline)   │
      └────────┬────────────────────┘
               │
    ┌──────────▼──────────────┐
    │  Database (Prisma)      │
    │  - Jobs, Resume, Matches│
    │  - Application Status   │
    │  - Run History          │
    └─────────────────────────┘

User (Night, Scheduler)
  └─▶ POST /api/runs
       └─▶ Orchestrator.startRun()
            ├─ Scraper → 50 raw jobs
            ├─ Parser → 47 unique (dedup)
            ├─ Matcher → 47 scored + verdicts
            └─ Save to DB
```

## 🔄 Data Flow

### 1. Overnight Scraping & Matching

```
Scheduler (2 AM) or Manual Trigger
  ↓
Scraper (F2) → Load fixtures/wanted-518.snapshot.json (fixture mode) OR Playwright scrape (live)
  ↓ (50 raw records)
Parser (F3) → Deduplicate by source_job_id
  ↓ (47 unique)
Resume Loader (F1) → Load resume profile (from fixture or DB)
  ↓
Matcher (F4) → Score each job with 4-axis rubric
  ↓ (47 scored with verdicts)
Store in DB → MatchResult table
  ↓
User notified (dashboard updated)
```

### 2. Morning Review

```
User opens dashboard
  ↓
Fetch jobs ranked by score (descending)
  ↓
Display cards: title, company, score, verdict, quick tags
  ↓
User clicks "View on Wanted" → Opens in new tab (NO auto-apply)
  ↓
User reviews posting on Wanted
  ↓
User applies directly on Wanted (manual)
  ↓
User returns to dashboard, marks status "Applied"
```

## 📦 Project Structure

```
src/
├── app/                           # Next.js App Router
│   ├── layout.tsx                 # Root layout
│   ├── page.tsx                   # Home page (redirects to /dashboard or /onboarding)
│   ├── globals.css                # Tailwind + global styles
│   ├── api/                       # API routes
│   │   ├── resume/route.ts        # Resume CRUD
│   │   ├── jobs/
│   │   │   ├── route.ts           # List jobs (with filtering/sorting)
│   │   │   └── [id]/route.ts      # Job detail
│   │   ├── runs/route.ts          # Run management
│   │   └── settings/route.ts      # Settings
│   ├── dashboard/page.tsx         # Main dashboard (S2)
│   ├── jobs/[id]/page.tsx         # Job detail view (S3)
│   ├── settings/page.tsx          # Settings page (S4)
│   ├── runs/
│   │   ├── page.tsx               # Run history (S6)
│   │   └── [id]/page.tsx          # Run details (S5)
│   └── onboarding/                # Profile setup flow (S1)
│
├── lib/                           # Core logic
│   ├── scraper.ts                 # F2: Job collection (Wanted)
│   ├── parser.ts                  # F3: JD parsing + dedup
│   ├── matcher.ts                 # F4: Rubric scoring
│   ├── orchestrator.ts            # F8: Run pipeline
│   ├── scheduler.ts               # F9: Overnight scheduling
│   ├── fixture-loader.ts          # Fixture mode helpers
│   └── utils.ts                   # Shared utilities
│
├── types/                         # TypeScript definitions
│   └── index.ts                   # All entity types
│
├── __tests__/                     # Tests
│   └── verify.acceptance.ts       # Acceptance verification
│
├── components/                    # Reusable React components (UI)
│   ├── JobCard.tsx
│   ├── StatusSelector.tsx
│   └── ...
│
prisma/
├── schema.prisma                  # Database schema
└── app.db                         # SQLite database (generated)

fixtures/
├── wanted-518.snapshot.json       # 50 raw job records (for testing)
└── resume.golden.json             # Golden resume (for testing)

public/                            # Static assets

.env.local                         # Environment variables
package.json
next.config.js
tailwind.config.ts
postcss.config.js
tsconfig.json
```

## 📊 Rubric Scoring (F4)

Each job is scored on 4 axes (total 0-100):

| Axis | Weight | Scoring Logic |
|------|--------|---|
| **Domain** | 30 (soft) | Match user domains (AI/LLM, SRE/DevOps) with job domains. Never 0 (soft boost minimum 5). |
| **Stack** | 30 | Intersection/union of user skills vs job requirements. |
| **Level** | 20 | Match user experience (2y) with job level (신입/주니어/시니어). |
| **Keyword** | 20 | Count presence of user keywords in job description. |

### Verdict Assignment
- **≥75**: strong-fit (강력추천) — Apply immediately
- **55-74**: fit (추천) — Good match, review & apply
- **40-54**: weak-fit (검토) — Partial fit, consider
- **<40**: insufficient-evidence — Skip or review manually

## 🔒 Hard Rules (Safety)

These rules are **immutable** and **non-negotiable**:

1. ❌ **No auto-apply**: Never submit forms. No one-click apply.
2. ❌ **No CAPTCHA bypass**: If blocked by Wanted, enter `SafeStop` state and request user action.
3. ❌ **No credential storage**: Use browser session only (`storageState`), never store ID/PW.
4. ❌ **No resume transmission**: Keep locally, only pass to Claude for matching.
5. ✅ **Domain soft boost**: Never exclude unrelated domains, only lower score.

## 🧪 Acceptance Testing

### Run Acceptance Test

```bash
SCRAPE_MODE=fixture npm run verify:acceptance
```

### Expected Output

```
✅ PASS acceptance: 50→47 scored=47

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

### What Gets Tested

1. **Fixture Mode**: SCRAPE_MODE=fixture enabled
2. **Resume Loading**: fixtures/resume.golden.json loads and validates
3. **Scraper**: 50 raw records from fixture
4. **Parser**: Deterministic 50→47 dedup (2 missing IDs, 1 conflict)
5. **Matcher**: All 47 scored with verdicts
6. **Determinism**: Byte-stable output (same inputs = same output)
7. **Safety**: No auto-apply, no CAPTCHA bypass, no credentials

### Fixture Mode Details

- **SCRAPE_MODE=fixture**: All data from local JSON, no network calls
- **Claude API disabled**: Rule-based scoring only (deterministic)
- **Resume loaded directly**: fixtures/resume.golden.json, bypass Notion
- **Database**: Uses SQLite (can be in-memory for testing)
- **Output**: Deterministic, reproducible across runs

## 🎮 Features (F1-F10)

- ✅ F1: Resume profile registration (Notion import or manual)
- ✅ F2: Wanted list infinite scroll collection
- ✅ F3: JD parsing, normalization, deduplication
- ✅ F4: Matching engine (4-axis rubric + rationale)
- ⏳ F5: Dashboard (ranking, filtering, sorting)
- ⏳ F6: Job detail view (JD, scores, rationale, Wanted link)
- ⏳ F7: Application status tracking
- ⏳ F8: Run management & history
- ⏳ F9: Overnight scheduler
- ⏳ F10: Rubric weight settings

## 🛠 Configuration

### Environment Variables

```env
# Database
DATABASE_URL="file:./prisma/app.db"

# Scraping mode: 'fixture' (testing) or 'live' (production)
SCRAPE_MODE="fixture"

# Claude API key (for live mode LLM refinement)
CLAUDE_API_KEY=""

# Rate limiting (scraper)
POLITE_DELAY_MS=1000
MAX_SCROLL_RETRIES=5

# Scheduler
SCHEDULE_CRON_DEFAULT="0 2 * * *"  # 2 AM daily
```

## 📝 Usage Scenarios

### Scenario 1: Morning Check

1. Wake up, open dashboard
2. See jobs ranked by compatibility
3. Click "View on Wanted" (new tab)
4. Review posting on Wanted
5. If interested, apply directly on Wanted
6. Return to dashboard, mark "Applied"

### Scenario 2: Overnight Run (Scheduled)

1. Set cron schedule (e.g., 2 AM) in settings
2. At scheduled time, system automatically:
   - Scrapes Wanted list end-to-end
   - Parses and deduplicates job descriptions
   - Matches against your resume
   - Scores and generates verdicts
3. Morning arrives → Dashboard updated with new matches

### Scenario 3: Manual Run

1. Click "Run Tonight" on dashboard
2. System performs full pipeline
3. Progress visible in real-time (S5)
4. On completion → Dashboard refreshes

## 🔐 Data Privacy

- **Resume**: Local SQLite database, never transmitted (except to Claude for matching)
- **Session**: Stored locally as browser state, not in database
- **Credentials**: Never stored (user logs in once, session reused)
- **Job data**: Cached locally, scraped from Wanted

## 🚨 Error Handling

### SafeStop

If the scraper encounters blocking (CAPTCHA or session expiry):

1. **Status → `safestop`**
2. **Data saved**: No loss of progress
3. **User notified**: Dashboard shows S5a (Safe Stop screen)
4. **Next step**: User logs back into Wanted in browser
5. **Resume**: Click "Resume" button to continue

This prevents bot-like behavior and ensures human involvement in authentication.

## 📞 Support

- **Issues**: Check logs in Run History (S6)
- **Configuration**: Settings page (S4)
- **Debugging**: Console output when SCRAPE_MODE=fixture

## 📄 License

MIT

---

**레쥬메치** © 2026 | 자는 동안 매칭, 아침엔 나에게 맞는 공고에 지원만.
