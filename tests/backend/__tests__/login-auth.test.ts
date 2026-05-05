/**
 * backend/__tests__/login-auth.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * UNIT TESTS — Login / Authentication Service
 * ══════════════════════════════════════════════════════════════════
 *
 * Covers:
 *   1.  Successful login → token issued + user profile returned
 *   2.  Wrong password   → Invalid credentials, NO token
 *   3.  User not found   → Invalid credentials (no user enumeration)
 *   4.  Token generation → correct payload (sub, role, email, exp)
 *   5.  Token TTL        → expiresAt is 24 h from now
 *   6.  Deactivated account → blocked before password check
 *   7.  Rejected account    → blocked before password check
 *   8.  Missing email / password → early validation error
 *   9.  Email case normalization → lookup always lowercase
 *   10. Token validation → valid, invalid, expired
 *   11. Role guard       → match, mismatch, expired token
 *   12. Mock verification → DB never called more than once, bcrypt
 *       compare called only when user is found + active
 *
 * Mocks:
 *   - UserRepository   (jest.fn() on findByEmail / save / findById)
 *   - PasswordHasher   (jest.fn() controlling bcrypt.compare result)
 *   - TokenProvider    (jest.fn() controlling sign / verify result)
 *
 * NO real DB, NO real bcrypt, NO real JWT library is called.
 */

import {
  AuthServiceImpl,
  PasswordHasher,
  TokenProvider,
  TokenPayload,
  TOKEN_TTL_MS,
} from "../services/auth.service";
import { UserRecord, UserRepository } from "../models/user.model";

// ════════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ════════════════════════════════════════════════════════════════

/** Builds a complete UserRecord fixture with sensible defaults. */
function makeUser(overrides: Partial<UserRecord> = {}): UserRecord {
  return {
    id:                  "user-abc-123",
    email:               "student@grove.edu",
    full_name:           "Akshat Kumar",
    password_hash:       "$2b$10$hashedpasswordhere",
    role:                "STUDENT",
    college_id:          null,
    verification_status: "VERIFIED",
    is_active:           true,
    cached_points:       0,
    cached_xp:           0,
    ...overrides,
  };
}

/** Creates a fully mocked UserRepository. */
function mockRepo(user: UserRecord | null = null): jest.Mocked<UserRepository> {
  return {
    findByEmail: jest.fn(async (email: string): Promise<UserRecord | null> =>
      user?.email === email ? user : null
    ),
    save:     jest.fn(async (u: UserRecord): Promise<UserRecord> => u),
    findById: jest.fn(async (_id: string): Promise<UserRecord | null> => null),
  };
}

/** Creates a mocked PasswordHasher. Default: passwords match. */
function mockHasher(match = true): jest.Mocked<PasswordHasher> {
  return {
    compare: jest.fn(async (_plain: string, _hash: string): Promise<boolean> => match),
  };
}

/** Creates a mocked TokenProvider with a deterministic token string. */
function mockTokens(
  signedToken = "mock.jwt.token",
  verifyResult: TokenPayload | null = null
): jest.Mocked<TokenProvider> {
  return {
    sign:   jest.fn((_payload: TokenPayload): string => signedToken),
    verify: jest.fn((_token: string): TokenPayload | null => verifyResult),
  };
}

/** Convenience: builds AuthServiceImpl with all mocks. */
function buildSvc(
  user: UserRecord | null = null,
  opts: {
    passwordMatch?: boolean;
    signedToken?: string;
    verifyPayload?: TokenPayload | null;
  } = {}
) {
  const repo   = mockRepo(user);
  const hasher = mockHasher(opts.passwordMatch ?? true);
  const tokens = mockTokens(
    opts.signedToken   ?? "mock.jwt.token",
    opts.verifyPayload ?? null
  );
  const svc = new AuthServiceImpl(repo, hasher, tokens);
  return { svc, repo, hasher, tokens };
}

/** Makes a valid token payload fixture. */
function makePayload(overrides: Partial<TokenPayload> = {}): TokenPayload {
  const now = Date.now();
  return {
    sub:   "user-abc-123",
    role:  "STUDENT",
    email: "student@grove.edu",
    iat:   now,
    exp:   now + TOKEN_TTL_MS,
    ...overrides,
  };
}

