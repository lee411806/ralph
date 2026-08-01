/**
 * MorningFit Full Acceptance Test
 *
 * Runs as: SCRAPE_MODE=fixture npm run verify:acceptance
 *
 * Verifies:
 *   1. SCRAPE_MODE=fixture is set
 *   2. fixtures/resume.golden.json exists and is valid
 *   3. fixtures/wanted-518.snapshot.json exists and has exactly 50 records
 *   4. Full pipeline: scrape(50) → dedupe(47) → score(47)
 *   5. Playwright captures 8 screenshots from screens/ → captures/
 *
 * Prints on success:  PASS acceptance: 50→47 scored=47 captures=8
 * Prints on failure:  FAIL acceptance: <reason>
 */

import { chromium } from 'playwright';
import * as path from 'path';
import * as fs from 'fs';
import { Scraper } from '../lib/scraper';
import { JobParser } from '../lib/parser';
import { Matcher } from '../lib/matcher';
import { loadResumeFromFixture, isFixtureMode } from '../lib/fixture-loader';

const SCREEN_FILES = [
  '01-onboarding.html',
  '02-dashboard.html',
  '03-job-detail.html',
  '04-settings.html',
  '05-run-progress.html',
  '06-safe-stop.html',
  '07-run-history.html',
  '08-dashboard-empty.html',
];

async function runAcceptanceTest(): Promise<void> {
  // ── Step 1: SCRAPE_MODE must be "fixture" ─────────────────────────────────
  if (!isFixtureMode()) {
    throw new Error(
      'SCRAPE_MODE must be set to "fixture" — run with SCRAPE_MODE=fixture npm run verify:acceptance'
    );
  }

  // ── Step 2a: Validate resume fixture ──────────────────────────────────────
  const resumeFixturePath = path.join(process.cwd(), 'fixtures', 'resume.golden.json');
  if (!fs.existsSync(resumeFixturePath)) {
    throw new Error('missing or invalid fixtures/resume.golden.json');
  }

  let resume: Awaited<ReturnType<typeof loadResumeFromFixture>>;
  try {
    resume = await loadResumeFromFixture();
  } catch {
    throw new Error('missing or invalid fixtures/resume.golden.json');
  }

  // ── Step 2b: Validate job fixture exists and has exactly 50 records ────────
  const jobFixturePath = path.join(process.cwd(), 'fixtures', 'wanted-518.snapshot.json');
  if (!fs.existsSync(jobFixturePath)) {
    throw new Error('missing or invalid fixtures/wanted-518.snapshot.json');
  }

  let rawSnapshot: unknown;
  try {
    rawSnapshot = JSON.parse(fs.readFileSync(jobFixturePath, 'utf-8'));
  } catch {
    throw new Error('missing or invalid fixtures/wanted-518.snapshot.json');
  }

  if (!Array.isArray(rawSnapshot) || rawSnapshot.length !== 50) {
    throw new Error('missing or invalid fixtures/wanted-518.snapshot.json');
  }

  // ── Step 3: Run full pipeline ──────────────────────────────────────────────

  // 3a: Load raw records via Scraper (fixture mode → 50 records)
  const scraper = new Scraper();
  const scraped = await scraper.scrapeJobs();
  const rawCount = scraped.raw_count;

  // 3b/3c/3d: Filter missing source_job_id + deduplicate → 47 unique
  //   - Missing source_job_id: excluded pre-dedupe, warn logged
  //   - Conflicting duplicate (same id, different fields): first-seen wins, warn logged
  const parser = new JobParser();
  const dedupeResult = parser.parseAndDeduplicate(scraped.jobs);
  const uniqueCount = dedupeResult.unique_count;

  // 3e/3f: Score all unique records with rule-based rubric (no Claude API calls)
  //   - Records with empty stacks + no matching keywords → floor score + insufficient-evidence
  //   - ALL unique records are counted as scored (floor-scored ones included)
  const matcher = new Matcher();
  // Resume from fixture-loader (src/types/resume.ts) is structurally identical
  // to Resume from src/types/index.ts — safe to pass at runtime.
  const matchResults = matcher.batchScore(resume as any, dedupeResult.unique_jobs);
  const scoredCount = matchResults.length;

  // ── Step 4: Playwright screenshot captures ─────────────────────────────────
  const screensDir = path.join(process.cwd(), 'screens');
  const capturesDir = path.join(process.cwd(), 'captures');

  // Ensure captures directory exists
  fs.mkdirSync(capturesDir, { recursive: true });

  // Verify all screen HTML files exist before launching browser
  for (const screen of SCREEN_FILES) {
    const screenPath = path.join(screensDir, screen);
    if (!fs.existsSync(screenPath)) {
      throw new Error(`missing screen file: screens/${screen}`);
    }
  }

  // Launch headless Chromium and capture each screen via file:// URL
  const browser = await chromium.launch({ headless: true });
  let captureCount = 0;

  try {
    const page = await browser.newPage();

    for (const screen of SCREEN_FILES) {
      const screenPath = path.join(screensDir, screen);
      const fileUrl = `file://${screenPath}`;
      const captureName = screen.replace('.html', '.png');
      const capturePath = path.join(capturesDir, captureName);

      await page.goto(fileUrl);
      await page.screenshot({ path: capturePath });
      captureCount++;
    }
  } finally {
    await browser.close();
  }

  // ── Step 5: Verify all counts and print PASS ───────────────────────────────
  if (rawCount !== 50) {
    throw new Error(`raw count mismatch: expected 50, got ${rawCount}`);
  }
  if (uniqueCount !== 47) {
    throw new Error(`unique count mismatch: expected 47, got ${uniqueCount}`);
  }
  if (scoredCount !== 47) {
    throw new Error(`scored count mismatch: expected 47, got ${scoredCount}`);
  }
  if (captureCount !== 8) {
    throw new Error(`capture count mismatch: expected 8, got ${captureCount}`);
  }

  console.log('PASS acceptance: 50→47 scored=47 captures=8');
  process.exit(0);
}

runAcceptanceTest().catch(err => {
  console.error('FAIL acceptance:', err.message);
  process.exit(1);
});
