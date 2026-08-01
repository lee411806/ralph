/**
 * AC 5.3 — Manual Resume Ingester (unit tests)
 *
 * Exercises the real production function `ingestResumeFromManualInput`, which is
 * the live/product-mode fallback used when Notion is absent or bypassed. These
 * tests import and run the actual code (not inline shapes) and assert the
 * function returns a typed Resume object, validates against the schema, and is
 * hard-disabled in fixture/acceptance mode.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  ingestResumeFromManualInput,
  normalizeManualResumeInput,
  parseArrayField,
  ManualResumeError,
  MANUAL_RESUME_ERROR,
} from '../lib/manual-resume-ingester';
import { isValidResume } from '../types/resume';

const originalScrapeMode = process.env.SCRAPE_MODE;
const originalNotionKey = process.env.NOTION_API_KEY;

/** Assert `fn` throws a ManualResumeError carrying the given code. */
function expectManualError(fn: () => unknown, code: string) {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(ManualResumeError);
  expect((err as ManualResumeError).code).toBe(code);
}

const validInput = () => ({
  name: 'John Doe',
  email: 'john@example.com',
  position: 'Senior Backend Engineer',
  experience_years: 5,
  skills: ['TypeScript', 'Node.js', 'Go'],
  domains: ['Backend Development', 'SRE/DevOps'],
});

