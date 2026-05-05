/**
 * backend/__tests__/user.model.test.ts
 *
 * UNIT TESTS — User Model
 *
 * Covers:
 *   1. Valid user creation
 *   2. Duplicate email prevention
 *   3. Password hashing correctness
 *   4. Password comparison
 *   5. Invalid input validation (email, password rules)
 *   6. Role is always STUDENT regardless of input
 *   7. Email normalization (lowercase)
 *   8. Invalid college_id UUID → null
 *   9. Correct data stored (no extra real DB calls)
 *
 * DB is fully mocked — no real Supabase/PostgreSQL calls.
 */

import bcrypt from "bcryptjs";
import {
  UserModel,
  UserRecord,
  UserRepository,
  validateEmail,
  validatePassword,
} from "../models/user.model";

// ════════════════════════════════════════════════════════════════
// MOCK DATABASE FACTORY
// Returns a fresh in-memory mock repository per test.
// ════════════════════════════════════════════════════════════════

function createMockDb(seed: UserRecord[] = []): jest.Mocked<UserRepository> {
  const store = new Map<string, UserRecord>(seed.map(u => [u.email, u]));

  return {
    findByEmail: jest.fn(async (email: string) => store.get(email) ?? null),
    save: jest.fn(async (user: UserRecord) => {
      store.set(user.email, user);
      return user;
    }),
    findById: jest.fn(async (id: string) => {
      return [...store.values()].find(u => u.id === id) ?? null;
    }),
  };
}

// ════════════════════════════════════════════════════════════════
// HELPER — minimal valid input
// ════════════════════════════════════════════════════════════════

const VALID_INPUT = {
  email: "akshat@grove.edu",
  password: "SecurePass1",
  full_name: "Akshat Kumar",
};

// ════════════════════════════════════════════════════════════════
// TEST SUITES
// ════════════════════════════════════════════════════════════════

describe("UserModel — Standalone Validators", () => {
  describe("validateEmail()", () => {
    test("valid email → true", () => {
      expect(validateEmail("user@domain.com")).toBe(true);
    });
    test("email with subdomain → true", () => {
      expect(validateEmail("a@cs.iitb.ac.in")).toBe(true);
    });
    test("email with plus alias → true", () => {
      expect(validateEmail("user+tag@gmail.com")).toBe(true);
    });
    test("missing @ → false", () => {
      expect(validateEmail("notanemail")).toBe(false);
    });
    test("missing domain → false", () => {
      expect(validateEmail("user@")).toBe(false);
    });
    test("empty string → false", () => {
      expect(validateEmail("")).toBe(false);
    });
  });

  describe("validatePassword()", () => {
    test("valid password → { valid: true }", () => {
      expect(validatePassword("SecurePass1").valid).toBe(true);
    });
    test("too short (< 8 chars) → invalid", () => {
      const r = validatePassword("Ab1");
      expect(r.valid).toBe(false);
      expect(r.reason).toContain("8 characters");
    });
    test("no uppercase → invalid", () => {
      const r = validatePassword("securepass1");
      expect(r.valid).toBe(false);
      expect(r.reason).toContain("uppercase");
    });
    test("no digit → invalid", () => {
      const r = validatePassword("SecurePass");
      expect(r.valid).toBe(false);
      expect(r.reason).toContain("digit");
    });
    test("exactly 8 chars with uppercase + digit → valid", () => {
      expect(validatePassword("Abcdef1!").valid).toBe(true);
    });
  });
});

