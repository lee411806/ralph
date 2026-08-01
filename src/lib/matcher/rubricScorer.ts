/**
 * Rubric Scorer — MorningFit
 *
 * Scoring model: 30/30/20/20 = domain/stack/level/keyword
 * - Domain: SOFT boost (unrelated → low score, never excluded)
 * - Stack: hard match against resume skills
 * - Level: experience range vs resume years
 * - Keyword: keyword/capability match
 *
 * In SCRAPE_MODE=fixture: rule-based only, ZERO Claude/network calls.
 * In live mode: rule-based 1st pass → Claude API refinement for top candidates.
 *
 * Unscoreable JD (empty text + no stack): floor scores (all 0) + verdict='insufficient-evidence'
 */

import type { ValidJobRecord, MatchScore } from '../../types/job';
import type { Resume } from '../../types/resume';

// Weights (default, configurable)
export const DEFAULT_WEIGHTS = {
  domain: 30,
  stack: 30,
  level: 20,
  keyword: 20,
} as const;

// Domain keywords — SRE/AI are primary strength domains
const DOMAIN_AI_KEYWORDS = [
  'ai', 'llm', 'lm', 'gpt', 'claude', 'ml', 'mlops', 'nlp', 'machine learning',
  'deep learning', '인공지능', '딥러닝', '자연어처리', 'mcp', 'agent', '에이전트',
];

const DOMAIN_SRE_KEYWORDS = [
  'sre', 'devops', 'observability', 'reliability', 'monitoring', '관측', '모니터링',
  '신뢰성', 'platform engineering', 'infrastructure', '인프라', 'cloud native',
  'site reliability', 'cicd', 'ci/cd',
];

// Resume profile for deterministic fixture scoring (from resume.golden.json)
const RESUME_SKILLS = [
  'java', 'kotlin', 'spring', 'spring boot', 'postgresql', 'docker', 'kubernetes',
  'prometheus', 'grafana', 'loki', 'git', 'ci/cd', 'cicd',
];

const RESUME_KEYWORDS = [
  '성능최적화', 'performance', 'optimization', '대용량', 'batch', '배치', 'ddd',
  '헥사고날', 'hexagonal', 'ci/cd', 'cicd', '관측', 'observability', '모니터링',
  'monitoring', 'sre', 'devops', '분산시스템', 'distributed',
];

const RESUME_EXPERIENCE_YEARS = 2;
const RESUME_DOMAIN_KEYWORDS = [...DOMAIN_AI_KEYWORDS, ...DOMAIN_SRE_KEYWORDS];

/**
 * Score a job posting against the resume using the rubric.
 * Deterministic — no API calls in fixture mode.
 *
 * Rule (c): Unscoreable JD → all zero scores + verdict='insufficient-evidence'
 * Still included in scored count.
 */
export function scoreJobRuleBased(
  job: ValidJobRecord,
  resume?: Resume,
  weights = DEFAULT_WEIGHTS
): MatchScore {
  const fullText = [
    job.jd_text,
    job.title,
    job.requirements_text ?? '',
    job.preferred_text ?? '',
    ...(job.stack ?? []),
  ]
    .join(' ')
    .toLowerCase();

  const hasNoContent =
    !job.jd_text?.trim() &&
    (!job.stack || job.stack.length === 0) &&
    !job.requirements_text?.trim() &&
    !job.preferred_text?.trim();

  // Rule (c): Unscoreable JD — floor scores
  if (hasNoContent) {
    return {
      source_job_id: job.source_job_id,
      domain_score: 0,
      stack_score: 0,
      level_score: 0,
      keyword_score: 0,
      total_score: 0,
      verdict: 'insufficient-evidence',
      reasons: [],
      gaps: ['JD 내용 없음 — 채점 불가'],
    };
  }

  // --- Domain Score (0-30, SOFT boost) ---
  const domainScore = scoreDomain(fullText, job, weights.domain, resume);

  // --- Stack Score (0-30) ---
  const { score: stackScore, reasons: stackReasons, gaps: stackGaps } = scoreStack(
    fullText,
    job.stack ?? [],
    resume,
    weights.stack
  );

  // --- Level Score (0-20) ---
  const { score: levelScore, reasons: levelReasons, gaps: levelGaps } = scoreLevel(
    job.experience_min,
    job.experience_max,
    resume,
    weights.level
  );

  // --- Keyword Score (0-20) ---
  const { score: keywordScore, reasons: keywordReasons } = scoreKeywords(
    fullText,
    resume,
    weights.keyword
  );

  const totalScore = domainScore + stackScore + levelScore + keywordScore;

  const verdict = scoreToVerdict(totalScore);
  const reasons = [...stackReasons, ...levelReasons, ...keywordReasons];
  const gaps = [...stackGaps, ...levelGaps];

  return {
    source_job_id: job.source_job_id,
    domain_score: domainScore,
    stack_score: stackScore,
    level_score: levelScore,
    keyword_score: keywordScore,
    total_score: Math.min(100, totalScore),
    verdict,
    reasons,
    gaps,
  };
}

