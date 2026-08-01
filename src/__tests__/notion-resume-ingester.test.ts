/**
 * Tests for Notion resume ingestion (AC 5.2)
 *
 * Deterministic and network-free: the Notion client is stubbed, so these tests
 * exercise page-ID extraction, the product-mode / configured gate, the
 * property -> Resume mapping, and the fixture-mode hard-disable — all without
 * contacting the Notion API.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  extractPageIdFromNotionUrl,
  normalizePageId,
  isNotionConfigured,
} from '../lib/notion-client';
import {
  mapNotionPageToResume,
  ingestResumeFromNotion,
  type NotionPageClient,
} from '../lib/notion-resume-ingester';
import { isValidResume } from '../types/resume';

const NORMALIZED_ID = 'abc123def456789abc123def456789ab';

/** A representative Notion page (multi_select skills/domains). */
function makeNotionPage() {
  return {
    id: NORMALIZED_ID,
    created_time: '2026-01-01T00:00:00.000Z',
    last_edited_time: '2026-02-01T00:00:00.000Z',
    properties: {
      Name: {
        type: 'title',
        title: [{ type: 'text', text: { content: 'Jane Dev' } }],
      },
      Email: { type: 'email', email: 'jane@example.com' },
      Position: {
        type: 'rich_text',
        rich_text: [{ type: 'text', text: { content: 'Backend Engineer' } }],
      },
      'Experience Years': { type: 'number', number: 3 },
      Skills: {
        type: 'multi_select',
        multi_select: [{ name: 'Python' }, { name: 'Go' }, { name: 'Kubernetes' }],
      },
      Domains: {
        type: 'multi_select',
        multi_select: [{ name: 'Backend' }, { name: 'SRE/DevOps' }],
      },
      Phone: { type: 'phone_number', phone_number: '010-1111-2222' },
      Summary: {
        type: 'rich_text',
        rich_text: [{ type: 'text', text: { content: 'A short bio' } }],
      },
    },
  };
}

describe('extractPageIdFromNotionUrl', () => {
  it('extracts the page ID from a standard slugged Notion URL', () => {
    const url = `https://www.notion.so/My-Resume-${NORMALIZED_ID}?v=xyz`;
    expect(extractPageIdFromNotionUrl(url)).toBe(NORMALIZED_ID);
  });

  it('extracts the page ID from a slugless short Notion URL', () => {
    const url = `https://notion.so/${NORMALIZED_ID}`;
    expect(extractPageIdFromNotionUrl(url)).toBe(NORMALIZED_ID);
  });

  it('accepts a raw dashed page ID', () => {
    expect(extractPageIdFromNotionUrl('abc123de-f456-789a-bc12-3def456789ab')).toBe(
      NORMALIZED_ID
    );
  });

  it('accepts a raw bare page ID and lowercases it', () => {
    expect(extractPageIdFromNotionUrl(NORMALIZED_ID.toUpperCase())).toBe(NORMALIZED_ID);
  });

  it('throws on an unparseable value with no embedded ID', () => {
    expect(() => extractPageIdFromNotionUrl('not-a-valid-url-or-id')).toThrow();
  });

  it('throws on an ID that is too short', () => {
    expect(() => extractPageIdFromNotionUrl('abc123')).toThrow();
  });
});

describe('normalizePageId', () => {
  it('strips dashes and lowercases', () => {
    expect(normalizePageId('ABC123DE-F456-789A-BC12-3DEF456789AB')).toBe(NORMALIZED_ID);
  });
});

describe('isNotionConfigured', () => {
  const original = process.env.NOTION_API_KEY;
  afterEach(() => {
    if (original === undefined) delete process.env.NOTION_API_KEY;
    else process.env.NOTION_API_KEY = original;
  });

  it('is true when NOTION_API_KEY is set', () => {
    process.env.NOTION_API_KEY = 'secret_test_key';
    expect(isNotionConfigured()).toBe(true);
  });

  it('is false when NOTION_API_KEY is unset', () => {
    delete process.env.NOTION_API_KEY;
    expect(isNotionConfigured()).toBe(false);
  });
});

