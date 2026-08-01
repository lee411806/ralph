'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

interface RunDetail {
  id: number;
  status: 'running' | 'done' | 'safestop' | 'failed';
  started_at: string;
  finished_at: string | null;
  raw_count: number;
  unique_count: number;
  scored_count: number;
  error_msg?: string;
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  running: { label: '실행 중', color: 'bg-blue-100 text-blue-700' },
  done: { label: '완료', color: 'bg-green-100 text-green-700' },
  safestop: { label: '안전 정지', color: 'bg-amber-100 text-amber-700' },
  failed: { label: '실패', color: 'bg-red-100 text-red-700' },
};

export default function RunDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [run, setRun] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchRun() {
      try {
        const res = await fetch(`/api/runs/${id}`);
        const data = await res.json();
        if (data.ok && data.data) {
          setRun(data.data);
        } else {
          setError(data.error?.message || '실행 정보를 불러올 수 없습니다.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    }
    fetchRun();

    // Poll while running
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/runs/${id}`);
        const data = await res.json();
        if (data.ok && data.data) {
          setRun(data.data);
          if (data.data.status !== 'running') clearInterval(interval);
        }
      } catch {
        clearInterval(interval);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error || !run) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-red-700 mb-4">{error || '실행을 찾을 수 없습니다.'}</div>
        <Link href="/runs" className="text-blue-600 hover:underline text-sm">← 실행 이력으로 돌아가기</Link>
      </div>
    );
  }

  const statusCfg = STATUS_CONFIG[run.status] || { label: run.status, color: 'bg-gray-100 text-gray-700' };
  const progressPct = run.raw_count > 0 ? Math.min(100, Math.round((run.scored_count / run.raw_count) * 100)) : 0;

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <Link href="/runs" className="text-blue-600 hover:underline text-sm mb-6 inline-block">
        ← 실행 이력으로 돌아가기
      </Link>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold text-slate-900">실행 진행상황</h1>
        <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusCfg.color}`}>
          {statusCfg.label}
        </span>
      </div>

      {/* Safe stop warning */}
      {run.status === 'safestop' && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-5 mb-6 flex gap-3 items-start">
          <span className="text-2xl">⚠️</span>
          <div>
            <p className="font-semibold text-amber-800 text-lg mb-1">세션 만료 — 원티드에 로그인 후 재개하세요</p>
            <p className="text-amber-700 text-sm">CAPTCHA가 감지되었거나 로그인 세션이 만료되었습니다. 원티드에 로그인한 뒤 다시 실행해 주세요.</p>
            <Link href="/settings" className="mt-2 inline-block text-sm text-blue-600 hover:underline">설정에서 재개 →</Link>
          </div>
        </div>
      )}

      {/* Progress card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
        <h2 className="text-base font-semibold text-slate-800 mb-4">진행 현황</h2>

        <div className="space-y-3 mb-4">
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">수집된 공고</span>
            <span className="font-medium text-slate-900">{run.raw_count}개</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">중복 제거 후</span>
            <span className="font-medium text-slate-900">{run.unique_count}개</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">매칭 완료</span>
            <span className="font-medium text-slate-900">{run.scored_count}개</span>
          </div>
        </div>

        {run.status === 'running' && (
          <div>
            <div className="flex justify-between text-xs text-slate-500 mb-1">
              <span>수집 중... {run.scored_count}/{run.raw_count} 공고</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Time info */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="text-base font-semibold text-slate-800 mb-3">시간 정보</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">시작</span>
            <span className="text-slate-900">{new Date(run.started_at).toLocaleString('ko-KR')}</span>
          </div>
          {run.finished_at && (
            <div className="flex justify-between">
              <span className="text-slate-600">종료</span>
              <span className="text-slate-900">{new Date(run.finished_at).toLocaleString('ko-KR')}</span>
            </div>
          )}
        </div>
        {run.error_msg && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <span className="text-xs text-red-600">{run.error_msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
