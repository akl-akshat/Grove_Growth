/**
 * integrationTesting/setup/supabaseClients.ts
 *
 * Exports two Supabase clients used across all integration test suites:
 *
 *   serviceClient  — uses SERVICE_ROLE key (bypasses RLS)
 *                    Used for: beforeEach cleanup, direct DB assertions,
 *                    checking stored hashes, seeding admin users.
 *
 *   anonClient     — uses ANON key (respects RLS, simulates real user calls)
 *                    Used for: all user-facing API flows (register, login, etc.)
 *
 * Both clients target the TEST Supabase project defined in .env.test.
 * Never point these at production.
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(
      `Missing required env var: ${key}\n` +
      "Copy integrationTesting/.env.test.example → .env.test and fill in credentials.",
    );
  }
  return val;
}

export function getServiceClient(): SupabaseClient {
  return createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export function getAnonClient(): SupabaseClient {
  return createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_ANON_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

/** Returns true when env vars are present — used to conditionally skip suites. */
export function hasCredentials(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
