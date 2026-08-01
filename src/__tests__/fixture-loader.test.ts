/**
 * Unit tests for fixture-mode resume loader
 * Tests error handling and edge cases
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { loadResumeFromFixture, isFixtureMode } from '../lib/fixture-loader';

describe('Fixture Mode Resume Loader', () => {
  describe('isFixtureMode', () => {
    it('returns true when SCRAPE_MODE is fixture', () => {
      const original = process.env.SCRAPE_MODE;
      process.env.SCRAPE_MODE = 'fixture';
      expect(isFixtureMode()).toBe(true);
      process.env.SCRAPE_MODE = original;
    });

    it('returns false when SCRAPE_MODE is not fixture', () => {
      const original = process.env.SCRAPE_MODE;
      process.env.SCRAPE_MODE = 'live';
      expect(isFixtureMode()).toBe(false);
      process.env.SCRAPE_MODE = original;
    });

    it('returns false when SCRAPE_MODE is undefined', () => {
      const original = process.env.SCRAPE_MODE;
      delete process.env.SCRAPE_MODE;
      expect(isFixtureMode()).toBe(false);
      process.env.SCRAPE_MODE = original;
    });
  });

  describe('loadResumeFromFixture', () => {
    beforeEach(() => {
      process.env.SCRAPE_MODE = 'fixture';
    });

    afterEach(() => {
      delete process.env.SCRAPE_MODE;
    });

    it('successfully loads a valid resume from fixture file', async () => {
      const resume = await loadResumeFromFixture();

      expect(resume).toBeDefined();
      expect(resume.name).toBe('홍길동');
      expect(resume.email).toBe('sample@example.com');
      expect(resume.position).toBe('백엔드 개발자');
      expect(resume.experience_years).toBe(2);
      expect(Array.isArray(resume.skills)).toBe(true);
      expect(Array.isArray(resume.domains)).toBe(true);
      expect(resume.skills.length).toBeGreaterThan(0);
      expect(resume.domains.length).toBeGreaterThan(0);
    });

    it('throws error when fixture file is missing', async () => {
      // Temporarily mock the fixture path
      const fixtureDir = path.join(process.cwd(), 'fixtures');
      const originalFile = path.join(fixtureDir, 'resume.golden.json');
      const tempFile = path.join(fixtureDir, 'resume.golden.json.bak');

      if (fs.existsSync(originalFile)) {
        fs.renameSync(originalFile, tempFile);
      }

      try {
        await expect(loadResumeFromFixture()).rejects.toThrow(
          'FAIL acceptance: missing or invalid fixtures/resume.golden.json'
        );
      } finally {
        if (fs.existsSync(tempFile)) {
          fs.renameSync(tempFile, originalFile);
        }
      }
    });

    it('throws error when fixture file contains invalid JSON', async () => {
      const fixtureDir = path.join(process.cwd(), 'fixtures');
      const originalFile = path.join(fixtureDir, 'resume.golden.json');
      const tempFile = path.join(fixtureDir, 'resume.golden.json.bak');

      // Backup original
      if (fs.existsSync(originalFile)) {
        fs.copyFileSync(originalFile, tempFile);
      }

      try {
        // Write invalid JSON
        fs.writeFileSync(originalFile, '{ invalid json');

        await expect(loadResumeFromFixture()).rejects.toThrow(
          'FAIL acceptance: missing or invalid fixtures/resume.golden.json'
        );
      } finally {
        // Restore original
        if (fs.existsSync(tempFile)) {
          fs.copyFileSync(tempFile, originalFile);
          fs.unlinkSync(tempFile);
        }
      }
    });

    it('throws error when resume data is missing required field: name', async () => {
      const fixtureDir = path.join(process.cwd(), 'fixtures');
      const originalFile = path.join(fixtureDir, 'resume.golden.json');
      const tempFile = path.join(fixtureDir, 'resume.golden.json.bak');

      // Backup original
      if (fs.existsSync(originalFile)) {
        fs.copyFileSync(originalFile, tempFile);
      }

      try {
        // Write invalid resume (missing name)
        const invalidResume = {
          email: 'test@example.com',
          position: 'Developer',
          experience_years: 2,
          skills: ['Java'],
          domains: ['Backend'],
        };
        fs.writeFileSync(originalFile, JSON.stringify(invalidResume));

        await expect(loadResumeFromFixture()).rejects.toThrow(
          'FAIL acceptance: missing or invalid fixtures/resume.golden.json'
        );
      } finally {
        // Restore original
        if (fs.existsSync(tempFile)) {
          fs.copyFileSync(tempFile, originalFile);
          fs.unlinkSync(tempFile);
        }
      }
    });

    it('throws error when resume data has invalid skills type', async () => {
      const fixtureDir = path.join(process.cwd(), 'fixtures');
      const originalFile = path.join(fixtureDir, 'resume.golden.json');
      const tempFile = path.join(fixtureDir, 'resume.golden.json.bak');

      // Backup original
      if (fs.existsSync(originalFile)) {
        fs.copyFileSync(originalFile, tempFile);
      }

      try {
        // Write invalid resume (skills should be array, not string)
        const invalidResume = {
          name: 'Test User',
          email: 'test@example.com',
          position: 'Developer',
          experience_years: 2,
          skills: 'Java,Python', // Should be array
          domains: ['Backend'],
        };
        fs.writeFileSync(originalFile, JSON.stringify(invalidResume));

        await expect(loadResumeFromFixture()).rejects.toThrow(
          'FAIL acceptance: missing or invalid fixtures/resume.golden.json'
        );
      } finally {
        // Restore original
        if (fs.existsSync(tempFile)) {
          fs.copyFileSync(tempFile, originalFile);
          fs.unlinkSync(tempFile);
        }
      }
    });
  });
});
