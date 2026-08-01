'use client';

import Link from 'next/link';

export default function EmptyPage() {
  const steps = [
    { num: 1, label: '이력서 등록', href: '/onboarding', desc: '노션 임포트 또는 수기 입력으로 이력서를 등록합니다.' },
    { num: 2, label: '실행 설정', href: '/settings', desc: '스크랩 대상 URL과 매칭 가중치를 설정합니다.' },
    { num: 3, label: '오늘 밤 실행', href: '#', desc: '설정이 완료되면 자동으로 밤새 공고를 수집하고 매칭합니다.' },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4 py-20 text-center">
      <div className="text-6xl mb-6">📋</div>
      <h1 className="text-3xl font-bold text-slate-900 mb-3">아직 스캔한 공고가 없습니다</h1>
      <p className="text-slate-500 mb-12">아래 단계를 따라 첫 번째 채용 공고 매칭을 시작하세요.</p>

      <div className="space-y-4 text-left mb-12">
        {steps.map((step) => (
          <div key={step.num} className="bg-white rounded-xl border border-slate-200 p-5 flex gap-4 items-start">
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
              {step.num}
            </div>
            <div>
              <Link href={step.href} className="font-semibold text-slate-900 hover:text-blue-600">
                {step.label}
              </Link>
              <p className="text-sm text-slate-500 mt-0.5">{step.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <Link
          href="/dashboard"
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-lg transition-colors text-center"
        >
          실행 시작
        </Link>
        <Link
          href="/onboarding"
          className="w-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium py-3 rounded-lg transition-colors text-center"
        >
          이력서 등록하기
        </Link>
      </div>
    </div>
  );
}
