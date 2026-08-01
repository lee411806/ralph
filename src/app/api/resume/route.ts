import { NextRequest, NextResponse } from 'next/server';
import { isFixtureMode, loadResumeFromFixture } from '@/lib/fixture-loader';
import {
  ingestResumeFromManualInput,
  ManualResumeError,
  MANUAL_RESUME_ERROR,
  ManualResumeInput,
} from '@/lib/manual-resume-ingester';

/**
 * GET /api/resume
 * Retrieve the current resume profile
 * In fixture mode: returns fixtures/resume.golden.json
 * In live mode: would return from database
 */
export async function GET(req: NextRequest) {
  try {
    if (isFixtureMode()) {
      // In fixture mode, load from golden.json
      const resume = await loadResumeFromFixture();
      return NextResponse.json({
        ok: true,
        data: resume,
      });
    }

    // In live mode, would fetch from database
    // For now, return empty
    return NextResponse.json({
      ok: true,
      data: null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'E_FETCH_RESUME',
          message,
        },
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/resume
 * AC 5.3 — Manual Resume Ingestion (form-submission surface)
 *
 * Collects a resume manually (not from Notion) and returns a typed Resume.
 * The parsing/normalization/validation is delegated to
 * {@link ingestResumeFromManualInput} so the form flow, CLI prompts, and any
 * other manual-input surface all share one implementation.
 *
 * For Notion import, use POST /api/resume/import instead.
 *
 * Request formats:
 * 1. JSON body:
 *    { "name": string, "email": string, "phone"?: string, "position": string,
 *      "experience_years": number, "summary"?: string,
 *      "skills": string[] | "a, b, c", "domains": string[] | "x, y" }
 * 2. Form-encoded (application/x-www-form-urlencoded):
 *    name=John&email=...&position=...&experience_years=3&skills=TS,Node&domains=Backend
 *
 * Response:
 *   { "ok": true,  "data": { ...Resume } }
 *   { "ok": false, "error": { "code": string, "message": string } }
 */
export async function POST(req: NextRequest) {
  // Hard rule: fixture/acceptance mode disables manual input.
  if (isFixtureMode()) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'E_FIXTURE_MODE',
          message: 'Resume creation not available in fixture mode',
        },
      },
      { status: 400 }
    );
  }

  try {
    const body = await parseRequestBody(req);
    const resume = ingestResumeFromManualInput(body);

    // In live mode, this is where the resume would be persisted (Prisma).
    // The Resume is returned to the caller; it is never transmitted externally.
    return NextResponse.json({
      ok: true,
      data: {
        id: 1,
        ...resume,
      },
    });
  } catch (error) {
    if (error instanceof ManualResumeError) {
      const code =
        error.code === MANUAL_RESUME_ERROR.FIXTURE_DISABLED
          ? 'E_FIXTURE_MODE'
          : 'E_VALIDATION';
      return NextResponse.json(
        {
          ok: false,
          error: { code, message: error.message },
        },
        { status: 400 }
      );
    }

    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'E_POST_RESUME',
          message,
        },
      },
      { status: 500 }
    );
  }
}

/**
 * Parse the request body into a plain manual-input object, supporting JSON and
 * form-encoded submissions (falling back to form parsing when JSON fails).
 */
async function parseRequestBody(req: NextRequest): Promise<ManualResumeInput> {
  const contentType = req.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    return (await req.json()) as ManualResumeInput;
  }

  if (contentType.includes('application/x-www-form-urlencoded')) {
    return formDataToObject(await req.formData());
  }

  try {
    return (await req.json()) as ManualResumeInput;
  } catch {
    return formDataToObject(await req.formData());
  }
}

/** Flatten a FormData instance into a plain key/value object. */
function formDataToObject(formData: FormData): ManualResumeInput {
  const body: ManualResumeInput = {};
  for (const [key, value] of Array.from(formData.entries())) {
    body[key] = value;
  }
  return body;
}
