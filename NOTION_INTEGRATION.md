# Notion API Resume Integration — MorningFit

This document describes the Notion API integration for resume ingestion in MorningFit (AC 5.2).

## Overview

MorningFit supports importing resume data from Notion pages. Users can maintain their resume in Notion and have MorningFit automatically parse it into the app's resume schema.

## Architecture

### Components

1. **`src/lib/notion-client.ts`** - Notion API client initialization
   - HTTP-based API client (no SDK dependency required)
   - Notion page ID extraction and normalization
   - Authentication via NOTION_API_KEY environment variable

2. **`src/lib/notion-resume-ingester.ts`** - Resume property parsing
   - Fetches Notion page properties
   - Extracts resume fields with flexible naming
   - Parses skills and domains from various formats
   - Validates against Resume schema

3. **`src/app/api/resume/import/route.ts`** - API endpoint
   - POST /api/resume/import
   - Accepts Notion URL or page ID
   - Returns typed Resume object or error
   - Disabled in fixture mode (returns E_FIXTURE_MODE)

### Request/Response

**POST /api/resume/import**

Request:
```json
{
  "notionUrl": "https://www.notion.so/My-Resume-abc123def456..." 
  // or raw page ID:
  // "notionUrl": "abc123def456789abc123def456789ab"
}
```

Response (success):
```json
{
  "ok": true,
  "data": {
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "+1234567890",
    "position": "Backend Engineer",
    "experience_years": 3,
    "summary": "...",
    "skills": ["Python", "Go", "Kubernetes"],
    "domains": ["Backend", "SRE/DevOps"],
    "source_url": "https://www.notion.so/...",
    "created_at": "2026-08-01T12:00:00Z"
  }
}
```

Response (error):
```json
{
  "ok": false,
  "error": {
    "code": "E_NOTION_FETCH",
    "message": "Failed to fetch Notion page: 401 Unauthorized"
  }
}
```

## Error Codes

| Code | Status | Meaning |
|------|--------|---------|
| E_VALIDATION | 400 | Missing or invalid notionUrl parameter |
| E_FIXTURE_MODE | 400 | Notion import disabled in fixture mode |
| E_NOTION_FETCH | 400 | Failed to fetch Notion page (auth, not found, etc.) |
| E_NOTION_VALIDATION | 400 | Notion page missing required resume fields |
| E_RESUME_INVALID | 400 | Parsed data doesn't match Resume schema |
| E_NOTION_CONFIG | 500 | NOTION_API_KEY not configured |
| E_IMPORT_FAILED | 500 | Unexpected error during import |

## Configuration

### Environment Variables

```bash
# Required for live mode (optional in fixture mode)
NOTION_API_KEY=secret_abc123def456...

# Scraping mode
# fixture: Uses fixtures/resume.golden.json, Notion import disabled
# live: Uses live Notion API (default)
SCRAPE_MODE=live  # or "fixture"
```

### Setting Up Notion API Key

1. Create a Notion integration: https://www.notion.com/my-integrations
2. Give it a name (e.g., "MorningFit Resume Importer")
3. Copy the Internal Integration Token
4. Add to `.env.local`:
   ```
   NOTION_API_KEY=secret_abc123def456...
   ```

### Setting Up Notion Page

Create a Notion page with the following properties (flexible naming):

| Property | Type | Required | Examples |
|----------|------|----------|----------|
| **Name** | Title/Text | Yes | "name", "full name", "title" |
| **Email** | Email | Yes | "email", "contact email", "e-mail" |
| **Position** | Text | Yes | "position", "current position", "job title" |
| **Experience Years** | Number | Yes | "experience years", "years of experience", "years exp" |
| **Skills** | Multi-select or Text | Yes | "skills", "technologies", "tech stack" |
| **Domains** | Multi-select or Text | Yes | "domains", "focus areas", "specialization" |
| **Phone** | Phone | No | "phone", "phone number", "contact" |
| **Summary** | Text | No | "summary", "bio", "about", "description" |

**Parser flexibility:**
- Field names are case-insensitive
- Multi-select properties return arrays directly
- Rich text fields are split on commas or newlines
- Skills like "Python, Node.js, Docker\nKubernetes" → ["Python", "Node.js", "Docker", "Kubernetes"]

### Grant Notion Permission

After creating the integration:

1. Open your resume page in Notion
2. Click "..." menu → "Connect integrations" (or "+ New" if unavailable)
3. Search for your integration name
4. Click to connect it

The integration now has access to this page.

## Mode Behavior

### Fixture Mode (SCRAPE_MODE=fixture)

- **Notion import**: **Disabled** → returns E_FIXTURE_MODE error
- **Resume loading**: Reads from `fixtures/resume.golden.json`
- **Use case**: Acceptance testing, deterministic verification
- **Command**: `npm run verify:acceptance`

