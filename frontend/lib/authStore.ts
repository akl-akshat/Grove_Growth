/**
 * lib/authStore.ts
 *
 * Minimal Zustand auth store — MIRRORS Supabase session, never controls it.
 *
 * FIX #1: Supabase is the single source of truth. Store only mirrors.
 * FIX #5: initialize() is idempotent, runs once, sets up onAuthStateChange.
 *
 * The store holds:
 *   - userId (string | null) — derived from supabase.auth.getUser()
 *   - role (string | null) — cached from users table
 *   - isAuthenticated — derived from userId
 *   - isInitialized — true after first session check
 *
 * User profile (name, points, etc.) lives in React Query via useCurrentUser().
 */

import { create } from "zustand";
import { supabase } from "./supabase";
import { fetchUserProfile, login as apiLogin, signup as apiSignup, logout as apiLogout } from "./api/auth";

interface AuthState {
  userId: string | null;
  role: "ADMIN" | "STUDENT" | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ role: "ADMIN" | "STUDENT" }>;
  signup: (email: string, password: string, fullName: string, collegeId?: string) => Promise<{ needsEmailConfirmation: boolean }>;
  logout: () => Promise<void>;
  clearError: () => void;
}

let _initPromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>()((set, get) => ({
  userId: null,
  role: null,
  isAuthenticated: false,
  isLoading: false,
  isInitialized: false,
  error: null,

  /**
   * Initialize — check existing session ONCE.
   * Sets up onAuthStateChange for cross-tab sync.
   * Idempotent — safe to call multiple times.
   */
  initialize: () => {
    if (_initPromise) return _initPromise;

    _initPromise = (async () => {
      set({ isLoading: true });

      try {
        const { data: { user } } = await supabase.auth.getUser();

        if (user) {
          // Fetch role from profile
          const profile = await fetchUserProfile(user.id);
          set({
            userId: user.id,
            role: profile.role,
            isAuthenticated: true,
            isLoading: false,
            isInitialized: true,
          });
        } else {
          set({
            userId: null,
            role: null,
            isAuthenticated: false,
            isLoading: false,
            isInitialized: true,
          });
        }
      } catch {
        set({
          userId: null,
          role: null,
          isAuthenticated: false,
          isLoading: false,
          isInitialized: true,
        });
      }

      // Listen for auth state changes (other tabs, token refresh)
      supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === "SIGNED_OUT" || !session?.user) {
          set({ userId: null, role: null, isAuthenticated: false });
        } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
          // Only update if user changed (avoid unnecessary profile fetches)
          if (session.user.id !== get().userId) {
            try {
              const profile = await fetchUserProfile(session.user.id);
              set({ userId: session.user.id, role: profile.role, isAuthenticated: true });
            } catch {
              // Profile fetch failed, keep session user at minimum
              set({ userId: session.user.id, isAuthenticated: true });
            }
          }
        }
      });
    })();

    return _initPromise;
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const { user } = await apiLogin({ email, password });
      set({ userId: user.id, role: user.role, isAuthenticated: true, isLoading: false });
      return { role: user.role };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Login failed";
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  signup: async (email, password, fullName, collegeId) => {
    set({ isLoading: true, error: null });
    try {
      const result = await apiSignup({ email, password, full_name: fullName, college_id: collegeId });
      set({ isLoading: false });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Signup failed";
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  logout: async () => {
    set({ isLoading: true });
    try {
      await apiLogout();
    } finally {
      set({ userId: null, role: null, isAuthenticated: false, isLoading: false, error: null });
    }
  },

  clearError: () => set({ error: null }),
}));
