/**
 * Notion resume ingester
 * Fetches resume data from a Notion page and maps it to the Resume schema
 * Supports:
 *   - Properties with direct mappings (name, email, position, etc.)
 *   - Rich text parsing for skills and domains
 *   - Flexible field detection via common naming patterns
 */

import { Resume } from '../types/resume';
import {
  getNotionClient,
  extractPageIdFromNotionUrl,
  normalizePageId,
  isNotionConfigured,
} from './notion-client';
import { isFixtureMode } from './fixture-loader';

/**
 * Minimal shape of a Notion client used by the ingester.
 * Allows dependency injection of a stub for deterministic, network-free tests.
 */
export interface NotionPageClient {
  pages: { retrieve: (args: { page_id: string }) => Promise<any> };
}

/**
 * Parsed Notion page property value
 * Notion API returns complex objects; this utility extracts plain text
 */
interface NotionProperty {
  id: string;
  type: string;
  [key: string]: any;
}

/**
 * Extract plain text from Notion rich text
 * @param richTextArray - Array of rich text objects from Notion API
 * @returns Plain text string
 */
function extractTextFromRichText(richTextArray: any[]): string {
  if (!Array.isArray(richTextArray)) {
    return '';
  }

  return richTextArray
    .map((block) => {
      if (block.type === 'text') {
        return block.text?.content || '';
      } else if (block.type === 'mention') {
        return block.mention?.type === 'user' ? block.mention.user?.name || '' : '';
      } else if (block.type === 'equation') {
        return block.equation?.expression || '';
      }
      return '';
    })
    .join('');
}

/**
 * Extract value from Notion database property
 * @param property - Notion property object
 * @returns Extracted value (string, number, array, or null)
 */
function extractPropertyValue(property: NotionProperty): any {
  if (!property || !property.type) {
    return null;
  }

  switch (property.type) {
    case 'title':
    case 'rich_text':
      return extractTextFromRichText(property.rich_text || property.title || []);

    case 'email':
      return property.email || null;

    case 'phone_number':
      return property.phone_number || null;

    case 'number':
      return property.number !== null ? Number(property.number) : null;

    case 'select':
      return property.select?.name || null;

    case 'multi_select':
      return property.multi_select?.map((opt: any) => opt.name) || [];

    case 'date':
      return property.date?.start || null;

    case 'checkbox':
      return property.checkbox || false;

    default:
      return null;
  }
}

/**
 * Find a Notion property by name (case-insensitive)
 * Notion returns properties by their ID, so we need to match against property names
 * @param properties - Object of Notion properties
 * @param searchNames - Array of possible field names to search for
 * @returns The matching property value or null
 */
function findPropertyByName(properties: any, searchNames: string[]): any {
  const propNames = Object.keys(properties);

  for (const searchName of searchNames) {
    const searchLower = searchName.toLowerCase();
    for (const propName of propNames) {
      if (propName.toLowerCase() === searchLower) {
        return extractPropertyValue(properties[propName]);
      }
    }
  }

  return null;
}

/**
 * Parse skills from Notion resume page
 * Looks for fields like "skills", "technologies", "tech stack", etc.
 * Can handle:
 *   - Multi-select fields (returns array directly)
 *   - Rich text with comma or newline separation
 * @param properties - Notion page properties
 * @returns Array of skill strings
 */
