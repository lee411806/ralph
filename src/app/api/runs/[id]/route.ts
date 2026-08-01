import { NextRequest, NextResponse } from 'next/server';
import { isFixtureMode } from '@/lib/fixture-loader';

const STUB_RUNS: Record<number, object> = {
  1: {
    id: 1,
    status: 'done',
    started_at: '2026-08-01T02:00:00Z',
    finished_at: '2026-08-01T03:30:00Z',
    raw_count: 50,
    unique_count: 47,
    scored_count: 47,
    error_msg: null,
  },
  2: {
    id: 2,
    status: 'safestop',
    started_at: '2026-07-31T02:00:00Z',
    finished_at: null,
    raw_count: 23,
    unique_count: 20,
    scored_count: 0,
    error_msg: 'Session expired',
  },
};

/**
 * GET /api/runs/[id]
 * Returns a single run by ID
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const numId = parseInt(id, 10);

    if (isFixtureMode()) {
      const run = STUB_RUNS[numId];
      if (!run) {
        return NextResponse.json(
          { ok: false, error: { code: 'E_NOT_FOUND', message: `Run ${id} not found` } },
          { status: 404 }
        );
      }
      return NextResponse.json({ ok: true, data: run });
    }

    // Live mode — not yet implemented
    return NextResponse.json(
      { ok: false, error: { code: 'E_NOT_IMPLEMENTED', message: 'Run detail not implemented in live mode yet' } },
      { status: 501 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { ok: false, error: { code: 'E_RUN_GET', message } },
      { status: 500 }
    );
  }
}
