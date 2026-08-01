# AC 5.3 Implementation — Manual Resume Ingestion

## Acceptance Criterion

**AC 5.3**: "When SCRAPE_MODE=product and Notion integration is absent or bypassed, collect resume data through the manual-input flow (form submission, CLI prompts, or equivalent interface), validate the collected data against the Resume schema, and return a typed Resume object."

> **Note**: SCRAPE_MODE=product in the spec refers to live/production mode (value: "live"). In fixture mode (SCRAPE_MODE=fixture), all manual input is disabled.

## Implementation Summary

This AC implements complete manual resume ingestion for MorningFit when Notion integration is unavailable or the user chooses direct input. Users can submit their resume through:
1. **JSON API** — Direct JSON submission via POST /api/resume
2. **Form-encoded API** — HTML form submission via POST /api/resume
3. **CLI prompts** — Command-line interface (future enhancement)
4. **UI form** — Onboarding form (future enhancement in Phase 3)

## Components Implemented

### 1. Enhanced Resume API Endpoint (`src/app/api/resume/route.ts`)

**Purpose**: Provides REST endpoint for manual resume submission and retrieval.

**Endpoints**:

#### GET /api/resume
Retrieve the current resume profile.

**Response**:
```json
{
  "ok": true,
  "data": {
    "name": "John Doe",
    "email": "john@example.com",
    "position": "Backend Engineer",
    "experience_years": 3,
    "skills": ["TypeScript", "Node.js", "Go"],
    "domains": ["Backend", "SRE/DevOps"],
    "phone": "+82-10-1234-5678",
    "summary": "...",
    "created_at": "2026-08-01T12:00:00Z"
  }
}
```

#### POST /api/resume
Create or update resume manually (AC 5.3).

**Request Formats**:

##### 1. JSON Submission
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "phone": "+82-10-1234-5678",
  "position": "Senior Backend Engineer",
  "experience_years": 5,
  "summary": "Experienced backend engineer",
  "skills": ["TypeScript", "Node.js", "Go", "PostgreSQL"],
  "domains": ["Backend Development", "SRE/DevOps"]
}
```

##### 2. Form-encoded Submission
```
name=John+Doe&email=john@example.com&position=Backend+Engineer&experience_years=3&skills=TypeScript,Node.js&domains=Backend
```

##### 3. Comma/Newline Separated Arrays
```json
{
  "name": "Jane Smith",
  "email": "jane@example.com",
  "position": "Frontend Engineer",
  "experience_years": 4,
  "skills": "React, TypeScript, CSS",
  "domains": "Frontend Development, UI/UX"
}
```

**Response (Success)**:
```json
{
  "ok": true,
  "data": {
    "id": 1,
    "name": "John Doe",
    "email": "john@example.com",
    "position": "Backend Engineer",
    "experience_years": 3,
    "skills": ["TypeScript", "Node.js"],
    "domains": ["Backend"],
    "created_at": "2026-08-01T12:00:00Z",
    "updated_at": "2026-08-01T12:00:00Z"
  }
}
```

**Response (Error)**:
```json
{
  "ok": false,
  "error": {
    "code": "E_VALIDATION",
    "message": "Resume data does not match schema. Required: name (string), email (string), position (string), experience_years (number), skills (string[]), domains (string[])"
  }
}
```

**Error Codes**:
- `E_VALIDATION` (400): Missing/invalid required fields or wrong types
- `E_FIXTURE_MODE` (400): Manual resume input disabled in fixture mode
- `E_POST_RESUME` (500): Unexpected error during resume creation

### 2. Resume Schema (`src/types/resume.ts`)

**Interface**:
```typescript
export interface Resume {
  id?: number;
  name: string;              // Required: non-empty string
  email: string;             // Required: non-empty string
  phone?: string;            // Optional: phone number
  position: string;          // Required: current job title
  experience_years: number;  // Required: years of experience (≥0)
  summary?: string;          // Optional: bio or about text
  skills: string[];          // Required: array of skill tags
  domains: string[];         // Required: array of domain tags
  raw_text?: string;         // Optional: raw resume text
  source_url?: string;       // Optional: URL source
  created_at?: Date;         // Optional: creation timestamp
  updated_at?: Date;         // Optional: update timestamp
}
```

**Validation Function**:
```typescript
export function isValidResume(data: any): data is Resume
```

Validates:
- Required fields: name, email, position, experience_years, skills, domains
- Types: strings for name/email/position, number for experience_years, arrays for skills/domains
- Content: all required strings non-empty, arrays non-empty

### 3. Data Normalization Logic

The endpoint includes automatic data normalization:

#### Trim Whitespace
```typescript
name: '  John Doe  ' → 'John Doe'
email: ' john@example.com ' → 'john@example.com'
```

#### Parse Array Fields
Handles multiple formats:
- Already an array: `["TypeScript", "Node.js"]` → preserved
- Comma-separated: `"TypeScript, Node.js"` → `["TypeScript", "Node.js"]`
- Newline-separated: `"TypeScript\nNode.js"` → `["TypeScript", "Node.js"]`
- Mixed: `"TypeScript, Node.js\nGo"` → `["TypeScript", "Node.js", "Go"]`

#### Parse Numeric Fields
```typescript
experience_years: "5" → 5
experience_years: 5 → 5
```

### 4. Content Type Support

The endpoint automatically detects and handles:
- **application/json**: JSON payload (standard)
- **application/x-www-form-urlencoded**: HTML form submission
- **Fallback**: Attempts JSON, then form parsing

## Mode Behavior

### Live Mode (SCRAPE_MODE=live)

- **Manual input**: **Enabled** via POST /api/resume
- **Notion import**: Enabled via POST /api/resume/import (AC 5.2)
- **Resume retrieval**: Returns from database (stubbed for now)
- **Use case**: Production, user-facing features
- **Command**: `npm run dev` or `npm start`

### Fixture Mode (SCRAPE_MODE=fixture)

- **Manual input**: **Disabled** → returns E_FIXTURE_MODE error
- **Notion import**: **Disabled** → returns E_FIXTURE_MODE error
- **Resume retrieval**: Loads from fixtures/resume.golden.json
- **Use case**: Acceptance testing, deterministic verification
- **Command**: `npm run verify:acceptance`

## Test Files

### 1. Unit Tests (`src/__tests__/api-resume-manual-input.test.ts`)

Comprehensive unit tests covering:
- Valid resume submission with all fields
- Optional field handling (phone, summary)
- Required field validation
- Type validation
- Whitespace trimming
- Skill/domain format diversity
- Experience year edge cases
- Multiple submissions and updates
- International character support
- Email validation
- Schema compliance

**Run**:
```bash
npm run test -- api-resume-manual-input.test.ts
```

### 2. Integration Tests (`src/__tests__/api-resume-manual-input-integration.test.ts`)

Real-world scenario tests covering:
- JSON submission with all required fields
- JSON submission with optional fields
- Missing required fields rejection
- Invalid type rejection
- Form data normalization
- Comma-separated arrays
- Newline-separated arrays
- Mixed separator handling
- Numeric parsing
- International character support
- Empty optional field handling
- Special character support
- Large array handling
- Minimal submission
- Create/update operations
- Email format diversity
- Form data simulation
- Complete schema compliance

**Run**:
```bash
npm run test -- api-resume-manual-input-integration.test.ts
```

## Usage Examples

### Example 1: JSON Submission via curl

```bash
curl -X POST http://localhost:3000/api/resume \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "email": "john@example.com",
    "position": "Backend Engineer",
    "experience_years": 3,
    "skills": ["TypeScript", "Node.js", "PostgreSQL"],
    "domains": ["Backend", "SRE/DevOps"]
  }'