// ════════════════════════════════════════════════════════════════
// 1. SUCCESSFUL LOGIN
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — Successful login", () => {
  const user = makeUser();

  test("returns a result (not an error)", async () => {
    const { svc } = buildSvc(user);
    const res = await svc.login("student@grove.edu", "SecurePass1");
    expect(res).toHaveProperty("result");
    expect(res).not.toHaveProperty("error");
  });

  test("result contains an accessToken string", async () => {
    const { svc } = buildSvc(user, { signedToken: "signed.token.abc" });
    const res = await svc.login("student@grove.edu", "SecurePass1") as { result: any };
    expect(res.result.token.accessToken).toBe("signed.token.abc");
  });

  test("result.user contains correct id, email, full_name, role", async () => {
    const { svc } = buildSvc(user);
    const res = await svc.login("student@grove.edu", "SecurePass1") as { result: any };
    expect(res.result.user).toMatchObject({
      id:        "user-abc-123",
      email:     "student@grove.edu",
      full_name: "Akshat Kumar",
      role:      "STUDENT",
    });
  });

  test("result.user does NOT expose password_hash", async () => {
    const { svc } = buildSvc(user);
    const res = await svc.login("student@grove.edu", "SecurePass1") as { result: any };
    expect(res.result.user).not.toHaveProperty("password_hash");
  });

  test("result.user includes verification_status", async () => {
    const { svc } = buildSvc(user);
    const res = await svc.login("student@grove.edu", "SecurePass1") as { result: any };
    expect(res.result.user.verification_status).toBe("VERIFIED");
  });
});

// ════════════════════════════════════════════════════════════════
// 2. WRONG PASSWORD
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — Wrong password", () => {
  const user = makeUser();

  test("wrong password → { error: 'Invalid credentials' }", async () => {
    const { svc } = buildSvc(user, { passwordMatch: false });
    const res = await svc.login("student@grove.edu", "WrongPass");
    expect(res).toEqual({ error: "Invalid credentials" });
  });

  test("no token generated on wrong password", async () => {
    const { svc, tokens } = buildSvc(user, { passwordMatch: false });
    await svc.login("student@grove.edu", "WrongPass");
    expect(tokens.sign).not.toHaveBeenCalled();
  });

  test("hasher.compare IS called (user was found, hash check runs)", async () => {
    const { svc, hasher } = buildSvc(user, { passwordMatch: false });
    await svc.login("student@grove.edu", "WrongPass");
    expect(hasher.compare).toHaveBeenCalledTimes(1);
    expect(hasher.compare).toHaveBeenCalledWith("WrongPass", user.password_hash);
  });

  test("error message is identical for wrong pw and missing user (no enumeration)", async () => {
    const { svc: svcWrongPw } = buildSvc(user, { passwordMatch: false });
    const { svc: svcNoUser }  = buildSvc(null);

    const r1 = await svcWrongPw.login("student@grove.edu", "Bad");
    const r2 = await svcNoUser.login("ghost@grove.edu", "Bad");

    expect((r1 as { error: string }).error).toBe("Invalid credentials");
    expect((r2 as { error: string }).error).toBe("Invalid credentials");
  });
});

// ════════════════════════════════════════════════════════════════
// 3. USER NOT FOUND
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — User not found", () => {
  test("unknown email → { error: 'Invalid credentials' }", async () => {
    const { svc } = buildSvc(null); // repo always returns null
    const res = await svc.login("nobody@grove.edu", "AnyPass1");
    expect(res).toEqual({ error: "Invalid credentials" });
  });

  test("hasher.compare is NOT called when user not found", async () => {
    const { svc, hasher } = buildSvc(null);
    await svc.login("nobody@grove.edu", "AnyPass1");
    expect(hasher.compare).not.toHaveBeenCalled();
  });

  test("tokens.sign is NOT called when user not found", async () => {
    const { svc, tokens } = buildSvc(null);
    await svc.login("nobody@grove.edu", "AnyPass1");
    expect(tokens.sign).not.toHaveBeenCalled();
  });

  test("repo.findByEmail is called with lowercased email", async () => {
    const { svc, repo } = buildSvc(null);
    await svc.login("NOBODY@GROVE.EDU", "AnyPass1");
    expect(repo.findByEmail).toHaveBeenCalledWith("nobody@grove.edu");
  });
});

