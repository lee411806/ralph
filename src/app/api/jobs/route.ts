import { NextRequest, NextResponse } from 'next/server';
import { Scraper } from '@/lib/scraper';
import { JobParser } from '@/lib/parser';
import { Matcher } from '@/lib/matcher';
import { loadResumeFromFixture, isFixtureMode } from '@/lib/fixture-loader';

/**
 * GET /api/jobs
 * Returns paginated job postings with match scores
 * Query params:
 *   - sort: 'score' (default) or 'recent'
 *   - verdict: comma-separated (strong-fit, fit, weak-fit, insufficient-evidence)
 *   - status: comma-separated (new, interest, applied, excluded, pending)
 *   - page: page number (default 1)
 *   - pageSize: results per page (default 20)
 */
export async function GET(req: NextRequest) {
  try {
    // Parse query parameters
    const searchParams = req.nextUrl.searchParams;
    const sort = searchParams.get('sort') || 'score';
    const verdictFilter = searchParams.get('verdict')?.split(',') || [];
    const statusFilter = searchParams.get('status')?.split(',') || [];
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const pageSize = Math.max(1, parseInt(searchParams.get('pageSize') || '20', 10));

    // Only fixture mode is supported for acceptance testing
    if (!isFixtureMode()) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'E_NOT_IMPLEMENTED',
            message: 'Jobs endpoint not implemented in live mode yet',
          },
        },
        { status: 501 }
      );
    }

    // Load resume
    const resume = await loadResumeFromFixture();

    // Load and scrape jobs
    const scraper = new Scraper();
    const scrapedJobs = await scraper.scrapeJobs();

    // Parse and deduplicate
    const parser = new JobParser();
    const dedupeResult = parser.parseAndDeduplicate(scrapedJobs.jobs);

    // Score all jobs
    const matcher = new Matcher();
    const matchResults = matcher.batchScore(resume, dedupeResult.unique_jobs);

    // Format results as jobs with scores
    const jobsWithScores = dedupeResult.unique_jobs.map((job, idx) => {
      const match = matchResults[idx];
      return {
        id: idx,
        source_job_id: job.source_job_id,
        title: job.title,
        company: job.company,
        stack: job.stack,
        domains: job.domains,
        wanted_url: job.wanted_url,
        score: match.total_score,
        verdict: match.verdict,
        rationale: match.rationale,
        gaps: match.gaps,
        scores: match.scores,
        status: 'new',
      };
    });

    // Apply filters
    let filtered = jobsWithScores;

    if (verdictFilter.length > 0) {
      filtered = filtered.filter(j => verdictFilter.includes(j.verdict));
    }

    if (statusFilter.length > 0) {
      filtered = filtered.filter(j => statusFilter.includes(j.status));
    }

    // Sort
    if (sort === 'score') {
      filtered.sort((a, b) => b.score - a.score);
    } else if (sort === 'recent') {
      // Reverse order (assuming newer jobs are at the end)
      filtered.reverse();
    }

    // Paginate
    const total = filtered.length;
    const startIdx = (page - 1) * pageSize;
    const endIdx = startIdx + pageSize;
    const results = filtered.slice(startIdx, endIdx);

    return NextResponse.json({
      ok: true,
      data: results,
      total,
      page,
      pageSize,
      resumeName: resume.name,
      resumeSkills: resume.skills,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[API /jobs]', message);

    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'E_JOBS_LIST',
          message,
        },
      },
      { status: 500 }
    );
  }
}