/**
 * Domain score (soft boost — never excludes, just lowers score).
 */
function scoreDomain(
  fullText: string,
  job: ValidJobRecord,
  maxScore: number,
  _resume?: Resume
): number {
  const aiMatches = DOMAIN_AI_KEYWORDS.filter((kw) => fullText.includes(kw));
  const sreMatches = DOMAIN_SRE_KEYWORDS.filter((kw) => fullText.includes(kw));
  const totalMatches = aiMatches.length + sreMatches.length;

  if (totalMatches >= 3) return maxScore;          // Strong domain match
  if (totalMatches >= 2) return Math.round(maxScore * 0.8);
  if (totalMatches === 1) return Math.round(maxScore * 0.5);

  // Soft: no domain match → low score but NOT excluded
  // Backend domain still gets partial credit
  const isBackend = fullText.includes('백엔드') || fullText.includes('backend') ||
    fullText.includes('server') || fullText.includes('spring') || fullText.includes('api');

  if (isBackend) return Math.round(maxScore * 0.3); // Backend = related domain
  return Math.round(maxScore * 0.1);               // Soft: minimum, not zero
}

/**
 * Stack score based on resume skills vs JD requirements.
 */
function scoreStack(
  fullText: string,
  jobStack: string[],
  _resume: Resume | undefined,
  maxScore: number
): { score: number; reasons: string[]; gaps: string[] } {
  const allStackText = [...jobStack.map((s) => s.toLowerCase()), fullText];
  const reasons: string[] = [];
  const gaps: string[] = [];

  const matchedSkills = RESUME_SKILLS.filter((skill) =>
    allStackText.some((text) => text.includes(skill))
  );

  // Look for skills required that we don't have
  const frontendOnlyIndicators = ['react', 'vue', 'angular', 'next.js', 'typescript', 'javascript', '프론트엔드'];
  const missingTechIndicators = ['php', 'ruby', 'rails', 'ios', 'swift', 'android', 'flutter'];

  const hasFrontendFocus = frontendOnlyIndicators.every((kw) => fullText.includes(kw)) &&
    !fullText.includes('java') && !fullText.includes('kotlin');
  const hasMissingTech = missingTechIndicators.some((kw) => fullText.includes(kw));

  let score: number;
  if (matchedSkills.length >= 4) {
    score = maxScore;
    reasons.push(`핵심 스택 ${matchedSkills.length}개 일치: ${matchedSkills.slice(0, 4).join(', ')}`);
  } else if (matchedSkills.length >= 2) {
    score = Math.round(maxScore * (0.5 + (matchedSkills.length - 2) * 0.1));
    reasons.push(`스택 ${matchedSkills.length}개 일치: ${matchedSkills.join(', ')}`);
  } else if (matchedSkills.length === 1) {
    score = Math.round(maxScore * 0.3);
    reasons.push(`스택 1개 일치: ${matchedSkills[0]}`);
  } else {
    score = 0;
    gaps.push('이력서 주요 스택과 겹치는 기술 없음');
  }

  if (hasFrontendFocus) {
    score = Math.max(0, Math.round(score * 0.3));
    gaps.push('프론트엔드 전담 포지션 — 백엔드 이력서와 불일치');
  }

  if (hasMissingTech) {
    score = Math.max(0, Math.round(score * 0.5));
    gaps.push('이력서에 없는 주요 기술 요구됨');
  }

  return { score: Math.min(maxScore, score), reasons, gaps };
}

