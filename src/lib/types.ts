/**
 * Core type definitions for MorningFit
 * Covers Resume, JobPosting, MatchResult, ApplicationStatus, Run, and scoring models
 */

// ============================================================================
// Resume Schema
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
// Job Posting Schema
// ============================================================================

export type JobPostingLevel = 'junior' | 'mid' | 'senior' | 'lead' | 'unknown';

export interface JobPosting {
  id?: number;
  source_job_id: string; // Unique constraint
  title: string;
  company: string;
  jd_text: string; // Full job description text
  wanted_url: string;
  stacks: string[]; // Technologies/skills required
  domains: string[]; // Domain areas (e.g., "AI", "SRE")
  level: JobPostingLevel;
  created_at?: Date;
  updated_at?: Date;
}

// ============================================================================
// Rubric Scoring Schema
// ============================================================================

export interface RubricScore {
  domain_score: number; // 0-100: Overlap between resume.domains and job.domains
  stack_score: number; // 0-100: Overlap between resume.skills and job.stacks
  level_score: number; // 0-100: Resume experience matches job level
  keyword_score: number; // 0-100: Custom keywords from resume found in JD
}

export type MatchVerdict = 'strong-fit' | 'fit' | 'weak-fit' | 'insufficient-evidence';

export interface MatchResult {
  id?: number;
  jobPosting_id: number;
  resume_id: number;
  domain_score: number; // 0-100
  stack_score: number; // 0-100
  level_score: number; // 0-100
  keyword_score: number; // 0-100
  total_score: number; // Weighted average
  verdict: MatchVerdict;
  rationale: string; // Explanation from Claude
  gaps: string[]; // Skills/experience gaps
  created_at?: Date;
  updated_at?: Date;
}

// ============================================================================
// Application Status Schema
// ============================================================================

export type ApplicationStatusEnum = 'new' | 'interest' | 'applied' | 'skip' | 'pending';

export interface ApplicationStatus {
  id?: number;
  jobPosting_id: number;
  status: ApplicationStatusEnum;
  created_at?: Date;
  updated_at?: Date;
}

// ============================================================================
// Run Schema (pipeline execution tracking)
// ============================================================================

export type RunStatus = 'running' | 'done' | 'safestop';

export interface Run {
  id?: number;
  status: RunStatus;
  raw_count: number; // Total records from Wanted scrape
  unique_count: number; // After dedup
  scored_count: number; // After scoring
  created_at?: Date;
  updated_at?: Date;
}

// ============================================================================
// Deduplication Result Schema
// ============================================================================

export interface ConflictRecord {
  id: string;
  first: JobPosting;
  duplicate: JobPosting;
}

export interface DedupeResult {
  original_count: number;
  unique_count: number;
  conflicts: ConflictRecord[];
}

// ============================================================================
// API Response Wrapper
// ============================================================================

export interface ApiErrorDetail {
  code: string;
  message: string;
}

export interface ApiResponse<T = any> {
  ok: boolean;
  data?: T;
  error?: ApiErrorDetail;
}

// ============================================================================
// Wanted raw record (before processing)
// ============================================================================

export interface WantedRawRecord {
  source_job_id?: string; // May be missing (test dedup rules)
  title: string;
  company: string;
  jd_text: string;
  wanted_url: string;
  stacks?: string[];
  domains?: string[];
  [key: string]: any; // Allow extra fields from Wanted API
}
