/**
 * lib/api/auth.ts
 *
 * ──────────────────────────────────────────────────────────────
 * AUTH SERVICE LAYER — Supabase Connected
 * ──────────────────────────────────────────────────────────────
 *
 * All authentication calls go through Supabase Auth.
 * Session is managed automatically by the Supabase client.
 */

import { supabase } from "../supabase";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignupCredentials {
  email: string;
  password: string;
  full_name: string;
  college_id?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "student";
  avatar?: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

/**
 * Login — calls Supabase Auth signInWithPassword
 */
export async function login(credentials: LoginCredentials): Promise<AuthResponse> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: credentials.email,
    password: credentials.password,
  });

  if (error) throw new Error(error.message);
  if (!data.user || !data.session) throw new Error("Login failed");

  // Fetch user profile from our users table
  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("id, full_name, email, role, avatar_url")
    .eq("id", data.user.id)
    .single();

  if (profileError) throw new Error("Failed to load user profile");

  return {
    user: {
      id: profile.id,
      name: profile.full_name || data.user.email || "",
      email: profile.email || data.user.email || "",
      role: (profile.role?.toLowerCase() === "admin" ? "admin" : "student") as "admin" | "student",
      avatar: profile.avatar_url || undefined,
    },
    token: data.session.access_token,
  };
}

/**
 * Signup — creates Supabase auth user with metadata.
 * The backend handle_new_user trigger creates the users row.
 */
export async function signup(credentials: SignupCredentials): Promise<AuthResponse> {
  const { data, error } = await supabase.auth.signUp({
    email: credentials.email,
    password: credentials.password,
    options: {
      data: {
        full_name: credentials.full_name,
        college_id: credentials.college_id || null,
      },
    },
  });

  if (error) throw new Error(error.message);
  if (!data.user) throw new Error("Signup failed");

  // If email confirmation is enabled, user won't have a session yet
  if (!data.session) {
    return {
      user: {
        id: data.user.id,
        name: credentials.full_name,
        email: credentials.email,
        role: "student",
      },
      token: "",
    };
  }

  return {
    user: {
      id: data.user.id,
      name: credentials.full_name,
      email: credentials.email,
      role: "student",
    },
    token: data.session.access_token,
  };
}

/**
 * Logout — signs out of Supabase
 */
export async function logout(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

/**
 * Get current user from Supabase session
 */
export async function getMe(): Promise<AuthUser | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("users")
    .select("id, full_name, email, role, avatar_url")
    .eq("id", user.id)
    .single();

  if (!profile) return null;

  return {
    id: profile.id,
    name: profile.full_name || user.email || "",
    email: profile.email || user.email || "",
    role: (profile.role?.toLowerCase() === "admin" ? "admin" : "student") as "admin" | "student",
    avatar: profile.avatar_url || undefined,
  };
}