### Live Mode (SCRAPE_MODE=live or unset)

- **Notion import**: **Enabled** via /api/resume/import
- **Resume loading**: Fetches from database (or Notion if imported)
- **Use case**: Production, user-facing features
- **Command**: `npm run dev` or `npm start`

## Implementation Details

### Notion Page ID Extraction

The parser accepts multiple Notion URL formats:

```
1. Standard URL with title:
   https://www.notion.so/My-Resume-abc123def456789abc123def456789ab?v=xyz
   
2. Short URL:
   https://notion.so/abc123def456789abc123def456789ab
   
3. Raw page ID with dashes (from share):
   abc123de-f456-789a-bc12-3def456789ab
   
4. Raw page ID without dashes:
   abc123def456789abc123def456789ab
```

All are normalized to: `abc123def456789abc123def456789ab` (32 hex chars, lowercase)

### Property Extraction

The ingester uses flexible property detection:

```typescript
// Field matching (case-insensitive)
name = findPropertyByName(properties, ['name', 'full name', 'title'])

// Multi-select fields returned as arrays
skills = findPropertyByName(properties, ['skills', 'technologies', 'tech stack'])
// → ["Python", "Go", "Kubernetes"]

// Rich text fields split on delimiters
skills = findPropertyByName(properties, ['skills'])
// → Text: "Python, Go, Docker\nKubernetes"
// → Parsed: ["Python", "Go", "Docker", "Kubernetes"]
```

### Resume Schema Validation

Parsed resume is validated using `isValidResume()` from `src/types/resume.ts`:

Required fields:
- `name`: non-empty string
- `email`: non-empty string
- `position`: non-empty string
- `experience_years`: number ≥ 0
- `skills`: array of non-empty strings
- `domains`: array of non-empty strings

Optional fields:
- `phone`: string
- `summary`: string
- `raw_text`: string
- `source_url`: string

## Testing

### Unit Tests

```bash
# Run all tests
npm run test

# Run Notion-specific tests
npm run test notion

# Test URL parsing and property extraction (no API key required)
npm run test -- notion-resume-ingester.test.ts
```

### Integration Tests (requires NOTION_API_KEY)

```bash
# With valid Notion API key
NOTION_API_KEY=secret_... npm run test -- api-resume-import.test.ts
```

### Manual Testing

```bash
# 1. Start dev server
SCRAPE_MODE=live npm run dev

# 2. Call the endpoint
curl -X POST http://localhost:3000/api/resume/import \
  -H "Content-Type: application/json" \
  -d '{
    "notionUrl": "https://www.notion.so/My-Resume-abc123def456..."
  }'
```

## Acceptance Criteria (AC 5.2)

**Criterion**: "When SCRAPE_MODE=product and the Notion integration is configured, authenticate with the Notion API client, fetch the designated resume page, map the page properties to the Resume schema, and surface a typed Resume object for downstream use."

**Implementation**:
- ✅ Notion API client with HTTP-based implementation (`src/lib/notion-client.ts`)
- ✅ Resume ingester with property extraction (`src/lib/notion-resume-ingester.ts`)
- ✅ API endpoint for Notion import (`src/app/api/resume/import/route.ts`)
- ✅ Fixture mode bypass (returns E_FIXTURE_MODE when SCRAPE_MODE=fixture)
- ✅ Resume schema validation (typed Resume object output)
- ✅ Error handling with specific error codes (E_NOTION_FETCH, E_VALIDATION, etc.)
- ✅ Flexible property naming for resume fields
- ✅ Multi-select and rich text parsing

**Verification**:
```bash
# In fixture mode: Notion import should be disabled
SCRAPE_MODE=fixture npm run verify:acceptance

# In live mode: Endpoint should accept Notion URLs
SCRAPE_MODE=live npm run dev
# Then POST /api/resume/import with valid Notion page
```

## Future Enhancements

1. **Database Storage**: Save imported resume to database for reuse
2. **Notion Sync**: Periodic sync with Notion page (background job)
3. **Error Recovery**: Retry with exponential backoff for rate limits
4. **Property Caching**: Cache Notion page schema for faster parsing
5. **Multi-page Import**: Import multiple resume versions from different Notion pages
6. **UI Form**: Onboarding flow with Notion URL input field
7. **Test Credentials**: Provide test Notion page template for demos

## References

- [Notion API Documentation](https://developers.notion.com/)
- [Notion Integration Setup](https://developers.notion.com/docs/getting-started/create-integration)
- [Notion Page Properties API](https://developers.notion.com/reference/page-property-values)
- [AC 5.2 Specification](./docs/api.md#3-시퀀스--이력서-임포트-f1)
