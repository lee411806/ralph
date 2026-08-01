/**
 * Scraper module for MorningFit
 * Collects job postings from Wanted by infinite scrolling
 * Supports both fixture mode (deterministic test data) and live mode (actual scraping)
 */

import fs from 'fs';
import path from 'path';
import { isFixtureMode } from './fixture-loader';
import { SafeStopError } from '../types/index';
import type { RawJobRecord, ScrapedJobs } from '../types/index';

const FIXTURE_PATH = path.join(process.cwd(), 'fixtures', 'wanted-518.snapshot.json');

export interface ScraperConfig {
  targetUrl?: string;
  headless?: boolean;
  politeDelayMs?: number;
  maxScrollRetries?: number;
  storageStatePath?: string;
}

/**
 * Load jobs from fixture file in fixture mode
 */
async function loadFromFixture(): Promise<ScrapedJobs> {
  if (!fs.existsSync(FIXTURE_PATH)) {
    throw new Error(
      `Fixture file not found: ${FIXTURE_PATH}\n` +
      `Expected: fixtures/wanted-518.snapshot.json with 50 job records`
    );
  }

  let fileContent: string;
  try {
    fileContent = fs.readFileSync(FIXTURE_PATH, 'utf-8');
  } catch (err) {
    throw new Error(`Failed to read fixture file: ${err instanceof Error ? err.message : String(err)}`);
  }

  let jobs: RawJobRecord[];
  try {
    jobs = JSON.parse(fileContent);
    if (!Array.isArray(jobs)) {
      throw new Error('Fixture file must contain an array of job records');
    }
  } catch (err) {
    throw new Error(`Invalid JSON in fixture file: ${err instanceof Error ? err.message : String(err)}`);
  }

  console.log(`[Scraper] Fixture mode: loaded ${jobs.length} raw job records`);

  return {
    raw_count: jobs.length,
    jobs: jobs,
    end_reason: 'fixture-mode-complete',
  };
}

/**
 * Pure decision helper for infinite-scroll termination.
 *
 * The live scraper keeps scrolling until the number of visible job cards stops
 * growing for `maxStableRounds` consecutive scroll iterations — i.e. we have
 * reached the end of the Wanted 518 infinite-scroll list.
 *
 * Extracted as a pure function so the "scroll to the very end" logic is
 * deterministically unit-testable without launching a browser.
 *
 * @returns true when scrolling should STOP (end of list reached).
 */
export function shouldStopScrolling(params: {
  previousCount: number;
  currentCount: number;
  stableRounds: number;
  maxStableRounds: number;
}): boolean {
  const { previousCount, currentCount, stableRounds, maxStableRounds } = params;
  // New cards appeared → the list is still growing, keep scrolling.
  if (currentCount > previousCount) {
    return false;
  }
  // No growth this round. Stop once we've seen `maxStableRounds` stable rounds.
  return stableRounds + 1 >= maxStableRounds;
}

/**
 * Extract the Wanted source_job_id from a job card href.
 * e.g. "/wd/123456?...=..." → "123456". Pure + testable.
 */
export function extractSourceJobIdFromHref(href: string | null | undefined): string | undefined {
  if (!href) return undefined;
  const match = href.match(/\/wd\/(\d+)/);
  return match ? match[1] : undefined;
}

/**
 * Scrape jobs from Wanted in live mode.
 *
 * Uses Playwright to drive the Wanted 518 listing through its infinite scroll
 * to the very end, then parses each job card into a RawJobRecord.
 *
 * HARD RULES enforced here:
 *  - On CAPTCHA / session expiry the run enters safe-stop: no data is written
 *    and a human-action message is thrown. There is NO bypass attempt.
 *  - No credentials are stored; an optional pre-authenticated storageState file
 *    (created out-of-band by a human) may be reused read-only.
 */
