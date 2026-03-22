"use client";

/**
 * components/auth/GuestGuard.tsx
 *
 * Redirects authenticated users away from login/register pages.
 * If already logged in → redirect to their dashboard.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";

export default function GuestGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, isInitialized, role } = useAuthStore();

  useEffect(() => {
    if (!isInitialized) return;

    if (isAuthenticated) {
      if (role === "ADMIN") {
        router.replace("/admin/dashboard");
      } else {
        router.replace("/student/dashboard");
      }
    }
  }, [isAuthenticated, isInitialized, role, router]);

  // Still loading — show nothing
  if (!isInitialized) return null;

  // Authenticated — show nothing while redirecting
  if (isAuthenticated) return null;

  return <>{children}</>;
}
