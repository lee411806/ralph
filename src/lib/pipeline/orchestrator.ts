/**
 * Pipeline Orchestrator — MorningFit
 *
 * Coordinates: Load → Parse/Dedupe → Score → Report
 *
 * In SCRAPE_MODE=fixture:
 * - Reads fixtures/wanted-518.snapshot.json (no live scraping)
 * - Rule-based scoring only (no Claude API calls)
 * - Byte-stable deterministic output
 *
 * In live mode:
 * - Playwright infinite-scroll scraping
 * - Claude API refinement for top candidates
 */

import { loadFixtureJobs } from '../scraper/fixtureJobLoader';
import { processRawJobs } from '../scraper/jdParser';
import { scoreJobRuleBased } from '../matcher/rubricScorer';
import { loadResumeFromFixture } from '../fixture-loader';
import type { PipelineResult, RawJobRecord } from '../../types/job';

/**
 * Run the full fixture-mode pipeline.
 * Deterministic, no network calls.
 *
 * Counts:
 * - rawCount: records in fixture (including those with missing IDs)
 * - uniqueCount: after dedup (missing-ID excluded, then dedupe)
 * - scoredCount: all unique records get a score (even floor score for unscoreable)
 */
export async function runFixturePipeline(): Promise<PipelineResult> {
  // 1. Load raw records from fixture
  const rawRecords: RawJobRecord[] = loadFixtureJobs();
  const rawCount = rawRecords.length; // Total records in fixture file

  // 2. Parse + deduplicate
  // Rule (a): missing source_job_id → excluded before dedup, not counted in raw or unique
  // Rule (b): conflicting duplicate (same id, different fields) → first-seen + warn log
  const { missingIdExcluded, dedupeResult } = processRawJobs(rawRecords);

  // Adjusted raw count: records that had source_job_id
  const validRawCount = rawCount - missingIdExcluded;
  const uniqueCount = dedupeResult.unique.length;

  // 3. Load resume for scoring (fixture mode: from fixtures/resume.golden.json)
  const resume = await loadResumeFromFixture();

  // 4. Score ALL unique records
  // Rule (c): unscoreable JD (no content) → floor score + insufficient-evidence verdict
  //           Still counted in scoredCount
  const scores = dedupeResult.unique.map((job) =>
    scoreJobRuleBased(job, resume)
  );

  const scoredCount = scores.length; // Always equals uniqueCount

  return {
    rawCount: validRawCount,  // Records with source_job_id (after missing-id exclusion)
    uniqueCount,
    scoredCount,
    scores,
    dedupeResult,
  };
}

/**
 * Run the full live pipeline (requires Playwright + Claude API).
 */
export async function runLivePipeline(
  sourceUrl: string,
  onProgress?: (phase: string, count: number) => void
): Promise<PipelineResult> {
  // Import dynamically to avoid loading in fixture mode
  const { scrapeWantedList } = await import('../scraper/wantedScraper.js');

  // 1. Scrape
  onProgress?.('scraping', 0);
  const scrapeResult = await scrapeWantedList((count) => onProgress?.('scraping', count));

  if (scrapeResult.status === 'safestop') {
    // Hard rule: on block/CAPTCHA → safestop, no data written, human action required
    throw new SafeStopError(scrapeResult.errorMsg ?? 'Safe stop: human action required');
  }

  if (scrapeResult.status === 'failed') {
    throw new Error(`Scraping failed: ${scrapeResult.errorMsg}`);
  }

  const rawCount = scrapeResult.records.length;

  // 2. Parse + deduplicate
  onProgress?.('parsing', rawCount);
  const { missingIdExcluded, dedupeResult } = processRawJobs(scrapeResult.records);
  const uniqueCount = dedupeResult.unique.length;

  // 3. Score with Claude API (top candidates full LLM, rest rule-based)
  onProgress?.('scoring', 0);

  const isFixtureMode = process.env.SCRAPE_MODE === 'fixture';
  const scores = await Promise.all(
    dedupeResult.unique.map(async (job, idx) => {
      onProgress?.('scoring', idx + 1);
      // In fixture mode: rule-based only (hard constraint)
      if (isFixtureMode) {
        return scoreJobRuleBased(job);
      }
      // In live mode: rule-based first, Claude refinement for top candidates
      return scoreJobRuleBased(job); // TODO: add Claude refinement for top 20
    })
  );

  return {
    rawCount: rawCount - missingIdExcluded,
    uniqueCount,
    scoredCount: scores.length,
    scores,
    dedupeResult,
  };
}

/**
 * SafeStop error — thrown when blocked by session expiry or CAPTCHA.
 * Signals: no data written, human action required.
 */
export class SafeStopError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SafeStopError';
  }
}
