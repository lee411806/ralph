'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AnalyzePage() {
  const router = useRouter();
  const [tab, setTab] = useState<'pdf' | 'notion'>('pdf');
  const [file, setFile] = useState<File | null>(null);
  const [notionUrl, setNotionUrl] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done'>('idle');
  const [error, setError] = useState('');
  const [profile, setProfile] = useState<any>(null);

  async function analyze() {
    setError('');
    setStatus('loading');
    try {
      let res: Response;
      if (tab === 'pdf') {
        if (!file) { setError('PDF 파일을 선택하세요.'); setStatus('idle'); return; }
        const fd = new FormData();
        fd.append('file', file);
        res = await fetch('/api/resume/analyze', { method: 'POST', body: fd });
      } else {
        if (!notionUrl.trim()) { setError('노션 링크를 입력하세요.'); setStatus('idle'); return; }
        res = await fetch('/api/resume/analyze', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ notionUrl }),
        });
      }
      const data = await res.json();
      if (!data.ok) { setError(data.error?.message || '분석 실패'); setStatus('idle'); return; }
      setProfile(data.data);
      setStatus('done');
      setTimeout(() => router.push('/dashboard'), 1400);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus('idle');
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-slate-900 mb-2">내 이력서로 분석하기</h1>
      <p className="text-slate-600 mb-8">이력서를 올리면 원티드에서 수집한 채용공고와 적합도를 매칭해드려요.</p>

      {status === 'done' ? (
        <div className="card p-8 text-center">
          <div className="text-4xl mb-3">✅</div>
          <p className="text-lg font-semibold text-slate-900 mb-2">
            {profile?.name} 님 이력서 분석 완료!
          </p>
          <p className="text-sm text-slate-500 mb-1">스킬: {(profile?.skills || []).join(', ') || '—'}</p>
          <p className="text-sm text-slate-500 mb-4">도메인: {(profile?.domains || []).join(', ')} · 경력 {profile?.experience_years}년</p>
          <p className="text-slate-600">대시보드로 이동 중…</p>
        </div>
      ) : (
        <div className="card p-6">
          {/* 탭 */}
          <div className="flex gap-2 mb-5">
            <button
              onClick={() => setTab('pdf')}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === 'pdf' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}
            >📄 PDF 업로드</button>
            <button
              onClick={() => setTab('notion')}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === 'notion' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}
            >🔗 노션 링크</button>
          </div>

          {tab === 'pdf' ? (
            <label className="block border-2 border-dashed border-slate-300 rounded-xl p-8 text-center cursor-pointer hover:border-blue-400 transition">
              <input type="file" accept="application/pdf" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              <div className="text-3xl mb-2">📄</div>
              <p className="text-slate-700 font-medium">{file ? file.name : 'PDF 이력서를 선택하거나 여기에 놓으세요'}</p>
              <p className="text-xs text-slate-400 mt-1">PDF 파일만 지원</p>
            </label>
          ) : (
            <div>
              <input
                type="url"
                value={notionUrl}
                onChange={(e) => setNotionUrl(e.target.value)}
                placeholder="https://www.notion.so/..."
                className="w-full border border-slate-300 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
              />
              <p className="text-xs text-slate-400 mt-2">공개(“링크가 있는 모든 사용자 보기”) 노션 페이지만 읽을 수 있어요.</p>
            </div>
          )}

          {error && <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">{error}</div>}

          <button
            onClick={analyze}
            disabled={status === 'loading'}
            className="btn btn-primary w-full mt-6 py-3 text-base disabled:opacity-60"
          >
            {status === 'loading' ? '분석 중… (594개 공고와 매칭)' : '분석하기'}
          </button>
        </div>
      )}
    </div>
  );
}