describe('AC 5.3 — Manual Resume Ingester', () => {
  beforeEach(() => {
    // Live/product mode: manual input is enabled. Notion intentionally absent.
    process.env.SCRAPE_MODE = 'live';
    delete process.env.NOTION_API_KEY;
  });

  afterEach(() => {
    if (originalScrapeMode === undefined) delete process.env.SCRAPE_MODE;
    else process.env.SCRAPE_MODE = originalScrapeMode;
    if (originalNotionKey === undefined) delete process.env.NOTION_API_KEY;
    else process.env.NOTION_API_KEY = originalNotionKey;
  });

  describe('happy path — returns a typed Resume', () => {
    it('returns a schema-valid Resume from a JSON-style object', () => {
      const resume = ingestResumeFromManualInput(validInput());

      expect(isValidResume(resume)).toBe(true);
      expect(resume.name).toBe('John Doe');
      expect(resume.email).toBe('john@example.com');
      expect(resume.position).toBe('Senior Backend Engineer');
      expect(resume.experience_years).toBe(5);
      expect(resume.skills).toEqual(['TypeScript', 'Node.js', 'Go']);
      expect(resume.domains).toEqual(['Backend Development', 'SRE/DevOps']);
    });

    it('stamps created_at/updated_at as Date objects', () => {
      const resume = ingestResumeFromManualInput(validInput());
      expect(resume.created_at).toBeInstanceOf(Date);
      expect(resume.updated_at).toBeInstanceOf(Date);
    });

    it('works as the Notion-absent fallback (no NOTION_API_KEY, no network)', () => {
      expect(process.env.NOTION_API_KEY).toBeUndefined();
      const resume = ingestResumeFromManualInput(validInput());
      expect(isValidResume(resume)).toBe(true);
    });

    it('carries optional phone/summary through when provided', () => {
      const resume = ingestResumeFromManualInput({
        ...validInput(),
        phone: '+82-10-1234-5678',
        summary: 'Distributed systems specialist',
      });
      expect(resume.phone).toBe('+82-10-1234-5678');
      expect(resume.summary).toBe('Distributed systems specialist');
    });

    it('omits optional fields that are absent', () => {
      const resume = ingestResumeFromManualInput(validInput());
      expect(resume.phone).toBeUndefined();
      expect(resume.summary).toBeUndefined();
    });

    it('supports Korean and mixed international characters', () => {
      const resume = ingestResumeFromManualInput({
        name: '이재용',
        email: 'jaeyong@example.com',
        position: '백엔드 엔지니어',
        experience_years: 4,
        skills: ['TypeScript', 'Node.js'],
        domains: ['백엔드', 'DevOps'],
      });
      expect(resume.name).toBe('이재용');
      expect(resume.position).toBe('백엔드 엔지니어');
      expect(resume.domains).toContain('백엔드');
    });
  });

  describe('normalization (form / CLI input shapes)', () => {
    it('parses comma-separated skills and domains strings', () => {
      const resume = ingestResumeFromManualInput({
        name: 'Alice',
        email: 'alice@example.com',
        position: 'Engineer',
        experience_years: 3,
        skills: 'TypeScript, Node.js, Go',
        domains: 'Backend Development, SRE/DevOps',
      });
      expect(resume.skills).toEqual(['TypeScript', 'Node.js', 'Go']);
      expect(resume.domains).toEqual(['Backend Development', 'SRE/DevOps']);
    });

    it('parses newline-separated and mixed separators', () => {
      const resume = ingestResumeFromManualInput({
        ...validInput(),
        skills: 'TypeScript, Node.js\nGo\nRust',
      });
      expect(resume.skills).toEqual(['TypeScript', 'Node.js', 'Go', 'Rust']);
    });

    it('coerces a string experience_years to a number', () => {
      const resume = ingestResumeFromManualInput({
        ...validInput(),
        experience_years: '7',
      });
      expect(resume.experience_years).toBe(7);
      expect(typeof resume.experience_years).toBe('number');
    });

    it('trims whitespace on string fields and array items', () => {
      const resume = ingestResumeFromManualInput({
        name: '  John Doe  ',
        email: ' john@example.com ',
        position: '  Backend Engineer  ',
        experience_years: 2,
        skills: ['  TypeScript  ', ' Node.js '],
        domains: ['  Backend  '],
      });
      expect(resume.name).toBe('John Doe');
      expect(resume.email).toBe('john@example.com');
      expect(resume.position).toBe('Backend Engineer');
      expect(resume.skills).toEqual(['TypeScript', 'Node.js']);
      expect(resume.domains).toEqual(['Backend']);
    });
  });

  describe('validation failures throw E_MANUAL_VALIDATION', () => {
    it('rejects a missing required field (position)', () => {
      const { position, ...rest } = validInput();
      expectManualError(
        () => ingestResumeFromManualInput(rest),
        MANUAL_RESUME_ERROR.VALIDATION
      );
    });

    it('rejects a non-numeric experience_years', () => {
      expectManualError(
        () => ingestResumeFromManualInput({ ...validInput(), experience_years: 'five' }),
        MANUAL_RESUME_ERROR.VALIDATION
      );
    });

    it('rejects a negative experience_years', () => {
      expectManualError(
        () => ingestResumeFromManualInput({ ...validInput(), experience_years: -1 }),
        MANUAL_RESUME_ERROR.VALIDATION
      );
    });

    it('rejects an empty skills array', () => {
      expectManualError(
        () => ingestResumeFromManualInput({ ...validInput(), skills: [] }),
        MANUAL_RESUME_ERROR.VALIDATION
      );
    });

    it('rejects an empty domains array', () => {
      expectManualError(
        () => ingestResumeFromManualInput({ ...validInput(), domains: '' }),
        MANUAL_RESUME_ERROR.VALIDATION
      );
    });

    it('rejects an empty required string (name)', () => {
      expectManualError(
        () => ingestResumeFromManualInput({ ...validInput(), name: '   ' }),
        MANUAL_RESUME_ERROR.VALIDATION
      );
    });
  });

  describe('hard rule — fixture mode disables manual input', () => {
    it('throws E_MANUAL_FIXTURE_DISABLED when SCRAPE_MODE=fixture', () => {
      process.env.SCRAPE_MODE = 'fixture';
      expectManualError(
        () => ingestResumeFromManualInput(validInput()),
        MANUAL_RESUME_ERROR.FIXTURE_DISABLED
      );
    });
  });

  describe('helper units', () => {
    it('parseArrayField handles arrays, delimited strings, and junk', () => {
      expect(parseArrayField(['a', ' b ', ''])).toEqual(['a', 'b']);
      expect(parseArrayField('a, b\nc')).toEqual(['a', 'b', 'c']);
      expect(parseArrayField(undefined)).toEqual([]);
      expect(parseArrayField(42)).toEqual([]);
    });

    it('normalizeManualResumeInput coerces types without validating', () => {
      const normalized = normalizeManualResumeInput({
        name: '  X  ',
        experience_years: '3',
        skills: 'a,b',
        domains: 'c',
      });
      expect(normalized.name).toBe('X');
      expect(normalized.experience_years).toBe(3);
      expect(normalized.skills).toEqual(['a', 'b']);
      expect(normalized.domains).toEqual(['c']);
    });
  });
});
