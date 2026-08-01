/**
 * Notion API client initialization and utilities
 * Handles authentication and base configuration for Notion API calls
 * Uses raw HTTP calls since @notionhq/client SDK may not be available
 */

// Simple HTTP-based Notion API client
class NotionHttpClient {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async getPage(pageId: string): Promise<any> {
    const response = await fetch(`https://api.notion.com/v1/pages/${pageId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Notion-Version': '2022-06-28',
      },
    });
    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(
        `Notion API error: ${response.status} ${response.statusText}\n${errorBody}`
      );
    }
    return response.json();
  }

  async queryDatabase(databaseId: string, filter?: any): Promise<any> {
    const response = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ filter }),
    });
    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(
        `Notion API error: ${response.status} ${response.statusText}\n${errorBody}`
      );
    }
    return response.json();
  }

  // Proxy for pages.retrieve for SDK-like interface
  pages = {
    retrieve: async (args: { page_id: string }) => this.getPage(args.page_id),
  };
}

let notionClient: NotionHttpClient | null = null;

/**
 * Get or initialize the Notion API client
 * Requires NOTION_API_KEY environment variable
 * @returns Notion client instance
 * @throws Error if NOTION_API_KEY is not configured
 */
export function getNotionClient(): NotionHttpClient {
  if (notionClient) {
    return notionClient;
  }

  const apiKey = process.env.NOTION_API_KEY;
  if (!apiKey) {
    throw new Error(
      'NOTION_API_KEY not configured. Please set the environment variable to enable Notion integration.'
    );
  }

  notionClient = new NotionHttpClient(apiKey);
  return notionClient;
}

// A dashed Notion/UUID id: 8-4-4-4-12 hex characters.
const DASHED_ID_RE = /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i;
// A bare 32-hex-character id.
const BARE_ID_RE = /[a-f0-9]{32}/i;

/**
 * Extract Notion page ID from various Notion URL formats
 * Supports:
 *   - https://www.notion.so/Page-Title-abc123def456789abc123def456789ab?v=xyz
 *   - https://notion.so/abc123def456789abc123def456789ab
 *   - abc123de-f456-789a-bc12-3def456789ab (dashed raw ID)
 *   - abc123def456789abc123def456789ab (bare raw ID)
 *
 * @param urlOrId - Notion URL or page ID
 * @returns Notion page ID (32 hex chars, lowercase, no dashes)
 * @throws Error if no valid Notion page ID can be found
 */
export function extractPageIdFromNotionUrl(urlOrId: string): string {
  const trimmed = (urlOrId ?? '').trim();

  // Raw bare id (32 hex, no dashes).
  if (/^[a-f0-9]{32}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  // Raw dashed id (8-4-4-4-12).
  if (new RegExp(`^${DASHED_ID_RE.source}$`, 'i').test(trimmed)) {
    return trimmed.replace(/-/g, '').toLowerCase();
  }

  // URL forms: scan the path (and hash) for an embedded id. Using the last
  // path segment naively fails on slugless short URLs (e.g. notion.so/<id>),
  // so we scan the whole path/hash string for a dashed or bare id instead.
  let searchStr = trimmed;
  try {
    const url = new URL(trimmed);
    searchStr = `${url.pathname}${url.hash}`;
  } catch {
    // Not a parseable URL — fall through and scan the raw string.
  }

  const dashed = searchStr.match(DASHED_ID_RE);
  if (dashed) {
    return dashed[0].replace(/-/g, '').toLowerCase();
  }

  const bare = searchStr.match(BARE_ID_RE);
  if (bare) {
    return bare[0].toLowerCase();
  }

  throw new Error(
    `Invalid Notion URL or page ID: "${urlOrId}". ` +
      'Please provide a valid Notion page URL or page ID.'
  );
}

/**
 * Whether the Notion integration is configured for live/product ingestion.
 * @returns true if NOTION_API_KEY is present in the environment
 */
export function isNotionConfigured(): boolean {
  return typeof process.env.NOTION_API_KEY === 'string' && process.env.NOTION_API_KEY.trim().length > 0;
}

/**
 * Normalize Notion page ID to 32 hex characters (lowercase, no dashes)
 * @param pageId - Page ID with or without dashes
 * @returns Normalized page ID
 */
export function normalizePageId(pageId: string): string {
  return pageId.replace(/-/g, '').toLowerCase();
}
