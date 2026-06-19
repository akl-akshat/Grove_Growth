/**
 * lib/api/sessions.ts
 *
 * Service layer for Campaign-Based Live Sessions.
 * Follows existing patterns from lib/api/queries.ts:
 *   - All DB calls go through the shared supabase client
 *   - All errors go through normalizeError()
 *   - throwOnError() used for query chains
 *
 * NOTE: Student visibility is enforced entirely by Supabase RLS.
 *       getPublicAndEnrolledSessions() does a plain SELECT and lets
 *       the server-side policy (student_view_sessions) filter rows.
 */

import { supabase } from "../supabase";
import { normalizeError } from "../errors";
import type {
  Session,
  SessionRegistration,
  SessionAttendance,
  SessionAnalytics,
  SessionStatus,
  SessionVisibility,
} from "@/types/api";

// ─── Internal helper ──────────────────────────────────────────────────────────

function throwOnError<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) {
    throw new Error(normalizeError(result.error).message);
  }
  return result.data as T;
}

// Shared SELECT fragment reused in every session query
const SESSION_SELECT = `
  id, campaign_id, title, description, category, banner_url,
  meeting_link, start_time, end_time, status, visibility,
  created_by, created_at,
  campaign:campaign_id(id, title),
  registration_count:session_registration(count)
`;

function mapSession(raw: Record<string, unknown>): Session {
  return {
    ...raw,
    registration_count: Array.isArray(raw.registration_count)
      ? Number((raw.registration_count as { count: number }[])[0]?.count ?? 0)
      : Number(raw.registration_count ?? 0),
    campaign: Array.isArray(raw.campaign) ? raw.campaign[0] : raw.campaign,
  } as Session;
}

// ─── Read: Sessions ───────────────────────────────────────────────────────────

/**
 * Fetch sessions for a specific campaign (used by admin).
 * If campaignId is omitted, returns all sessions the caller can see.
 */
export async function getSessions(campaignId?: string): Promise<Session[]> {
  let query = supabase
    .from("session")
    .select(SESSION_SELECT)
    .order("start_time", { ascending: true });

  if (campaignId) query = query.eq("campaign_id", campaignId);

  const { data, error } = await query;
  if (error) throw new Error(normalizeError(error).message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapSession);
}

/**
 * Fetch all sessions the current student can see.
 * RLS policy (student_view_sessions) handles visibility:
 *   - PUBLIC sessions → visible to any authenticated student
 *   - CAMPAIGN_ONLY   → visible only if student is enrolled in the campaign
 * No client-side filter needed.
 */
export async function getPublicAndEnrolledSessions(): Promise<Session[]> {
  const { data, error } = await supabase
    .from("session")
    .select(SESSION_SELECT)
    .order("start_time", { ascending: true });

  if (error) throw new Error(normalizeError(error).message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapSession);
}

/** Fetch a single session by ID. */
export async function getSessionById(id: string): Promise<Session> {
  const raw = throwOnError<Record<string, unknown>>(
    await supabase
      .from("session")
      .select(SESSION_SELECT)
      .eq("id", id)
      .single()
  );
  return mapSession(raw);
}

// ─── Create / Update / Delete (Admin) ────────────────────────────────────────

export interface CreateSessionInput {
  campaign_id: string;
  title: string;
  description?: string;
  category?: string;
  banner_url?: string;
  meeting_link?: string;
  start_time: string;
  end_time: string;
  status?: SessionStatus;
  visibility?: SessionVisibility;
}

export async function createSession(input: CreateSessionInput): Promise<Session> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const session = throwOnError<Session>(
    await supabase
      .from("session")
      .insert({
        ...input,
        created_by: user.id,
        status:     input.status     ?? "UPCOMING",
        visibility: input.visibility ?? "CAMPAIGN_ONLY",
      })
      .select(
        "id, campaign_id, title, description, category, banner_url, " +
        "meeting_link, start_time, end_time, status, visibility, created_by, created_at"
      )
      .single()
  );

  // Notify the relevant students about the new session.
  // • SELECTIVE campaigns → notify SELECTED applicants (they are not in enrollment table)
  // • OPEN campaigns      → notify students enrolled in any task of this campaign (existing behaviour)
  const startDate = new Date(input.start_time);
  const dateStr = startDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const timeStr = startDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  // Look up the campaign type
  const { data: campaignRow } = await supabase
    .from("campaign")
    .select("campaign_type")
    .eq("id", input.campaign_id)
    .single();

  let uniqueUserIds: string[] = [];

  if ((campaignRow as { campaign_type: string } | null)?.campaign_type === "SELECTIVE") {
    // For selective programs → only SELECTED applicants receive the notification
    const { data: selected } = await supabase
      .from("campaign_application")
      .select("user_id")
      .eq("campaign_id", input.campaign_id)
      .eq("status", "SELECTED");

    uniqueUserIds = (selected ?? []).map((r: { user_id: string }) => r.user_id).filter(Boolean);
  } else {
    // For open campaigns → existing behaviour: notify all enrolled students
    const { data: enrollments } = await supabase
      .from("enrollment")
      .select("user_id, task:task_id(campaign_id)")
      .filter("task.campaign_id", "eq", input.campaign_id);

    uniqueUserIds = [
      ...new Set(
        ((enrollments ?? []) as Record<string, unknown>[])
          .map((e) => e.user_id as string)
          .filter(Boolean)
      ),
    ];
  }

  if (uniqueUserIds.length > 0) {
    await supabase.from("notification").insert(
      uniqueUserIds.map((uid) => ({
        user_id:        uid,
        type:           "SESSION",
        title:          `New Session: ${input.title}`,
        message:        `A new live session has been scheduled for ${dateStr} at ${timeStr}. Register now!`,
        reference_id:   session.id,
        reference_type: "session",
      }))
    );
  }

  return session;
}

