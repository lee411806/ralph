'use client';

import { useEffect, useState } from 'react';
import type { MatchResult } from '@/types/index';

interface Job {
  id: number;
  source_job_id: string;
  title: string;
  company: string;
  wanted_url: string;
  score: number;
  verdict: string;
  status: string;
}

export default function DashboardPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [resumeName, setResumeName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchJobs() {
      try {
        const response = await fetch('/api/jobs?sort=score&pageSize=50');
        const data = await response.json();

        if (data.ok && data.data) {
          setJobs(data.data);
          setTotal(data.total ?? data.data.length);
          setResumeName(data.resumeName || '');
        } else {
          setError(data.error?.message || 'Failed to fetch jobs');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    }

    fetchJobs();
  }, []);

  const getVerdictBadgeColor = (verdict: string) => {
    switch (verdict) {
      case 'strong-fit':
        return 'bg-green-100 text-green-700';
      case 'fit':
        return 'bg-blue-100 text-blue-700';
      case 'weak-fit':
        return 'bg-amber-100 text-amber-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getVerdictLabel = (verdict: string) => {
    const labels: Record<string, string> = {
      'strong-fit': '강력추천',
      'fit': '추천',
      'weak-fit': '검토',
      'insufficient-evidence': '데이터 부족',
    };
    return labels[verdict] || verdict;
  };

  // 실제 원티드 포스팅 URL이면 그대로(그 공고로 바로), 샘플/플레이스홀더면 해당 직무 원티드 검색으로
  const wantedLink = (job: Job) =>
    /^https?:\/\/(www\.)?wanted\.co\.kr\/wd\/\d{5,}/.test(job.wanted_url || '')
      ? job.wanted_url
      : `https://www.wanted.co.kr/search?query=${encodeURIComponent(job.title)}&tab=position`;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 mb-2">공고 큐레이션 대시보드</h1>
        <p className="text-slate-600">👤 <b>{resumeName || '기본'}</b>님 이력서 기준 · 원티드에서 수집한 <b className="text-blue-600">{total}개</b> 공고 중 상위 {jobs.length}개</p>
      </div>

      {/* Controls */}
      <div className="flex gap-4 mb-6">
        <a href="/analyze" className="btn btn-primary">📄 내 이력서로 분석</a>
        <a href="/settings" className="btn btn-secondary">설정</a>
        <a href="/runs" className="btn btn-secondary">실행 이력</a>
      </div>

      {/* Jobs List */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 text-red-700">
          {error}
        </div>
      )}

      {jobs.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-slate-600 mb-4">아직 스캔한 공고가 없습니다.</p>
          <p className="text-sm text-slate-500 mb-6">
            "오늘 밤 실행"을 클릭하여 첫 번째 스캔을 시작하세요.
          </p>
          <button className="btn btn-primary">오늘 밤 실행</button>
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="card card-hover p-6 flex items-between justify-between"
            >
              <div className="flex-1">
                {/* 회사 = 대표 */}
                <div className="flex items-center gap-3 mb-1">
                  <span className="text-sm font-bold text-blue-600">{job.company}</span>
                  <span className={`badge ${getVerdictBadgeColor(job.verdict)}`}>
                    {getVerdictLabel(job.verdict)}
                  </span>
                </div>
                {/* 공고 제목 자체가 링크 → 클릭하면 그 공고로 바로 */}
                <a
                  href={wantedLink(job)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-lg font-semibold text-slate-900 hover:text-blue-600 hover:underline mb-3"
                >
                  {job.title} ↗
                </a>
                <div className="flex items-center gap-4 text-sm text-slate-500">
                  <span>ID: {job.source_job_id}</span>
                  <span>점수: {job.score}/100</span>
                </div>
              </div>
              <div className="text-right flex flex-col items-end gap-2">
                <div className="text-3xl font-bold text-blue-600">{job.score}</div>
                <a href={`/jobs/${job.id}`} className="btn btn-secondary text-sm">
                  상세 보기
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
