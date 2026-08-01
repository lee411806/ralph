import { NextRequest, NextResponse } from 'next/server';
import { isFixtureMode } from '@/lib/fixture-loader';

const STUB_RUNS = [
  {
    id: 1,
    status: 'done',
    started_at: '2026-08-01T02:00:00Z',
    finished_at: '2026-08-01T03:30:00Z',
    raw_count: 50,
    unique_count: 47,
    scored_count: 47,
    error_msg: null,
  },
  {
    id: 2,
    status: 'safestop',
    started_at: '2026-07-31T02:00:00Z',
    finished_at: null,
    raw_count: 23,
    unique_count: 20,
    scored_count: 0,
    error_msg: 'Session expired',
  },
];

/**
 * GET /api/runs
 * Returns list of past runs
 */
export async function GET(_req: NextRequest) {
  try {
    if (isFixtureMode()) {
      return NextResponse.json({ ok: true, data: STUB_RUNS });
    }

    // Live mode — not yet implemented
    return NextResponse.json(
      { ok: false, error: { code: 'E_NOT_IMPLEMENTED', message: 'Runs list not implemented in live mode yet' } },
      { status: 501 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { ok: false, error: { code: 'E_RUNS_LIST', message } },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs
 * Creates a new run (stub)
 */
export async function POST(_req: NextRequest) {
  try {
    if (isFixtureMode()) {
      return NextResponse.json(
        { ok: false, error: { code: 'E_FIXTURE_MODE', message: 'Run creation not available in fixture mode' } },
        { status: 400 }
      );
    }

    // Live mode stub — would trigger the pipeline
    const newRun = {
      id: Date.now(),
      status: 'running',
      started_at: new Date().toISOString(),
      finished_at: null,
      raw_count: 0,
      unique_count: 0,
      scored_count: 0,
      error_msg: null,
    };

    return NextResponse.json({ ok: true, data: newRun }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { ok: false, error: { code: 'E_RUNS_CREATE', message } },
      { status: 500 }
    );
  }
}
