/**
 * Fixture job loader — MorningFit
 *
 * In SCRAPE_MODE=fixture:
 * - Reads fixtures/wanted-518.snapshot.json (50 raw records)
 * - Never contacts live Wanted website
 * - Returns raw records for processing
 */

import fs from 'fs';
import path from 'path';
import type { RawJobRecord } from '../../types/job';

const FIXTURE_PATH = path.join(process.cwd(), 'fixtures', 'wanted-518.snapshot.json');

/**
 * Load raw job records from the fixture file.
 * Throws with standardized error message if file is missing or invalid.
 */
export function loadFixtureJobs(): RawJobRecord[] {
  if (!fs.existsSync(FIXTURE_PATH)) {
    const msg = `FAIL acceptance: missing or invalid fixtures/wanted-518.snapshot.json`;
    console.error(msg);
    throw new Error(msg);
  }

  let fileContent: string;
  try {
    fileContent = fs.readFileSync(FIXTURE_PATH, 'utf-8');
  } catch (err) {
    const msg = `FAIL acceptance: missing or invalid fixtures/wanted-518.snapshot.json\nRead error: ${err}`;
    console.error(msg);
    throw new Error(msg);
  }

  let data: unknown;
  try {
    data = JSON.parse(fileContent);
  } catch (err) {
    const msg = `FAIL acceptance: missing or invalid fixtures/wanted-518.snapshot.json\nJSON parse error: ${err}`;
    console.error(msg);
    throw new Error(msg);
  }

  if (!Array.isArray(data)) {
    const msg = `FAIL acceptance: missing or invalid fixtures/wanted-518.snapshot.json\nExpected an array of job records`;
    console.error(msg);
    throw new Error(msg);
  }

  return data as RawJobRecord[];
}