async function scrapeFromWanted(config: ScraperConfig): Promise<ScrapedJobs> {
  // Dynamic import keeps Playwright entirely out of the fixture-mode path.
  const { chromium } = await import('playwright');

  const targetUrl =
    config.targetUrl || 'https://www.wanted.co.kr/wdlist/518?years=0&years=3';
  const maxStableRounds = config.maxScrollRetries ?? 5;
  const politeDelayMs = config.politeDelayMs ?? 1000;
  // Wanted job cards; multiple selectors for resilience across markup changes.
  const cardSelector =
    'a[href*="/wd/"], [data-cy="job-card"], li[class*="Card_"] a[href*="/wd/"]';

  const browser = await chromium.launch({ headless: config.headless ?? true });
  try {
    const context =
      config.storageStatePath && fs.existsSync(config.storageStatePath)
        ? await browser.newContext({ storageState: config.storageStatePath })
        : await browser.newContext();
    const page = await context.newPage();
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });

    // Guard: detect CAPTCHA / session expiry BEFORE collecting anything.
    const assertNotBlocked = async () => {
      const html = await page.content();
      const blockage = detectBlockage(html);
      if (blockage.blocked) {
        // Hard rule: no bypass, write no data, request human action.
        throw new SafeStopError(
          'safestop',
          `Live scrape blocked (${blockage.reason}). ` +
            `Human action required — no CAPTCHA bypass, no data written.`
        );
      }
    };
    await assertNotBlocked();

    // Infinite scroll until the card count is stable for maxStableRounds.
    let previousCount = 0;
    let stableRounds = 0;
    // Hard cap on iterations as a runaway backstop.
    for (let iteration = 0; iteration < 1000; iteration++) {
      const currentCount = await page.locator(cardSelector).count();
      if (
        shouldStopScrolling({ previousCount, currentCount, stableRounds, maxStableRounds })
      ) {
        break;
      }
      stableRounds = currentCount > previousCount ? 0 : stableRounds + 1;
      previousCount = currentCount;
      await page.mouse.wheel(0, 20000);
      await page.waitForTimeout(politeDelayMs);
      await assertNotBlocked();
    }

    // Parse each card into a RawJobRecord (JD parsing/enrichment happens in parser.ts).
    const cards = page.locator(cardSelector);
    const total = await cards.count();
    const jobs: RawJobRecord[] = [];
    for (let i = 0; i < total; i++) {
      const card = cards.nth(i);
      const href = await card.getAttribute('href').catch(() => null);
      const source_job_id = extractSourceJobIdFromHref(href);
      const title = (await card.getAttribute('data-position-name').catch(() => null)) || '';
      const company = (await card.getAttribute('data-company-name').catch(() => null)) || '';
      const wanted_url = href
        ? new URL(href, 'https://www.wanted.co.kr').toString()
        : '';
      jobs.push({
        source_job_id, // may be undefined → parser excludes it pre-dedupe
        title,
        company,
        jd_text: '',
        wanted_url,
      });
    }

    return {
      raw_count: jobs.length,
      jobs,
      end_reason: 'infinite-scroll-end',
    };
  } finally {
    await browser.close();
  }
}

/**
 * Main Scraper class
 */
export class Scraper {
  private config: ScraperConfig;

  constructor(config: ScraperConfig = {}) {
    this.config = {
      targetUrl: 'https://wanted.co.kr/wd/518?years=0&years=3',
      headless: true,
      politeDelayMs: 1000,
      maxScrollRetries: 5,
      ...config,
    };
  }

  /**
   * Scrape jobs from configured source
   * Automatically detects fixture vs live mode based on SCRAPE_MODE env var
   */
  async scrapeJobs(): Promise<ScrapedJobs> {
    if (isFixtureMode()) {
      console.log('[Scraper] Fixture mode enabled - loading from snapshot');
      return loadFromFixture();
    } else {
      console.log('[Scraper] Live mode enabled - attempting to scrape Wanted');
      return scrapeFromWanted(this.config);
    }
  }
}

/**
 * Helper function to detect CAPTCHA or session expiry
 */
export function detectBlockage(html: string): { blocked: boolean; reason?: string } {
  // Check for CAPTCHA indicators
  if (html.includes('captcha') || html.includes('hcaptcha') || html.includes('robot')) {
    return { blocked: true, reason: 'CAPTCHA detected' };
  }

  // Check for session expiry indicators
  if (html.includes('로그인') || html.includes('로그아웃') || html.includes('session')) {
    return { blocked: true, reason: 'Session expired' };
  }

  return { blocked: false };
}

/**
 * Helper function to create SafeStopError
 * Used when scraping is blocked and cannot continue safely
 */
export function createSafeStopError(reason: string): Error {
  const error = new Error(reason);
  (error as any).name = 'SafeStopError';
  (error as any).status = 'safestop';
  return error;
}
