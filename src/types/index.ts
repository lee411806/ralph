/**
 * Central type definitions for MorningFit
 * Covers all entities: Resume, JobPosting, MatchResult, ApplicationStatus, Run
 */

// ============================================================================
// RESUME
// ============================================================================

export interface Resume {
  id?: number;
  name: string;
  email: string;
  phone?: string;
  position: string;
  experience_years: number;
  summary?: string;
  skills: string[];
  domains: string[];
  raw_text?: string;
  source_url?: string;
  created_at?: Date;
  updated_at?: Date;
}

// ============================================================================
// JOB POSTING
// ============================================================================

export interface JobPosting {
  id?: number;
  source: 'wanted'; // Single source for MVP
  source_job_id: string; // Unique identifier for deduplication
  title: string;
  company: string;
  position?: string;
  employment_type?: string;
  experience_min?: number;
  experience_max?: number;
  location?: string;
  stack: string[]; // Required technologies
  domains: string[]; // Inferred domains (AI, SRE, Backend, etc.)
  required_level?: string; // 신입, 주니어, 시니어, etc.
  required_years?: number; // Explicit years requirement
  requirements_text?: string; // Raw requirements
  preferred_text?: string; // Raw preferred skills
  raw_jd: string; // Full JD text
  wanted_url: string; // Link to original posting
  first_seen_run_id?: number;
  scraped_at?: Date;
}

// ============================================================================
// MATCH RESULT
// ============================================================================

export interface RubricScore {
  domain: number; // 0-30 (soft boost)
  stack: number; // 0-30
  level: number; // 0-20
  keyword: number; // 0-20
}

export type Verdict = 'strong-fit' | 'fit' | 'weak-fit' | 'insufficient-evidence';

export interface MatchResult {
  id?: number;
  run_id?: number;
  job_posting_id: number;
  resume_id: number;
  scores: RubricScore;
  total_score: number; // 0-100
  verdict: Verdict;
  rationale: string; // Why this is a good/bad match
  gaps: string[]; // What's missing in the candidate's profile
  matched_at?: Date;
}

// ============================================================================
// APPLICATION STATUS
// ============================================================================

export type ApplicationStatusType = 'new' | 'interest' | 'pending' | 'applied' | 'excluded';

export interface ApplicationStatus {
  id?: number;
  job_posting_id: number;
  status: ApplicationStatusType;
  note?: string;
  updated_at?: Date;
}

// ============================================================================
// RUN (Execution)
// ============================================================================

export type RunStatus = 'running' | 'done' | 'safestop' | 'failed';

export interface RunProgress {
  stage: 'scraping' | 'parsing' | 'matching';
  count: number;
  total?: number;
  timestamp: Date;
}

export interface Run {
  id?: number;
  saved_search_id?: number;
  source_url?: string;
  status: RunStatus;
  started_at?: Date;
  finished_at?: Date;
  raw_count?: number; // Total scraped
  unique_count?: number; // After dedup
  scored_count?: number; // After matching
  error_msg?: string;
  logs?: RunProgress[];
  created_at?: Date;
}

// ============================================================================
// SAVED SEARCH / CONFIGURATION
// ============================================================================

export interface SavedSearch {
  id?: number;
  name: string;
  source_url: string; // Wanted list URL
  filters?: Record<string, any>; // Career, position, etc.
  schedule_cron?: string; // For overnight runs
  active: boolean;
  created_at?: Date;
}

export interface RubricWeights {
  domain: number; // Default 30
  stack: number; // Default 30
  level: number; // Default 20
  keyword: number; // Default 20
}

export interface Settings {
  rubric_weights: RubricWeights;
  polite_delay_ms?: number; // Delay between scraper requests
  max_scroll_retries?: number;
  [key: string]: any;
}

// ============================================================================
// API RESPONSES
// ============================================================================

export interface ApiResponse<T = any> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  total?: number;
  page?: number;
  pageSize?: number;
}

// ============================================================================
// SCRAPER OUTPUT
// ============================================================================

export interface RawJobRecord {
  source_job_id?: string;
  title: string;
  company: string;
  jd_text: string;
  wanted_url: string;
  [key: string]: any; // Additional metadata
}

export interface ScrapedJobs {
  raw_count: number;
  jobs: RawJobRecord[];
  end_reason: string;
}

// ============================================================================
// DEDUP RESULT
// ============================================================================

export interface DedupeConflict {
  source_job_id: string;
  first_fields: Record<string, any>;
  conflicting_fields: Record<string, any>;
}

export interface DedupeResult {
  unique_jobs: JobPosting[];
  unique_count: number;
  conflicts: DedupeConflict[];
  skipped_no_id: number;
  missing_id_records: RawJobRecord[];
}

// ============================================================================
// ERROR TYPES
// ============================================================================

export class SafeStopError extends Error {
  constructor(
    public status: RunStatus,
    message: string
  ) {
    super(message);
    this.name = 'SafeStopError';
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}