```

**Response**:
```json
{
  "ok": true,
  "data": {
    "id": 1,
    "name": "John Doe",
    "email": "john@example.com",
    "position": "Backend Engineer",
    "experience_years": 3,
    "skills": ["TypeScript", "Node.js", "PostgreSQL"],
    "domains": ["Backend", "SRE/DevOps"],
    "created_at": "2026-08-01T12:00:00Z",
    "updated_at": "2026-08-01T12:00:00Z"
  }
}
```

### Example 2: Form Submission via HTML

```html
<form method="POST" action="/api/resume" enctype="application/x-www-form-urlencoded">
  <input type="text" name="name" placeholder="Full Name" required>
  <input type="email" name="email" placeholder="Email" required>
  <input type="text" name="position" placeholder="Current Position" required>
  <input type="number" name="experience_years" placeholder="Years of Experience" required>
  <input type="text" name="skills" placeholder="Skills (comma-separated)" required>
  <input type="text" name="domains" placeholder="Domains (comma-separated)" required>
  <input type="tel" name="phone" placeholder="Phone (optional)">
  <textarea name="summary" placeholder="Summary (optional)"></textarea>
  <button type="submit">Save Resume</button>
</form>
```

### Example 3: Comma-separated Arrays

```bash
curl -X POST http://localhost:3000/api/resume \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Jane Smith",
    "email": "jane@example.com",
    "position": "Frontend Engineer",
    "experience_years": 4,
    "skills": "React, TypeScript, CSS, Webpack",
    "domains": "Frontend Development, UI/UX"
  }'
```

### Example 4: Retrieval

```bash
curl http://localhost:3000/api/resume
```

## Error Scenarios

### Missing Required Field
```json
{
  "ok": false,
  "error": {
    "code": "E_VALIDATION",
    "message": "Resume data does not match schema. Required: name (string), email (string), position (string), experience_years (number), skills (string[]), domains (string[])"
  }
}
```

### Invalid Data Type
```json
{
  "ok": false,
  "error": {
    "code": "E_VALIDATION",
    "message": "Resume data does not match schema. Required: name (string), email (string), position (string), experience_years (number), skills (string[]), domains (string[])"
  }
}
```

### Fixture Mode Rejection
```json
{
  "ok": false,
  "error": {
    "code": "E_FIXTURE_MODE",
    "message": "Resume creation not available in fixture mode"
  }
}
```

## Acceptance Criteria Checklist

**AC 5.3 Requirements**:
- ✅ Manual input collection via form submission (POST /api/resume)
- ✅ Support JSON submission format
- ✅ Support form-encoded (application/x-www-form-urlencoded) submission
- ✅ Support comma/newline-separated arrays for skills and domains
- ✅ Validate data against Resume schema (isValidResume)
- ✅ Return typed Resume object with all required fields
- ✅ Automatic data normalization (trim, type conversion, array parsing)
- ✅ Fixture mode disables manual input (returns E_FIXTURE_MODE)
- ✅ Live mode enables manual input when Notion is absent/bypassed
- ✅ Error handling with specific error codes
- ✅ Support optional fields (phone, summary)
- ✅ International character support

**Testing**:
- ✅ Unit tests (api-resume-manual-input.test.ts)
- ✅ Integration tests (api-resume-manual-input-integration.test.ts)
- ✅ Schema validation tests
- ✅ Type validation tests
- ✅ Data normalization tests
- ✅ Mode behavior tests (fixture vs live)

## Verification

### Build Verification
```bash
# TypeScript compilation
npx tsc --noEmit --skipLibCheck
# ✓ No errors related to manual resume input
```

### Test Verification
```bash
# Run manual input tests
npm run test -- api-resume-manual-input

# Run integration tests
npm run test -- api-resume-manual-input-integration

# Run all tests
npm run test

# Run acceptance verification (fixture mode)
npm run verify:acceptance
```

### Manual Testing (Live Mode)

1. **Start dev server**:
```bash
npm run dev
```

2. **Submit JSON resume**:
```bash
curl -X POST http://localhost:3000/api/resume \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "email": "test@example.com",
    "position": "Engineer",
    "experience_years": 3,
    "skills": ["TypeScript"],
    "domains": ["Backend"]
  }'
