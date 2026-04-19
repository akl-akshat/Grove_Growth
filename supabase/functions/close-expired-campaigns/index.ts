// supabase/functions/close-expired-campaigns/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Closes any campaigns/tasks whose deadline has passed.
//
// Called automatically by the admin dashboard on every page load (passive cron).
// For production, also schedule this via:
//   - pg_cron (Supabase Pro): SELECT cron.schedule(...)
//   - External cron: cron-job.org / GitHub Actions hitting this endpoint hourly
//
// Auth: Requires a valid JWT (any authenticated user). The underlying SQL
//       function is SECURITY DEFINER, so only the intended UPDATE runs.
// ─────────────────────────────────────────────────────────────────────────────

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  createUserClient,
  createServiceClient,
  getAuthUserId,
  errorResponse,
  successResponse,
} from "../_shared/supabase.ts";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Must be authenticated (admin dashboard supplies the user JWT)
    const userClient = createUserClient(req);
    const userId = await getAuthUserId(userClient);
    if (!userId) return errorResponse("Unauthorized", 401);

    // Run the closure function via service role
    const svc = createServiceClient();
    const { data, error } = await svc.rpc("close_expired_campaigns");

    if (error) {
      console.error("close_expired_campaigns error:", error);
      return errorResponse("Failed to close expired campaigns", 500);
    }

    return successResponse(data, 200);
  } catch (err) {
    console.error("close-expired-campaigns error:", err);
    return errorResponse("Internal server error", 500);
  }
});
