/**
 * lib/api/auth.ts
 *
 * Auth service layer — Supabase connected.
 * Supabase is the SINGLE source of truth for auth state.
 *
 * FIX #1: No duplicate state — session lives in Supabase only.
 * FIX #2: Profile cached via React Query (not re-fetched on every event).
 * FIX #3: All errors go through normalizeError().
 */

import { supabase } from "../supabase";
import { normalizeError } from "../errors";
import type { AuthUser, AppError } from "@/types/api";

// ─── Fetch user profile from DB ─────────────────────────────────

export async function fetchUserProfile(userId: string): Promise<AuthUser> {
  const { data, error } = await supabase
    .from("users")
    .select("id, full_name, email, role, avatar_url, verification_status, cached_points, cached_xp, level, streak_days, notification_preferences, college(id, name)")
    .eq("id", userId)
    .single();

  if (error) {
    const normalized = normalizeError(error);
    throw new Error(normalized.message);
  }

  return data as AuthUser;
}

// ─── Login ──────────────────────────────────────────────────────

export async function login(credentials: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; accessToken: string }> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: credentials.email,
    password: credentials.password,
  });

  if (error) {
    const normalized = normalizeError(error);
    throw new Error(normalized.message);
  }

  if (!data.user || !data.session) {
    throw new Error("Login failed — no session created");
  }

  const profile = await fetchUserProfile(data.user.id);

  return {
    user: profile,
    accessToken: data.session.access_token,
  };
}

// ─── Signup ─────────────────────────────────────────────────────

export async function signup(credentials: {
  email: string;
  password: string;
  full_name: string;
  college_id?: string;
  phone?: string;
  admission_no?: string;
}): Promise<{ needsEmailConfirmation: boolean }> {
  const { data, error } = await supabase.auth.signUp({
    email: credentials.email,
    password: credentials.password,
    options: {
      data: {
        full_name: credentials.full_name,
        college_id: credentials.college_id || null,
        phone: credentials.phone || null,
        admission_no: credentials.admission_no || null,
      },
    },
  });

  if (error) {
    const normalized = normalizeError(error);
    throw new Error(normalized.message);
  }

  if (!data.user) throw new Error("Signup failed");

  // No session = email confirmation required
  return { needsEmailConfirmation: !data.session };
}

export async function logout(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    const normalized: AppError = normalizeError(error);
    throw new Error(normalized.message);
  }
}

// ─── Delete Account ─────────────────────────────────────────────

export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_own_account');
  if (error) {
    const normalized: AppError = normalizeError(error);
    throw new Error(normalized.message);
  }
  // Immediately sign out to clear session now that row is gone
  await supabase.auth.signOut();
}

// ─── Get current Supabase user ID (from session) ────────────────

export async function getCurrentUserId(): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
}

// ─── Password Reset ─────────────────────────────────────────────

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/update-password`,
  });

  if (error) {
    throw new Error(normalizeError(error).message);
  }
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    throw new Error(normalizeError(error).message);
  }
}

// ─── Update Profile ─────────────────────────────────────────────

export async function updateProfile(userId: string, updates: { full_name?: string; notification_preferences?: Record<string, boolean> }): Promise<AuthUser> {
  // Update the Auth metadata if full_name is present
  if (updates.full_name) {
    const { error: authError } = await supabase.auth.updateUser({
      data: { full_name: updates.full_name },
    });
    if (authError) {
      throw new Error(normalizeError(authError).message);
    }
  }

  // Update the database record
  const { data, error } = await supabase
    .from("users")
    .update(updates)
    .eq("id", userId)
    .select()
    .single();

  if (error) {
    throw new Error(normalizeError(error).message);
  }

  return data as AuthUser;
}

// ─── Update Email ───────────────────────────────────────────────

export async function updateEmail(newEmail: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email: newEmail });
  
  if (error) {
    throw new Error(normalizeError(error).message);
  }
}
