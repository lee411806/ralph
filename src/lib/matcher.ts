/**
 * Matcher module for MorningFit
 * Implements the rubric-based scoring system for job/resume matching
 * Rubric: Domain (30) + Stack (30) + Level (20) + Keyword (20) = 0-100 total
 *
 * In fixture mode: Deterministic rule-based scoring only (no Claude API calls)
 * In live mode: 1-pass rule score, then top-K LLM refinement
 */

import { isFixtureMode } from './fixture-loader';
import type { Resume, JobPosting, MatchResult, RubricScore, Verdict } from '../types/index';

const RUBRIC_MAX_SCORES = {
  domain: 30,
  stack: 30,
  level: 20,
  keyword: 20,
};

const TOTAL_MAX = 100;

/**
 * Score domain matching
 * Strategy: Soft boost (never 0, always at least 5)
 * Range: 5-30
 */
function scoreDomain(resume: Resume, job: JobPosting): number {
  const resumeDomains = resume.domains.map(d => d.toLowerCase());
  const jobDomains = job.domains.map(d => d.toLowerCase());

  // Count matches
  const matches = jobDomains.filter(jd =>
    resumeDomains.some(rd => rd.includes(jd) || jd.includes(rd))
  ).length;

  if (matches === 0) {
    return 5; // Soft boost: never 0
  }

  if (jobDomains.length === 0) {
    return 5;
  }

  const ratio = matches / jobDomains.length;
  return Math.ceil(5 + ratio * 25); // 5-30
}

/**
 * Score stack matching
 * Strategy: Intersection/Union ratio
 * Range: 0-30
 */
function scoreStack(resume: Resume, job: JobPosting): number {
  const resumeStacks = resume.skills.map(s => s.toLowerCase());
  const jobStacks = job.stack.map(s => s.toLowerCase());

  if (jobStacks.length === 0) {
    return 0; // No requirements specified
  }

  // Calculate intersection and union
  const intersection = jobStacks.filter(js =>
    resumeStacks.some(rs => rs.includes(js) || js.includes(rs))
  ).length;

  const union = new Set([...resumeStacks, ...jobStacks]).size;
  const ratio = union > 0 ? intersection / union : 0;

  // Map ratio to score: 0.0-0.3 -> 0-10, 0.3-0.6 -> 10-20, 0.6+ -> 20-30
  let score = 0;
  if (ratio >= 0.6) {
    score = 25 + Math.floor(ratio * 5);
  } else if (ratio >= 0.3) {
    score = 15 + Math.floor(ratio * 10);
  } else if (ratio > 0) {
    score = Math.floor(ratio * 15);
  }

  return Math.min(30, Math.max(0, score));
}

/**
 * Score level matching
 * Strategy: Match experience level to JD requirements
 * Range: 0-20
 */
function scoreLevel(resume: Resume, job: JobPosting): number {
  const resumeYears = resume.experience_years;
  const jobLevel = job.required_level?.toLowerCase() || '주니어';

  // Full match scenarios
  if (jobLevel.includes('신입') && resumeYears <= 1) {
    return 20;
  }
  if (jobLevel.includes('주니어') && resumeYears >= 0 && resumeYears <= 3) {
    return 20;
  }
  if (jobLevel.includes('시니어') && resumeYears >= 5) {
    return 20;
  }

  // Partial match (e.g., junior candidate applying to mid-level role)
  if (jobLevel.includes('시니어') && resumeYears >= 3 && resumeYears < 5) {
    return 15;
  }
  if (jobLevel.includes('주니어') && resumeYears > 3 && resumeYears <= 5) {
    return 15;
  }

  // Weak match
  if (jobLevel.includes('시니어') && resumeYears >= 1 && resumeYears < 3) {
    return 5;
  }

  // Default partial credit
  return 10;
}

/**
 * Score keyword matching
 * Strategy: Check presence of key technical keywords in both resume and JD
 * Range: 0-20
 */
function scoreKeyword(resume: Resume, job: JobPosting): number {
  const resumeKeywords = resume.skills.concat(resume.domains).map(k => k.toLowerCase());
  const jobText = job.raw_jd.toLowerCase();

  // Count how many resume keywords appear in job description
  const hits = resumeKeywords.filter(keyword =>
    jobText.includes(keyword.toLowerCase())
  ).length;

  if (resumeKeywords.length === 0) {
    return 0;
  }

  const ratio = hits / resumeKeywords.length;
  // Map ratio to score: 0.0 -> 0, 0.5 -> 10, 1.0 -> 20
  return Math.floor(ratio * 20);
}

/**
 * Generate rationale for match (fixture mode: generic, live mode: LLM-based)
 */
