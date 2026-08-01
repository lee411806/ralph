# Fixture Mode Resume Loader

## Overview

The fixture-mode resume loader is a critical component of MorningFit's acceptance testing infrastructure. When `SCRAPE_MODE=fixture` is set, all live resume ingestion paths (Notion import, manual input, Prisma Resume table) are bypassed, and resume data is loaded directly from a golden fixture file.

## AC 5.1 Specification

**Acceptance Criterion**: Fixture-mode resume loader
- When `SCRAPE_MODE=fixture`, skip all live ingestion
- Read `fixtures/resume.golden.json` from disk
- Parse it against the Resume schema
- Fail fast with a descriptive error if:
  - File is missing
  - JSON is invalid
  - Data doesn't match Resume schema

## Implementation

### Resume Schema (TypeScript)

```typescript
interface Resume {
  id?: number;
  name: string;                    // Required
  email: string;                   // Required
  phone?: string;                  // Optional
  position: string;                // Required
  experience_years: number;        // Required (≥ 0)
  summary?: string;                // Optional
  skills: string[];                // Required (array of strings)
  domains: string[];               // Required (array of strings)
  raw_text?: string;               // Optional
  source_url?: string;             // Optional
  created_at?: Date;               // Optional
  updated_at?: Date;               // Optional
}
```

### Fixture File Location

```
fixtures/resume.golden.json
```

### Usage

```typescript
import { loadResumeFromFixture, isFixtureMode } from './lib/fixture-loader';

// Check if we're in fixture mode
if (isFixtureMode()) {
  const resume = await loadResumeFromFixture();
  // Use resume object...
}
```

### Error Handling

The loader throws errors with the following messages:

1. **Missing file**:
   ```
   FAIL acceptance: missing or invalid fixtures/resume.golden.json
   Expected file at: <path>
   ```

2. **Invalid JSON**:
   ```
   FAIL acceptance: missing or invalid fixtures/resume.golden.json
   Invalid JSON: <error details>
   ```

3. **Schema mismatch**:
   ```
   FAIL acceptance: missing or invalid fixtures/resume.golden.json
   Data does not match Resume schema. Required fields: ...
   ```

## Verification

### Run Acceptance Test

```bash
npm run verify:acceptance
```

Expected output:
```
PASS acceptance: fixture-mode resume loader operational
Exit code: 0
```

### Run Unit Tests

```bash
npm test -- --run
```

Tests verify:
- Fixture mode detection (SCRAPE_MODE env var)
- Successful resume loading
- Missing file detection
- Invalid JSON handling
- Schema validation (all required and optional fields)

## Integration Points

The fixture-mode resume loader is used by:

1. **Acceptance Test** (`src/__tests__/verify.acceptance.ts`)
   - Main verification gate
   - Ensures fixture-mode operates correctly

2. **Unit Tests** (`src/__tests__/fixture-loader.test.ts`)
   - Edge case coverage
   - Error condition validation

3. **Broader Application** (future phases)
   - When `SCRAPE_MODE=fixture`, all resume ingestion goes through this loader
   - Decouples acceptance testing from live services (Notion, Prisma, etc.)

## Design Decisions

1. **Synchronous vs Async**: Implemented as async (`loadResumeFromFixture()`) to:
   - Match typical file I/O patterns in Node.js
   - Allow future enhancements (e.g., network fetch for fixtures)
   - Integrate seamlessly with async application flows

2. **Validation Strategy**:
   - Schema validation via `isValidResume()` type guard
   - Comprehensive field checks (type, presence, value range)
   - Clear error messages for debugging

3. **Error Messages**:
   - All errors include "FAIL acceptance:" prefix for harness detection
   - Include path information for debugging
   - Describe missing schema fields to aid troubleshooting

## Example Golden Fixture

```json
{
  "name": "이재용",
  "email": "sample@example.com",
  "phone": "010-1234-5678",
  "position": "백엔드 개발자",
  "experience_years": 2,
  "summary": "AI/LLM 및 관측성(SRE/DevOps) 분야 경험...",
  "skills": ["Java", "Kotlin", "Spring", "PostgreSQL", "Docker", ...],
  "domains": ["AI/LLM", "SRE/DevOps", "Observability", ...]
}
```

## Testing Strategy

1. **Happy Path**: Fixture file exists, valid JSON, schema matches
2. **File Not Found**: Missing `fixtures/resume.golden.json`
3. **Invalid JSON**: Malformed JSON syntax
4. **Schema Mismatch**: Missing required fields
5. **Type Validation**: Wrong types for fields (e.g., string instead of array)

All edge cases are tested in `fixture-loader.test.ts` with file manipulation and rollback.
