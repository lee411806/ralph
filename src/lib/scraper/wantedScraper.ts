/**
 * Wanted Live Scraper — MorningFit
 *
 * Scrapes wanted.co.kr/wdlist/518 with infinite scroll to the end.
 * Uses Playwright with saved session (storageState).
 *
 * Safety rules (hard, non-negotiable):
 * - No automatic form submission or apply click
 * - No CAPTCHA bypass — on detection: status=safestop, no data written
 * - No credential storage
 * - Polite rate limiting between requests
 */

import type { Browser, Page } from 'playwright';
import type { RawJobRecord } from '../../types/job';

const WANTED_LIST_URL =
  'https://www.wanted.co.kr/wdlist/518?country=kr&job_sort=job.latest_order&years=0&years=3';

const SCROLL_DELAY_MS = 1500;   // Polite delay between scrolls
const MAX_SCROLL_ATTEMPTS = 200; // Safety cap
const SESSION_STATE_PATH = './playwright-session.json'; // Optional saved session

export type ScrapeStatus = 'running' | 'done' | 'safestop' | 'failed';

export interface ScrapeResult {
  status: ScrapeStatus;
  records: RawJobRecord[];
  totalScraped: number;
  errorMsg?: string;
}

/**
 * Scrape all job listings from Wanted 518 category (Junior Backend).
 * Scrolls to the end of the infinite scroll list.
 *
 * If blocked by session expiry or CAPTCHA:
 * - Returns status='safestop' with no data written
 * - Human action required
 */
export async function scrapeWantedList(onProgress?: (count: number) => void): Promise<ScrapeResult> {
  // Dynamic import to avoid loading Playwright in fixture mode
  const { chromium } = await import('playwright');

  let browser: Browser | null = null;

  try {
    // Launch browser — headless false for visibility/debugging in dev
    browser = await chromium.launch({
      headless: process.env.NODE_ENV === 'production',
    });

    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 900 },
    });

    const page = await context.newPage();

    // Navigate to the Wanted listing
    await page.goto(WANTED_LIST_URL, { waitUntil: 'networkidle' });

    // Check for session expiry or CAPTCHA
    const safeStopReason = await checkForBlock(page);
    if (safeStopReason) {
      console.warn(`[SCRAPER] Safe stop triggered: ${safeStopReason}`);
      await browser.close();
      return {
        status: 'safestop',
        records: [],
        totalScraped: 0,
        errorMsg: safeStopReason,
      };
    }

    const collectedUrls = new Set<string>();
    const records: RawJobRecord[] = [];
    let previousCount = 0;
    let noNewCardsCount = 0;

    for (let attempt = 0; attempt < MAX_SCROLL_ATTEMPTS; attempt++) {
      // Collect all job cards currently visible
      const cards = await page.$$('[class*="JobCard"]');

      for (const card of cards) {
        try {
          // Extract job URL and ID
          const href = await card.$eval('a', (el: HTMLAnchorElement) => el.href).catch(() => null);
          if (!href) continue;

          if (collectedUrls.has(href)) continue;
          collectedUrls.add(href);

          // Extract source_job_id from URL (e.g. /wd/12345)
          const match = href.match(/\/wd\/(\d+)/);
          const source_job_id = match ? match[1] : null;
          if (!source_job_id) continue;

          // Extract visible text from card
          const title = await card.$eval('[class*="title"]', (el: Element) => el.textContent?.trim()).catch(() => '');
          const company = await card.$eval('[class*="company"], [class*="name"]', (el: Element) => el.textContent?.trim()).catch(() => '');

          records.push({
            source_job_id,
            title: title ?? '',
            company: company ?? '',
            url: href,
            jd_text: '', // Will be fetched in JD parsing phase
            stack: [],
          });
        } catch {
          // Skip malformed cards
        }
      }

      onProgress?.(records.length);

      const currentCount = records.length;
      if (currentCount === previousCount) {
        noNewCardsCount++;
        if (noNewCardsCount >= 3) {
          // No new cards after 3 scroll attempts → end of list
          console.log(`[SCRAPER] Reached end of list at ${currentCount} cards`);
          break;
        }
      } else {
        noNewCardsCount = 0;
        previousCount = currentCount;
      }

      // Check for block after each scroll
      const blockReason = await checkForBlock(page);
      if (blockReason) {
        console.warn(`[SCRAPER] Safe stop during scroll: ${blockReason}`);
        await browser.close();
        return {
          status: 'safestop',
          records: [],
          totalScraped: 0,
          errorMsg: blockReason,
        };
      }

      // Scroll down politely
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await page.waitForTimeout(SCROLL_DELAY_MS);
    }

    await browser.close();

    return {
      status: 'done',
      records,
      totalScraped: records.length,
    };
  } catch (err) {
    if (browser) await browser.close().catch(() => {});
    const errorMsg = err instanceof Error ? err.message : String(err);
    return {
      status: 'failed',
      records: [],
      totalScraped: 0,
      errorMsg,
    };
  }
}