describe("UserModel — createUser()", () => {
  let db: jest.Mocked<UserRepository>;
  let model: UserModel;

  beforeEach(() => {
    db = createMockDb();
    model = new UserModel(db);
  });

  // ─── Success: Valid User Creation ────────────────────────────

  describe("Valid user creation", () => {
    test("returns user record with correct fields", async () => {
      const result = await model.createUser(VALID_INPUT);
      expect(result).toHaveProperty("user");
      const { user } = result as { user: UserRecord };
      expect(user.email).toBe("akshat@grove.edu");
      expect(user.full_name).toBe("Akshat Kumar");
      expect(user.role).toBe("STUDENT");
      expect(user.verification_status).toBe("PENDING");
      expect(user.is_active).toBe(true);
      expect(user.cached_points).toBe(0);
      expect(user.cached_xp).toBe(0);
    });

    test("save() is called exactly once with the correct user", async () => {
      await model.createUser(VALID_INPUT);
      expect(db.save).toHaveBeenCalledTimes(1);
      const savedUser = db.save.mock.calls[0][0] as UserRecord;
      expect(savedUser.email).toBe("akshat@grove.edu");
      expect(savedUser.role).toBe("STUDENT");
    });

    test("findByEmail() called once with normalized email", async () => {
      await model.createUser({ ...VALID_INPUT, email: "AKSHAT@GROVE.EDU" });
      expect(db.findByEmail).toHaveBeenCalledWith("akshat@grove.edu");
    });

    test("no real DB side effects — only save() and findByEmail() called", async () => {
      await model.createUser(VALID_INPUT);
      // Only the two expected calls — no other DB operations
      expect(db.save).toHaveBeenCalledTimes(1);
      expect(db.findByEmail).toHaveBeenCalledTimes(1);
      expect(db.findById).not.toHaveBeenCalled();
    });

    test("full_name falls back to email prefix when not provided", async () => {
      const result = await model.createUser({
        email: "john.doe@test.com",
        password: "SecurePass1",
      });
      const { user } = result as { user: UserRecord };
      expect(user.full_name).toBe("john.doe");
    });
  });

  // ─── Email Normalization ──────────────────────────────────────

  describe("Email normalization", () => {
    test("uppercase email is stored as lowercase", async () => {
      const result = await model.createUser({
        ...VALID_INPUT,
        email: "ALICE@GROVE.EDU",
      });
      const { user } = result as { user: UserRecord };
      expect(user.email).toBe("alice@grove.edu");
    });

    test("mixed-case email is normalized", async () => {
      const result = await model.createUser({
        ...VALID_INPUT,
        email: "Alice.Smith@University.EDU",
      });
      const { user } = result as { user: UserRecord };
      expect(user.email).toBe("alice.smith@university.edu");
    });
  });

  // ─── Duplicate Email ──────────────────────────────────────────

  describe("Duplicate email prevention", () => {
    test("duplicate email (same case) → error, no save()", async () => {
      await model.createUser(VALID_INPUT);
      db.save.mockClear();

      const result = await model.createUser({ ...VALID_INPUT, password: "OtherPass1" });
      expect(result).toEqual({ error: "Email already registered" });
      expect(db.save).not.toHaveBeenCalled();
    });

    test("duplicate email (different case) → error after normalization", async () => {
      await model.createUser(VALID_INPUT);
      db.save.mockClear();

      const result = await model.createUser({
        ...VALID_INPUT,
        email: "AKSHAT@GROVE.EDU",
      });
      expect(result).toEqual({ error: "Email already registered" });
      expect(db.save).not.toHaveBeenCalled();
    });

    test("different email → both created successfully", async () => {
      const r1 = await model.createUser(VALID_INPUT);
      const r2 = await model.createUser({ ...VALID_INPUT, email: "bob@grove.edu" });
      expect(r1).toHaveProperty("user");
      expect(r2).toHaveProperty("user");
      expect(db.save).toHaveBeenCalledTimes(2);
    });
  });

  // ─── Password Hashing ─────────────────────────────────────────

  describe("Password hashing", () => {
    test("password is NOT stored as plain text", async () => {
      const result = await model.createUser(VALID_INPUT);
      const { user } = result as { user: UserRecord };
      expect(user.password_hash).not.toBe(VALID_INPUT.password);
    });

    test("stored hash is a valid bcrypt hash", async () => {
      const result = await model.createUser(VALID_INPUT);
      const { user } = result as { user: UserRecord };
      // bcrypt hashes start with $2b$ or $2a$
      expect(user.password_hash).toMatch(/^\$2[ab]\$\d+\$/);
    });

    test("two registrations with the same password produce different hashes (salt)", async () => {
      const r1 = await model.createUser(VALID_INPUT);
      const r2 = await model.createUser({ ...VALID_INPUT, email: "bob@grove.edu" });
      const hash1 = (r1 as { user: UserRecord }).user.password_hash;
      const hash2 = (r2 as { user: UserRecord }).user.password_hash;
      expect(hash1).not.toBe(hash2);
    });
  });

  // ─── Role Enforcement (anti-escalation) ───────────────────────

  describe("Role enforcement — always STUDENT", () => {
    test("attacker passes role=ADMIN → stored as STUDENT", async () => {
      const result = await model.createUser({ ...VALID_INPUT, role: "ADMIN" });
      const { user } = result as { user: UserRecord };
      expect(user.role).toBe("STUDENT");
    });

    test("role=STUDENT explicit → still STUDENT", async () => {
      const result = await model.createUser({ ...VALID_INPUT, role: "STUDENT" });
      const { user } = result as { user: UserRecord };
      expect(user.role).toBe("STUDENT");
    });
  });

  // ─── Input Validation Errors ──────────────────────────────────

  describe("Input validation — returns errors, no DB save", () => {
    test("invalid email → error, no save()", async () => {
      const result = await model.createUser({ ...VALID_INPUT, email: "not-an-email" });
      expect(result).toEqual({ error: "Invalid email address" });
      expect(db.save).not.toHaveBeenCalled();
    });

    test("empty email → error", async () => {
      const result = await model.createUser({ ...VALID_INPUT, email: "" });
      expect(result).toEqual({ error: "Invalid email address" });
      expect(db.save).not.toHaveBeenCalled();
    });

    test("password too short → error, no save()", async () => {
      const result = await model.createUser({ ...VALID_INPUT, password: "Sh0rt" });
      expect(result).toHaveProperty("error");
      expect((result as { error: string }).error).toContain("8 characters");
      expect(db.save).not.toHaveBeenCalled();
    });

    test("password missing uppercase → error", async () => {
      const result = await model.createUser({ ...VALID_INPUT, password: "lowercase1" });
      expect((result as { error: string }).error).toContain("uppercase");
    });

    test("password missing digit → error", async () => {
      const result = await model.createUser({ ...VALID_INPUT, password: "NoDigitPass" });
      expect((result as { error: string }).error).toContain("digit");
    });
  });

  // ─── College ID UUID Validation ───────────────────────────────

  describe("College ID UUID parsing", () => {
    const VALID_UUID = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";

    test("valid UUID → stored correctly", async () => {
      const result = await model.createUser({ ...VALID_INPUT, college_id: VALID_UUID });
      const { user } = result as { user: UserRecord };
      expect(user.college_id).toBe(VALID_UUID);
    });

    test("invalid UUID → null (no crash)", async () => {
      const result = await model.createUser({ ...VALID_INPUT, college_id: "not-a-uuid" });
      const { user } = result as { user: UserRecord };
      expect(user.college_id).toBeNull();
    });

    test("SQL injection in college_id → null", async () => {
      const result = await model.createUser({ ...VALID_INPUT, college_id: "'; DROP TABLE users; --" });
      const { user } = result as { user: UserRecord };
      expect(user.college_id).toBeNull();
    });

    test("empty college_id → null", async () => {
      const result = await model.createUser({ ...VALID_INPUT, college_id: "" });
      const { user } = result as { user: UserRecord };
      expect(user.college_id).toBeNull();
    });

    test("no college_id → null", async () => {
      const result = await model.createUser(VALID_INPUT);
      const { user } = result as { user: UserRecord };
      expect(user.college_id).toBeNull();
    });
  });

  // ─── Correct Data Stored ──────────────────────────────────────

  describe("Correct data stored in mock DB", () => {
    test("save() called with the exact user object that is returned", async () => {
      const result = await model.createUser(VALID_INPUT);
      const returned = (result as { user: UserRecord }).user;
      const saved = db.save.mock.calls[0][0] as UserRecord;
      expect(saved).toEqual(returned);
    });

    test("initial points and XP are 0", async () => {
      const result = await model.createUser(VALID_INPUT);
      const { user } = result as { user: UserRecord };
      expect(user.cached_points).toBe(0);
      expect(user.cached_xp).toBe(0);
    });

    test("verification_status starts as PENDING", async () => {
      const result = await model.createUser(VALID_INPUT);
      const { user } = result as { user: UserRecord };
      expect(user.verification_status).toBe("PENDING");
    });

    test("is_active starts as true", async () => {
      const result = await model.createUser(VALID_INPUT);
      const { user } = result as { user: UserRecord };
      expect(user.is_active).toBe(true);
    });
  });
});

