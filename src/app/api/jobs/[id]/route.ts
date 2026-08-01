import { NextRequest, NextResponse } from 'next/server';
import { isFixtureMode, loadResumeFromFixture } from '@/lib/fixture-loader';
import { Scraper } from '@/lib/scraper';
import { JobParser } from '@/lib/parser';
import { Matcher } from '@/lib/matcher';

/**
 * GET /api/jobs/[id]
 * Returns a specific job with match data
 * In fixture mode: runs the full pipeline and returns job at the given index
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const idx = parseInt(id, 10);

    if (isNaN(idx)) {
      return NextResponse.json(
        { ok: false, error: { code: 'E_INVALID_ID', message: 'Job ID must be a number' } },
        { status: 400 }
      );
    }

    if (isFixtureMode()) {
      // Load resume
      const resume = await loadResumeFromFixture();

      // Load and scrape jobs
      const scraper = new Scraper();
      const scrapedJobs = await scraper.scrapeJobs();

      // Parse and deduplicate
      const parser = new JobParser();
      const dedupeResult = parser.parseAndDeduplicate(scrapedJobs.jobs);

      if (idx < 0 || idx >= dedupeResult.unique_jobs.length) {
        return NextResponse.json(
          { ok: false, error: { code: 'E_NOT_FOUND', message: `Job ${id} not found` } },
          { status: 404 }
        );
      }

      // Score all jobs and return the specific one
      const matcher = new Matcher();
      const matchResults = matcher.batchScore(resume, dedupeResult.unique_jobs);

      const job = dedupeResult.unique_jobs[idx];
      const match = matchResults[idx];

      return NextResponse.json({
        ok: true,
        data: {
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
        },
      });
    }

    // Live mode — not yet implemented
    return NextResponse.json(
      { ok: false, error: { code: 'E_NOT_IMPLEMENTED', message: 'Job detail not implemented in live mode yet' } },
      { status: 501 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[API /jobs/[id]]', message);
    return NextResponse.json(
      { ok: false, error: { code: 'E_JOB_GET', message } },
      { status: 500 }
    );
  }
}
