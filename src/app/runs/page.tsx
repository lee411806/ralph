'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Run {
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

export default function RunsPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchRuns() {
      try {
        const res = await fetch('/api/runs');
        const data = await res.json();
        if (data.ok && data.data) {
          setRuns(data.data);
        } else {
          setError(data.error?.message || '실행 이력을 불러올 수 없습니다.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    }
    fetchRuns();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 mb-1">실행 이력</h1>
          <p className="text-slate-600">과거 스크래핑 실행 기록</p>
        </div>
        <Link href="/dashboard" className="text-sm text-blue-600 hover:underline">← 대시보드</Link>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 text-red-700 text-sm">{error}</div>
      )}

      {runs.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <p className="text-slate-500 mb-2">아직 실행 이력이 없습니다.</p>
          <p className="text-sm text-slate-400">대시보드에서 첫 번째 실행을 시작하세요.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="text-left px-4 py-3 font-medium text-slate-600">날짜</th>
                <th className="text-left px-4 py-3 font-medium text-slate-600">상태</th>
                <th className="text-right px-4 py-3 font-medium text-slate-600">수집</th>
                <th className="text-right px-4 py-3 font-medium text-slate-600">고유</th>
                <th className="text-right px-4 py-3 font-medium text-slate-600">매칭</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {runs.map((run) => {
                const statusCfg = STATUS_CONFIG[run.status] || { label: run.status, color: 'bg-gray-100 text-gray-700' };
                return (
                  <tr key={run.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 text-slate-700">
                      {new Date(run.started_at).toLocaleString('ko-KR', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusCfg.color}`}>
                        {statusCfg.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">{run.raw_count}</td>
                    <td className="px-4 py-3 text-right text-slate-700">{run.unique_count}</td>
                    <td className="px-4 py-3 text-right text-slate-700">{run.scored_count}</td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/runs/${run.id}`} className="text-blue-600 hover:underline text-xs">
                        상세 보기
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
