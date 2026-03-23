"use client";

/**
 * app/providers.tsx
 *
 * HARDENING:
 *   - AuthGate blocks UI until auth initialized
 *   - React Query: retry:1, refetchOnWindowFocus:false
 *   - Cache clear on logout via _onLogout callback
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { useAuthStore } from "@/lib/authStore";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
    mutations: {
      retry: 0,
    },
  },
});

export { queryClient };

function AuthGate({ children }: { children: ReactNode }) {
  const initialize = useAuthStore((s) => s.initialize);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const setOnLogout = useAuthStore((s) => s.setOnLogout);

  useEffect(() => {
    // FIX #7: Register cache-clear callback so logout/sign-out clears all queries
    setOnLogout(() => queryClient.clear());
    initialize();
  }, [initialize, setOnLogout]);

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

  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate>{children}</AuthGate>
    </QueryClientProvider>
  );
}