export async function updateSession(
  id: string,
  updates: Partial<CreateSessionInput> & { status?: SessionStatus }
): Promise<Session> {
  const prevSession = await getSessionById(id);

  const session = throwOnError<Session>(
    await supabase
      .from("session")
      .update(updates)
      .eq("id", id)
      .select(
        "id, campaign_id, title, description, category, banner_url, " +
        "meeting_link, start_time, end_time, status, visibility, created_by, created_at"
      )
      .single()
  );

  // If cancelled → notify registered students
  if (updates.status === "CANCELLED" && prevSession.status !== "CANCELLED") {
    const { data: registrations } = await supabase
      .from("session_registration")
      .select("user_id")
      .eq("session_id", id)
      .eq("status", "REGISTERED");

    if (registrations && registrations.length > 0) {
      await supabase.from("notification").insert(
        registrations.map((r: { user_id: string }) => ({
          user_id:        r.user_id,
          type:           "SESSION",
          title:          `Session Cancelled: ${session.title}`,
          message:        `The session "${session.title}" has been cancelled.`,
          reference_id:   id,
          reference_type: "session",
        }))
      );
    }
  }

  return session;
}

export async function deleteSession(id: string): Promise<void> {
  const { error } = await supabase.from("session").delete().eq("id", id);
  if (error) throw new Error(normalizeError(error).message);
}

// ─── Banner Upload ─────────────────────────────────────────────────────────────

export async function uploadSessionBanner(file: File): Promise<string> {
  const ext = file.name.split(".").pop() ?? "jpg";
  const filePath = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const { error } = await supabase.storage
    .from("session-banners")
    .upload(filePath, file, { cacheControl: "3600", upsert: false });

  if (error) throw new Error(normalizeError(error).message);

  const { data: urlData } = supabase.storage
    .from("session-banners")
    .getPublicUrl(filePath);

  return urlData.publicUrl;
}

// ─── Registration (Student) ───────────────────────────────────────────────────

export async function getMySessionRegistration(
  sessionId: string
): Promise<SessionRegistration | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("session_registration")
    .select("*")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw new Error(normalizeError(error).message);
  return data as SessionRegistration | null;
}

export async function registerForSession(
  sessionId: string
): Promise<SessionRegistration> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  // Re-use existing record if already registered
  const existing = await getMySessionRegistration(sessionId);
  if (existing && existing.status === "REGISTERED") return existing;

  const { data, error } = await supabase
    .from("session_registration")
    .upsert(
      { session_id: sessionId, user_id: user.id, status: "REGISTERED" },
      { onConflict: "session_id,user_id" }
    )
    .select()
    .single();

  if (error) throw new Error(normalizeError(error).message);
  return data as SessionRegistration;
}

export async function cancelSessionRegistration(sessionId: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { error } = await supabase
    .from("session_registration")
    .update({ status: "CANCELLED" })
    .eq("session_id", sessionId)
    .eq("user_id", user.id);

  if (error) throw new Error(normalizeError(error).message);
}

// ─── Attendance (Student) ─────────────────────────────────────────────────────

export async function joinSession(
  sessionId: string
): Promise<{ meeting_link: string | null }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const now = new Date().toISOString();

  const { data: existing } = await supabase
    .from("session_attendance")
    .select("id, joined_at")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    if (!existing.joined_at) {
      await supabase
        .from("session_attendance")
        .update({ joined_at: now })
        .eq("id", existing.id);
    }
  } else {
    await supabase.from("session_attendance").insert({
      session_id: sessionId,
      user_id:    user.id,
      joined_at:  now,
    });
  }

  const { data: sessionData } = await supabase
    .from("session")
    .select("meeting_link")
    .eq("id", sessionId)
    .single();

  return { meeting_link: (sessionData as { meeting_link: string | null } | null)?.meeting_link ?? null };
}

