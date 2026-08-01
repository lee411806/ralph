'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type InputMode = 'notion' | 'manual';

export default function OnboardingPage() {
  const router = useRouter();
  const [mode, setMode] = useState<InputMode>('manual');
  const [notionUrl, setNotionUrl] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    position: '',
    experience_years: '',
    skills: '',
    domains: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'notion') {
        const res = await fetch('/api/resume/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notion_url: notionUrl }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error?.message || '노션 임포트 실패');
      } else {
        const payload = {
          name: form.name,
          email: form.email,
          position: form.position,
          experience_years: Number(form.experience_years),
          skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
          domains: form.domains.split(',').map((s) => s.trim()).filter(Boolean),
        };
        const res = await fetch('/api/resume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error?.message || '이력서 저장 실패');
      }
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-slate-900 mb-2">이력서 등록</h1>
      <p className="text-slate-600 mb-8">이력서를 등록하면 채용 공고와 매칭을 시작할 수 있습니다.</p>

      {/* Mode tabs */}
      <div className="flex gap-2 mb-8">
        <button
          type="button"
          onClick={() => setMode('notion')}
          className={`px-5 py-2 rounded-lg font-medium transition-colors ${
            mode === 'notion'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          노션 임포트
        </button>
        <button
          type="button"
          onClick={() => setMode('manual')}
          className={`px-5 py-2 rounded-lg font-medium transition-colors ${
            mode === 'manual'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          수기 입력
        </button>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        {mode === 'notion' ? (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">노션 페이지 URL</label>
            <input
              type="url"
              value={notionUrl}
              onChange={(e) => setNotionUrl(e.target.value)}
              placeholder="https://www.notion.so/..."
              required
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="mt-1 text-xs text-slate-500">공개 공유된 노션 이력서 페이지 URL을 입력하세요.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">이름</label>
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  required
                  placeholder="홍길동"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">이메일</label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                  placeholder="hong@example.com"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">희망 포지션</label>
                <input
                  type="text"
                  name="position"
                  value={form.position}
                  onChange={handleChange}
                  required
                  placeholder="백엔드 개발자"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">경력 (년)</label>
                <input
                  type="number"
                  name="experience_years"
                  value={form.experience_years}
                  onChange={handleChange}
                  required
                  min={0}
                  max={40}
                  placeholder="3"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">기술 스택 (쉼표 구분)</label>
              <input
                type="text"
                name="skills"
                value={form.skills}
                onChange={handleChange}
                required
                placeholder="TypeScript, React, Node.js, PostgreSQL"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="mt-1 text-xs text-slate-500">쉼표로 구분하여 입력하세요.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">도메인 (쉼표 구분)</label>
              <input
                type="text"
                name="domains"
                value={form.domains}
                onChange={handleChange}
                required
                placeholder="Backend, SRE, FinTech"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="mt-1 text-xs text-slate-500">경험한 도메인 영역을 쉼표로 구분하여 입력하세요.</p>
            </div>
          </>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2.5 rounded-lg transition-colors"
        >
          {submitting ? '저장 중...' : '이력서 등록'}
        </button>
      </form>
    </div>
  );
}
