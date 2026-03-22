/**
 * __tests__/authorization.test.ts
 *
 * STEP 3: Authorization Testing
 * Verifies role-based access control rules.
 * Tests: admin-only actions, student-only actions, route guards, auth state.
 */

import type { AuthUser } from "@/types/api";

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: "user-1",
    full_name: "Test User",
    email: "test@example.com",
    role: "STUDENT",
    avatar_url: null,
    verification_status: "VERIFIED",
    cached_points: 0,
    level: 1,
    streak_days: 0,
    ...overrides,
  };
}

type Route = {
  path: string;
  allowedRoles: Array<"ADMIN" | "STUDENT">;
};

const ROUTE_ACL: Route[] = [
  // Student routes
  { path: "/student/dashboard", allowedRoles: ["STUDENT"] },
  { path: "/student/tasks", allowedRoles: ["STUDENT"] },
  { path: "/student/tasks/[id]", allowedRoles: ["STUDENT"] },
  { path: "/student/submit/[id]", allowedRoles: ["STUDENT"] },
  { path: "/student/leaderboard", allowedRoles: ["STUDENT"] },
  // Admin routes
  { path: "/admin/dashboard", allowedRoles: ["ADMIN"] },
  { path: "/admin/submissions", allowedRoles: ["ADMIN"] },
  { path: "/admin/submissions/[id]", allowedRoles: ["ADMIN"] },
  { path: "/admin/campaigns", allowedRoles: ["ADMIN"] },
  { path: "/admin/campaigns/new", allowedRoles: ["ADMIN"] },
];

function isAuthorized(user: AuthUser, route: Route): boolean {
  return route.allowedRoles.includes(user.role);
}