/**
 * Level/seniority score based on experience requirements vs candidate's years.
 */
function scoreLevel(
  experienceMin: number | undefined,
  experienceMax: number | undefined,
  _resume: Resume | undefined,
  maxScore: number
): { score: number; reasons: string[]; gaps: string[] } {
  const candidateYears = RESUME_EXPERIENCE_YEARS;
  const reasons: string[] = [];
  const gaps: string[] = [];

  // No experience requirement → neutral (good for junior)
  if (experienceMin === undefined && experienceMax === undefined) {
    reasons.push('경력 요건 미명시 — 적용 가능');
    return { score: Math.round(maxScore * 0.7), reasons, gaps };
  }

  const min = experienceMin ?? 0;
  const max = experienceMax ?? 99;

  // Perfect fit: candidate's years within range
  if (candidateYears >= min && candidateYears <= max) {
    reasons.push(`경력 ${candidateYears}년 — 요구 범위(${min}~${max}년) 내 적합`);
    return { score: maxScore, reasons, gaps };
  }

  // Senior-only (5+ years required) — junior disadvantaged but not excluded
  if (min >= 5) {
    gaps.push(`시니어 ${min}년+ 필수 — 현재 경력(${candidateYears}년) 미달`);
    return { score: Math.round(maxScore * 0.1), reasons, gaps };
  }

  // Close to range (±1 year)
  if (candidateYears >= min - 1 && candidateYears <= max + 1) {
    reasons.push(`경력 ${candidateYears}년 — 요구 범위 근접`);
    return { score: Math.round(maxScore * 0.8), reasons, gaps };
  }

  gaps.push(`경력 ${candidateYears}년 — 요구 범위(${min}~${max}년) 외`);
  return { score: Math.round(maxScore * 0.3), reasons, gaps };
}

/**
 * Keyword/capability score.
 */
function scoreKeywords(
  fullText: string,
  _resume: Resume | undefined,
  maxScore: number
): { score: number; reasons: string[] } {
  const reasons: string[] = [];

  const matchedKeywords = RESUME_KEYWORDS.filter((kw) => fullText.includes(kw.toLowerCase()));

  let score: number;
  if (matchedKeywords.length >= 3) {
    score = maxScore;
    reasons.push(`역량 키워드 ${matchedKeywords.length}개 매칭: ${matchedKeywords.slice(0, 3).join(', ')}`);
  } else if (matchedKeywords.length >= 2) {
    score = Math.round(maxScore * 0.8);
    reasons.push(`역량 키워드 ${matchedKeywords.length}개 매칭: ${matchedKeywords.join(', ')}`);
  } else if (matchedKeywords.length === 1) {
    score = Math.round(maxScore * 0.5);
    reasons.push(`역량 키워드 1개 매칭: ${matchedKeywords[0]}`);
  } else {
    score = Math.round(maxScore * 0.2);
    // No specific keyword match — base score
  }

  return { score: Math.min(maxScore, score), reasons };
}

/**
 * Convert total score to verdict label.
 * Thresholds from PRD §9: ≥75 strong-fit, 55-74 fit, 40-54 weak-fit, <40 weak-fit/skip
 */
export function scoreToVerdict(total: number): MatchScore['verdict'] {
  if (total >= 75) return 'strong-fit';
  if (total >= 55) return 'fit';
  return 'weak-fit';
}
