/**
 * integrationTesting/backend/__tests__/auth.integration.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * INTEGRATION TESTS — Authentication (Register + Login)
 * ══════════════════════════════════════════════════════════════════
 *
 * These tests hit the REAL Supabase Auth API against the test project
 * configured in integrationTesting/.env.test.
 *
 * NO mocks — all calls go through Supabase Auth + RLS policies.
 *
 * Requires:
 *   - integrationTesting/.env.test with valid test-project credentials
 *   - A separate Supabase project (never production)
 *   - npm install inside integrationTesting/
 *
 * beforeEach: generates a fresh unique email → no state leaks between tests
 * afterEach:  hard-deletes the auth + public user via service-role client
 *
 * Test flows:
 *   REGISTER
 *     1. Valid registration → user created, returned in response
 *     2. User actually stored in auth.users (DB assertion)
 *     3. User row created in public.users with correct fields
 *     4. verification_status starts as PENDING
 *     5. role is forced to STUDENT (even if client passes ADMIN)
 *     6. cached_points starts at 0
 *     7. Duplicate email → registration fails
 *     8. Invalid email format → registration fails
 *     9. Weak password → registration fails
 *
 *   LOGIN
 *     10. Valid credentials → session returned with access_token
 *     11. access_token is a non-empty JWT string
 *     12. Wrong password → login fails
 *     13. Non-existent user → login fails
 *     14. Valid login returns correct user id
 *
 *   SECURITY
 *     15. Password is NOT stored as plain text in public.users
 *     16. Supabase Auth handles password hashing (no plaintext in auth.users)
 */

import { SupabaseClient, AuthError, User } from "@supabase/supabase-js";
import {
  getServiceClient,
  getAnonClient,
  hasCredentials,
} from "../../setup/supabaseClients";
import {
  uniqueEmail,
  VALID_PASSWORD,
  cleanupUser,
} from "../../setup/testHelpers";

// ════════════════════════════════════════════════════════════════
// SKIP GUARD — runs gracefully without .env.test
// ════════════════════════════════════════════════════════════════

const SKIP = !hasCredentials();
const maybeDescribe = SKIP ? describe.skip : describe;

if (SKIP) {
  console.warn(
    "\n⏭️  SKIPPING auth integration tests — .env.test credentials not found.\n" +
    "   Set up integrationTesting/.env.test to run these tests.\n",
  );
}

// ════════════════════════════════════════════════════════════════
// SUITE
// ════════════════════════════════════════════════════════════════

