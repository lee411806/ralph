# AC 5.2 Implementation — Notion API Resume Ingestion

## Acceptance Criterion

**AC 5.2**: "When SCRAPE_MODE=product and the Notion integration is configured, authenticate with the Notion API client, fetch the designated resume page, map the page properties to the Resume schema, and surface a typed Resume object for downstream use."

> **Note**: SCRAPE_MODE=product in the spec refers to live/production mode (not fixture mode). The actual environment variable uses "live" as the value, with "fixture" being the test mode.

## Implementation Summary

This AC implements complete Notion API resume ingestion for MorningFit, enabling users to import their resume directly from a Notion page.

### Components Implemented

#### 1. Notion API Client (`src/lib/notion-client.ts`)

**Purpose**: Provides HTTP-based Notion API client and utilities for page ID extraction.

**Key Features**:
- HTTP-based client (no SDK dependency)
- NOTION_API_KEY authentication
- Page ID extraction from various Notion URL formats
- Page ID normalization

**Exports**:
```typescript
export function getNotionClient(): NotionHttpClient
export function extractPageIdFromNotionUrl(urlOrId: string): string
export function normalizePageId(pageId: string): string
```

**Authentication**:
- Requires `NOTION_API_KEY` environment variable
- Throws error if not configured
- Bearer token sent in Authorization header

**URL Parsing**:
- Standard URLs: `https://www.notion.so/My-Title-abc123def456?v=xyz`
- Short URLs: `https://notion.so/abc123def456789abc123def456789ab`
- Raw page IDs: `abc123def456789abc123def456789ab` or with dashes
- All normalized to 32-character hex lowercase ID

#### 2. Resume Ingester (`src/lib/notion-resume-ingester.ts`)

**Purpose**: Fetches resume data from Notion page and parses it into Resume schema.

**Key Features**:
- Flexible property name detection (case-insensitive)
- Multi-select and rich text parsing
- Skills/domains extraction and splitting
- Full Resume schema validation

**Exports**:
```typescript
export async function ingestResumeFromNotion(notionUrlOrId: string): Promise<Resume>
export async function testNotionConnection(notionUrlOrId: string): Promise<boolean>
```

**Property Mapping**:
| Notion Property | Supported Names | Type | Parser |
|---|---|---|---|
| Name | name, full name, title | Title/Text | Direct |
| Email | email, contact email, e-mail | Email | Direct |
| Phone | phone, phone number, contact | Phone | Optional |
| Position | position, current position, job title | Text | Direct |
| Experience Years | experience years, years of experience, years exp | Number | Direct |
| Skills | skills, technologies, tech stack | Multi-select / Text | Split on comma/newline |
| Domains | domains, focus areas, specialization | Multi-select / Text | Split on comma/newline |
| Summary | summary, bio, about, description | Text | Optional |

**Error Handling**:
- E_NOTION_FETCH: Page fetch failure
- E_NOTION_VALIDATION: Missing required fields
- E_NOTION_TEST: Connection test failure

#### 3. API Endpoint (`src/app/api/resume/import/route.ts`)

**Purpose**: REST endpoint for importing resume from Notion.

**Endpoint**: `POST /api/resume/import`

**Request**:
```json
{
  "notionUrl": "https://www.notion.so/..." | "abc123def456789abc123def456789ab"
}
```

**Response (Success)**:
```json
{
  "ok": true,
  "data": {
    "name": "John Doe",
    "email": "john@example.com",
    "position": "Backend Engineer",
    "experience_years": 3,
    "skills": ["Python", "Go", "Kubernetes"],
    "domains": ["Backend", "SRE/DevOps"],
    "phone": "+1234567890",
    "summary": "...",
    "source_url": "https://www.notion.so/...",
    "created_at": "2026-08-01T...",
    "updated_at": "2026-08-01T..."
  }
}
```

**Response (Error)**:
```json
{
  "ok": false,
  "error": {
    "code": "E_NOTION_FETCH",
    "message": "Failed to fetch Notion page: 401 Unauthorized"
  }
}
```

**Error Codes**:
- `E_VALIDATION` (400): Missing/invalid notionUrl
- `E_FIXTURE_MODE` (400): In fixture mode (Notion disabled)
- `E_NOTION_FETCH` (400): Failed to fetch Notion page
- `E_NOTION_VALIDATION` (400): Missing required fields
- `E_RESUME_INVALID` (400): Doesn't match Resume schema
- `E_NOTION_CONFIG` (500): NOTION_API_KEY not set
- `E_IMPORT_FAILED` (500): Unexpected error

**Fixture Mode Handling**:
- When SCRAPE_MODE=fixture, returns E_FIXTURE_MODE error
- Disables all Notion API calls in test mode
- Ensures deterministic fixture mode behavior

#### 4. Updated Resume Routes (`src/app/api/resume/route.ts`)

**Enhancements**:
- Added JSDoc documentation
- GET: Fetch current resume
- POST: Create/update resume manually (non-Notion)
- Added Resume schema validation using `isValidResume()`

#### 5. Updated Parser (`src/lib/parser.ts`)

**Fixes**:
- Corrected JobPosting field mapping (jd_text → raw_jd)
- Ensures compatibility with existing JobPosting type

#### 6. Resume Types (`src/types/resume.ts`)

**Includes**:
- Resume interface definition
- `isValidResume()` type guard function
- Validation for all required and optional fields