function generateRationale(
  resume: Resume,
  job: JobPosting,
  scores: RubricScore,
  verdict: Verdict
): string {
  if (verdict === 'strong-fit') {
    return (
      `Strong match: Your domain (${resume.domains.join(', ')}) aligns well with ` +
      `${job.company}'s ${job.title} role (${job.domains.join(', ')}). ` +
      `Stack overlap in ${job.stack.filter(s => resume.skills.includes(s)).slice(0, 3).join(', ')}. ` +
      `Experience level (${resume.experience_years}y) matches junior-friendly role.`
    );
  } else if (verdict === 'fit') {
    return (
      `Good match: Your background covers most required stacks (${job.stack.slice(0, 3).join(', ')}). ` +
      `Domain is partially aligned (you: ${resume.domains.join(', ')}, role: ${job.domains.join(', ')}). ` +
      `Worth exploring.`
    );
  } else if (verdict === 'weak-fit') {
    return (
      `Partial match: Some stack overlap but experience level or domain may not align perfectly. ` +
      `Could be worth applying if other factors attract you.`
    );
  } else {
    return (
      `Insufficient data: Could not extract enough information from job description to make a solid assessment. ` +
      `Consider reviewing the original posting.`
    );
  }
}

/**
 * Generate gaps for match
 */
function generateGaps(resume: Resume, job: JobPosting): string[] {
  const gaps: string[] = [];

  // Check for required stacks not in resume
  const requiredButMissing = job.stack.filter(
    s => !resume.skills.map(rs => rs.toLowerCase()).includes(s.toLowerCase())
  ).slice(0, 3);
  if (requiredButMissing.length > 0) {
    gaps.push(`Missing stacks: ${requiredButMissing.join(', ')}`);
  }

  // Check for domain mismatch
  const jobDomainsLower = job.domains.map(d => d.toLowerCase());
  const resumeDomainsLower = resume.domains.map(d => d.toLowerCase());
  const unrelatedDomains = jobDomainsLower.filter(
    jd => !resumeDomainsLower.some(rd => rd.includes(jd) || jd.includes(rd))
  );
  if (unrelatedDomains.length > 0) {
    gaps.push(`Unrelated domain: ${unrelatedDomains[0]} (you focus on ${resume.domains[0]})`);
  }

  // Check for seniority mismatch
  if (job.required_years && job.required_years > resume.experience_years + 1) {
    gaps.push(`Experience gap: role requires ${job.required_years}y, you have ${resume.experience_years}y`);
  }

  return gaps;
}

/**
 * Assign verdict based on total score
 */
function assignVerdict(totalScore: number): Verdict {
  if (totalScore >= 75) {
    return 'strong-fit';
  } else if (totalScore >= 55) {
    return 'fit';
  } else if (totalScore >= 40) {
    return 'weak-fit';
  } else {
    return 'insufficient-evidence';
  }
}

/**
 * Main Matcher class
 */
export class Matcher {
  /**
   * Score a single job posting against a resume
   */
  scoreJob(resume: Resume, job: JobPosting): MatchResult {
    // Calculate sub-scores
    const domain = scoreDomain(resume, job);
    const stack = scoreStack(resume, job);
    const level = scoreLevel(resume, job);
    const keyword = scoreKeyword(resume, job);

    const scores: RubricScore = {
      domain,
      stack,
      level,
      keyword,
    };

    // Floor score rule: if no stacks extracted, use floor
    if (job.stack.length === 0 && keyword === 0) {
      return {
        job_posting_id: job.id || 0,
        resume_id: resume.id || 0,
        scores: {
          domain: 5,
          stack: 0,
          level: 0,
          keyword: 0,
        },
        total_score: 5,
        verdict: 'insufficient-evidence',
        rationale:
          'Insufficient data in job description to assess match. ' +
          'Review the original posting for detailed requirements.',
        gaps: ['Unable to extract technical requirements from job description'],
      };
    }

    // Calculate total score
    const total_score = Math.min(
      TOTAL_MAX,
      domain + stack + level + keyword
    );

    // Assign verdict
    const verdict = assignVerdict(total_score);

    // Generate rationale and gaps
    const rationale = generateRationale(resume, job, scores, verdict);
    const gaps = generateGaps(resume, job);

    return {
      job_posting_id: job.id || 0,
      resume_id: resume.id || 0,
      scores,
      total_score,
      verdict,
      rationale,
      gaps,
    };
  }

  /**
   * Score a batch of jobs against a resume
   */
  batchScore(resume: Resume, jobs: JobPosting[]): MatchResult[] {
    return jobs.map(job => this.scoreJob(resume, job));
  }
}
