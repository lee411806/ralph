/**
 * Resume schema for MorningFit
 * Used in fixture mode and live mode resume ingestion
 */

export interface Resume {
  id?: number;
  name: string;
  email: string;
  phone?: string;
  position: string;
  experience_years: number;
  summary?: string;
  skills: string[];
  domains: string[];
  raw_text?: string;
  source_url?: string;
  created_at?: Date;
  updated_at?: Date;
}

/**
 * Validates a Resume object against the schema
 * @param data - The data to validate
 * @returns true if valid, false otherwise
 */
export function isValidResume(data: any): data is Resume {
  if (!data || typeof data !== 'object') {
    return false;
  }

  // Required fields
  if (typeof data.name !== 'string' || !data.name.trim()) {
    return false;
  }

  if (typeof data.email !== 'string' || !data.email.trim()) {
    return false;
  }

  if (typeof data.position !== 'string' || !data.position.trim()) {
    return false;
  }

  if (typeof data.experience_years !== 'number' || data.experience_years < 0) {
    return false;
  }

  // skills and domains must be arrays of strings
  if (!Array.isArray(data.skills) || !data.skills.every((s: any) => typeof s === 'string')) {
    return false;
  }

  if (!Array.isArray(data.domains) || !data.domains.every((d: any) => typeof d === 'string')) {
    return false;
  }

  // Optional fields with type checks if present
  if (data.phone !== undefined && typeof data.phone !== 'string') {
    return false;
  }

  if (data.summary !== undefined && typeof data.summary !== 'string') {
    return false;
  }

  if (data.raw_text !== undefined && typeof data.raw_text !== 'string') {
    return false;
  }

  if (data.source_url !== undefined && typeof data.source_url !== 'string') {
    return false;
  }

  return true;
}
