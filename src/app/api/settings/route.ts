import { NextRequest, NextResponse } from 'next/server';
import { isFixtureMode } from '@/lib/fixture-loader';

// In-memory settings store (resets on server restart)
// In live mode this would be backed by a database
let currentSettings = {
  target_url: 'https://www.wanted.co.kr/wdlist/518?years=0&years=3',
  rubric_weights: {
    domain: 30,
    stack: 30,
    level: 20,
    keyword: 20,
  },
  polite_delay_ms: 2000,
  max_scroll_retries: 3,
};

/**
 * GET /api/settings
 * Returns current settings
 */
export async function GET(_req: NextRequest) {
  try {
    return NextResponse.json({ ok: true, data: currentSettings });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { ok: false, error: { code: 'E_SETTINGS_GET', message } },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/settings
 * Updates settings
 */
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();

    // Validate rubric weights sum to 100 if provided
    if (body.rubric_weights) {
      const { domain = 0, stack = 0, level = 0, keyword = 0 } = body.rubric_weights;
      const sum = domain + stack + level + keyword;
      if (sum !== 100) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: 'E_VALIDATION',
              message: `Rubric weights must sum to 100, got ${sum}`,
            },
          },
          { status: 400 }
        );
      }
    }

    // Merge into current settings
    currentSettings = {
      ...currentSettings,
      ...body,
      rubric_weights: {
        ...currentSettings.rubric_weights,
        ...(body.rubric_weights || {}),
      },
    };

    return NextResponse.json({ ok: true, data: currentSettings });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { ok: false, error: { code: 'E_SETTINGS_PUT', message } },
      { status: 500 }
    );
  }
}
