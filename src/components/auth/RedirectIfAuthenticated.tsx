'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';

type PersistApi = { persist?: { hasHydrated?: () => boolean } };

interface RedirectIfAuthenticatedProps {
  children: React.ReactNode;
  redirectTo?: string;
}

export function RedirectIfAuthenticated({ 
  children, 
  redirectTo = '/dashboard' 
}: RedirectIfAuthenticatedProps) {
  const router = useRouter();
  
  // Zustand state
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const setAuth = useAuthStore((s) => s.setAuth);

  const hasHydrated = (useAuthStore as unknown as PersistApi).persist?.hasHydrated?.() ?? true;
  
  // Local loading to prevent flash of auth form
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!hasHydrated) return; // Wait for Zustand to load

    try {
      // Check localStorage token first
      const token = localStorage.getItem('auth_token');

      if (token) {
        // User has token, redirect them
        setAuth(token);
        router.replace(redirectTo);
        return;
      }

      if (isAuthenticated) {
        // User is already authenticated in store, redirect them
        router.replace(redirectTo);
        return;
      }
    } catch {
      // Storage unavailable: treat as signed out
    }

    // Signed out: show the form at once. There used to be a GET /auth/me here for
    // a cookie-only session, but it could never succeed (the backend answers
    // { data: {...} }, not { user }, and its cookie isn't sent cross-site), and on
    // a slow or waking backend its retries kept this page on "Loading..." for up
    // to about a minute.
    setLoading(false);
  }, [hasHydrated, isAuthenticated, router, setAuth, redirectTo]);

  // Show loading while checking auth status
  if (!hasHydrated || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-text-primary">Loading...</div>
      </div>
    );
  }

  // User is not authenticated, show the auth page
  return <>{children}</>;
}