/**
 * Parse a single job detail page to extract JD fields.
 */
export async function parseJobDetail(
  page: Page,
  url: string
): Promise<Pick<RawJobRecord, 'jd_text' | 'stack' | 'requirements_text' | 'preferred_text' | 'experience_min' | 'experience_max' | 'location' | 'employment_type'>> {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Check for block
    const blockReason = await checkForBlock(page);
    if (blockReason) {
      throw new Error(`SAFESTOP: ${blockReason}`);
    }

    // Extract JD text
    const jd_text = await page
      .$eval('[class*="JobDescription"]', (el: Element) => el.textContent?.trim() ?? '')
      .catch(() => '');

    // Extract skills/stack
    const stackElements = await page.$$('[class*="skill-tag"], [class*="SkillTag"]');
    const stack: string[] = [];
    for (const el of stackElements) {
      const text = await el.textContent();
      if (text?.trim()) stack.push(text.trim());
    }

    // Extract experience range
    const experienceText = await page
      .$eval('[class*="experience"], [class*="Experience"]', (el: Element) => el.textContent?.trim() ?? '')
      .catch(() => '');
    const { experience_min, experience_max } = parseExperience(experienceText);

    // Extract location
    const location = await page
      .$eval('[class*="location"], [class*="Location"]', (el: Element) => el.textContent?.trim() ?? '')
      .catch(() => '');

    // Extract requirements and preferred
    const sections = await page.$$('[class*="section"], [class*="Section"]');
    let requirements_text = '';
    let preferred_text = '';

    for (const section of sections) {
      const headerText = await section
        .$eval('h2, h3, strong', (el: Element) => el.textContent?.trim() ?? '')
        .catch(() => '');
      const bodyText = await section.textContent().catch(() => '');

      if (headerText.includes('자격') || headerText.includes('Qualification')) {
        requirements_text = bodyText ?? '';
      } else if (headerText.includes('우대') || headerText.includes('Preferred')) {
        preferred_text = bodyText ?? '';
      }
    }

    return {
      jd_text,
      stack,
      requirements_text,
      preferred_text,
      experience_min,
      experience_max,
      location,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (errorMsg.startsWith('SAFESTOP:')) throw err;

    // Return empty data on parse failure (Rule c: pipeline continues)
    console.warn(`[PARSER] Failed to parse ${url}: ${errorMsg}`);
    return {
      jd_text: '',
      stack: [],
      requirements_text: '',
      preferred_text: '',
    };
  }
}

/**
 * Check if page shows session expiry or CAPTCHA.
 * Returns reason string if blocked, null if OK.
 * Does NOT attempt to bypass — only detects.
 */
async function checkForBlock(page: Page): Promise<string | null> {
  const url = page.url();

  // Login redirect
  if (url.includes('/login') || url.includes('/auth')) {
    return `E_SESSION_EXPIRED: Redirected to login page (${url})`;
  }

  // Check page title/content for login prompts
  try {
    const title = await page.title();
    if (title.toLowerCase().includes('로그인') || title.toLowerCase().includes('login')) {
      return `E_SESSION_EXPIRED: Login page detected`;
    }
  } catch {
    // Ignore
  }

  // CAPTCHA detection — do NOT bypass
  try {
    const hasCaptcha = await page.$('[id*="captcha"], [class*="captcha"], [id*="challenge"]');
    if (hasCaptcha) {
      return `E_CAPTCHA: CAPTCHA challenge detected — human action required`;
    }
  } catch {
    // Ignore
  }

  return null;
}

/**
 * Parse experience range text like "0~3년" → { min: 0, max: 3 }
 */
function parseExperience(text: string): { experience_min?: number; experience_max?: number } {
  const match = text.match(/(\d+)\s*[~-]\s*(\d+)/);
  if (match) {
    return {
      experience_min: parseInt(match[1], 10),
      experience_max: parseInt(match[2], 10),
    };
  }

  const singleMatch = text.match(/(\d+)/);
  if (singleMatch) {
    const years = parseInt(singleMatch[1], 10);
    return { experience_min: years, experience_max: years };
  }

  if (text.includes('신입') || text.includes('경력무관')) {
    return { experience_min: 0 };
  }

  return {};
}