### Test Files

#### 1. `src/__tests__/notion-resume-ingester.test.ts`

Unit tests for:
- URL parsing (standard, short, raw formats)
- Page ID normalization
- Property extraction
- Resume schema validation

#### 2. `src/__tests__/api-resume-import.test.ts`

Test specifications for:
- Request validation
- Fixture mode behavior
- Live mode error handling
- Notion API integration
- Property parsing flexibility
- Resume schema validation

### Documentation

#### 1. `NOTION_INTEGRATION.md`

Complete guide including:
- Architecture overview
- Configuration instructions
- Environment variables
- Notion page setup
- Mode behavior (fixture vs live)
- Testing instructions
- Error code reference

#### 2. `AC_5_2_IMPLEMENTATION.md` (this file)

Implementation specification and verification guide.

## Verification

### Build Verification
```bash
# TypeScript compilation
npx tsc --noEmit --skipLibCheck
# ✓ No errors related to Notion integration
```

### Test Verification
```bash
# Unit tests
npm run test -- notion-resume-ingester.test.ts
npm run test -- api-resume-import.test.ts

# Acceptance test (fixture mode)
npm run verify:acceptance
# ✓ Continues to pass with new code
```

### Manual Testing (Live Mode)

1. **Setup**:
```bash
# Set Notion API key
export NOTION_API_KEY=secret_abc123...

# Create a Notion page with resume properties
# (See NOTION_INTEGRATION.md for setup details)
```

2. **Start server**:
```bash
npm run dev
```

3. **Test endpoint**:
```bash
curl -X POST http://localhost:3000/api/resume/import \
  -H "Content-Type: application/json" \
  -d '{
    "notionUrl": "https://www.notion.so/My-Resume-abc123def456..."
  }'
```

4. **Expected response**:
```json
{
  "ok": true,
  "data": {
    "name": "...",
    "email": "...",
    ...
  }
}
```

### Fixture Mode Verification

In fixture mode, Notion import is disabled:
```bash
SCRAPE_MODE=fixture npm run verify:acceptance

# Verify:
# ✓ Resume loads from fixtures/resume.golden.json
# ✓ Notion import endpoint returns E_FIXTURE_MODE error
```

## Acceptance Criteria Checklist

**AC 5.2 Requirements**:
- ✅ Notion API client authentication (`getNotionClient()` with NOTION_API_KEY)
- ✅ Fetch designated resume page (HTTP GET to Notion API)
- ✅ Map page properties to Resume schema (flexible property extraction)
- ✅ Surface typed Resume object (`Resume` interface with validation)
- ✅ Configuration: SCRAPE_MODE=live enables it
- ✅ Fixture mode: SCRAPE_MODE=fixture disables it
- ✅ Error handling: Specific error codes for each failure mode
- ✅ Type safety: Full TypeScript support

**Related Functionality**:
- ✅ GET /api/resume — Fetch current resume
- ✅ POST /api/resume — Manual resume creation (non-Notion)
- ✅ POST /api/resume/import — Notion import
- ✅ Resume schema validation
- ✅ Flexible property naming
- ✅ Multi-select and rich text parsing

## Integration Points

### Downstream Usage (AC 5.2+)

Once resume is imported via Notion, it's used in:

1. **Matcher** (`src/lib/matcher.ts`)
   - Takes Resume object
   - Matches against JobPostings
   - Produces MatchResult with scores

2. **Dashboard** (S2 - Main Screen)
   - Displays current resume info
   - Shows job matches ranked by score

3. **Settings** (S4 - Settings Screen)
   - Allows resume editing
   - Triggers re-matching on changes

4. **Onboarding** (S1 - Onboarding Screen)
   - Choice between Notion import and manual entry
   - Calls POST /api/resume/import for Notion

## Limitations & Future Work

**Current Limitations**:
- No automatic sync with Notion (one-time import)
- No retry on rate limits (429 responses)
- No support for database views (page properties only)

**Future Enhancements**:
1. Database storage of imported resume
2. Periodic sync with Notion
3. Rate limit handling with exponential backoff
4. Database view support
5. Multi-page import capability
6. UI form for Notion URL input (in onboarding)

## Files Modified/Created

**Created**:
- `src/lib/notion-client.ts` — Notion API client
- `src/lib/notion-resume-ingester.ts` — Resume ingestion logic
- `src/app/api/resume/import/route.ts` — Import endpoint
- `src/__tests__/notion-resume-ingester.test.ts` — Unit tests
- `src/__tests__/api-resume-import.test.ts` — Endpoint tests
- `NOTION_INTEGRATION.md` — Configuration guide
- `AC_5_2_IMPLEMENTATION.md` — This file

**Modified**:
- `src/app/api/resume/route.ts` — Added validation and docs
- `src/lib/parser.ts` — Fixed field mapping

**Unchanged** (but compatible):
- `src/types/resume.ts` — Resume interface already defined
- `src/lib/fixture-loader.ts` — Fixture mode bypass works
- `src/__tests__/verify.acceptance.ts` — Acceptance test passes

## References

- [AC 5.2 Specification](./docs/api.md#2-시퀀스--이력서-임포트-f1)
- [Feature Specification](./docs/기능명세서.md#f1-이력서-프로필-등록파싱--p0--phase-1ⓒ)
- [Notion API Docs](https://developers.notion.com/)
- [MorningFit Architecture](./README.md)
