/**
 * JD Parser module for MorningFit
 * Parses raw job postings into structured JobPosting entities
 * Handles deduplication using source_job_id
 */

import type { RawJobRecord, JobPosting, DedupeResult, DedupeConflict } from '../types/index';

// Common technology stacks for extraction
const TECH_STACKS = [
  // Languages
  'Java', 'Kotlin', 'Python', 'JavaScript', 'TypeScript', 'Go', 'Rust', 'C++', 'C#', 'PHP', 'Ruby',
  // Frameworks & Libraries
  'Spring', 'Spring Boot', 'Spring Cloud', 'Django', 'FastAPI', 'Express', 'NestJS', 'Next.js', 'React', 'Vue.js', 'Angular',
  // Databases
  'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Cassandra', 'DynamoDB', 'Oracle', 'SQLServer',
  // Infrastructure & DevOps
  'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'Terraform', 'Ansible', 'Jenkins', 'GitLab CI', 'GitHub Actions',
  // Observability
  'Prometheus', 'Grafana', 'ELK', 'Loki', 'Jaeger', 'DataDog', 'New Relic',
  // Message Queues
  'Kafka', 'RabbitMQ', 'NATS', 'ActiveMQ', 'SQS',
  // Other
  'Git', 'Linux', 'CI/CD', 'GraphQL', 'REST', 'gRPC', 'Microservices', 'Serverless',
];

const DOMAIN_KEYWORDS: Record<string, string[]> = {
  'AI/LLM': ['AI', 'LLM', '머신러닝', 'machine learning', 'deep learning', 'neural', 'GPT', 'transformer', 'NLP', 'CV', '이미지'],
  'SRE/DevOps': ['SRE', 'DevOps', '관측성', 'observability', 'monitoring', '모니터링', '인프라', 'infrastructure', 'reliability'],
  'Observability': ['관측', 'observability', 'monitoring', '모니터링', 'logging', 'tracing', '추적', 'metrics', '메트릭'],
  'Backend': ['백엔드', 'backend', 'server', '서버', 'API', 'microservice'],
  'Frontend': ['프론트엔드', 'frontend', '웹', 'web', 'UI', 'UX'],
  'Mobile': ['모바일', 'mobile', 'iOS', 'Android', 'native'],
  'Data': ['데이터', 'data', 'analytics', 'Spark', 'Hadoop', 'warehouse'],
};

const LEVEL_KEYWORDS: Record<string, string[]> = {
  '신입': ['신입', 'entry-level', 'junior', 'fresh graduate'],
  '주니어': ['주니어', 'junior', '1-3년', '0-3년', 'early career'],
  '시니어': ['시니어', 'senior', 'lead', '리드', '5년', '10년'],
};

/**
 * Extract technologies from JD text
 */
function extractStacks(jdText: string): string[] {
  const found = new Set<string>();
  const lowerText = jdText.toLowerCase();

  for (const stack of TECH_STACKS) {
    if (lowerText.includes(stack.toLowerCase())) {
      found.add(stack);
    }
  }

  return Array.from(found);
}

/**
 * Extract domains/categories from JD text
 */
function extractDomains(jdText: string): string[] {
  const found = new Set<string>();
  const lowerText = jdText.toLowerCase();

  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
    for (const keyword of keywords) {
      if (lowerText.includes(keyword.toLowerCase())) {
        found.add(domain);
        break;
      }
    }
  }

  // Default to Backend if no specific domain found
  if (found.size === 0) {
    found.add('Backend');
  }

  return Array.from(found);
}

/**
 * Extract required experience level from JD text
 */
function extractLevel(jdText: string): string {
  const lowerText = jdText.toLowerCase();

  for (const [level, keywords] of Object.entries(LEVEL_KEYWORDS)) {
    for (const keyword of keywords) {
      if (lowerText.includes(keyword.toLowerCase())) {
        return level;
      }
    }
  }

  // Default
  return '주니어';
}

/**
 * Extract years of experience requirement from JD text
 */
function extractYears(jdText: string): number | undefined {
  // Look for patterns like "3년", "3년 이상", "경력 3년"
  const patterns = [
    /(\d+)\s*년\s*이상/,
    /(\d+)\s*년\s*경력/,
    /경력\s*(\d+)\s*년/,
    /(\d+)-(\d+)\s*년/,
  ];

  for (const pattern of patterns) {
    const match = jdText.match(pattern);
    if (match) {
      // Return the first captured group (minimum years)
      return parseInt(match[1], 10);
    }
  }

  return undefined;
}

/**
 * Parse a raw job record into a structured JobPosting
 */
export function parseJobPosting(raw: RawJobRecord): JobPosting {
  const jdText = raw.jd_text || '';
  return {
    source: 'wanted',
    source_job_id: raw.source_job_id || '',
    title: raw.title || '',
    company: raw.company || '',
    wanted_url: raw.wanted_url || '',
    stack: extractStacks(jdText),
    domains: extractDomains(jdText),
    required_level: extractLevel(jdText),
    required_years: extractYears(jdText),
    raw_jd: jdText,
    scraped_at: new Date(),
  };
}

/**
 * Deduplicate job postings by source_job_id
 * Rules:
 * (a) Missing source_job_id: Filter out BEFORE dedup (not counted in totals)
 * (b) Conflicting duplicate (same id, different fields): Keep first-seen, log warn
 * (c) Unscoreable (no stacks/keywords): Keep with floor scores
 */
export function deduplicateJobs(rawJobs: RawJobRecord[]): DedupeResult {
  const conflicts: DedupeConflict[] = [];
  const jobsWithId: RawJobRecord[] = [];
  const missingIdRecords: RawJobRecord[] = [];
  const seenIds = new Map<string, JobPosting>();

  // Step 1: Filter out records with missing source_job_id
  for (const job of rawJobs) {
    if (!job.source_job_id || !job.source_job_id.trim()) {
      missingIdRecords.push(job);
      console.warn(`[Dedup] Skipping record with missing source_job_id: ${job.title}`);
    } else {
      jobsWithId.push(job);
    }
  }

  // Step 2: Deduplicate by source_job_id, keeping first-seen on conflict
  for (const job of jobsWithId) {
    const id = job.source_job_id!;
    const parsed = parseJobPosting(job);

    if (seenIds.has(id)) {
      // Conflict: same ID, different content
      const existing = seenIds.get(id)!;
      conflicts.push({
        source_job_id: id,
        first_fields: {
          title: existing.title,
          company: existing.company,
        },
        conflicting_fields: {
          title: parsed.title,
          company: parsed.company,
        },
      });
      console.warn(
        `[Dedup] Conflict detected for source_job_id=${id}: ` +
        `first="${existing.title}" vs "${parsed.title}", keeping first-seen`
      );
    } else {
      seenIds.set(id, parsed);
    }
  }

  // Collect unique jobs
  const unique_jobs = Array.from(seenIds.values());

  return {
    unique_jobs,
    unique_count: unique_jobs.length,
    conflicts,
    skipped_no_id: missingIdRecords.length,
    missing_id_records: missingIdRecords,
  };
}

/**
 * Parser class for batch operations
 */
export class JobParser {
  /**
   * Parse and deduplicate a batch of raw job records
   */
  parseAndDeduplicate(rawJobs: RawJobRecord[]): DedupeResult {
    return deduplicateJobs(rawJobs);
  }

  /**
   * Parse a single job record
   */
  parseJob(raw: RawJobRecord): JobPosting {
    return parseJobPosting(raw);
  }
}
