/**
 * Resume text → profile extractor (PoC, rule-based, no LLM)
 * PDF/Notion에서 뽑은 텍스트를 Resume 프로필로 변환.
 */
import type { Resume } from '../types/resume';

const SKILL_MAP: Record<string, string> = {
  'java': 'Java', 'kotlin': 'Kotlin', 'spring boot': 'Spring Boot', 'spring': 'Spring',
  'postgresql': 'PostgreSQL', 'postgres': 'PostgreSQL', 'postgis': 'PostGIS', 'mysql': 'MySQL',
  'redis': 'Redis', 'mongodb': 'MongoDB', 'docker': 'Docker', 'kubernetes': 'Kubernetes', 'k8s': 'Kubernetes',
  'prometheus': 'Prometheus', 'grafana': 'Grafana', 'loki': 'Loki', 'jenkins': 'Jenkins', 'gitlab': 'GitLab',
  'python': 'Python', 'javascript': 'JavaScript', 'typescript': 'TypeScript', 'react': 'React', 'vue': 'Vue',
  'node': 'Node.js', 'nestjs': 'NestJS', 'aws': 'AWS', 'gcp': 'GCP', 'kafka': 'Kafka',
  'elasticsearch': 'Elasticsearch', 'git': 'Git', 'ci/cd': 'CI/CD', 'cicd': 'CI/CD', 'jpa': 'JPA',
  'mybatis': 'MyBatis', 'jooq': 'jOOQ', 'mcp': 'MCP', 'llm': 'LLM', 'graphql': 'GraphQL', 'flutter': 'Flutter',
  'junit': 'JUnit', 'gradle': 'Gradle', 'terraform': 'Terraform', 'nginx': 'Nginx', 'msa': 'MSA',
};

function extractSkills(text: string): string[] {
  const t = text.toLowerCase();
  const found = new Set<string>();
  for (const [k, v] of Object.entries(SKILL_MAP)) {
    if (t.includes(k)) found.add(v);
  }
  return [...found];
}

function extractDomains(text: string): string[] {
  const t = text.toLowerCase();
  const d = new Set<string>();
  if (/(ai|llm|mcp|머신러닝|machine learning|딥러닝|deep learning|agent|에이전트|지식그래프|nlp)/.test(t)) d.add('AI/LLM');
  if (/(sre|devops|observability|관측|모니터링|monitoring|prometheus|grafana|loki|신뢰성|reliability|인프라)/.test(t)) d.add('SRE/DevOps');
  if (/(observability|관측|모니터링|monitoring|prometheus|grafana)/.test(t)) d.add('Observability');
  if (/(백엔드|backend|서버|server|spring|java|kotlin|\bapi\b|msa|데이터베이스)/.test(t)) d.add('Backend Development');
  if (/(프론트|frontend|react|vue|next\.js|프론트엔드)/.test(t)) d.add('Frontend');
  if (d.size === 0) d.add('Backend Development');
  return [...d];
}

function extractYears(text: string): number {
  let m = text.match(/경력\s*(\d{1,2})\s*년/) || text.match(/(\d{1,2})\s*년\s*차/);
  if (m) return Math.min(parseInt(m[1], 10), 20);
  // 재직 기간 "2025.09 ~ 현재" 류에서 시작연도 추출 → 현재(2026) 기준
  const years = [...text.matchAll(/20(\d{2})\s*[.\-\/년]/g)].map((x) => 2000 + parseInt(x[1], 10));
  if (years.length) {
    const min = Math.min(...years);
    return Math.max(0, Math.min(2026 - min, 15));
  }
  return 2;
}

function extractName(text: string): string {
  const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
  for (const l of lines.slice(0, 20)) {
    const m = l.match(/(?:이름|성명|name)\s*[:：]?\s*([가-힣]{2,4}|[A-Za-z]+\s[A-Za-z]+)/i);
    if (m) return m[1].trim();
  }
  for (const l of lines.slice(0, 10)) {
    if (/^[가-힣]{2,4}$/.test(l)) return l;
  }
  return '사용자';
}

function extractEmail(text: string): string {
  const m = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return m ? m[0] : 'user@example.com';
}

export function extractProfileFromText(text: string): Resume {
  const skills = extractSkills(text);
  return {
    name: extractName(text),
    email: extractEmail(text),
    position: 'Developer',
    experience_years: extractYears(text),
    summary: text.replace(/\s+/g, ' ').trim().slice(0, 240),
    skills,
    domains: extractDomains(text),
    raw_text: text.slice(0, 8000),
  };
}
