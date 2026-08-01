'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

interface JobDetail {
  id: number;
  source_job_id: string;
  title: string;
  company: string;
  wanted_url: string;
  stack: string[];
  domains: string[];
  score: number;
  verdict: string;
  rationale: string;
  gaps: string[];
  scores: {
    domain: number;
    stack: number;
    level: number;
    keyword: number;
  };
  status: string;
}

const VERDICT_CONFIG: Record<string, { label: string; color: string }> = {
  'strong-fit': { label: '강력 추천', color: 'bg-green-100 text-green-700' },
  'fit': { label: '추천', color: 'bg-blue-100 text-blue-700' },
  'weak-fit': { label: '검토 필요', color: 'bg-amber-100 text-amber-700' },
  'insufficient-evidence': { label: '데이터 부족', color: 'bg-gray-100 text-gray-700' },
};

export default function JobDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchJob() {
      try {
        const res = await fetch(`/api/jobs/${id}`);
        const data = await res.json();
        if (data.ok && data.data) {
          setJob(data.data);
        } else {
          setError(data.error?.message || '공고를 불러올 수 없습니다.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    }
    fetchJob();
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-red-700 mb-6">{error || '공고를 찾을 수 없습니다.'}</div>
        <button onClick={() => router.back()} className="text-blue-600 hover:underline text-sm">← 대시보드로 돌아가기</button>
      </div>
    );
  }

  const verdictCfg = VERDICT_CONFIG[job.verdict] || { label: job.verdict, color: 'bg-gray-100 text-gray-700' };
  // 실제 원티드 포스팅 URL(6자리+ id)이면 그대로 열고, 샘플/플레이스홀더면 해당 직무로 원티드 검색을 연다.
  const wantedLink = /^https?:\/\/(www\.)?wanted\.co\.kr\/wd\/\d{5,}/.test(job.wanted_url || '')
    ? job.wanted_url
    : `https://www.wanted.co.kr/search?query=${encodeURIComponent(job.title)}&tab=position`;

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      {/* Back button */}
      <button onClick={() => router.push('/dashboard')} className="text-blue-600 hover:underline text-sm mb-6 inline-block">
        ← 대시보드로 돌아가기
      </button>

      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 mb-1">{job.title}</h1>
            <p className="text-slate-600 text-lg">{job.company}</p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-4xl font-bold text-blue-600 mb-1">{job.score}</div>
            <div className="text-xs text-slate-500">/ 100</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className={`px-3 py-1 rounded-full text-sm font-medium ${verdictCfg.color}`}>
            {verdictCfg.label}
          </span>
          <a
            href={wantedLink}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-blue-600 hover:underline"
          >
            원티드에서 열기 →
          </a>
        </div>
      </div>

      {/* Score breakdown */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">점수 분석</h2>
        <div className="grid grid-cols-2 gap-4">
          {[
            { label: '도메인', key: 'domain', max: 30 },
            { label: '기술 스택', key: 'stack', max: 30 },
            { label: '경력 수준', key: 'level', max: 20 },
            { label: '키워드', key: 'keyword', max: 20 },
          ].map(({ label, key, max }) => {
            const val = job.scores[key as keyof typeof job.scores];
            const pct = (val / max) * 100;
            return (
              <div key={key}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-600">{label}</span>
                  <span className="font-medium text-slate-900">{val}/{max}</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center">
          <span className="font-semibold text-slate-700">총점</span>
          <span className="text-2xl font-bold text-blue-600">{job.score} / 100</span>
        </div>
      </div>

      {/* Rationale */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-3">매칭 근거</h2>
        <p className="text-slate-700 leading-relaxed">{job.rationale}</p>
      </div>

      {/* Gaps */}
      {job.gaps.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-3">부족한 역량</h2>
          <ul className="space-y-2">
            {job.gaps.map((gap, idx) => (
              <li key={idx} className="flex items-start gap-2 text-slate-700 text-sm">
                <span className="mt-1 w-1.5 h-1.5 bg-amber-400 rounded-full shrink-0" />
                {gap}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Stack tags */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-3">요구 기술</h2>
        <div className="flex flex-wrap gap-2">
          {job.stack.map((tech) => (
            <span key={tech} className="px-3 py-1 bg-slate-100 text-slate-700 text-sm rounded-full">
              {tech}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
