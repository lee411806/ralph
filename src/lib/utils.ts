/**
 * Utility functions for MorningFit
 */

export function formatScore(score: number): string {
  return `${score}/100`;
}

export function getVerdictColor(verdict: string): string {
  switch (verdict) {
    case 'strong-fit':
      return '#10b981';
    case 'fit':
      return '#3b82f6';
    case 'weak-fit':
      return '#f59e0b';
    case 'insufficient-evidence':
      return '#9ca3af';
    default:
      return '#6b7280';
  }
}

export function getVerdictLabel(verdict: string): string {
  switch (verdict) {
    case 'strong-fit':
      return '강력추천';
    case 'fit':
      return '추천';
    case 'weak-fit':
      return '검토';
    case 'insufficient-evidence':
      return '데이터 부족';
    default:
      return '미분류';
  }
}

export function formatDate(date: Date | string | undefined): string {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}
