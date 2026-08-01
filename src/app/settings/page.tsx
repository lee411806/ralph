'use client';

import { useEffect, useState } from 'react';

interface SettingsForm {
  target_url: string;
  domain: number;
  stack: number;
  level: number;
  keyword: number;
  polite_delay_ms: number;
}

export default function SettingsPage() {
  const [form, setForm] = useState<SettingsForm>({
    target_url: 'https://www.wanted.co.kr/wdlist/518?years=0&years=3',
    domain: 30,
    stack: 30,
    level: 20,
    keyword: 20,
    polite_delay_ms: 2000,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const weightSum = form.domain + form.stack + form.level + form.keyword;

  useEffect(() => {
    async function fetchSettings() {
      try {
        const res = await fetch('/api/settings');
        const data = await res.json();
        if (data.ok && data.data) {
          const s = data.data;
          setForm((prev) => ({
            ...prev,
            target_url: s.target_url ?? prev.target_url,
            domain: s.rubric_weights?.domain ?? prev.domain,
            stack: s.rubric_weights?.stack ?? prev.stack,
            level: s.rubric_weights?.level ?? prev.level,
            keyword: s.rubric_weights?.keyword ?? prev.keyword,
            polite_delay_ms: s.polite_delay_ms ?? prev.polite_delay_ms,
          }));
        }
      } catch {
        // Use defaults on error
      } finally {
        setLoading(false);
      }
    }
    fetchSettings();
  }, []);

  function handleNumber(field: keyof SettingsForm, value: string) {
    setForm((prev) => ({ ...prev, [field]: Number(value) }));
    setSaved(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (weightSum !== 100) {
      setError(`루브릭 가중치 합계가 100이어야 합니다. 현재: ${weightSum}`);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        target_url: form.target_url,
        rubric_weights: { domain: form.domain, stack: form.stack, level: form.level, keyword: form.keyword },
        polite_delay_ms: form.polite_delay_ms,
      };
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error?.message || '저장 실패');
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold text-slate-900 mb-2">실행 설정</h1>
      <p className="text-slate-600 mb-8">스크래퍼 동작과 매칭 루브릭 가중치를 설정합니다.</p>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Target URL */}
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-base font-semibold text-slate-800 mb-4">스크랩 대상 URL</h2>
          <label className="block text-sm font-medium text-slate-700 mb-1">원티드 채용 리스트 URL</label>
          <input
            type="url"
            value={form.target_url}
            onChange={(e) => { setForm((p) => ({ ...p, target_url: e.target.value })); setSaved(false); }}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="mt-1 text-xs text-slate-500">스크래퍼가 공고를 수집할 원티드 URL을 입력하세요.</p>
        </div>

        {/* Rubric weights */}
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-800">루브릭 가중치</h2>
            <span className={`text-sm font-medium px-3 py-1 rounded-full ${weightSum === 100 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
              합계: {weightSum} / 100
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: '도메인', key: 'domain' as const, max: 30 },
              { label: '기술 스택', key: 'stack' as const, max: 30 },
              { label: '경력 수준', key: 'level' as const, max: 20 },
              { label: '키워드', key: 'keyword' as const, max: 20 },
            ].map(({ label, key }) => (
              <div key={key}>
                <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form[key]}
                  onChange={(e) => handleNumber(key, e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">네 가중치의 합계는 정확히 100이어야 합니다.</p>
        </div>

        {/* Polite delay */}
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-base font-semibold text-slate-800 mb-4">스크래퍼 속도</h2>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            요청 간격: <span className="text-blue-600 font-semibold">{form.polite_delay_ms.toLocaleString()}ms</span>
          </label>
          <input
            type="range"
            min={1000}
            max={5000}
            step={100}
            value={form.polite_delay_ms}
            onChange={(e) => { handleNumber('polite_delay_ms', e.target.value); }}
            className="w-full accent-blue-600"
          />
          <div className="flex justify-between text-xs text-slate-400 mt-1">
            <span>1,000ms (빠름)</span>
            <span>5,000ms (느림)</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">서버 부하를 줄이기 위해 요청 간격을 적절히 설정하세요.</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">{error}</div>
        )}

        {saved && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700">설정이 저장되었습니다.</div>
        )}

        <button
          type="submit"
          disabled={saving || weightSum !== 100}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2.5 rounded-lg transition-colors"
        >
          {saving ? '저장 중...' : '설정 저장'}
        </button>
      </form>
    </div>
  );
}
