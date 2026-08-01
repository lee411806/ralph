/**
 * Manual resume ingester (AC 5.3)
 *
 * Fallback resume-ingestion path used in live/product mode (SCRAPE_MODE !==
 * 'fixture') when the Notion integration is absent or bypassed. It collects raw
 * resume data from a manual-input surface — an HTML form submission, a JSON API
 * body, CLI prompt answers, or any equivalent interface — normalizes it,
 * validates it against the Resume schema, and returns a typed Resume object.
 *
 * Hard rule (권한정책): in fixture/acceptance mode the manual-input path is
 * disabled. The acceptance run loads fixtures/resume.golden.json directly and
 * never touches Notion, the manual form, or the Prisma Resume table, so this
 * module refuses to run and performs no work when SCRAPE_MODE=fixture.
 *
 * The resume never leaves the machine here: this function only reads the
 * caller-supplied input and returns a typed object. No network calls, no
 * external transmission — consistent with the "이력서 외부전송 금지" hard rule.
 */

import { Resume, isValidResume } from '../types/resume';
import { isFixtureMode } from './fixture-loader';

/** Stable machine-readable error codes surfaced by the manual ingestion flow. */
export const MANUAL_RESUME_ERROR = {
  /** Raised when manual input is attempted while in fixture/acceptance mode. */
  FIXTURE_DISABLED: 'E_MANUAL_FIXTURE_DISABLED',
  /** Raised when the collected data fails Resume-schema validation. */
  VALIDATION: 'E_MANUAL_VALIDATION',
} as const;

/** Typed error carrying a stable, machine-readable {@link MANUAL_RESUME_ERROR} code. */
export class ManualResumeError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ManualResumeError';
    this.code = code;
  }
}

/** Raw manual input as delivered by a form, JSON body, or CLI prompt map. */
export type ManualResumeInput = Record<string, unknown>;

/**
 * Parse an array field from either a real array or a comma/newline-separated
 * string. HTML forms and CLI prompts deliver skills/domains as a single
 * delimited string; JSON APIs deliver a real array. Both are supported, and
 * empty entries are dropped.
 */
export function parseArrayField(field: unknown): string[] {
  if (Array.isArray(field)) {
    return field.map((item) => String(item).trim()).filter((item) => item !== '');
  }
  if (typeof field === 'string') {
    return field
      .split(/[,\n]/)
      .map((item) => item.trim())
      .filter((item) => item !== '');
  }
  return [];
}

/**
 * Normalize raw manual input into a candidate Resume shape:
 * - trims whitespace on string fields,
 * - coerces experience_years to a number,
 * - parses skills/domains from arrays or delimited strings.
 *
 * Normalization is intentionally lossless-forgiving; the schema gate in
 * {@link ingestResumeFromManualInput} decides what is actually acceptable.
 */
export function normalizeManualResumeInput(raw: ManualResumeInput): Partial<Resume> {
  const data: ManualResumeInput = raw ?? {};
  const normalized: Partial<Resume> = {};

  const trimStr = (v: unknown): string | undefined =>
    v === undefined || v === null ? undefined : String(v).trim();

  const name = trimStr(data.name);
  if (name !== undefined) normalized.name = name;

  const email = trimStr(data.email);
  if (email !== undefined) normalized.email = email;

  const position = trimStr(data.position);
  if (position !== undefined) normalized.position = position;

  // Optional string fields: only carried through when non-empty.
  const phone = trimStr(data.phone);
  if (phone) normalized.phone = phone;

  const summary = trimStr(data.summary);
  if (summary) normalized.summary = summary;

  if (data.experience_years !== undefined && data.experience_years !== null) {
    normalized.experience_years = Number(data.experience_years);
  }

  normalized.skills = parseArrayField(data.skills);
  normalized.domains = parseArrayField(data.domains);

  return normalized;
}

/**
 * Ingest a resume from manual input (AC 5.3).
 *
 * This is the live-mode fallback for {@link ../lib/notion-resume-ingester}: it
 * requires no Notion configuration and no network access. Given raw input from
 * a form / JSON body / CLI prompt map, it returns a typed, validated Resume.
 *
 * @param raw - Raw manual input (form fields, JSON body, or CLI prompt answers)
 * @returns A typed, validated Resume object
 * @throws {ManualResumeError} `E_MANUAL_FIXTURE_DISABLED` in fixture mode
 * @throws {ManualResumeError} `E_MANUAL_VALIDATION` when the data fails the Resume schema
 */
export function ingestResumeFromManualInput(raw: ManualResumeInput): Resume {
  // Hard rule: fixture/acceptance mode never collects manual input.
  if (isFixtureMode()) {
    throw new ManualResumeError(
      MANUAL_RESUME_ERROR.FIXTURE_DISABLED,
      'Manual resume input is disabled in fixture mode. ' +
        'The acceptance run loads fixtures/resume.golden.json instead.'
    );
  }

  const normalized = normalizeManualResumeInput(raw);

  // experience_years must be a finite, non-negative number. isValidResume
  // treats NaN as a number, so guard it explicitly here.
  const experienceValid =
    typeof normalized.experience_years === 'number' &&
    Number.isFinite(normalized.experience_years) &&
    normalized.experience_years >= 0;

  // Scoring requires at least one skill and one domain, so the manual path
  // rejects empty required arrays even though the base schema allows them.
  const arraysNonEmpty =
    Array.isArray(normalized.skills) &&
    normalized.skills.length > 0 &&
    Array.isArray(normalized.domains) &&
    normalized.domains.length > 0;

  if (!isValidResume(normalized) || !experienceValid || !arraysNonEmpty) {
    throw new ManualResumeError(
      MANUAL_RESUME_ERROR.VALIDATION,
      'Resume data does not match schema. Required: name (string), email (string), ' +
        'position (string), experience_years (number ≥ 0), skills (non-empty string[]), ' +
        'domains (non-empty string[]).'
    );
  }

  const now = new Date();
  return {
    ...(normalized as Resume),
    created_at: now,
    updated_at: now,
  };
}