// ════════════════════════════════════════════════════════════════
// 4. TOKEN GENERATION
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — Token generation", () => {
  const user = makeUser();

  test("tokens.sign() is called exactly once on successful login", async () => {
    const { svc, tokens } = buildSvc(user);
    await svc.login("student@grove.edu", "SecurePass1");
    expect(tokens.sign).toHaveBeenCalledTimes(1);
  });

  test("token payload contains correct sub (user ID)", async () => {
    const { svc, tokens } = buildSvc(user);
    await svc.login("student@grove.edu", "SecurePass1");
    const payload = tokens.sign.mock.calls[0][0] as TokenPayload;
    expect(payload.sub).toBe("user-abc-123");
  });

  test("token payload contains correct role", async () => {
    const { svc, tokens } = buildSvc(user);
    await svc.login("student@grove.edu", "SecurePass1");
    const payload = tokens.sign.mock.calls[0][0] as TokenPayload;
    expect(payload.role).toBe("STUDENT");
  });

  test("token payload contains correct email (normalized)", async () => {
    const { svc, tokens } = buildSvc(user);
    await svc.login("STUDENT@GROVE.EDU", "SecurePass1");
    const payload = tokens.sign.mock.calls[0][0] as TokenPayload;
    expect(payload.email).toBe("student@grove.edu");
  });

  test("token payload exp is 24 h after iat", async () => {
    const { svc, tokens } = buildSvc(user);
    await svc.login("student@grove.edu", "SecurePass1");
    const payload = tokens.sign.mock.calls[0][0] as TokenPayload;
    expect(payload.exp - payload.iat).toBe(TOKEN_TTL_MS);
  });

  test("token payload exp is in the future", async () => {
    const { svc, tokens } = buildSvc(user);
    await svc.login("student@grove.edu", "SecurePass1");
    const payload = tokens.sign.mock.calls[0][0] as TokenPayload;
    expect(payload.exp).toBeGreaterThan(Date.now());
  });

  test("ADMIN user gets ADMIN role in token payload", async () => {
    const admin = makeUser({ id: "admin-1", email: "admin@grove.edu", role: "ADMIN" });
    const { svc, tokens } = buildSvc(admin);
    await svc.login("admin@grove.edu", "SecurePass1");
    const payload = tokens.sign.mock.calls[0][0] as TokenPayload;
    expect(payload.role).toBe("ADMIN");
  });

  test("returned accessToken matches what tokens.sign() returned", async () => {
    const { svc } = buildSvc(user, { signedToken: "unique.token.xyz" });
    const res = await svc.login("student@grove.edu", "SecurePass1") as { result: any };
    expect(res.result.token.accessToken).toBe("unique.token.xyz");
  });
});

