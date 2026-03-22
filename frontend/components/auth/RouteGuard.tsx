"use client";

/**
 * components/auth/RouteGuard.tsx
 *
 * Protects routes based on authentication and role.
 *
 * Usage:
 *   <RouteGuard>                    → requires any authenticated user
 *   <RouteGuard requiredRole="ADMIN"> → requires ADMIN role
 *   <RouteGuard requiredRole="STUDENT"> → requires STUDENT role
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";

interface RouteGuardProps {
  children: React.ReactNode;
  requiredRole?: "ADMIN" | "STUDENT";
}

export default function RouteGuard({ children, requiredRole }: RouteGuardProps) {
  const router = useRouter();
  const { isAuthenticated, isInitialized, role } = useAuthStore();

  useEffect(() => {
    if (!isInitialized) return;

    if (!isAuthenticated) {
      router.replace("/login");
      return;
    }

    if (requiredRole && role !== requiredRole) {
      // Wrong role — redirect to their correct dashboard
      if (role === "ADMIN") {
        router.replace("/admin/dashboard");
      } else {
        router.replace("/student/dashboard");
      }
    }
  }, [isAuthenticated, isInitialized, role, requiredRole, router]);

  // Don't render while checking auth
  if (!isInitialized) return null;

  // Not authenticated — show nothing while redirecting
  if (!isAuthenticated) return null;

  // Wrong role — show nothing while redirecting
  if (requiredRole && role !== requiredRole) return null;

  return <>{children}</>;
}