function parseSkills(properties: any): string[] {
  // Try multi-select fields first (more structured)
  const multiSelectValue = findPropertyByName(properties, [
    'skills',
    'technologies',
    'tech stack',
    'expertise',
    'technical skills',
  ]);

  if (Array.isArray(multiSelectValue)) {
    return multiSelectValue.filter((s: any) => typeof s === 'string' && s.trim());
  }

  // Try rich text fields
  const richTextValue = findPropertyByName(properties, [
    'skills',
    'technologies',
    'tech stack',
    'expertise',
    'technical skills',
  ]);

  if (typeof richTextValue === 'string' && richTextValue.trim()) {
    // Parse comma or newline-separated values
    return richTextValue
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  return [];
}

/**
 * Parse domains from Notion resume page
 * Looks for fields like "domains", "focus areas", "specialization", etc.
 * @param properties - Notion page properties
 * @returns Array of domain strings
 */
function parseDomains(properties: any): string[] {
  // Try multi-select fields
  const multiSelectValue = findPropertyByName(properties, [
    'domains',
    'focus areas',
    'specialization',
    'expertise areas',
    'interests',
  ]);

  if (Array.isArray(multiSelectValue)) {
    return multiSelectValue.filter((d: any) => typeof d === 'string' && d.trim());
  }

  // Try rich text fields
  const richTextValue = findPropertyByName(properties, [
    'domains',
    'focus areas',
    'specialization',
    'expertise areas',
    'interests',
  ]);

  if (typeof richTextValue === 'string' && richTextValue.trim()) {
    return richTextValue
      .split(/[,\n]+/)
      .map((d) => d.trim())
      .filter((d) => d.length > 0);
  }

  return [];
}

/**
 * Map a fetched Notion page to the Resume schema.
 *
 * Pure and network-free: given a Notion page object, it extracts and validates
 * the resume fields. Extracted here so the mapping/validation logic can be
 * exercised deterministically without contacting the Notion API.
 *
 * @param page - Notion page object (must contain `properties`)
 * @param sourceUrl - Original Notion URL or page ID (recorded on the Resume)
 * @returns A typed, validated Resume object
 * @throws Error (E_NOTION_FETCH / E_NOTION_VALIDATION) on malformed input
 */
export function mapNotionPageToResume(page: any, sourceUrl: string): Resume {
  if (!page || !page.properties) {
    throw new Error('E_NOTION_FETCH: Notion page does not have properties');
  }

  const properties = page.properties;

  // Extract basic fields with flexible naming
  const name =
    findPropertyByName(properties, ['name', 'full name', 'title']) || 'Resume';

  const email =
    findPropertyByName(properties, ['email', 'contact email', 'e-mail']) || '';

  const phone =
    findPropertyByName(properties, ['phone', 'phone number', 'contact']) ||
    undefined;

  const position =
    findPropertyByName(properties, [
      'position',
      'current position',
      'job title',
      'title',
    ]) || 'Unknown';

  const experienceYearsRaw = findPropertyByName(properties, [
    'experience years',
    'years of experience',
    'years exp',
    'experience',
  ]);

  const experienceYears =
    typeof experienceYearsRaw === 'number' ? experienceYearsRaw : 0;

  const summary =
    findPropertyByName(properties, ['summary', 'bio', 'about', 'description']) ||
    undefined;

  // Parse complex fields
  const skills = parseSkills(properties);
  const domains = parseDomains(properties);

  // Validation
  if (!name || !email || skills.length === 0 || domains.length === 0) {
    const missing = [];
    if (!name) missing.push('name');
    if (!email) missing.push('email');
    if (skills.length === 0) missing.push('skills');
    if (domains.length === 0) missing.push('domains');

    throw new Error(
      `E_NOTION_VALIDATION: Missing required fields in Notion page: ${missing.join(
        ', '
      )}`
    );
  }

  const resume: Resume = {
    name,
    email,
    phone,
    position,
    experience_years: experienceYears,
    summary,
    skills,
    domains,
    source_url: sourceUrl,
    raw_text: JSON.stringify(properties, null, 2),
    created_at: page.created_time ? new Date(page.created_time) : new Date(),
    updated_at: page.last_edited_time
      ? new Date(page.last_edited_time)
      : new Date(),
  };

  return resume;
}

/**
 * Ingest resume from a Notion page.
 *
 * Precondition (AC 5.2): only runs when NOT in fixture mode and the Notion
 * integration is configured (NOTION_API_KEY set). In fixture mode the Notion
 * path is hard-disabled — no client is constructed and no network call is made
 * — enforcing the hard rule that fixture runs contact no live services.
 *
 * @param notionUrlOrId - Notion page URL or page ID
 * @param injectedClient - Optional Notion client (for tests); defaults to the
 *   configured HTTP client from getNotionClient()
 * @returns Parsed, typed Resume object
 * @throws Error if fixture mode, unconfigured, fetch fails, or data is invalid
 */
export async function ingestResumeFromNotion(
  notionUrlOrId: string,
  injectedClient?: NotionPageClient
): Promise<Resume> {
  // Hard rule: fixture mode never contacts Notion. Check before touching any client.
  if (isFixtureMode()) {
    throw new Error(
      'E_NOTION_FIXTURE_DISABLED: Notion ingestion is disabled in fixture mode ' +
        '(no network calls). Use fixtures/resume.golden.json.'
    );
  }

  // Require configuration unless a client is injected for testing.
  if (!injectedClient && !isNotionConfigured()) {
    throw new Error(
      'E_NOTION_CONFIG: NOTION_API_KEY not configured. Set it to enable Notion resume import.'
    );
  }

  // Extract and normalize page ID
  const pageId = normalizePageId(extractPageIdFromNotionUrl(notionUrlOrId));

  console.log(`Fetching Notion resume page: ${pageId}`);

  // Fetch page from Notion API (or injected stub)
  const client: NotionPageClient = injectedClient ?? getNotionClient();
  let page: any;

  try {
    page = await client.pages.retrieve({ page_id: pageId });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`E_NOTION_FETCH: Failed to fetch Notion page: ${message}`);
  }

  const resume = mapNotionPageToResume(page, notionUrlOrId);
  console.log(`Successfully ingested resume: ${resume.name}`);
  return resume;
}

/**
 * Test Notion API connectivity and verify a page is accessible
 * Used during setup to validate configuration
 *
 * @param notionUrlOrId - Notion page URL or page ID
 * @returns true if page is accessible
 * @throws Error if Notion API is not configured or page is not accessible
 */
export async function testNotionConnection(notionUrlOrId: string): Promise<boolean> {
  try {
    const pageIdRaw = extractPageIdFromNotionUrl(notionUrlOrId);
    const pageId = normalizePageId(pageIdRaw);

    const client = getNotionClient();
    const page = await client.pages.retrieve({ page_id: pageId });

    return !!page?.id;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`E_NOTION_TEST: Connection test failed: ${message}`);
  }
}
