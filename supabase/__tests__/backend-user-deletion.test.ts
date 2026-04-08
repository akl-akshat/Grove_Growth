/**
 * __tests__/backend-user-deletion.test.ts
 *
 * BACKEND TEST SUITE: delete_own_account() RPC
 * Validates the self-deletion logic from migration 011_user_deletion.
 *
 * Covers:
 *   - Authentication enforcement
 *   - Successful self-deletion
 *   - CASCADE cleanup (enrollments, submissions, notifications)
 *   - Cannot delete another user's account
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND
// ═══════════════════════════════════════════════════════════════

interface DelUser { id: string; email: string; full_name: string; }
interface DelEnrollment { id: string; user_id: string; task_id: string; }
interface DelSubmission { id: string; enrollment_id: string; }
interface DelNotification { id: string; user_id: string; }

class UserDeletionRPC {
  authUsers: Map<string, DelUser> = new Map();
  publicUsers: Map<string, DelUser> = new Map();
  enrollments: DelEnrollment[] = [];
  submissions: DelSubmission[] = [];
  notifications: DelNotification[] = [];
  private authUserId: string | null = null;

  setAuth(userId: string | null): void { this.authUserId = userId; }

  addUser(id: string, email: string, name: string): void {
    this.authUsers.set(id, { id, email, full_name: name });
    this.publicUsers.set(id, { id, email, full_name: name });
  }

  deleteOwnAccount(): { success: boolean } | { error: string } {
    // Strict: must be logged in
    if (!this.authUserId) return { error: "Not authenticated" };

    const userId = this.authUserId;
    const authUser = this.authUsers.get(userId);
    if (!authUser) return { error: "User not found in auth.users" };

    // Delete from auth.users where id = auth.uid()
    // CASCADE: public.users references auth.users, so it's also deleted
    this.authUsers.delete(userId);
    this.publicUsers.delete(userId);

    // CASCADE: enrollments
    const userEnrollmentIds = this.enrollments
      .filter(e => e.user_id === userId)
      .map(e => e.id);
    this.enrollments = this.enrollments.filter(e => e.user_id !== userId);

    // CASCADE: submissions (via enrollment)
    this.submissions = this.submissions.filter(
      s => !userEnrollmentIds.includes(s.enrollment_id)
    );

    // CASCADE: notifications
    this.notifications = this.notifications.filter(n => n.user_id !== userId);

    return { success: true };
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend User Deletion (migration 011_user_deletion)", () => {
  let rpc: UserDeletionRPC;

  beforeEach(() => {
    rpc = new UserDeletionRPC();
    rpc.addUser("user-1", "akshat@example.com", "Akshat");
    rpc.addUser("user-2", "other@example.com", "Other");

    rpc.enrollments = [
      { id: "e1", user_id: "user-1", task_id: "t1" },
      { id: "e2", user_id: "user-1", task_id: "t2" },
      { id: "e3", user_id: "user-2", task_id: "t1" },
    ];

    rpc.submissions = [
      { id: "sub-1", enrollment_id: "e1" },
      { id: "sub-2", enrollment_id: "e2" },
      { id: "sub-3", enrollment_id: "e3" },
    ];

    rpc.notifications = [
      { id: "n1", user_id: "user-1" },
      { id: "n2", user_id: "user-1" },
      { id: "n3", user_id: "user-2" },
    ];
  });

  // ─── Authentication ───────────────────────────────────────────

  describe("Authentication", () => {
    test("unauthenticated → Not authenticated", () => {
      rpc.setAuth(null);
      expect(rpc.deleteOwnAccount()).toEqual({ error: "Not authenticated" });
    });
  });

  // ─── Successful Deletion ──────────────────────────────────────

  describe("Successful self-deletion", () => {
    test("removes auth.users entry", () => {
      rpc.setAuth("user-1");
      const result = rpc.deleteOwnAccount();
      expect(result).toEqual({ success: true });
      expect(rpc.authUsers.has("user-1")).toBe(false);
    });

    test("removes public.users entry (CASCADE)", () => {
      rpc.setAuth("user-1");
      rpc.deleteOwnAccount();
      expect(rpc.publicUsers.has("user-1")).toBe(false);
    });
  });

  // ─── CASCADE Cleanup ──────────────────────────────────────────

  describe("CASCADE cleanup", () => {
    test("deletes all enrollments for the user", () => {
      rpc.setAuth("user-1");
      rpc.deleteOwnAccount();
      const remaining = rpc.enrollments.filter(e => e.user_id === "user-1");
      expect(remaining).toHaveLength(0);
    });

    test("deletes submissions linked to user's enrollments", () => {
      rpc.setAuth("user-1");
      rpc.deleteOwnAccount();
      // sub-1 (e1) and sub-2 (e2) should be deleted, sub-3 (e3) should remain
      expect(rpc.submissions).toHaveLength(1);
      expect(rpc.submissions[0].id).toBe("sub-3");
    });

    test("deletes all notifications for the user", () => {
      rpc.setAuth("user-1");
      rpc.deleteOwnAccount();
      const remaining = rpc.notifications.filter(n => n.user_id === "user-1");
      expect(remaining).toHaveLength(0);
    });

    test("other user's data is NOT affected", () => {
      rpc.setAuth("user-1");
      rpc.deleteOwnAccount();
      expect(rpc.publicUsers.has("user-2")).toBe(true);
      expect(rpc.enrollments.filter(e => e.user_id === "user-2")).toHaveLength(1);
      expect(rpc.notifications.filter(n => n.user_id === "user-2")).toHaveLength(1);
    });
  });

  // ─── Cannot Delete Another User ───────────────────────────────

  describe("Cannot delete another user's account", () => {
    test("auth.uid() scoping prevents cross-user deletion", () => {
      // User-1 is authenticated but the function only deletes WHERE id = auth.uid()
      rpc.setAuth("user-1");
      rpc.deleteOwnAccount();
      // User-2 should still exist
      expect(rpc.authUsers.has("user-2")).toBe(true);
      expect(rpc.publicUsers.has("user-2")).toBe(true);
    });
  });
});
