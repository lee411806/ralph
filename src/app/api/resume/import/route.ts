import { NextRequest, NextResponse } from 'next/server';
import { isFixtureMode } from '@/lib/fixture-loader';
import { ingestResumeFromNotion } from '@/lib/notion-resume-ingester';
import { isValidResume } from '@/types/resume';

export const runtime = 'nodejs';

/**
 * POST /api/resume/import
 * Import resume from Notion URL
 *
 * Request body:
 * {
 *   "notionUrl": "https://www.notion.so/..." or "abc123def456..."
 * }
 *
 * Response:
 * {
 *   "ok": boolean,
 *   "data": { Resume object },
 *   "error": { "code": string, "message": string }
 * }
 */
export async function POST(req: NextRequest) {
  try {
    // In fixture mode, Notion import is disabled
    if (isFixtureMode()) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'E_FIXTURE_MODE',
            message: 'Resume import from Notion is not available in fixture mode. Use fixtures/resume.golden.json.',
          },
        },
        { status: 400 }
      );
    }

    const body = await req.json();
    const { notionUrl } = body;

    if (!notionUrl || typeof notionUrl !== 'string' || !notionUrl.trim()) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'E_VALIDATION',
            message: 'Missing required field: notionUrl',
          },
        },
        { status: 400 }
      );
    }

    // Ingest resume from Notion
    const resume = await ingestResumeFromNotion(notionUrl.trim());

    // Validate the parsed resume
    if (!isValidResume(resume)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'E_RESUME_INVALID',
            message: 'Parsed resume does not match required schema',
          },
        },
        { status: 400 }
      );
    }

    // Return the typed Resume object
    return NextResponse.json({
      ok: true,
      data: resume,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    // Determine error code from message
    let errorCode = 'E_IMPORT_FAILED';
    let httpStatus = 500;

    if (message.includes('E_NOTION_FETCH')) {
      errorCode = 'E_NOTION_FETCH';
      httpStatus = 400;
    } else if (message.includes('E_NOTION_VALIDATION')) {
      errorCode = 'E_NOTION_VALIDATION';
      httpStatus = 400;
    } else if (message.includes('E_NOTION_TEST')) {
      errorCode = 'E_NOTION_TEST';
      httpStatus = 400;
    } else if (message.includes('NOTION_API_KEY')) {
      errorCode = 'E_NOTION_CONFIG';
      httpStatus = 500;
    }

    console.error(`[/api/resume/import] ${errorCode}: ${message}`);

    return NextResponse.json(
      {
        ok: false,
        error: {
          code: errorCode,
          message: message.replace(/^E_[A-Z_]+: /, ''),
        },
      },
      { status: httpStatus }
    );
  }
}
