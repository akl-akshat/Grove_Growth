/**
 * backend/services/auth.service.ts
 *
 * Authentication service — login, token generation, session validation, role guard.
 * Pure logic with injected dependencies → fully unit-testable.
 *
 * Design:
 *   - PasswordHasher   : injected interface wrapping bcrypt.compare
 *   - TokenProvider    : injected interface for token signing/verification
 *   - UserRepository   : injected interface for DB access
 *
 * No real DB, no real bcrypt call, no real JWT library needed in tests.
 */

import { UserRecord, UserRepository } from "../models/user.model";

// ════════════════════════════════════════════════════════════════
// INJECTABLE INTERFACES (easily mocked in tests)
// ════════════════════════════════════════════════════════════════

/** Abstracts bcrypt.compare so tests can control the result. */
export interface PasswordHasher {
  compare(plain: string, hash: string): Promise<boolean>;
}

/** Abstracts token signing/verification (JWT, Supabase JWT, etc.). */
export interface TokenProvider {
  sign(payload: TokenPayload): string;
  verify(token: string): TokenPayload | null;
}

// ════════════════════════════════════════════════════════════════
// TYPES
// ════════════════════════════════════════════════════════════════

export interface TokenPayload {
  sub: string;        // user ID
  role: "ADMIN" | "STUDENT";
  email: string;
  iat: number;        // issued-at (Unix ms)
  exp: number;        // expires-at (Unix ms)
}

export interface AuthToken {
  accessToken: string;
  payload: TokenPayload;
}

export interface LoginResult {
  token: AuthToken;
  user: Pick<UserRecord, "id" | "email" | "full_name" | "role" | "verification_status">;
}

// ════════════════════════════════════════════════════════════════
// CONSTANTS
// ════════════════════════════════════════════════════════════════

export const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// ════════════════════════════════════════════════════════════════
// SERVICE IMPLEMENTATION
// ════════════════════════════════════════════════════════════════

export class AuthServiceImpl {
  constructor(
    private readonly db: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenProvider
  ) {}

  // ── Login ──────────────────────────────────────────────────────

  async login(
    email: string,
    password: string
  ): Promise<{ result: LoginResult } | { error: string }> {
    // 1. Input validation
    if (!email || !email.trim()) return { error: "Email is required" };
    if (!password)               return { error: "Password is required" };

    const normalizedEmail = email.toLowerCase().trim();

    // 2. Look up user (repository call)
    const user = await this.db.findByEmail(normalizedEmail);
    if (!user) return { error: "Invalid credentials" };

    // 3. Account state checks
    if (!user.is_active)
      return { error: "Account is deactivated" };
    if (user.verification_status === "REJECTED")
      return { error: "Account has been rejected" };

    // 4. Password comparison (hasher call — no real bcrypt in tests)
    const match = await this.hasher.compare(password, user.password_hash);
    if (!match) return { error: "Invalid credentials" };

    // 5. Token generation (tokenProvider call)
    const now = Date.now();
    const payload: TokenPayload = {
      sub:   user.id,
      role:  user.role,
      email: user.email,
      iat:   now,
      exp:   now + TOKEN_TTL_MS,
    };
    const accessToken = this.tokens.sign(payload);

    return {
      result: {
        token: { accessToken, payload },
        user: {
          id:                  user.id,
          email:               user.email,
          full_name:           user.full_name,
          role:                user.role,
          verification_status: user.verification_status,
        },
      },
    };
  }

  // ── Validate Token ─────────────────────────────────────────────

  validateToken(token: string): { payload: TokenPayload } | { error: string } {
    if (!token) return { error: "No token provided" };
    const payload = this.tokens.verify(token);
    if (!payload)              return { error: "Invalid or malformed token" };
    if (Date.now() > payload.exp) return { error: "Token has expired" };
    return { payload };
  }

  // ── Role Guard ─────────────────────────────────────────────────

  requireRole(
    token: string,
    requiredRole: "ADMIN" | "STUDENT"
  ): { ok: true; payload: TokenPayload } | { error: string } {
    const check = this.validateToken(token);
    if ("error" in check) return { error: check.error };
    if (check.payload.role !== requiredRole) {
      return { error: `Forbidden: requires ${requiredRole} role` };
    }
    return { ok: true, payload: check.payload };
  }
}
