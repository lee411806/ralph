import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MorningFit - 이력서 맞춤 채용 큐레이터',
  description: '아침에 눌러서 지원만. 밤에는 자동으로 수집·매칭·큐레이션.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body className="bg-slate-50">
        <div className="min-h-screen flex flex-col">
          {/* Header */}
          <header className="bg-white shadow-sm border-b border-slate-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
              <div className="flex justify-between items-center">
                <a href="/" className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                    <span className="text-white font-bold">M</span>
                  </div>
                  <span className="text-xl font-bold text-slate-900">MorningFit</span>
                </a>
                <nav className="flex gap-6">
                  <a href="/dashboard" className="text-slate-600 hover:text-slate-900">
                    대시보드
                  </a>
                  <a href="/runs" className="text-slate-600 hover:text-slate-900">
                    실행 이력
                  </a>
                  <a href="/settings" className="text-slate-600 hover:text-slate-900">
                    설정
                  </a>
                </nav>
              </div>
            </div>
          </header>

          {/* Main content */}
          <main className="flex-1">
            {children}
          </main>

          {/* Footer */}
          <footer className="bg-white border-t border-slate-200 mt-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <p className="text-sm text-slate-600 text-center">
                MorningFit — 이력서 맞춤 채용 큐레이터 |
                <a href="https://wanted.co.kr" target="_blank" rel="noopener noreferrer" className="ml-1 text-blue-600 hover:underline">
                  Powered by Wanted
                </a>
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