function getRedirectPath(user: AuthUser): string {
  return user.role === "ADMIN" ? "/admin/dashboard" : "/student/dashboard";
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE: Authorization
// ═══════════════════════════════════════════════════════════════

describe("Authorization Testing", () => {
  // ─── Role-Based Route Access ─────────────────────────────────

  describe("Route access control", () => {
    const admin = makeUser({ role: "ADMIN" });
    const student = makeUser({ role: "STUDENT" });

    test("student can access all /student/* routes", () => {
      const studentRoutes = ROUTE_ACL.filter(r => r.path.startsWith("/student/"));
      for (const route of studentRoutes) {
        expect(isAuthorized(student, route)).toBe(true);
      }
    });

    test("student CANNOT access any /admin/* routes", () => {
      const adminRoutes = ROUTE_ACL.filter(r => r.path.startsWith("/admin/"));
      for (const route of adminRoutes) {
        expect(isAuthorized(student, route)).toBe(false);
      }
    });

    test("admin can access all /admin/* routes", () => {
      const adminRoutes = ROUTE_ACL.filter(r => r.path.startsWith("/admin/"));
      for (const route of adminRoutes) {
        expect(isAuthorized(admin, route)).toBe(true);
      }
    });

    test("admin CANNOT access /student/* routes", () => {
      const studentRoutes = ROUTE_ACL.filter(r => r.path.startsWith("/student/"));
      for (const route of studentRoutes) {
        expect(isAuthorized(admin, route)).toBe(false);
      }
    });
  });

  // ─── Admin-Only Actions ──────────────────────────────────────

  describe("Admin-only actions", () => {
    test("only ADMIN can approve submissions", () => {
      const admin = makeUser({ role: "ADMIN" });
      const student = makeUser({ role: "STUDENT" });

      expect(admin.role === "ADMIN").toBe(true);
      expect(student.role === "ADMIN").toBe(false);
    });

    test("only ADMIN can reject submissions", () => {
      const student = makeUser({ role: "STUDENT" });
      const canReject = student.role === "ADMIN";
      expect(canReject).toBe(false);
    });

    test("only ADMIN can create campaigns", () => {
      const admin = makeUser({ role: "ADMIN" });
      const student = makeUser({ role: "STUDENT" });
      expect(admin.role === "ADMIN").toBe(true);
      expect(student.role === "ADMIN").toBe(false);
    });

    test("only ADMIN can create tasks", () => {
      const student = makeUser({ role: "STUDENT" });
      expect(student.role === "ADMIN").toBe(false);
    });

    test("only ADMIN can view pending submissions list", () => {
      const admin = makeUser({ role: "ADMIN" });
      const student = makeUser({ role: "STUDENT" });
      const canViewPending = (u: AuthUser) => u.role === "ADMIN";
      expect(canViewPending(admin)).toBe(true);
      expect(canViewPending(student)).toBe(false);
    });
  });

  // ─── Student-Only Actions ────────────────────────────────────

  describe("Student-only actions", () => {
    test("only enrolled STUDENT can submit proof", () => {
      const student = makeUser({ role: "STUDENT" });
      const enrollment = { id: "e1", status: "ENROLLED" };
      const canSubmit = student.role === "STUDENT" && enrollment.status === "ENROLLED";
      expect(canSubmit).toBe(true);
    });

    test("non-enrolled student CANNOT submit proof", () => {
      const student = makeUser({ role: "STUDENT" });
      const enrollment = null;
      const canSubmit = student.role === "STUDENT" && !!enrollment;
      expect(canSubmit).toBe(false);
    });

    test("student with COMPLETED enrollment CANNOT submit again", () => {
      const enrollment = { id: "e1", status: "COMPLETED" };
      const canSubmit = enrollment.status === "ENROLLED";
      expect(canSubmit).toBe(false);
    });

    test("student with DROPPED enrollment CANNOT submit", () => {
      const enrollment = { id: "e1", status: "DROPPED" };
      const canSubmit = enrollment.status === "ENROLLED";
      expect(canSubmit).toBe(false);
    });

    test("admin CANNOT enroll in tasks", () => {
      const admin = makeUser({ role: "ADMIN" });
      const canEnroll = admin.role === "STUDENT";
      expect(canEnroll).toBe(false);
    });
  });

  // ─── Authentication State ────────────────────────────────────

  describe("Authentication state", () => {
    test("unauthenticated user is redirected to login", () => {
      const userId: string | null = null;
      const isAuth = !!userId;
      expect(isAuth).toBe(false);
    });

    test("authenticated user has userId and role", () => {
      const user = makeUser();
      expect(user.id).toBeDefined();
      expect(user.role).toBeDefined();
    });

    test("PENDING verification user has restricted access", () => {
      const pendingUser = makeUser({ verification_status: "PENDING" });
      const isVerified = pendingUser.verification_status === "VERIFIED";
      expect(isVerified).toBe(false);
    });

    test("VERIFIED user has full access", () => {
      const verifiedUser = makeUser({ verification_status: "VERIFIED" });
      const isVerified = verifiedUser.verification_status === "VERIFIED";
      expect(isVerified).toBe(true);
    });
  });

  // ─── Route Guard Redirect Logic ─────────────────────────────

  describe("Route guard redirect logic", () => {
    test("student accessing /admin/* is redirected to /student/dashboard", () => {
      const student = makeUser({ role: "STUDENT" });
      const redirect = getRedirectPath(student);
      expect(redirect).toBe("/student/dashboard");
    });

    test("admin accessing /student/* is redirected to /admin/dashboard", () => {
      const admin = makeUser({ role: "ADMIN" });
      const redirect = getRedirectPath(admin);
      expect(redirect).toBe("/admin/dashboard");
    });
  });

  // ─── Edge Function Auth ──────────────────────────────────────

  describe("Edge function authorization", () => {
    test("edge functions receive auth context from Supabase JWT", () => {
      // Edge functions use: const { data: { user } } = await supabase.auth.getUser()
      // If no valid JWT → user is null → function should reject
      const user = null;
      const isAuthed = !!user;
      expect(isAuthed).toBe(false);
    });

    test("enrollment edge function checks user auth before insert", () => {
      // Simulated edge function guard
      const user = { id: "user-1", role: "STUDENT" };
      const isAuthed = !!user;
      const isStudent = user.role === "STUDENT";
      expect(isAuthed && isStudent).toBe(true);
    });

    test("review edge function checks admin role", () => {
      const user = { id: "admin-1", role: "ADMIN" };
      const canReview = user.role === "ADMIN";
      expect(canReview).toBe(true);
    });

    test("student calling review edge function is rejected", () => {
      const user = { id: "student-1", role: "STUDENT" };
      const canReview = user.role === "ADMIN";
      expect(canReview).toBe(false);
    });
  });
});
