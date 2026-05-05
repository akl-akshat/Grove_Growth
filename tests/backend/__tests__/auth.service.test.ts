/**
 * backend/__tests__/auth.service.test.ts
 *
 * Retained for backward compatibility — tests now live in login-auth.test.ts.
 * This file tests the lower-level validateToken / requireRole helpers
 * using the updated AuthServiceImpl.
 */

import {
  AuthServiceImpl,
  TokenPayload,
  TOKEN_TTL_MS,
} from "../services/auth.service";
import { UserRecord, UserRepository } from "../models/user.model";

function mockRepo(): jest.Mocked<UserRepository> {
  return {
    findByEmail: jest.fn(async (_email: string): Promise<UserRecord | null> => null),
    save:        jest.fn(async (u: UserRecord): Promise<UserRecord> => u),
    findById:    jest.fn(async (_id: string): Promise<UserRecord | null> => null),
  };
}

function makePayload(overrides: Partial<TokenPayload> = {}): TokenPayload {
  const now = Date.now();
  return {
    sub:   "u-1",
    role:  "STUDENT",
    email: "student@grove.edu",
    iat:   now,
    exp:   now + TOKEN_TTL_MS,
    ...overrides,
  };
}

describe("AuthService — validateToken() [legacy suite]", () => {
  test("valid token → payload returned", () => {
    const payload = makePayload();
    const svc = new AuthServiceImpl(
      mockRepo(),
      { compare: jest.fn() },
      { sign: jest.fn(() => "t"), verify: jest.fn(() => payload) }
    );
    expect(svc.validateToken("t")).toHaveProperty("payload");
  });

  test("empty token → error", () => {
    const svc = new AuthServiceImpl(
      mockRepo(),
      { compare: jest.fn() },
      { sign: jest.fn(), verify: jest.fn(() => null) }
    );
    expect(svc.validateToken("")).toEqual({ error: "No token provided" });
  });

  test("expired token → error", () => {
    const expired = makePayload({ exp: Date.now() - 1000 });
    const svc = new AuthServiceImpl(
      mockRepo(),
      { compare: jest.fn() },
      { sign: jest.fn(), verify: jest.fn(() => expired) }
    );
    expect(svc.validateToken("t")).toEqual({ error: "Token has expired" });
  });
});

describe("AuthService — requireRole() [legacy suite]", () => {
  test("STUDENT token + STUDENT role → ok", () => {
    const payload = makePayload({ role: "STUDENT" });
    const svc = new AuthServiceImpl(
      mockRepo(),
      { compare: jest.fn() },
      { sign: jest.fn(), verify: jest.fn(() => payload) }
    );
    expect(svc.requireRole("t", "STUDENT")).toMatchObject({ ok: true });
  });

  test("STUDENT token + ADMIN role → Forbidden", () => {
    const payload = makePayload({ role: "STUDENT" });
    const svc = new AuthServiceImpl(
      mockRepo(),
      { compare: jest.fn() },
      { sign: jest.fn(), verify: jest.fn(() => payload) }
    );
    const res = svc.requireRole("t", "ADMIN");
    expect((res as { error: string }).error).toContain("ADMIN");
  });
});
