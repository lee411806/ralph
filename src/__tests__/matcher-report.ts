/**
 * Matcher (F4) Full Report
 * Scores all 47 jobs and generates a detailed report
 */

import { loadResumeFromFixture, isFixtureMode } from '../lib/fixture-loader';
import { loadFixtureJobs } from '../lib/scraper/fixtureJobLoader';
import { processRawJobs } from '../lib/scraper/jdParser';
import { scoreJobRuleBased } from '../lib/matcher/rubricScorer';
import type { WantedRawRecord } from '../lib/types';

async function generateReport(): Promise<void> {
  console.log('='.repeat(80));
  console.log('MorningFit Matcher (F4) - Full Report');
  console.log('='.repeat(80));
  console.log();

  try {
    if (!isFixtureMode()) {
      throw new Error('FAIL: SCRAPE_MODE must be set to "fixture"');
    }

    // Load resume
    const resume = await loadResumeFromFixture();
    console.log(`Resume: ${resume.name}`);
    console.log(`  Position: ${resume.position}`);
    console.log(`  Experience: ${resume.experience_years} years`);
    console.log(`  Domains: ${resume.domains.join(', ')}`);
    console.log(`  Skills: ${resume.skills.join(', ')}`);
    console.log();

    // Load and process jobs
    const rawRecords: WantedRawRecord[] = loadFixtureJobs();
    const { dedupeResult } = processRawJobs(rawRecords);
    const uniqueJobs = dedupeResult.unique;

    // Score all jobs
    const scores = uniqueJobs.map((job, idx) => {
      const score = scoreJobRuleBased(job, resume);
      return { index: idx + 1, jobId: job.source_job_id, title: job.title, company: job.company, ...score };
    });

    // Sort by total_score descending
    const sorted = [...scores].sort((a, b) => b.total_score - a.total_score);

    // Generate verdict distribution
    const verdictCounts = {
      'strong-fit': scores.filter(s => s.verdict === 'strong-fit').length,
      'fit': scores.filter(s => s.verdict === 'fit').length,
      'weak-fit': scores.filter(s => s.verdict === 'weak-fit').length,
      'insufficient-evidence': scores.filter(s => s.verdict === 'insufficient-evidence').length,
    };

    console.log('SCORING RESULTS');
    console.log('='.repeat(80));
    console.log(`Total jobs scored: ${scores.length}`);
    console.log();
    console.log('Verdict Distribution:');
    Object.entries(verdictCounts).forEach(([v, c]) => {
      console.log(`  ${v.padEnd(20)}: ${c.toString().padStart(2)}`);
    });
    console.log();

    // Score distribution statistics
    const scoreValues = scores.map(s => s.total_score);
    const avgScore = scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length;
    const maxScore = Math.max(...scoreValues);
    const minScore = Math.min(...scoreValues);

    console.log('Score Statistics:');
    console.log(`  Max: ${maxScore}`);
    console.log(`  Min: ${minScore}`);
    console.log(`  Avg: ${avgScore.toFixed(1)}`);
    console.log();

    // Top 10 jobs
    console.log('TOP 10 JOBS (by total score)');
    console.log('='.repeat(80));
    console.log(
      'Rank | ID     | Score | Verdict            | Domain | Stack | Level | Keyword | Title (first 40 chars)'
    );
    console.log('-'.repeat(80));

    sorted.slice(0, 10).forEach((score, idx) => {
      const titleTrunc = score.title.length > 40 ? score.title.substring(0, 37) + '...' : score.title;
      console.log(
        `${String(idx + 1).padStart(4)} | ${score.jobId.padEnd(6)} | ${String(score.total_score).padStart(5)} | ` +
        `${score.verdict.padEnd(18)} | ${String(score.domain_score).padStart(6)} | ${String(score.stack_score).padStart(5)} | ` +
        `${String(score.level_score).padStart(5)} | ${String(score.keyword_score).padStart(7)} | ${titleTrunc}`
      );
    });
    console.log();

    // Bottom 10 jobs
    console.log('BOTTOM 10 JOBS (by total score)');
    console.log('='.repeat(80));
    console.log(
      'Rank | ID     | Score | Verdict            | Domain | Stack | Level | Keyword | Title (first 40 chars)'
    );
    console.log('-'.repeat(80));

    sorted.slice(-10).reverse().forEach((score, idx) => {
      const titleTrunc = score.title.length > 40 ? score.title.substring(0, 37) + '...' : score.title;
      const rankFromEnd = sorted.length - (10 - idx);
      console.log(
        `${String(rankFromEnd).padStart(4)} | ${score.jobId.padEnd(6)} | ${String(score.total_score).padStart(5)} | ` +
        `${score.verdict.padEnd(18)} | ${String(score.domain_score).padStart(6)} | ${String(score.stack_score).padStart(5)} | ` +
        `${String(score.level_score).padStart(5)} | ${String(score.keyword_score).padStart(7)} | ${titleTrunc}`
      );
    });
    console.log();

    // All jobs table (full report)
    console.log('ALL 47 JOBS (sorted by score)');
    console.log('='.repeat(80));
    console.log(
      'Rank | ID     | Score | Verdict            | Domain | Stack | Level | Keyword | Title (first 40 chars)'
    );
    console.log('-'.repeat(80));

    sorted.forEach((score, idx) => {
      const titleTrunc = score.title.length > 40 ? score.title.substring(0, 37) + '...' : score.title;
      console.log(
        `${String(idx + 1).padStart(4)} | ${score.jobId.padEnd(6)} | ${String(score.total_score).padStart(5)} | ` +
        `${score.verdict.padEnd(18)} | ${String(score.domain_score).padStart(6)} | ${String(score.stack_score).padStart(5)} | ` +
        `${String(score.level_score).padStart(5)} | ${String(score.keyword_score).padStart(7)} | ${titleTrunc}`
      );
    });
    console.log();

    console.log('='.repeat(80));
    console.log(`✅ PASS acceptance: ${rawRecords.length}→${uniqueJobs.length} scored=${uniqueJobs.length}`);
    console.log('='.repeat(80));

    process.exit(0);
  } catch (err) {
    console.error('❌ FAIL');
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

generateReport().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
