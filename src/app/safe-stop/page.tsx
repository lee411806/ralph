'use client';

import Link from 'next/link';

export default function SafeStopPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-20 text-center">
      <div className="text-7xl mb-6">⚠️</div>

      <h1 className="text-3xl font-bold text-slate-900 mb-3">안전 정지</h1>
      <p className="text-slate-600 mb-2">세션이 만료되었거나 CAPTCHA가 감지되었습니다</p>
      <p className="text-slate-500 text-sm mb-8">
        스크래퍼가 원티드 로그인 세션 만료 또는 CAPTCHA 챌린지를 감지하여 자동으로 멈췄습니다.
        데이터 손실 없이 안전하게 중지되었습니다.
      </p>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-left mb-8">
        <h2 className="font-semibold text-amber-800 mb-3">재개 방법</h2>
        <ol className="space-y-2 text-sm text-amber-700 list-decimal list-inside">
          <li>브라우저에서 원티드(wanted.co.kr)에 접속합니다.</li>
          <li>계정으로 로그인합니다.</li>
          <li>이 페이지로 돌아와 실행을 재시작합니다.</li>
        </ol>
      </div>

      <div className="flex flex-col gap-3">
        <a
          href="https://www.wanted.co.kr"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg transition-colors text-center"
        >
          원티드 로그인하기 →
        </a>
        <Link
          href="/dashboard"
          className="w-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium py-2.5 rounded-lg transition-colors text-center"
        >
          대시보드로 돌아가기
        </Link>
      </div>
    </div>
  );
}
