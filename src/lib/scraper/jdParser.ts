/**
 * JD Parser and Deduplicator — MorningFit
 *
 * Rules (deterministic, immutable):
 * (a) Missing source_job_id → excluded BEFORE dedupe, NOT counted in ANY count
 * (b) Conflicting duplicate (same id, different fields) → first-seen wins + warn log
 * (c) Unscoreable JD (no stack/keywords) → floor score + verdict='insufficient-evidence' (still counted in scored)
 */

import type { RawJobRecord, ValidJobRecord, DedupeResult } from '../../types/job';

/**
 * Parse and validate a raw job record.
 * Returns null if source_job_id is missing (excluded pre-dedupe).
 */
export function parseJobRecord(raw: RawJobRecord): ValidJobRecord | null {
  // Rule (a): missing source_job_id → exclude entirely, not counted anywhere
  if (!raw.source_job_id || raw.source_job_id.trim() === '') {
    return null;
  }

  // Support both 'stack' and 'stacks' field names for fixture compatibility
  const stacks = Array.isArray(raw.stack) ? raw.stack : (Array.isArray(raw.stacks) ? raw.stacks : []);

  return {
    source_job_id: raw.source_job_id.trim(),
    title: raw.title ?? '',
    company: raw.company ?? '',
    url: raw.url ?? `https://www.wanted.co.kr/wd/${raw.source_job_id}`,
    jd_text: raw.jd_text ?? '',
    stack: stacks,
    experience_min: raw.experience_min,
    experience_max: raw.experience_max,
    location: raw.location,
    employment_type: raw.employment_type,
    requirements_text: raw.requirements_text,
    preferred_text: raw.preferred_text,
  };
}

/**
 * Deduplicate job records by source_job_id.
 *
 * Strategy:
 * - First occurrence of each source_job_id is kept (first-seen wins)
 * - Subsequent occurrences with the same id but different fields → warn log
 * - Exact duplicates (identical data) are silently dropped
 *
 * Returns DedupeResult with unique records + statistics.
 */
export function deduplicateJobs(records: ValidJobRecord[]): DedupeResult {
  const seen = new Map<string, ValidJobRecord>();
  const conflicts: DedupeResult['conflicts'] = [];
  let duplicatesRemoved = 0;

  for (const record of records) {
    const existingRecord = seen.get(record.source_job_id);

    if (!existingRecord) {
      // First time seeing this id — add to map
      seen.set(record.source_job_id, record);
    } else {
      // Already seen this id
      duplicatesRemoved++;

      // Check if fields differ (conflict) or are identical
      const isConflict = !recordsAreIdentical(existingRecord, record);

      if (isConflict) {
        // Rule (b): conflicting duplicate → first-seen wins, log warning
        console.warn(
          `[DEDUPE WARN] Conflicting duplicate source_job_id="${record.source_job_id}": ` +
          `first-seen title="${existingRecord.title}" company="${existingRecord.company}" ` +
          `vs conflicting title="${record.title}" company="${record.company}" — first-seen kept`
        );

        conflicts.push({
          source_job_id: record.source_job_id,
          firstSeen: existingRecord,
          conflicting: record,
        });
      }
      // Whether conflict or exact duplicate: first-seen record stays in `seen`
    }
  }

  return {
    unique: Array.from(seen.values()),
    duplicatesRemoved,
    missingIdExcluded: 0, // Tracked separately at parse step
    conflicts,
  };
}

/**
 * Full parsing + deduplication pipeline.
 * Handles all raw records from a snapshot.
 */
export function processRawJobs(rawRecords: RawJobRecord[]): {
  validCount: number;
  missingIdExcluded: number;
  dedupeResult: DedupeResult;
} {
  let missingIdExcluded = 0;
  const validRecords: ValidJobRecord[] = [];

  for (const raw of rawRecords) {
    const parsed = parseJobRecord(raw);
    if (parsed === null) {
      missingIdExcluded++;
    } else {
      validRecords.push(parsed);
    }
  }

  const dedupeResult = deduplicateJobs(validRecords);
  dedupeResult.missingIdExcluded = missingIdExcluded;

  return {
    validCount: validRecords.length,
    missingIdExcluded,
    dedupeResult,
  };
}

/**
 * Check if two job records are identical in all meaningful fields.
 */
function recordsAreIdentical(a: ValidJobRecord, b: ValidJobRecord): boolean {
  return (
    a.source_job_id === b.source_job_id &&
    a.title === b.title &&
    a.company === b.company &&
    a.url === b.url &&
    a.jd_text === b.jd_text &&
    JSON.stringify(a.stack) === JSON.stringify(b.stack) &&
    a.experience_min === b.experience_min &&
    a.experience_max === b.experience_max
  );
}
