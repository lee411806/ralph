/**
 * Fixture mode resume loader
 * Reads fixtures/resume.golden.json and bypasses all live ingestion
 */

import fs from 'fs';
import path from 'path';
import { Resume, isValidResume } from '../types/resume';

const GOLDEN_PATH = path.join(process.cwd(), 'fixtures', 'resume.golden.json');
const ACTIVE_PATH = path.join(process.cwd(), 'fixtures', 'resume.active.json');

/**
 * Load resume from fixture file in fixture mode
 * @returns Parsed Resume object
 * @throws Error if file is missing, invalid JSON, or doesn't match Resume schema
 */
export async function loadResumeFromFixture(): Promise<Resume> {
  // 사용자가 업로드한 활성 이력서가 있으면 우선 사용, 없으면 golden fixture
  const FIXTURE_PATH = fs.existsSync(ACTIVE_PATH) ? ACTIVE_PATH : GOLDEN_PATH;

  // Check if file exists
  if (!fs.existsSync(FIXTURE_PATH)) {
    throw new Error(
      `FAIL acceptance: missing or invalid fixtures/resume.golden.json\n` +
        `Expected file at: ${FIXTURE_PATH}`
    );
  }

  let fileContent: string;
  try {
    fileContent = fs.readFileSync(FIXTURE_PATH, 'utf-8');
  } catch (err) {
    throw new Error(
      `FAIL acceptance: missing or invalid fixtures/resume.golden.json\n` +
        `Error reading file: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // Parse JSON
  let data: any;
  try {
    data = JSON.parse(fileContent);
  } catch (err) {
    throw new Error(
      `FAIL acceptance: missing or invalid fixtures/resume.golden.json\n` +
        `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // Validate against Resume schema
  if (!isValidResume(data)) {
    throw new Error(
      `FAIL acceptance: missing or invalid fixtures/resume.golden.json\n` +
        `Data does not match Resume schema. Required fields: ` +
        `name (string), email (string), position (string), experience_years (number), ` +
        `skills (string[]), domains (string[])`
    );
  }

  return data;
}

/**
 * Check if we're in fixture mode
 * @returns true if SCRAPE_MODE environment variable is 'fixture'
 */
export function isFixtureMode(): boolean {
  return process.env.SCRAPE_MODE === 'fixture';
}