// ════════════════════════════════════════════════════════════════
// verifyPassword()
// ════════════════════════════════════════════════════════════════

describe("UserModel — verifyPassword()", () => {
  let model: UserModel;

  beforeEach(() => {
    model = new UserModel(createMockDb());
  });

  test("correct password → true", async () => {
    const hash = await bcrypt.hash("MyPassword1", 10);
    expect(await model.verifyPassword("MyPassword1", hash)).toBe(true);
  });

  test("wrong password → false", async () => {
    const hash = await bcrypt.hash("MyPassword1", 10);
    expect(await model.verifyPassword("WrongPass1", hash)).toBe(false);
  });

  test("empty password → false", async () => {
    const hash = await bcrypt.hash("MyPassword1", 10);
    expect(await model.verifyPassword("", hash)).toBe(false);
  });

  test("case-sensitive: lowercase of correct → false", async () => {
    const hash = await bcrypt.hash("MyPassword1", 10);
    expect(await model.verifyPassword("mypassword1", hash)).toBe(false);
  });

  test("hash round-trip: create user and verify password succeeds", async () => {
    const db = createMockDb();
    const m = new UserModel(db);
    const result = await m.createUser({ email: "rt@test.com", password: "RoundTrip1" });
    const { user } = result as { user: UserRecord };
    expect(await m.verifyPassword("RoundTrip1", user.password_hash)).toBe(true);
    expect(await m.verifyPassword("WrongPass1", user.password_hash)).toBe(false);
  });
});
