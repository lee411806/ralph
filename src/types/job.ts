/**
 * Job posting types for MorningFit scraping pipeline
 */

/**
 * Raw scraped job record from Wanted (before parsing/dedup)
 */
export interface RawJobRecord {
  source_job_id?: string;       // Wanted job ID — undefined means excluded pre-dedupe
  title?: string;
  company?: string;
  url?: string;
  jd_text?: string;             // Raw JD text
  stack?: string[];             // Tech stack mentioned (singular form)
  stacks?: string[];            // Tech stack mentioned (plural form, fixture compat)
  domains?: string[];           // Domain areas (fixture compat)
  experience_min?: number;
  experience_max?: number;
  location?: string;
  employment_type?: string;
  requirements_text?: string;
  preferred_text?: string;
}

/**
 * Validated job record (has required source_job_id)
 */
export interface ValidJobRecord {
  source_job_id: string;
  title: string;
  company: string;
  url: string;
  jd_text: string;
  stack: string[];
  experience_min?: number;
  experience_max?: number;
  location?: string;
  employment_type?: string;
  requirements_text?: string;
  preferred_text?: string;
}

/**
 * Match scoring result
 */
export interface MatchScore {
  source_job_id: string;
  domain_score: number;   // 0-30 (soft boost)
  stack_score: number;    // 0-30
  level_score: number;    // 0-20
  keyword_score: number;  // 0-20
  total_score: number;    // 0-100
  verdict: 'strong-fit' | 'fit' | 'weak-fit' | 'insufficient-evidence';
  reasons: string[];
  gaps: string[];
}

/**
 * Deduplicated result with conflict tracking
 */
export interface DedupeResult {
  unique: ValidJobRecord[];
  duplicatesRemoved: number;
  missingIdExcluded: number;
  conflicts: Array<{
    source_job_id: string;
    firstSeen: ValidJobRecord;
    conflicting: ValidJobRecord;
  }>;
}

/**
 * Full pipeline result
 */
export interface PipelineResult {
  rawCount: number;
  uniqueCount: number;
  scoredCount: number;
  scores: MatchScore[];
  dedupeResult: DedupeResult;
}
