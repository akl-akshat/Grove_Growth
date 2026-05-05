/**
 * backend/models/user.model.ts
 *
 * User model logic — mirrors what Supabase's handle_new_user() trigger does.
 * This pure TypeScript layer is what we unit-test (no real DB calls).
 */

import bcrypt from "bcryptjs";

// ── Types ─────────────────────────────────────────────────────────

export type UserRole = "ADMIN" | "STUDENT";
export type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";

export interface CreateUserInput {
  email: string;
  password: string;
  full_name?: string;
  college_id?: string;
  role?: string; // attacker-provided — ignored
}

export interface UserRecord {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: UserRole;
  college_id: string | null;
  verification_status: VerificationStatus;
  is_active: boolean;
  cached_points: number;
  cached_xp: number;
}

// ── Validation ────────────────────────────────────────────────────

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateEmail(email: string): boolean {
  return EMAIL_REGEX.test(email);
}

export function validatePassword(password: string): { valid: boolean; reason?: string } {
  if (!password || password.length < 8) {
    return { valid: false, reason: "Password must be at least 8 characters" };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: "Password must contain at least one uppercase letter" };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: "Password must contain at least one digit" };
  }
  return { valid: true };
}

// ── UserModel class (depends on injected DB mock) ─────────────────

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  save(user: UserRecord): Promise<UserRecord>;
  findById(id: string): Promise<UserRecord | null>;
}

export class UserModel {
  private static idCounter = 0;

  constructor(private readonly db: UserRepository) {}

  /**
   * Creates a new user record.
   * - Email is normalized to lowercase
   * - Role is ALWAYS forced to STUDENT (anti-escalation)
   * - Password is hashed with bcrypt before storage
   * - Duplicate emails return an error
   */
  async createUser(
    input: CreateUserInput
  ): Promise<{ user: UserRecord } | { error: string }> {
    // Validate email
    if (!input.email || !validateEmail(input.email)) {
      return { error: "Invalid email address" };
    }

    // Validate password
    const pwCheck = validatePassword(input.password);
    if (!pwCheck.valid) {
      return { error: pwCheck.reason! };
    }

    const normalizedEmail = input.email.toLowerCase().trim();

    // Validate college_id UUID if provided
    let collegeId: string | null = null;
    if (input.college_id) {
      collegeId = UUID_REGEX.test(input.college_id) ? input.college_id : null;
    }

    // Check for duplicate email
    const existing = await this.db.findByEmail(normalizedEmail);
    if (existing) {
      return { error: "Email already registered" };
    }

    // Hash password
    const password_hash = await bcrypt.hash(input.password, 10);

    const user: UserRecord = {
      id: `user-${++UserModel.idCounter}`,
      email: normalizedEmail,
      full_name: input.full_name?.trim() || normalizedEmail.split("@")[0],
      password_hash,
      role: "STUDENT", // ALWAYS forced — ignore input.role
      college_id: collegeId,
      verification_status: "PENDING",
      is_active: true,
      cached_points: 0,
      cached_xp: 0,
    };

    return { user: await this.db.save(user) };
  }

  /** Verify a plain-text password against a stored hash. */
  async verifyPassword(
    plainPassword: string,
    hash: string
  ): Promise<boolean> {
    return bcrypt.compare(plainPassword, hash);
  }
}
