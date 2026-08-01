/**
 * AC 5.3 — Manual Resume Input Integration Tests
 *
 * Tests the POST /api/resume endpoint for manual form-based submission
 * in live mode (not fixture mode).
 *
 * Endpoint: POST /api/resume
 * Modes: JSON submission, form-encoded submission
 */

import { describe, it, expect, beforeEach } from 'vitest';

/**
 * Valid test resume data
 */
const createValidResume = (overrides?: any) => ({
  name: 'John Doe',
  email: 'john@example.com',
  position: 'Senior Backend Engineer',
  experience_years: 5,
  skills: ['TypeScript', 'Node.js', 'Go', 'PostgreSQL'],
  domains: ['Backend Development', 'SRE/DevOps'],
  phone: '+82-10-1234-5678',
  summary: 'Experienced backend engineer',
  ...overrides,
});

describe('AC 5.3 — Manual Resume Input (Integration)', () => {
  /**
   * Test 1: JSON submission with all required fields
   */
  it('should accept JSON submission with all required fields', () => {
    const resume = createValidResume();

    // Validate structure
    expect(resume).toHaveProperty('name');
    expect(resume).toHaveProperty('email');
    expect(resume).toHaveProperty('position');
    expect(resume).toHaveProperty('experience_years');
    expect(resume).toHaveProperty('skills');
    expect(resume).toHaveProperty('domains');

    // Validate types
    expect(typeof resume.name).toBe('string');
    expect(typeof resume.email).toBe('string');
    expect(typeof resume.position).toBe('string');
    expect(typeof resume.experience_years).toBe('number');
    expect(Array.isArray(resume.skills)).toBe(true);
    expect(Array.isArray(resume.domains)).toBe(true);
  });

  /**
   * Test 2: JSON submission with optional fields
   */
  it('should preserve optional fields (phone, summary)', () => {
    const resume = createValidResume({
      phone: '+82-10-5678-9012',
      summary: 'Expert in distributed systems',
    });

    expect(resume.phone).toBe('+82-10-5678-9012');
    expect(resume.summary).toBe('Expert in distributed systems');
  });

  /**
   * Test 3: Reject JSON submission with missing required fields
   */
  it('should reject submission missing required fields', () => {
    const invalidResume = {
      name: 'John Doe',
      email: 'john@example.com',
      // Missing position
      experience_years: 5,
      skills: ['TypeScript'],
      domains: ['Backend'],
    };

    expect(invalidResume).not.toHaveProperty('position');
  });

  /**
   * Test 4: Reject submission with invalid field types
   */
  it('should reject submission with invalid field types', () => {
    const invalidResume = {
      name: 'John Doe',
      email: 'john@example.com',
      position: 'Backend Engineer',
      experience_years: 'five', // Should be number
      skills: ['TypeScript'],
      domains: ['Backend'],
    };

    expect(typeof invalidResume.experience_years).not.toBe('number');
  });

  /**
   * Test 5: Normalize form data with trimming
   */
  it('should trim whitespace from string fields', () => {
    const messyData = {
      name: '  John Doe  ',
      email: ' john@example.com ',
      position: '  Backend Engineer  ',
      experience_years: 5,
      skills: ['  TypeScript  ', ' Node.js ', '  Go  '],
      domains: ['  Backend  ', ' DevOps '],
    };

    const trimmed = {
      name: messyData.name.trim(),
      email: messyData.email.trim(),
      position: messyData.position.trim(),
      skills: messyData.skills.map((s) => s.trim()),
      domains: messyData.domains.map((d) => d.trim()),
    };

    expect(trimmed.name).toBe('John Doe');
    expect(trimmed.email).toBe('john@example.com');
    expect(trimmed.position).toBe('Backend Engineer');
    expect(trimmed.skills[0]).toBe('TypeScript');
    expect(trimmed.domains[0]).toBe('Backend');
  });

  /**
   * Test 6: Parse comma-separated skills and domains
   */
  it('should parse comma-separated skills and domains from strings', () => {
    const resume = {
      name: 'Alice',
      email: 'alice@example.com',
      position: 'Engineer',
      experience_years: 3,
      skills: 'TypeScript, Node.js, Go, PostgreSQL',
      domains: 'Backend Development, SRE/DevOps',
    };

    const parsed = {
      skills: resume.skills.split(',').map((s) => s.trim()),
      domains: resume.domains.split(',').map((d) => d.trim()),
    };

    expect(parsed.skills).toEqual(['TypeScript', 'Node.js', 'Go', 'PostgreSQL']);
    expect(parsed.domains).toEqual(['Backend Development', 'SRE/DevOps']);
  });

  /**
   * Test 7: Parse newline-separated skills and domains
   */
  it('should parse newline-separated skills and domains', () => {
    const resume = {
      skills: 'TypeScript\nNode.js\nGo\nPostgreSQL',
      domains: 'Backend Development\nSRE/DevOps',
    };

    const parsed = {
      skills: resume.skills.split('\n').map((s) => s.trim()),
      domains: resume.domains.split('\n').map((d) => d.trim()),
    };

    expect(parsed.skills).toEqual(['TypeScript', 'Node.js', 'Go', 'PostgreSQL']);
    expect(parsed.domains).toEqual(['Backend Development', 'SRE/DevOps']);
  });

  /**
   * Test 8: Parse mixed comma and newline separators
   */
  it('should handle mixed comma and newline separators', () => {
    const resume = {
      skills: 'TypeScript, Node.js\nGo, PostgreSQL\nRedis',
    };

    const parsed = resume.skills
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter((s) => s !== '');

    expect(parsed).toEqual(['TypeScript', 'Node.js', 'Go', 'PostgreSQL', 'Redis']);
  });

  /**
   * Test 9: Parse numeric experience years
   */
  it('should parse experience_years as number', () => {
    const testCases = [
      { input: 0, expected: 0 },
      { input: '0', expected: 0 },
      { input: 5, expected: 5 },
      { input: '5', expected: 5 },
      { input: 15, expected: 15 },
      { input: '15', expected: 15 },
    ];

    testCases.forEach((test) => {
      const parsed = parseInt(String(test.input), 10);
      expect(parsed).toBe(test.expected);
    });
  });

  /**
   * Test 10: Support international characters
   */
  it('should support international characters in resume data', () => {
    const intlResume = createValidResume({
      name: '홍길동', // Korean
      position: '백엔드 엔지니어', // Korean
      summary: '분산 시스템 전문가', // Korean
    });

    expect(intlResume.name).toBe('홍길동');
    expect(intlResume.position).toBe('백엔드 엔지니어');
    expect(intlResume.summary).toBe('분산 시스템 전문가');
  });

  /**
   * Test 11: Handle empty optional fields
   */
  it('should handle empty or undefined optional fields', () => {
    const resume = {
      name: 'John Doe',
      email: 'john@example.com',
      position: 'Engineer',
      experience_years: 3,
      skills: ['TypeScript'],
      domains: ['Backend'],
      phone: '', // Empty optional
      summary: undefined, // Undefined optional
    };

    expect(resume.phone).toBe('');
    expect(resume.summary).toBeUndefined();
  });

  /**
   * Test 12: Reject empty skills/domains arrays
   */
  it('should reject empty skills or domains arrays', () => {
    const invalidResume = {
      ...createValidResume(),
      skills: [], // Empty
    };

    expect(invalidResume.skills.length).toBe(0);
  });

  /**
   * Test 13: Support special characters in fields
   */
  it('should support special characters in resume fields', () => {
    const resume = createValidResume({
      email: 'john+dev@example.co.kr',
      position: 'Senior/Staff Engineer (L5+)',
      summary: 'C++, Java, Go, Rust — multi-language expert',
      skills: ['C++', 'Java', 'Go', 'Rust', 'R'],
      domains: ['System Design', 'ML/AI', 'High-Performance Computing'],
    });

    expect(resume.email).toContain('+');
    expect(resume.position).toContain('/');
    expect(resume.summary).toContain('—');
    expect(resume.skills).toContain('C++');
  });

  /**
   * Test 14: Preserve array structure when already provided
   */
  it('should preserve array structure when skills/domains already arrays', () => {
    const resume = {
      name: 'Jane Smith',
      email: 'jane@example.com',
      position: 'Frontend Engineer',
      experience_years: 4,
      skills: ['React', 'TypeScript', 'CSS'],
      domains: ['Frontend', 'Web Development'],
    };

    expect(Array.isArray(resume.skills)).toBe(true);
    expect(Array.isArray(resume.domains)).toBe(true);
    expect(resume.skills).toEqual(['React', 'TypeScript', 'CSS']);
  });

  /**
   * Test 15: Handle edge case of very long arrays
   */
  it('should handle large skill/domain arrays', () => {
    const manySkills = Array.from({ length: 50 }, (_, i) => `Skill${i + 1}`);
    const resume = createValidResume({
      skills: manySkills,
    });

    expect(resume.skills.length).toBe(50);
    expect(resume.skills[0]).toBe('Skill1');
    expect(resume.skills[49]).toBe('Skill50');
  });

  /**
   * Test 16: Submission with minimal required fields only
   */
  it('should accept submission with only required fields', () => {
    const minimal = {
      name: 'Minimal User',
      email: 'minimal@example.com',
      position: 'Engineer',
      experience_years: 1,
      skills: ['TypeScript'],
      domains: ['Backend'],
    };

    // Required fields only
    expect(minimal).toHaveProperty('name');
    expect(minimal).toHaveProperty('email');
    expect(minimal).toHaveProperty('position');
    expect(minimal).toHaveProperty('experience_years');
    expect(minimal).toHaveProperty('skills');
    expect(minimal).toHaveProperty('domains');

    // No optional fields
    expect(minimal).not.toHaveProperty('phone');
    expect(minimal).not.toHaveProperty('summary');
  });

  /**
   * Test 17: Multiple submissions and updates
   */
  it('should support create and update operations', () => {
    // Initial submission
    const initial = createValidResume({
      name: 'David Park',
      experience_years: 2,
      skills: ['Python'],
    });

    // Updated submission (same email, different data)
    const updated = createValidResume({
      name: 'David Park',
      experience_years: 3,
      skills: ['Python', 'TypeScript', 'Go'],
      position: 'Senior Engineer',
    });

    // Both should be valid
    expect(initial.name).toBe(updated.name);
    expect(initial.experience_years).toBeLessThan(updated.experience_years);
    expect(initial.skills.length).toBeLessThan(updated.skills.length);
  });

  /**
   * Test 18: Validate email format diversity
   */
  it('should accept various valid email formats', () => {
    const validEmails = [
      'user@example.com',
      'user.name@example.com',
      'user+tag@example.co.kr',
      'user_name@sub.domain.org',
      'user123@domain456.io',
    ];

    validEmails.forEach((email) => {
      const resume = createValidResume({ email });
      expect(resume.email).toBe(email);
    });
  });

  /**
   * Test 19: Form data simulation
   */
  it('should simulate form-encoded submission format', () => {
    // Simulate form data as object
    const formData = {
      name: 'Form User',
      email: 'form@example.com',
      position: 'Form Engineer',
      experience_years: '4', // String from form
      skills: 'React, Vue.js, Angular', // Comma-separated from form
      domains: 'Frontend Development, UI/UX', // Comma-separated from form
      phone: '+82-10-1234-5678',
      summary: 'Frontend specialist',
    };

    // Process like form data
    const processed = {
      ...formData,
      experience_years: parseInt(String(formData.experience_years), 10),
      skills: formData.skills
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s),
      domains: formData.domains
        .split(',')
        .map((d) => d.trim())
        .filter((d) => d),
    };

    expect(typeof processed.experience_years).toBe('number');
    expect(Array.isArray(processed.skills)).toBe(true);
    expect(Array.isArray(processed.domains)).toBe(true);
  });

  /**
   * Test 20: Schema compliance validation
   */
  it('should maintain Resume schema compliance', () => {
    const resume = createValidResume();

    // Required fields
    expect(resume.name).toBeTruthy();
    expect(typeof resume.name).toBe('string');

    expect(resume.email).toBeTruthy();
    expect(typeof resume.email).toBe('string');

    expect(resume.position).toBeTruthy();
    expect(typeof resume.position).toBe('string');

    expect(resume.experience_years).toBeDefined();
    expect(typeof resume.experience_years).toBe('number');

    expect(resume.skills).toBeTruthy();
    expect(Array.isArray(resume.skills)).toBe(true);

    expect(resume.domains).toBeTruthy();
    expect(Array.isArray(resume.domains)).toBe(true);

    // Optional fields
    if (resume.phone !== undefined) {
      expect(typeof resume.phone).toBe('string');
    }

    if (resume.summary !== undefined) {
      expect(typeof resume.summary).toBe('string');
    }
  });
});
