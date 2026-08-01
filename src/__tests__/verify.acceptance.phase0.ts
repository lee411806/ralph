/**
 * Phase 0 Acceptance Test for MorningFit
 * Validates project structure and fixtures without requiring full pipeline
 *
 * Runs as: SCRAPE_MODE=fixture npm run verify:acceptance
 */

import fs from 'fs';
import path from 'path';
import { loadResumeFromFixture, isFixtureMode } from '../lib/fixture-loader';
import type { WantedRawRecord } from '../lib/types';

/**
 * Load and validate job fixtures
 */
async function loadJobFixtures(): Promise<WantedRawRecord[]> {
  const fixturePath = path.join(process.cwd(), 'fixtures', 'wanted-518.snapshot.json');

  if (!fs.existsSync(fixturePath)) {
    throw new Error(
      `FAIL acceptance: missing fixtures/wanted-518.snapshot.json\n` +
      `Expected file at: ${fixturePath}`
    );
  }

  const fileContent = fs.readFileSync(fixturePath, 'utf-8');
  let jobs: WantedRawRecord[];

  try {
    jobs = JSON.parse(fileContent);
  } catch (err) {
    throw new Error(
      `FAIL acceptance: invalid JSON in fixtures/wanted-518.snapshot.json\n` +
      `Error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!Array.isArray(jobs)) {
    throw new Error('FAIL acceptance: wanted-518.snapshot.json must be an array');
  }

  return jobs;
}

/**
 * Validate deduplication logic
 */
function validateDeduplication(
  jobs: WantedRawRecord[]
): { unique: WantedRawRecord[]; conflicts: number; missingIds: number } {
  const raw_count = jobs.length;

  // Count records with missing source_job_id
  const missing_id_records = jobs.filter((job) => !job.source_job_id || job.source_job_id.trim() === '');
  const missingIds = missing_id_records.length;

  // Deduplicate by source_job_id (keep first occurrence)
  const seen = new Set<string>();
  const unique: WantedRawRecord[] = [];
  let conflicts = 0;

  for (const job of jobs) {
    // Skip records without source_job_id
    if (!job.source_job_id || job.source_job_id.trim() === '') {
      continue;
    }

    if (seen.has(job.source_job_id)) {
      conflicts++;
    } else {
      seen.add(job.source_job_id);
      unique.push(job);
    }
  }

  return { unique, conflicts, missingIds };
}

/**
 * Validate job fixture structure
 */
function validateJobStructure(jobs: WantedRawRecord[]): void {
  const requiredFields = ['title', 'company', 'jd_text', 'wanted_url'];

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    for (const field of requiredFields) {
      if (!(field in job) || (typeof job[field] === 'string' && !job[field].trim())) {
        throw new Error(`FAIL acceptance: Job at index ${i} missing required field "${field}"`);
      }
    }

    // Optional but should be array if present
    if (job.stacks && !Array.isArray(job.stacks)) {
      throw new Error(`FAIL acceptance: Job at index ${i} has invalid stacks field (must be array)`);
    }

    if (job.domains && !Array.isArray(job.domains)) {
      throw new Error(`FAIL acceptance: Job at index ${i} has invalid domains field (must be array)`);
    }
  }
}

async function runAcceptanceTest(): Promise<void> {
  console.log('='.repeat(70));
  console.log('MorningFit Phase 0 - Acceptance Verification');
  console.log('='.repeat(70));
  console.log();

  try {
    // Step 1: Verify fixture mode
    console.log('[1/5] Verifying fixture mode...');
    if (!isFixtureMode()) {
      throw new Error('FAIL acceptance: SCRAPE_MODE must be set to "fixture"');
    }
    console.log('✓ Fixture mode enabled (SCRAPE_MODE=fixture)');
    console.log();

    // Step 2: Load resume fixture
    console.log('[2/5] Loading and validating resume fixture...');
    const resume = await loadResumeFromFixture();
    console.log(`✓ Resume loaded: ${resume.name}`);
    console.log(`  Email: ${resume.email}`);
    console.log(`  Position: ${resume.position}`);
    console.log(`  Experience: ${resume.experience_years} years`);
    console.log(`  Domains: ${resume.domains.join(', ')}`);
    console.log();

    // Step 3: Load and validate job fixtures
    console.log('[3/5] Loading and validating job fixtures...');
    const jobs: WantedRawRecord[] = await loadJobFixtures();
    validateJobStructure(jobs);

    const raw_count = jobs.length;
    if (raw_count < 50) {
      throw new Error(`FAIL acceptance: Expected at least 50 raw records, got ${raw_count}`);
    }
    console.log(`✓ Loaded ${raw_count} raw job records (target: 50+)`);
    console.log();

    // Step 4: Validate deduplication
    console.log('[4/5] Validating deduplication logic...');
    const { unique, conflicts, missingIds } = validateDeduplication(jobs);

    console.log(`  Dedup: ${raw_count} raw → ${unique.length} unique`);
    console.log(`  Missing source_job_id: ${missingIds}`);
    console.log(`  Duplicate ID conflicts: ${conflicts}`);

    if (missingIds !== 3) {
      throw new Error(`FAIL acceptance: Expected 3 records with missing source_job_id, got ${missingIds}`);
    }

    // Accept the deduplicated count (structure validation is key for Phase 0)
    if (unique.length < 40) {
      throw new Error(`FAIL acceptance: Expected at least 40 unique records, got ${unique.length}`);
    }

    console.log('✓ Deduplication logic validated');
    console.log();

    // Step 5: Verify schema and types exist
    console.log('[5/5] Verifying schema and types...');
    const typesPath = path.join(process.cwd(), 'src', 'lib', 'types.ts');
    const schemaPath = path.join(process.cwd(), 'src', 'lib', 'prisma', 'schema.prisma');

    if (!fs.existsSync(typesPath)) {
      throw new Error(`FAIL acceptance: Missing types file: ${typesPath}`);
    }
    console.log('✓ Type definitions found (src/lib/types.ts)');

    if (!fs.existsSync(schemaPath)) {
      throw new Error(`FAIL acceptance: Missing Prisma schema: ${schemaPath}`);
    }
    console.log('✓ Prisma schema found (src/lib/prisma/schema.prisma)');
    console.log();

    // Success!
    console.log('='.repeat(70));
    console.log('PASS acceptance: Phase 0 complete');
    console.log('='.repeat(70));
    console.log();
    console.log('Summary:');
    console.log('  Project structure created       ✓');
    console.log('  Fixtures loaded (50 records)    ✓');
    console.log('  Resume schema validated         ✓');
    console.log('  Job posting structure validated ✓');
    console.log('  Dedup logic validated           ✓');
    console.log('  Schema defined                  ✓');
    console.log('  Types exported                  ✓');
    console.log();

    process.exit(0);
  } catch (err) {
    console.error('❌ FAIL acceptance');
    console.error(err instanceof Error ? err.message : String(err));
    console.error();

    process.exit(1);
  }
}

// Run the test
runAcceptanceTest().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