```

3. **Retrieve resume**:
```bash
curl http://localhost:3000/api/resume
```

4. **Submit form data**:
```bash
curl -X POST http://localhost:3000/api/resume \
  -d "name=Jane&email=jane@example.com&position=Engineer&experience_years=4&skills=React,TypeScript&domains=Frontend"
```

### Fixture Mode Verification

In fixture mode, manual input is disabled:
```bash
SCRAPE_MODE=fixture npm run verify:acceptance

# Verify:
# ✓ Resume loads from fixtures/resume.golden.json
# ✓ Manual input endpoint returns E_FIXTURE_MODE error
```

## Integration Points

### Upstream (AC 5.3)
- Manual input collection via form submission
- Data normalization and validation
- Schema compliance checking

### Downstream (AC 5.4+)
Once resume is provided via manual input, it's used in:

1. **Matcher** (`src/lib/matcher.ts`)
   - Takes Resume object from manual input
   - Matches against JobPostings
   - Produces MatchResult with scores

2. **Dashboard** (S2 - Main Screen)
   - Displays current resume info from manual input
   - Shows job matches ranked by score
   - Allows resume editing

3. **Settings** (S4 - Settings Screen)
   - Allows resume editing/update
   - Triggers re-matching on changes
   - Fallback when Notion import unavailable

4. **Onboarding** (S1 - Onboarding Screen)
   - Choice between Notion import and manual entry
   - Form submission for manual entry
   - Calls POST /api/resume for submission

## Files Modified/Created

**Created**:
- `src/__tests__/api-resume-manual-input.test.ts` — Unit tests
- `src/__tests__/api-resume-manual-input-integration.test.ts` — Integration tests
- `AC_5_3_IMPLEMENTATION.md` — This file

**Modified**:
- `src/app/api/resume/route.ts` — Enhanced POST /api/resume endpoint
  - Added form-encoded content type support
  - Added data normalization functions
  - Added array field parsing
  - Enhanced documentation

**Unchanged** (but compatible):
- `src/types/resume.ts` — Resume interface already defined
- `src/app/api/resume/import/route.ts` — Notion import unchanged
- `src/__tests__/verify.acceptance.ts` — Acceptance test unchanged

## Implementation Details

### Normalization Function

```typescript
function normalizeResumeData(data: any): any {
  // Trim strings
  // Parse numbers
  // Convert array fields from various formats
  return normalized;
}
```

### Array Field Parser

```typescript
function parseArrayField(field: any): string[] {
  // If already array: filter empty and trim
  // If string: split on comma or newline
  // Return array of non-empty strings
}
```

### Content Type Detection

```typescript
const contentType = req.headers.get('content-type') || '';

if (contentType.includes('application/json')) {
  body = await req.json();
} else if (contentType.includes('application/x-www-form-urlencoded')) {
  const formData = await req.formData();
  // Parse form data
} else {
  // Try JSON, fallback to form
}
```

## Limitations & Future Work

**Current Limitations**:
- No database persistence (stubbed, would store in DB)
- No CLI prompt interface yet (form-based only)
- No UI form in onboarding (backend API only)

**Future Enhancements**:
1. Database persistence of submitted resume
2. CLI prompt interface for manual input
3. UI form in onboarding flow (S1)
4. Resume editing/update UI
5. Resume validation UI feedback
6. Bulk resume import
7. Resume template suggestions

## References

- [AC 5.3 Specification](./docs/기능명세서.md#f1-이력서-프로필-등록파싱--p0--phase-1ⓒ)
- [API Specification](./docs/api.md#1-엔드포인트-요약)
- [Feature Specification](./docs/기능명세서.md)
- [Resume Schema](./src/types/resume.ts)
- [AC 5.2 Notion Import](./AC_5_2_IMPLEMENTATION.md)

## Support

For issues or questions related to AC 5.3 manual resume ingestion:
1. Check the test files for usage examples
2. Review the error codes and messages
3. Verify fixture mode vs live mode settings
4. Check the Resume schema requirements