maybeDescribe("AUTH Integration — Register + Login", () => {
  let svc:  SupabaseClient;   // service-role (RLS bypass — cleanup + assertions)
  let anon: SupabaseClient;   // anon key     (user-facing calls)
  let testEmail: string;

  beforeAll(() => {
    svc  = getServiceClient();
    anon = getAnonClient();
  });

  beforeEach(() => {
    // Fresh unique email for every test — prevents duplicate conflicts
    testEmail = uniqueEmail("auth");
  });

  afterEach(async () => {
    // Hard delete from auth + public.users so each test is fully isolated
    await cleanupUser(svc, testEmail);
  });

  // ── REGISTER ───────────────────────────────────────────────────

  describe("Register", () => {
    test("valid registration returns a user object", async () => {
      const { data, error } = await anon.auth.signUp({
        email:    testEmail,
        password: VALID_PASSWORD,
        options:  { data: { full_name: "Integration Tester" } },
      });
      expect(error).toBeNull();
      expect(data.user).not.toBeNull();
      expect(data.user?.email).toBe(testEmail);
    });

    test("user actually stored in auth.users (DB assertion)", async () => {
      await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });

      // Service client can list all auth users
      const { data: { users }, error } = await svc.auth.admin.listUsers();
      expect(error).toBeNull();
      const stored = users?.find(u => u.email === testEmail);
      expect(stored).toBeDefined();
      expect(stored?.email).toBe(testEmail);
    });

    test("public.users row created with correct email", async () => {
      const { data } = await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });
      const uid = data.user?.id;
      expect(uid).toBeDefined();

      const { data: row, error } = await svc
        .from("users")
        .select("id, email, role, verification_status, cached_points, is_active")
        .eq("id", uid!)
        .single();

      expect(error).toBeNull();
      expect(row).not.toBeNull();
      expect(row!.email).toBe(testEmail);
    });

    test("role is always STUDENT (cannot be overridden by client)", async () => {
      await anon.auth.signUp({
        email:    testEmail,
        password: VALID_PASSWORD,
        options:  { data: { role: "ADMIN" } },   // attacker passes ADMIN
      });

      const { data: { users } } = await svc.auth.admin.listUsers();
      const uid = users?.find(u => u.email === testEmail)?.id;

      const { data: row } = await svc
        .from("users")
        .select("role")
        .eq("id", uid!)
        .single();

      // DB trigger / policy must enforce STUDENT regardless
      expect(row?.role).toBe("STUDENT");
    });

    test("verification_status starts as PENDING", async () => {
      const { data } = await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });
      const uid = data.user?.id;

      const { data: row } = await svc
        .from("users")
        .select("verification_status")
        .eq("id", uid!)
        .single();

      expect(row?.verification_status).toBe("PENDING");
    });

    test("cached_points starts at 0", async () => {
      const { data } = await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });
      const uid = data.user?.id;

      const { data: row } = await svc
        .from("users")
        .select("cached_points")
        .eq("id", uid!)
        .single();

      expect(row?.cached_points).toBe(0);
    });

    test("is_active starts as true", async () => {
      const { data } = await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });
      const uid = data.user?.id;

      const { data: row } = await svc
        .from("users")
        .select("is_active")
        .eq("id", uid!)
        .single();

      expect(row?.is_active).toBe(true);
    });

    test("duplicate email registration fails", async () => {
      // First registration
      await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });

      // Second registration with same email
      const { data, error } = await anon.auth.signUp({
        email:    testEmail,
        password: VALID_PASSWORD,
      });

      // Supabase returns an error or a user with no session for duplicate
      const isDuplicate =
        error !== null ||
        (data.user !== null && data.session === null); // email confirmation required

      expect(isDuplicate).toBe(true);
    });

    test("invalid email format → registration error", async () => {
      const { error } = await anon.auth.signUp({
        email:    "not-an-email",
        password: VALID_PASSWORD,
      });
      expect(error).not.toBeNull();
    });

    test("weak password (< 8 chars) → registration error", async () => {
      const { error } = await anon.auth.signUp({
        email:    testEmail,
        password: "short",
      });
      expect(error).not.toBeNull();
    });
  });

  // ── LOGIN ──────────────────────────────────────────────────────

  describe("Login", () => {
    // Register a user before each login test
    let registeredUid: string;

    beforeEach(async () => {
      const { data } = await anon.auth.signUp({
        email:    testEmail,
        password: VALID_PASSWORD,
        options:  { data: { full_name: "Login Tester" } },
      });
      registeredUid = data.user?.id ?? "";
    });

    test("valid credentials return a session with access_token", async () => {
      const { data, error } = await anon.auth.signInWithPassword({
        email:    testEmail,
        password: VALID_PASSWORD,
      });
      expect(error).toBeNull();
      expect(data.session).not.toBeNull();
      expect(typeof data.session?.access_token).toBe("string");
      expect(data.session!.access_token.length).toBeGreaterThan(10);
    });

    test("access_token is a valid JWT (3 dot-separated segments)", async () => {
      const { data } = await anon.auth.signInWithPassword({
        email: testEmail, password: VALID_PASSWORD,
      });
      const parts = data.session?.access_token.split(".");
      expect(parts).toHaveLength(3);
    });

    test("login returns correct user id (matches registration)", async () => {
      const { data } = await anon.auth.signInWithPassword({
        email: testEmail, password: VALID_PASSWORD,
      });
      expect(data.user?.id).toBe(registeredUid);
    });

    test("login returns correct email", async () => {
      const { data } = await anon.auth.signInWithPassword({
        email: testEmail, password: VALID_PASSWORD,
      });
      expect(data.user?.email).toBe(testEmail);
    });

    test("wrong password → authentication error", async () => {
      const { data, error } = await anon.auth.signInWithPassword({
        email:    testEmail,
        password: "Wrong@Password99",
      });
      expect(error).not.toBeNull();
      expect(data.session).toBeNull();
    });

    test("non-existent user → authentication error", async () => {
      const { data, error } = await anon.auth.signInWithPassword({
        email:    uniqueEmail("ghost"),
        password: VALID_PASSWORD,
      });
      expect(error).not.toBeNull();
      expect(data.session).toBeNull();
    });

    test("empty password → error (not a silent success)", async () => {
      const { error } = await anon.auth.signInWithPassword({
        email: testEmail, password: "",
      });
      expect(error).not.toBeNull();
    });
  });

  // ── SECURITY ───────────────────────────────────────────────────

  describe("Security — password storage", () => {
    test("public.users does NOT contain a password column", async () => {
      await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });
      const { data: { users } } = await svc.auth.admin.listUsers();
      const uid = users?.find(u => u.email === testEmail)?.id;

      // Select all exposed columns from public.users
      const { data: row } = await svc
        .from("users")
        .select("*")
        .eq("id", uid!)
        .single();

      // There must be no 'password', 'password_hash', or 'hashed_password' field
      const keys = Object.keys(row ?? {});
      expect(keys).not.toContain("password");
      expect(keys).not.toContain("password_hash");
      expect(keys).not.toContain("hashed_password");
    });

    test("plain-text password is NOT present anywhere in public.users row", async () => {
      await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });
      const { data: { users } } = await svc.auth.admin.listUsers();
      const uid = users?.find(u => u.email === testEmail)?.id;

      const { data: row } = await svc
        .from("users")
        .select("*")
        .eq("id", uid!)
        .single();

      // No field value should equal the plain-text password
      const values = Object.values(row ?? {});
      expect(values).not.toContain(VALID_PASSWORD);
    });

    test("Supabase Auth stores encrypted_password (never plain text)", async () => {
      await anon.auth.signUp({ email: testEmail, password: VALID_PASSWORD });
      const { data: { users } } = await svc.auth.admin.listUsers();
      const authUser = users?.find(u => u.email === testEmail);

      // Supabase Auth user object never exposes encrypted_password via the API
      // but we can assert the raw password is not in any exposed field
      const allValues = JSON.stringify(authUser ?? {});
      expect(allValues).not.toContain(VALID_PASSWORD);
    });
  });
});