export async function leaveSession(sessionId: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const now = new Date();

  const { data: attendance } = await supabase
    .from("session_attendance")
    .select("id, joined_at, left_at")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .maybeSingle();

  const att = attendance as { id: string; joined_at: string | null; left_at: string | null } | null;
  if (!att || att.left_at) return;

  const joinedAt = att.joined_at ? new Date(att.joined_at) : now;
  const durationMinutes = Math.round((now.getTime() - joinedAt.getTime()) / 60000);

  await supabase
    .from("session_attendance")
    .update({
      left_at:           now.toISOString(),
      duration_minutes:  durationMinutes,
      attendance_status: durationMinutes >= 10 ? "ATTENDED" : "PARTIAL",
    })
    .eq("id", att.id);
}

// ─── Admin Read Queries ────────────────────────────────────────────────────────

export async function getSessionRegistrations(
  sessionId: string
): Promise<SessionRegistration[]> {
  const { data, error } = await supabase
    .from("session_registration")
    .select(`
      id, session_id, user_id, registered_at, status,
      user:user_id(id, full_name, email, avatar_url)
    `)
    .eq("session_id", sessionId)
    .order("registered_at", { ascending: false });

  if (error) throw new Error(normalizeError(error).message);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    ...r,
    user: Array.isArray(r.user) ? r.user[0] : r.user,
  })) as SessionRegistration[];
}

export async function getSessionAttendanceRecords(
  sessionId: string
): Promise<SessionAttendance[]> {
  const { data, error } = await supabase
    .from("session_attendance")
    .select(`
      id, session_id, user_id, joined_at, left_at, duration_minutes, attendance_status,
      user:user_id(id, full_name, email, avatar_url)
    `)
    .eq("session_id", sessionId)
    .order("joined_at", { ascending: false });

  if (error) throw new Error(normalizeError(error).message);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    ...r,
    user: Array.isArray(r.user) ? r.user[0] : r.user,
  })) as SessionAttendance[];
}

export async function getSessionAnalyticsData(
  sessionId: string
): Promise<SessionAnalytics> {
  const [registrations, attendance, session] = await Promise.all([
    getSessionRegistrations(sessionId),
    getSessionAttendanceRecords(sessionId),
    getSessionById(sessionId),
  ]);

  const totalReg = registrations.filter((r) => r.status === "REGISTERED").length;
  const attended = attendance.filter(
    (a) => a.attendance_status === "ATTENDED" || a.attendance_status === "PARTIAL"
  );
  const durations = attended
    .map((a) => a.duration_minutes)
    .filter((d): d is number => d !== null && d > 0);
  const avgDuration =
    durations.length > 0
      ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length)
      : null;

  return {
    session_id:            sessionId,
    title:                 session.title,
    total_registrations:   totalReg,
    total_attendees:       attended.length,
    attendance_percentage: totalReg > 0 ? Math.round((attended.length / totalReg) * 100) : 0,
    avg_duration_minutes:  avgDuration,
  };
}

// ─── CSV Export ────────────────────────────────────────────────────────────────

export interface SessionCSVRow {
  name:              string;
  email:             string;
  registered:        string;
  joined_at:         string;
  left_at:           string;
  duration_minutes:  string;
  attendance_status: string;
}

export async function exportSessionCSV(sessionId: string): Promise<SessionCSVRow[]> {
  const [registrations, attendance] = await Promise.all([
    getSessionRegistrations(sessionId),
    getSessionAttendanceRecords(sessionId),
  ]);

  const attendanceMap = new Map(attendance.map((a) => [a.user_id, a]));

  return registrations
    .filter((r) => r.status === "REGISTERED")
    .map((reg) => {
      const att = attendanceMap.get(reg.user_id);
      return {
        name:              reg.user?.full_name ?? "Unknown",
        email:             reg.user?.email ?? "",
        registered:        new Date(reg.registered_at).toLocaleString(),
        joined_at:         att?.joined_at ? new Date(att.joined_at).toLocaleString() : "Not joined",
        left_at:           att?.left_at   ? new Date(att.left_at).toLocaleString()   : "—",
        duration_minutes:  att?.duration_minutes ? String(att.duration_minutes)       : "—",
        attendance_status: att?.attendance_status ?? "ABSENT",
      };
    });
}

// ─── Status Derivation ────────────────────────────────────────────────────────

/**
 * Derive the real-time status of a session from its timestamps.
 * The DB status column stores the admin-set value (UPCOMING / CANCELLED / COMPLETED).
 * LIVE is derived client-side from start_time / end_time to avoid needing a cron job.
 */
export function deriveSessionStatus(
  session: Pick<Session, "status" | "start_time" | "end_time">
): Session["status"] {
  if (session.status === "CANCELLED" || session.status === "COMPLETED") {
    return session.status;
  }
  const now   = Date.now();
  const start = new Date(session.start_time).getTime();
  const end   = new Date(session.end_time).getTime();
  if (now < start) return "UPCOMING";
  if (now >= start && now <= end) return "LIVE";
  return "COMPLETED";
}
