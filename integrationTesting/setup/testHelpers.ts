/**
 * integrationTesting/setup/testHelpers.ts
 *
 * Shared helpers used across all integration test suites.
 *
 *   cleanupUser()     — delete a user from auth.users + public.users via service client
 *   uniqueEmail()     — generate a collision-proof test email
 *   uniquePassword()  — valid password that passes all Grove Growth rules
 */
import { SupabaseClient } from "@supabase/supabase-js";
import { v4 as uuidv4 }  from "uuid";

/** Generate a unique test email that won't collide between parallel runs. */
export function uniqueEmail(prefix = "test"): string {
  return `${prefix}+${uuidv4().slice(0, 8)}@grove-test.internal`;
}

/** A password that satisfies Grove Growth validation (8+ chars, uppercase, digit). */
export const VALID_PASSWORD = "Test@1234";

/**
 * Hard-delete a user from Supabase Auth + the public.users table.
 * Requires service-role client (admin rights).
 * Call in afterEach / afterAll to keep the test DB clean.
 */
export async function cleanupUser(
  serviceClient: SupabaseClient,
  email: string,
): Promise<void> {
  try {
    // 1. Find the auth user id by email
    const { data: { users } } = await serviceClient.auth.admin.listUsers();
    const authUser = users?.find(u => u.email === email);
    if (!authUser) return;

    // 2. Delete from public.users (FK cascade will clean related rows)
    await serviceClient.from("users").delete().eq("id", authUser.id);

    // 3. Delete from auth.users
    await serviceClient.auth.admin.deleteUser(authUser.id);
  } catch {
    // Cleanup is best-effort — never fail a test because of cleanup
  }
}

/**
 * Clean up multiple emails in a single call.
 */
export async function cleanupUsers(
  serviceClient: SupabaseClient,
  emails: string[],
): Promise<void> {
  await Promise.all(emails.map(e => cleanupUser(serviceClient, e)));
}