describe('mapNotionPageToResume', () => {
  it('maps multi_select properties to a valid typed Resume', () => {
    const resume = mapNotionPageToResume(makeNotionPage(), 'https://notion.so/src');

    expect(isValidResume(resume)).toBe(true);
    expect(resume.name).toBe('Jane Dev');
    expect(resume.email).toBe('jane@example.com');
    expect(resume.position).toBe('Backend Engineer');
    expect(resume.experience_years).toBe(3);
    expect(resume.skills).toEqual(['Python', 'Go', 'Kubernetes']);
    expect(resume.domains).toEqual(['Backend', 'SRE/DevOps']);
    expect(resume.phone).toBe('010-1111-2222');
    expect(resume.summary).toBe('A short bio');
    expect(resume.source_url).toBe('https://notion.so/src');
  });

  it('splits rich-text skills/domains on commas and newlines', () => {
    const page = {
      properties: {
        Name: { type: 'title', title: [{ type: 'text', text: { content: 'RT User' } }] },
        Email: { type: 'email', email: 'rt@example.com' },
        Position: {
          type: 'rich_text',
          rich_text: [{ type: 'text', text: { content: 'Engineer' } }],
        },
        Skills: {
          type: 'rich_text',
          rich_text: [{ type: 'text', text: { content: 'Python, Go\nDocker' } }],
        },
        Domains: {
          type: 'rich_text',
          rich_text: [{ type: 'text', text: { content: 'Backend' } }],
        },
      },
    };

    const resume = mapNotionPageToResume(page, 'id123');
    expect(resume.skills).toEqual(['Python', 'Go', 'Docker']);
    expect(resume.domains).toEqual(['Backend']);
  });

  it('throws E_NOTION_FETCH when the page has no properties', () => {
    expect(() => mapNotionPageToResume({}, 'id')).toThrow(/E_NOTION_FETCH/);
  });

  it('throws E_NOTION_VALIDATION when required fields are missing', () => {
    const page = {
      properties: {
        Name: { type: 'title', title: [{ type: 'text', text: { content: 'NoEmail' } }] },
      },
    };
    expect(() => mapNotionPageToResume(page, 'id')).toThrow(/E_NOTION_VALIDATION/);
  });
});

describe('ingestResumeFromNotion (product mode + injected client)', () => {
  const originalMode = process.env.SCRAPE_MODE;
  const originalKey = process.env.NOTION_API_KEY;

  beforeEach(() => {
    process.env.SCRAPE_MODE = 'product';
  });
  afterEach(() => {
    if (originalMode === undefined) delete process.env.SCRAPE_MODE;
    else process.env.SCRAPE_MODE = originalMode;
    if (originalKey === undefined) delete process.env.NOTION_API_KEY;
    else process.env.NOTION_API_KEY = originalKey;
  });

  it('fetches the designated page and returns a typed Resume', async () => {
    const retrieve = vi.fn().mockResolvedValue(makeNotionPage());
    const client: NotionPageClient = { pages: { retrieve } };

    const resume = await ingestResumeFromNotion(
      `https://www.notion.so/Resume-${NORMALIZED_ID}`,
      client
    );

    expect(retrieve).toHaveBeenCalledWith({ page_id: NORMALIZED_ID });
    expect(isValidResume(resume)).toBe(true);
    expect(resume.name).toBe('Jane Dev');
    expect(resume.skills).toContain('Python');
  });

  it('is hard-disabled in fixture mode and makes no client call', async () => {
    process.env.SCRAPE_MODE = 'fixture';
    const retrieve = vi.fn().mockResolvedValue(makeNotionPage());
    const client: NotionPageClient = { pages: { retrieve } };

    await expect(ingestResumeFromNotion('id', client)).rejects.toThrow(
      /E_NOTION_FIXTURE_DISABLED/
    );
    expect(retrieve).not.toHaveBeenCalled();
  });

  it('throws E_NOTION_CONFIG when not configured and no client is injected', async () => {
    delete process.env.NOTION_API_KEY;
    await expect(ingestResumeFromNotion(NORMALIZED_ID)).rejects.toThrow(/E_NOTION_CONFIG/);
  });
});
