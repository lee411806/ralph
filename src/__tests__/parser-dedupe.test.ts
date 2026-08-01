/**
 * Deterministic unit tests for the LIVE pipeline: scrape → parse JD → dedupe.
 *
 * Proves the acceptance-critical behaviors that the byte-fixed golden snapshot
 * (fixtures/wanted-518.snapshot.json, which happens to contain 0 missing-id
 * records) cannot exercise on its own:
 *
 *   (a) Missing source_job_id  → excluded BEFORE dedupe, NOT counted in totals,
 *       recorded in missing_id_records, and a warn is logged.
 *   (b) Conflicting duplicate (same id, different fields) → first-seen wins,
 *       a conflict is recorded, and a warn is logged.
 *   (c) JD parsing extracts stack/domains/level from raw JD text.
 *
 * Also covers the pure infinite-scroll termination helper so the "scroll to the
 * very end" logic is deterministically verified without launching a browser.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseJobPosting, deduplicateJobs, JobParser } from '../lib/parser';
import { shouldStopScrolling, extractSourceJobIdFromHref } from '../lib/scraper';
import type { RawJobRecord } from '../types/index';

function raw(overrides: Partial<RawJobRecord>): RawJobRecord {
  return {
    source_job_id: 'wanted_x',
    title: 'Backend Engineer',
    company: 'Acme',
    jd_text: 'Spring Boot, Kubernetes, AWS 백엔드 경력 3년 이상',
    wanted_url: 'https://www.wanted.co.kr/wd/1',
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseJobPosting (JD parsing)', () => {
  it('extracts stack, domains, and level from JD text', () => {
    const parsed = parseJobPosting(
      raw({
        source_job_id: 'wanted_100',
        jd_text: 'AI 백엔드 개발자. Python, FastAPI, Kubernetes, AWS. 시니어 5년 이상',
      })
    );
    expect(parsed.source_job_id).toBe('wanted_100');
    expect(parsed.stack).toEqual(expect.arrayContaining(['Python', 'FastAPI', 'Kubernetes', 'AWS']));
    expect(parsed.domains).toEqual(expect.arrayContaining(['AI/LLM']));
    expect(parsed.required_level).toBe('시니어');
    expect(parsed.required_years).toBe(5);
  });
});

describe('deduplicateJobs — dedupe by source_job_id', () => {
  it('(a) excludes missing source_job_id BEFORE dedupe, not counted, warn logged', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const input: RawJobRecord[] = [
      raw({ source_job_id: 'wanted_001' }),
      raw({ source_job_id: undefined, title: 'No ID job' }), // missing id
      raw({ source_job_id: '   ', title: 'Blank ID job' }), // blank id
      raw({ source_job_id: 'wanted_002' }),
    ];

    const result = deduplicateJobs(input);

    // 2 records had a valid id → 2 unique; 2 missing-id records excluded.
    expect(result.unique_count).toBe(2);
    expect(result.skipped_no_id).toBe(2);
    expect(result.missing_id_records).toHaveLength(2);
    // Excluded records must NOT appear in the unique output.
    expect(result.unique_jobs.map((j) => j.source_job_id).sort()).toEqual([
      'wanted_001',
      'wanted_002',
    ]);
    // Missing-id exclusion is warn-logged.
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('missing source_job_id'));
  });

  it('(b) conflicting duplicate keeps first-seen and logs a warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const input: RawJobRecord[] = [
      raw({ source_job_id: 'wanted_001', title: 'First Title', company: 'FirstCo' }),
      raw({ source_job_id: 'wanted_001', title: 'Conflicting Title', company: 'OtherCo' }),
    ];

    const result = deduplicateJobs(input);

    // Same id → collapses to a single unique record; first-seen is retained.
    expect(result.unique_count).toBe(1);
    expect(result.unique_jobs[0].title).toBe('First Title');
    expect(result.unique_jobs[0].company).toBe('FirstCo');
    // Conflict is recorded and warn-logged.
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0].source_job_id).toBe('wanted_001');
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Conflict detected for source_job_id=wanted_001')
    );
  });

  it('(c) combined: missing-id excluded pre-dedupe AND conflict first-seen → correct counts', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // 5 raw: 1 missing-id (excluded), 1 conflict duplicate (collapsed) → 3 unique.
    const input: RawJobRecord[] = [
      raw({ source_job_id: 'a' }),
      raw({ source_job_id: 'b' }),
      raw({ source_job_id: 'b', title: 'b-dup' }), // conflict → first-seen
      raw({ source_job_id: 'c' }),
      raw({ source_job_id: undefined }), // missing → excluded pre-dedupe
    ];

    const result = new JobParser().parseAndDeduplicate(input);

    expect(result.skipped_no_id).toBe(1);
    expect(result.conflicts).toHaveLength(1);
    expect(result.unique_count).toBe(3);
    expect(result.unique_jobs.map((j) => j.source_job_id).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('shouldStopScrolling — infinite-scroll termination', () => {
  it('keeps scrolling while new cards appear', () => {
    expect(
      shouldStopScrolling({ previousCount: 10, currentCount: 20, stableRounds: 3, maxStableRounds: 5 })
    ).toBe(false);
  });

  it('resets: growth never stops even at high stableRounds', () => {
    expect(
      shouldStopScrolling({ previousCount: 40, currentCount: 41, stableRounds: 4, maxStableRounds: 5 })
    ).toBe(false);
  });

  it('stops only after maxStableRounds consecutive no-growth rounds', () => {
    // stableRounds 0..3 with no growth → keep going (would become 1..4 < 5)
    expect(
      shouldStopScrolling({ previousCount: 47, currentCount: 47, stableRounds: 3, maxStableRounds: 5 })
    ).toBe(false);
    // stableRounds 4 with no growth → 5 >= 5 → stop (end of list reached)
    expect(
      shouldStopScrolling({ previousCount: 47, currentCount: 47, stableRounds: 4, maxStableRounds: 5 })
    ).toBe(true);
  });
});

describe('extractSourceJobIdFromHref', () => {
  it('parses the Wanted job id from a /wd/ href', () => {
    expect(extractSourceJobIdFromHref('/wd/123456?query=1')).toBe('123456');
    expect(extractSourceJobIdFromHref('https://www.wanted.co.kr/wd/987')).toBe('987');
  });

  it('returns undefined for missing/unrecognized hrefs (→ excluded pre-dedupe)', () => {
    expect(extractSourceJobIdFromHref(null)).toBeUndefined();
    expect(extractSourceJobIdFromHref(undefined)).toBeUndefined();
    expect(extractSourceJobIdFromHref('/company/1')).toBeUndefined();
  });
});
