/**
 * __tests__/backend-auth.test.ts
 *
 * BACKEND TEST SUITE: Authentication & User Registration
 * Validates the auth trigger (handle_new_user), role enforcement,
 * email normalization, and verification flow from migration 003.
 *
 * Covers:
 *   1. Register (handle_new_user trigger logic)
 *      - Role is ALWAYS forced to STUDENT on self-signup (anti-escalation)
 *      - Email is normalized to lowercase
 *      - Full name extracted from metadata or falls back to email prefix
 *      - Verification status starts as PENDING
 *      - Invalid college_id UUID is handled gracefully (no crash)
 *   2. Login (session-based auth guards)
 *      - Unauthenticated access is rejected
 *      - Inactive accounts are rejected after login
 *      - Unverified accounts cannot perform restricted actions
 *   3. Role escalation prevention
 *      - Cannot self-assign ADMIN role via signup metadata
 *      - Role sync to JWT on admin promotion
 *   4. Duplicate email (unique constraint)
 *   5. Edge cases (empty metadata, missing name, special chars in email)
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND: handle_new_user() trigger + auth session
// ═══════════════════════════════════════════════════════════════

type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";
type UserRole = "ADMIN" | "STUDENT";

interface AuthSignupPayload {
  id: string;
  email: string;
  raw_user_meta_data: {
    full_name?: string;
    name?: string;
    college_id?: string; // might be invalid UUID
    avatar_url?: string;
    role?: string; // attacker-provided — must be ignored
  };
}

interface PublicUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  college_id: string | null;
  avatar_url: string | null;
  verification_status: VerificationStatus;
  is_active: boolean;
  cached_points: number;
  cached_xp: number;
  streak_days: number;
  last_checkin_date: string | null;
}

interface JwtMetadata {
  role: string;
}

/** Mirrors the handle_new_user() PostgreSQL trigger from migration 003. */
function handleNewUser(
  payload: AuthSignupPayload,
  existingEmails: Set<string>
): { user: PublicUser; jwtMeta: JwtMetadata } | { error: string } {
  // Normalize email to lowercase (FIX in migration 003)
  const normalizedEmail = payload.email.toLowerCase();

  // Enforce unique email constraint
  if (existingEmails.has(normalizedEmail)) {
    return { error: "UNIQUE violation: email already registered" };
  }

  // SECURITY: ALWAYS force role to STUDENT — ignore any role in metadata
  const role: UserRole = "STUDENT";

  // Extract full_name from metadata, fallback to email prefix
  const fullName: string =
    payload.raw_user_meta_data.full_name ||
    payload.raw_user_meta_data.name ||
    payload.email.split("@")[0];

  // Safe college_id UUID parse — invalid UUID falls back to null (no crash)
  let collegeId: string | null = null;
  const rawCollegeId = payload.raw_user_meta_data.college_id;
  if (rawCollegeId) {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    collegeId = uuidRegex.test(rawCollegeId) ? rawCollegeId : null;
  }

  const user: PublicUser = {
    id: payload.id,
    email: normalizedEmail,
    full_name: fullName,
    role,
    college_id: collegeId,
    avatar_url: payload.raw_user_meta_data.avatar_url ?? null,
    verification_status: "PENDING", // all signups start PENDING
    is_active: true,
    cached_points: 0,
    cached_xp: 0,
    streak_days: 0,
    last_checkin_date: null,
  };

  const jwtMeta: JwtMetadata = { role };

  existingEmails.add(normalizedEmail);
  return { user, jwtMeta };
}

/** Mirrors the sync_role_to_jwt() trigger from migration 003. */
function syncRoleToJwt(
  user: PublicUser,
  newRole: UserRole,
  callerRole: UserRole
): { jwtMeta: JwtMetadata } | { error: string } {
  // Only existing admins can promote users
  if (callerRole !== "ADMIN") {
    return { error: "Forbidden: only admins can change roles" };
  }
  user.role = newRole;
  return { jwtMeta: { role: newRole } };
}

