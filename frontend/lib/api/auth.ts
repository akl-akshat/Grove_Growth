/**
 * lib/api/auth.ts
 *
 * ──────────────────────────────────────────────────────────────
 * AUTH SERVICE LAYER — Backend-Ready
 * ──────────────────────────────────────────────────────────────
 *
 * All authentication calls go through this single file.
 * When backend is ready, ONLY replace the body of each function:
 *
 *   CURRENT (mock):
 *     return mockLogin(credentials)
 *
 *   FUTURE (real API):
 *     const res = await fetch(`${API_BASE}/auth/login`, { ... })
 *     return res.json()
 *
 * Nothing else in the app needs to change.
 * ──────────────────────────────────────────────────────────────
 */

export interface LoginCredentials {
  email: string;
  password: string;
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
  token: string; // Will be a real JWT from backend
}

// ─── MOCK DATA ─────────────────────────────────────────────────
// Remove this section when backend is connected.
// Replace with actual API_BASE env variable.
const MOCK_USERS: (AuthUser & { password: string })[] = [
  {
    id: "user_admin_001",
    name: "Akshat Lakhera",
    email: "admin@grovegrowth.com",
    password: "admin123",
    role: "admin",
  },
  {
    id: "user_student_001",
    name: "Arjun Mehta",
    email: "student@grovegrowth.com",
    password: "student123",
    role: "student",
  },
];
// ────────────────────────────────────────────────────────────────

/**
 * Login function.
 * ── MOCK: Validates against MOCK_USERS.
 * ── FUTURE: Replace body with:
 *    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/login`, {
 *      method: "POST",
 *      headers: { "Content-Type": "application/json" },
 *      body: JSON.stringify(credentials),
 *    });
 *    if (!res.ok) throw new Error("Invalid credentials");
 *    return res.json() as Promise<AuthResponse>;
 */
export async function login(credentials: LoginCredentials): Promise<AuthResponse> {
  // Simulate network delay (remove when backend is connected)
  await new Promise((r) => setTimeout(r, 600));

  const match = MOCK_USERS.find(
    (u) =>
      u.email.toLowerCase() === credentials.email.toLowerCase() &&
      u.password === credentials.password
  );

  if (!match) {
    throw new Error("Invalid email or password. Please try again.");
  }

  const { password: _password, ...user } = match;
  return {
    user,
    token: `mock_token_${user.id}`, // Replace with real JWT from backend
  };
}

/**
 * Logout function.
 * ── MOCK: Nothing to do server-side.
 * ── FUTURE: Replace body with:
 *    await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/logout`, {
 *      method: "POST",
 *      headers: { Authorization: `Bearer ${token}` },
 *    });
 */
export async function logout(token?: string): Promise<void> {
  // Simulate network delay (remove when backend is connected)
  await new Promise((r) => setTimeout(r, 200));
  // Mock: nothing to invalidate server-side
  // Future: call /auth/logout with the token
  void token;
}

/**
 * Get current user from token.
 * ── MOCK: Not needed (user persisted in localStorage).
 * ── FUTURE: Replace body with:
 *    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/me`, {
 *      headers: { Authorization: `Bearer ${token}` },
 *    });
 *    if (!res.ok) throw new Error("Session expired");
 *    return res.json() as Promise<AuthUser>;
 */
export async function getMe(token: string): Promise<AuthUser> {
  const mockUser = MOCK_USERS.find((u) => `mock_token_${u.id}` === token);
  if (!mockUser) throw new Error("Session expired. Please log in again.");
  const { password: _password, ...user } = mockUser;
  return user;
}