// ════════════════════════════════════════════════════════════════
// 5. DEACTIVATED ACCOUNT
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — Deactivated account", () => {
  test("is_active=false → 'Account is deactivated', no hash check", async () => {
    const user = makeUser({ is_active: false });
    const { svc, hasher, tokens } = buildSvc(user);
    const res = await svc.login("student@grove.edu", "SecurePass1");
    expect(res).toEqual({ error: "Account is deactivated" });
    expect(hasher.compare).not.toHaveBeenCalled();
    expect(tokens.sign).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 6. REJECTED ACCOUNT
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — Rejected account", () => {
  test("verification_status=REJECTED → 'Account has been rejected'", async () => {
    const user = makeUser({ verification_status: "REJECTED" });
    const { svc, hasher } = buildSvc(user);
    const res = await svc.login("student@grove.edu", "SecurePass1");
    expect(res).toEqual({ error: "Account has been rejected" });
    expect(hasher.compare).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 7. INPUT VALIDATION
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — Input validation", () => {
  test("empty email → 'Email is required', no DB call", async () => {
    const { svc, repo } = buildSvc(makeUser());
    const res = await svc.login("", "SecurePass1");
    expect(res).toEqual({ error: "Email is required" });
    expect(repo.findByEmail).not.toHaveBeenCalled();
  });

  test("whitespace-only email → 'Email is required'", async () => {
    const { svc, repo } = buildSvc(makeUser());
    const res = await svc.login("   ", "SecurePass1");
    expect(res).toEqual({ error: "Email is required" });
    expect(repo.findByEmail).not.toHaveBeenCalled();
  });

  test("empty password → 'Password is required', no DB call", async () => {
    const { svc, repo } = buildSvc(makeUser());
    const res = await svc.login("student@grove.edu", "");
    expect(res).toEqual({ error: "Password is required" });
    expect(repo.findByEmail).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 8. EMAIL NORMALIZATION
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — Email normalization", () => {
  const user = makeUser(); // email: student@grove.edu

  test("UPPERCASE email is normalized before repo lookup", async () => {
    const { svc, repo } = buildSvc(user);
    await svc.login("STUDENT@GROVE.EDU", "SecurePass1");
    expect(repo.findByEmail).toHaveBeenCalledWith("student@grove.edu");
  });

  test("mixed-case email succeeds if user exists as lowercase", async () => {
    const { svc } = buildSvc(user);
    const res = await svc.login("Student@Grove.Edu", "SecurePass1");
    expect(res).toHaveProperty("result");
  });
});

// ════════════════════════════════════════════════════════════════
// 9. MOCK CALL VERIFICATION (DB isolation)
// ════════════════════════════════════════════════════════════════

describe("AuthService.login() — Mock call verification", () => {
  const user = makeUser();

  test("successful login: repo.findByEmail ×1, hasher.compare ×1, tokens.sign ×1", async () => {
    const { svc, repo, hasher, tokens } = buildSvc(user);
    await svc.login("student@grove.edu", "SecurePass1");
    expect(repo.findByEmail).toHaveBeenCalledTimes(1);
    expect(hasher.compare).toHaveBeenCalledTimes(1);
    expect(tokens.sign).toHaveBeenCalledTimes(1);
  });

  test("repo.save and repo.findById are NEVER called during login", async () => {
    const { svc, repo } = buildSvc(user);
    await svc.login("student@grove.edu", "SecurePass1");
    expect(repo.save).not.toHaveBeenCalled();
    expect(repo.findById).not.toHaveBeenCalled();
  });

  test("hasher.compare called with exact plain password and stored hash", async () => {
    const { svc, hasher } = buildSvc(user);
    await svc.login("student@grove.edu", "SecurePass1");
    expect(hasher.compare).toHaveBeenCalledWith("SecurePass1", user.password_hash);
  });
});

// ════════════════════════════════════════════════════════════════
// 10. TOKEN VALIDATION
// ════════════════════════════════════════════════════════════════

describe("AuthService.validateToken()", () => {
  test("valid token + future exp → returns payload", () => {
    const payload = makePayload();
    const { svc } = buildSvc(null, { verifyPayload: payload });
    const res = svc.validateToken("mock.jwt.token");
    expect(res).toHaveProperty("payload");
    expect((res as { payload: TokenPayload }).payload.sub).toBe("user-abc-123");
  });

  test("empty string → 'No token provided'", () => {
    const { svc } = buildSvc();
    const res = svc.validateToken("");
    expect(res).toEqual({ error: "No token provided" });
  });

  test("tokens.verify returns null → 'Invalid or malformed token'", () => {
    const { svc } = buildSvc(null, { verifyPayload: null });
    const res = svc.validateToken("bad.token");
    expect(res).toEqual({ error: "Invalid or malformed token" });
  });

  test("expired token (exp in past) → 'Token has expired'", () => {
    const expiredPayload = makePayload({ exp: Date.now() - 1000 });
    const { svc } = buildSvc(null, { verifyPayload: expiredPayload });
    const res = svc.validateToken("expired.token");
    expect(res).toEqual({ error: "Token has expired" });
  });

  test("token expiring exactly now is expired (boundary)", () => {
    const boundary = makePayload({ exp: Date.now() - 1 });
    const { svc } = buildSvc(null, { verifyPayload: boundary });
    const res = svc.validateToken("boundary.token");
    expect(res).toEqual({ error: "Token has expired" });
  });
});

// ════════════════════════════════════════════════════════════════
// 11. ROLE GUARD
// ════════════════════════════════════════════════════════════════

describe("AuthService.requireRole()", () => {
  test("STUDENT token, STUDENT required → { ok: true }", () => {
    const payload = makePayload({ role: "STUDENT" });
    const { svc } = buildSvc(null, { verifyPayload: payload });
    const res = svc.requireRole("valid.token", "STUDENT");
    expect(res).toMatchObject({ ok: true });
  });

  test("ADMIN token, ADMIN required → { ok: true }", () => {
    const payload = makePayload({ role: "ADMIN" });
    const { svc } = buildSvc(null, { verifyPayload: payload });
    const res = svc.requireRole("admin.token", "ADMIN");
    expect(res).toMatchObject({ ok: true });
  });

  test("STUDENT token, ADMIN required → Forbidden error", () => {
    const payload = makePayload({ role: "STUDENT" });
    const { svc } = buildSvc(null, { verifyPayload: payload });
    const res = svc.requireRole("student.token", "ADMIN");
    expect(res).toHaveProperty("error");
    expect((res as { error: string }).error).toContain("ADMIN");
  });

  test("expired token → error (not a role mismatch)", () => {
    const expired = makePayload({ exp: Date.now() - 1000 });
    const { svc } = buildSvc(null, { verifyPayload: expired });
    const res = svc.requireRole("expired.token", "STUDENT");
    expect((res as { error: string }).error).toBe("Token has expired");
  });

  test("invalid token → 'Invalid or malformed token'", () => {
    const { svc } = buildSvc(null, { verifyPayload: null });
    const res = svc.requireRole("garbage", "ADMIN");
    expect((res as { error: string }).error).toBe("Invalid or malformed token");
  });

  test("ok result includes payload for downstream use", () => {
    const payload = makePayload({ role: "ADMIN", sub: "admin-42" });
    const { svc } = buildSvc(null, { verifyPayload: payload });
    const res = svc.requireRole("admin.token", "ADMIN") as { ok: true; payload: TokenPayload };
    expect(res.payload.sub).toBe("admin-42");
  });
});