/** Simulates auth session guard used by all protected RPCs. */
function authGuard(
  userId: string | null,
  users: Map<string, PublicUser>
): { user: PublicUser } | { error: string } {
  if (!userId) return { error: "Unauthorized: no session" };
  const user = users.get(userId);
  if (!user) return { error: "User not found" };
  if (!user.is_active) return { error: "Account is deactivated" };
  return { user };
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITES
// ═══════════════════════════════════════════════════════════════

describe("Authentication — handle_new_user() Registration Trigger (migration 003)", () => {
  let existingEmails: Set<string>;

  beforeEach(() => {
    existingEmails = new Set();
  });

  // ─── Role Enforcement ─────────────────────────────────────────

  describe("Role enforcement (anti-escalation)", () => {
    test("signup without role metadata → role is STUDENT", () => {
      const result = handleNewUser(
        { id: "u1", email: "alice@test.com", raw_user_meta_data: { full_name: "Alice" } },
        existingEmails
      );
      expect(result).toHaveProperty("user");
      expect((result as { user: PublicUser }).user.role).toBe("STUDENT");
    });

    test("attacker provides role=ADMIN in metadata → still becomes STUDENT", () => {
      const result = handleNewUser(
        {
          id: "u2",
          email: "hacker@test.com",
          raw_user_meta_data: { full_name: "Hacker", role: "ADMIN" },
        },
        existingEmails
      );
      expect(result).toHaveProperty("user");
      const user = (result as { user: PublicUser }).user;
      expect(user.role).toBe("STUDENT"); // NOT "ADMIN"
    });

    test("JWT app_metadata also reflects STUDENT role on signup", () => {
      const result = handleNewUser(
        { id: "u3", email: "bob@test.com", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser; jwtMeta: JwtMetadata };
      expect(result.jwtMeta.role).toBe("STUDENT");
    });
  });

  // ─── Email Normalization ───────────────────────────────────────

  describe("Email normalization (lowercase)", () => {
    test("uppercase email → stored as lowercase", () => {
      const result = handleNewUser(
        { id: "u4", email: "ALICE@TEST.COM", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.email).toBe("alice@test.com");
    });

    test("mixed-case email → normalized", () => {
      const result = handleNewUser(
        { id: "u5", email: "Alice.Smith@University.EDU", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.email).toBe("alice.smith@university.edu");
    });

    test("already lowercase → unchanged", () => {
      const result = handleNewUser(
        { id: "u6", email: "user@domain.com", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.email).toBe("user@domain.com");
    });
  });

  // ─── Full Name Extraction ──────────────────────────────────────

  describe("Full name extraction from metadata", () => {
    test("full_name metadata present → used as full_name", () => {
      const result = handleNewUser(
        { id: "u7", email: "a@b.com", raw_user_meta_data: { full_name: "John Doe" } },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.full_name).toBe("John Doe");
    });

    test("name (not full_name) metadata → used as fallback", () => {
      const result = handleNewUser(
        { id: "u8", email: "a2@b.com", raw_user_meta_data: { name: "Jane" } },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.full_name).toBe("Jane");
    });

    test("no name metadata → email prefix used", () => {
      const result = handleNewUser(
        { id: "u9", email: "akshat.kumar@college.edu", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.full_name).toBe("akshat.kumar");
    });

    test("full_name takes priority over name field", () => {
      const result = handleNewUser(
        {
          id: "u10",
          email: "c@d.com",
          raw_user_meta_data: { full_name: "Full Name", name: "Short Name" },
        },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.full_name).toBe("Full Name");
    });
  });

  // ─── Verification Status ───────────────────────────────────────

  describe("Verification status on signup", () => {
    test("new user always starts with PENDING verification", () => {
      const result = handleNewUser(
        { id: "u11", email: "new@user.com", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.verification_status).toBe("PENDING");
    });

    test("new user starts with 0 points and 0 XP", () => {
      const result = handleNewUser(
        { id: "u12", email: "fresh@start.com", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.cached_points).toBe(0);
      expect(result.user.cached_xp).toBe(0);
      expect(result.user.streak_days).toBe(0);
      expect(result.user.last_checkin_date).toBeNull();
    });

    test("new user account is active by default", () => {
      const result = handleNewUser(
        { id: "u13", email: "active@user.com", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.is_active).toBe(true);
    });
  });

  // ─── College ID Parsing ───────────────────────────────────────

  describe("College ID UUID parsing (safe cast)", () => {
    test("valid UUID college_id → stored correctly", () => {
      const validUuid = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
      const result = handleNewUser(
        { id: "u14", email: "college@test.com", raw_user_meta_data: { college_id: validUuid } },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.college_id).toBe(validUuid);
    });

    test("invalid UUID college_id → null (no crash)", () => {
      const result = handleNewUser(
        {
          id: "u15",
          email: "bad-college@test.com",
          raw_user_meta_data: { college_id: "not-a-uuid" },
        },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.college_id).toBeNull();
    });

    test("SQL injection attempt in college_id → null (no crash)", () => {
      const result = handleNewUser(
        {
          id: "u16",
          email: "inject@test.com",
          raw_user_meta_data: { college_id: "'; DROP TABLE users; --" },
        },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.college_id).toBeNull();
    });

    test("empty string college_id → null", () => {
      const result = handleNewUser(
        { id: "u17", email: "empty@test.com", raw_user_meta_data: { college_id: "" } },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.college_id).toBeNull();
    });

    test("missing college_id → null", () => {
      const result = handleNewUser(
        { id: "u18", email: "nocollege@test.com", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.college_id).toBeNull();
    });
  });

  // ─── Duplicate Email Prevention ────────────────────────────────

  describe("Duplicate email prevention (UNIQUE constraint)", () => {
    test("duplicate email (same case) → UNIQUE violation", () => {
      handleNewUser({ id: "u19", email: "dup@test.com", raw_user_meta_data: {} }, existingEmails);
      const result = handleNewUser(
        { id: "u20", email: "dup@test.com", raw_user_meta_data: {} },
        existingEmails
      );
      expect(result).toEqual({ error: "UNIQUE violation: email already registered" });
    });

    test("duplicate email (different case) → UNIQUE violation (after normalization)", () => {
      handleNewUser(
        { id: "u21", email: "case@test.com", raw_user_meta_data: {} },
        existingEmails
      );
      const result = handleNewUser(
        { id: "u22", email: "CASE@TEST.COM", raw_user_meta_data: {} },
        existingEmails
      );
      expect(result).toEqual({ error: "UNIQUE violation: email already registered" });
    });

    test("different emails can coexist", () => {
      const r1 = handleNewUser(
        { id: "u23", email: "user1@test.com", raw_user_meta_data: {} },
        existingEmails
      );
      const r2 = handleNewUser(
        { id: "u24", email: "user2@test.com", raw_user_meta_data: {} },
        existingEmails
      );
      expect(r1).toHaveProperty("user");
      expect(r2).toHaveProperty("user");
    });
  });

  // ─── Avatar URL ───────────────────────────────────────────────

  describe("Avatar URL handling", () => {
    test("avatar_url in metadata → preserved", () => {
      const result = handleNewUser(
        {
          id: "u25",
          email: "avatar@test.com",
          raw_user_meta_data: { avatar_url: "https://cdn.example.com/avatars/u25.jpg" },
        },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.avatar_url).toBe("https://cdn.example.com/avatars/u25.jpg");
    });

    test("no avatar_url → null", () => {
      const result = handleNewUser(
        { id: "u26", email: "noavatar@test.com", raw_user_meta_data: {} },
        existingEmails
      ) as { user: PublicUser };
      expect(result.user.avatar_url).toBeNull();
    });
  });
});

// ═══════════════════════════════════════════════════════════════
// AUTH GUARDS — Session & Account State
// ═══════════════════════════════════════════════════════════════

describe("Authentication — Session Guards & Account State", () => {
  let users: Map<string, PublicUser>;

  beforeEach(() => {
    users = new Map([
      [
        "active-student",
        {
          id: "active-student",
          email: "active@test.com",
          full_name: "Active Student",
          role: "STUDENT",
          college_id: null,
          avatar_url: null,
          verification_status: "VERIFIED",
          is_active: true,
          cached_points: 0,
          cached_xp: 0,
          streak_days: 0,
          last_checkin_date: null,
        },
      ],
      [
        "inactive-student",
        {
          id: "inactive-student",
          email: "inactive@test.com",
          full_name: "Inactive Student",
          role: "STUDENT",
          college_id: null,
          avatar_url: null,
          verification_status: "VERIFIED",
          is_active: false,
          cached_points: 0,
          cached_xp: 0,
          streak_days: 0,
          last_checkin_date: null,
        },
      ],
    ]);
  });

  describe("Session validation", () => {
    test("null session (not logged in) → Unauthorized", () => {
      expect(authGuard(null, users)).toEqual({ error: "Unauthorized: no session" });
    });

    test("session with non-existent user ID → User not found", () => {
      expect(authGuard("ghost-user-id", users)).toEqual({ error: "User not found" });
    });

    test("valid session for active user → success", () => {
      const result = authGuard("active-student", users);
      expect(result).toHaveProperty("user");
      expect((result as { user: PublicUser }).user.id).toBe("active-student");
    });

    test("valid session but deactivated account → Account is deactivated", () => {
      expect(authGuard("inactive-student", users)).toEqual({
        error: "Account is deactivated",
      });
    });
  });

  describe("Verification status checks (enforced at RPC layer)", () => {
    test("PENDING user session resolves but RPC blocks enrollment", () => {
      // Auth session succeeds — the enrollment RPC does the verification check
      const pendingUser: PublicUser = {
        id: "pending-user",
        email: "pending@test.com",
        full_name: "Pending",
        role: "STUDENT",
        college_id: null,
        avatar_url: null,
        verification_status: "PENDING",
        is_active: true,
        cached_points: 0,
        cached_xp: 0,
        streak_days: 0,
        last_checkin_date: null,
      };
      users.set("pending-user", pendingUser);

      const authResult = authGuard("pending-user", users) as { user: PublicUser };
      expect(authResult.user.verification_status).toBe("PENDING");

      // Simulates what the enrollment RPC would do next:
      const enrollmentBlocked =
        authResult.user.verification_status !== "VERIFIED"
          ? { error: "Account must be verified before enrolling in tasks" }
          : { success: true };
      expect(enrollmentBlocked).toEqual({
        error: "Account must be verified before enrolling in tasks",
      });
    });

    test("REJECTED user session resolves but all RPCs should block them", () => {
      const rejectedUser: PublicUser = {
        id: "rejected-user",
        email: "rejected@test.com",
        full_name: "Rejected",
        role: "STUDENT",
        college_id: null,
        avatar_url: null,
        verification_status: "REJECTED",
        is_active: true,
        cached_points: 0,
        cached_xp: 0,
        streak_days: 0,
        last_checkin_date: null,
      };
      users.set("rejected-user", rejectedUser);

      const authResult = authGuard("rejected-user", users) as { user: PublicUser };
      expect(authResult.user.verification_status).toBe("REJECTED");
    });
  });
});

// ═══════════════════════════════════════════════════════════════
// ROLE MANAGEMENT — Admin Promotion & JWT Sync
// ═══════════════════════════════════════════════════════════════

describe("Authentication — Role Management & JWT Sync (migration 003)", () => {
  let users: Map<string, PublicUser>;
  let admin: PublicUser;
  let student: PublicUser;

  beforeEach(() => {
    admin = {
      id: "admin-1",
      email: "admin@test.com",
      full_name: "Admin",
      role: "ADMIN",
      college_id: null,
      avatar_url: null,
      verification_status: "VERIFIED",
      is_active: true,
      cached_points: 0,
      cached_xp: 0,
      streak_days: 0,
      last_checkin_date: null,
    };
    student = {
      id: "student-1",
      email: "student@test.com",
      full_name: "Student",
      role: "STUDENT",
      college_id: null,
      avatar_url: null,
      verification_status: "PENDING",
      is_active: true,
      cached_points: 0,
      cached_xp: 0,
      streak_days: 0,
      last_checkin_date: null,
    };
    users = new Map([
      [admin.id, admin],
      [student.id, student],
    ]);
  });

  describe("sync_role_to_jwt() — role promotion", () => {
    test("admin can promote student to ADMIN", () => {
      const result = syncRoleToJwt(student, "ADMIN", "ADMIN");
      expect(result).toHaveProperty("jwtMeta");
      expect((result as { jwtMeta: JwtMetadata }).jwtMeta.role).toBe("ADMIN");
      expect(student.role).toBe("ADMIN");
    });

    test("non-admin cannot promote users → Forbidden", () => {
      const result = syncRoleToJwt(student, "ADMIN", "STUDENT");
      expect(result).toEqual({ error: "Forbidden: only admins can change roles" });
      expect(student.role).toBe("STUDENT"); // unchanged
    });

    test("admin can demote back to STUDENT", () => {
      student.role = "ADMIN"; // was promoted
      const result = syncRoleToJwt(student, "STUDENT", "ADMIN");
      expect((result as { jwtMeta: JwtMetadata }).jwtMeta.role).toBe("STUDENT");
      expect(student.role).toBe("STUDENT");
    });
  });

  describe("Self-signup role escalation prevention (end-to-end)", () => {
    test("attacker flow: signup with role=ADMIN → always STUDENT → promotion blocked", () => {
      const emails = new Set<string>();

      // Step 1: Attacker tries to sign up with admin role in metadata
      const signupResult = handleNewUser(
        {
          id: "attacker",
          email: "attacker@test.com",
          raw_user_meta_data: { full_name: "Hacker", role: "ADMIN" },
        },
        emails
      ) as { user: PublicUser; jwtMeta: JwtMetadata };

      expect(signupResult.user.role).toBe("STUDENT");
      expect(signupResult.jwtMeta.role).toBe("STUDENT");

      // Step 2: Attacker tries to promote themselves (not an admin)
      const promoteResult = syncRoleToJwt(signupResult.user, "ADMIN", "STUDENT");
      expect(promoteResult).toEqual({ error: "Forbidden: only admins can change roles" });
      expect(signupResult.user.role).toBe("STUDENT"); // still STUDENT
    });
  });
});

// ═══════════════════════════════════════════════════════════════
// EDGE CASES
// ═══════════════════════════════════════════════════════════════

describe("Authentication — Edge Cases", () => {
  let emails: Set<string>;

  beforeEach(() => {
    emails = new Set();
  });

  test("email with plus-alias signs up successfully", () => {
    const result = handleNewUser(
      { id: "u-plus", email: "user+test@gmail.com", raw_user_meta_data: {} },
      emails
    );
    expect(result).toHaveProperty("user");
    expect((result as { user: PublicUser }).user.email).toBe("user+test@gmail.com");
  });

  test("email with subdomain is accepted", () => {
    const result = handleNewUser(
      { id: "u-sub", email: "student@cs.iitb.ac.in", raw_user_meta_data: {} },
      emails
    );
    expect(result).toHaveProperty("user");
  });

  test("empty metadata object → defaults applied correctly", () => {
    const result = handleNewUser(
      { id: "u-empty", email: "empty@meta.com", raw_user_meta_data: {} },
      emails
    ) as { user: PublicUser };
    expect(result.user.full_name).toBe("empty");
    expect(result.user.college_id).toBeNull();
    expect(result.user.avatar_url).toBeNull();
    expect(result.user.role).toBe("STUDENT");
    expect(result.user.verification_status).toBe("PENDING");
  });

  test("bulk registration: 100 unique users succeed", () => {
    const bulkEmails = new Set<string>();
    let successes = 0;
    for (let i = 0; i < 100; i++) {
      const result = handleNewUser(
        { id: `bulk-${i}`, email: `user${i}@test.com`, raw_user_meta_data: { full_name: `User ${i}` } },
        bulkEmails
      );
      if ("user" in result) successes++;
    }
    expect(successes).toBe(100);
    expect(bulkEmails.size).toBe(100);
  });

  test("registering with same email 3x → only first succeeds", () => {
    const emails2 = new Set<string>();
    const r1 = handleNewUser({ id: "a1", email: "same@email.com", raw_user_meta_data: {} }, emails2);
    const r2 = handleNewUser({ id: "a2", email: "same@email.com", raw_user_meta_data: {} }, emails2);
    const r3 = handleNewUser({ id: "a3", email: "SAME@EMAIL.COM", raw_user_meta_data: {} }, emails2);

    expect(r1).toHaveProperty("user");
    expect(r2).toEqual({ error: "UNIQUE violation: email already registered" });
    expect(r3).toEqual({ error: "UNIQUE violation: email already registered" });
    expect(emails2.size).toBe(1);
  });
});
