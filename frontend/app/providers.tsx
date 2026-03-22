"use client";

/**
 * app/providers.tsx
 *
 * FIX #5: AuthGate — waits for auth initialization before rendering children.
 * FIX #10: React Query configured with retry:1, refetchOnWindowFocus:false.
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { useAuthStore } from "@/lib/authStore";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,                    // FIX #10
      refetchOnWindowFocus: false, // FIX #10
      staleTime: 30_000,           // Default 30s stale
    },
    mutations: {
      retry: 0,
    },
  },
});

// Export for use in mutation hooks to access queryClient outside of React
export { queryClient };

/**
 * AuthGate — renders children ONLY after auth state is initialized.
 * Shows a loading spinner during session check.
 * FIX #5: No UI renders before auth is ready.
 */
function AuthGate({ children }: { children: ReactNode }) {
  const initialize = useAuthStore((s) => s.initialize);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  useEffect(() => {
    initialize();
  }, [initialize]);

  if (!isInitialized) {
    return (
      <div className="min-h-screen bg-[#080808] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-[#ccff00] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500 font-mono">Initializing...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default function Providers({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate>{children}</AuthGate>
    </QueryClientProvider>
  );
}
