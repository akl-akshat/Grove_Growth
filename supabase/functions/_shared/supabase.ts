import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "./cors.ts";

/**
 * Create a Supabase client using the requesting user's JWT token.
 * This client respects RLS policies.
 */
export function createUserClient(req: Request): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: {
        headers: { Authorization: req.headers.get("Authorization")! },
      },
    }
  );
}

/**
 * Create a Supabase client using the service_role key.
 * This client BYPASSES RLS — use only for trusted server-side operations.
 */
export function createServiceClient(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );
}

/**
 * Extract the authenticated user's ID from the request JWT.
 * Returns null if not authenticated.
 */
export async function getAuthUserId(
  client: SupabaseClient
): Promise<string | null> {
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) return null;
  return user.id;
}

/**
 * Standard JSON error response
 */
export function errorResponse(message: string, status = 200): Response {
  // Always return 200 to allow supabase-js wrapper to parse the JSON error payload
  return new Response(JSON.stringify({ error: message }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Standard JSON success response
 */
export function successResponse(data: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
