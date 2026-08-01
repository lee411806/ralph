'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function HomePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if resume exists
    async function checkResume() {
      try {
        const response = await fetch('/api/resume');
        const data = await response.json();

        if (data.ok && data.data) {
          // Resume exists, go to dashboard
          router.replace('/dashboard');
        } else {
          // No resume, go to onboarding
          router.replace('/onboarding');
        }
      } catch (error) {
        console.error('Failed to check resume:', error);
        // Default to onboarding on error
        router.replace('/onboarding');
      } finally {
        setLoading(false);
      }
    }

    checkResume();
  }, [router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600">로딩 중...</p>
        </div>
      </div>
    );
  }

  return null;
}
