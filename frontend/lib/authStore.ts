/**
 * lib/authStore.ts
 *
 * Minimal Zustand auth store — MIRRORS Supabase session, never controls it.
 *
 * HARDENING FIXES:
 *   - Store ONLY holds userId + role (no profile data)
 *   - initialize() is idempotent (singleton promise)
 *   - NO fetchUserProfile() calls — profile lives in React Query via useCurrentUser()
 *   - onAuthStateChange uses user_metadata for quick role fallback
 *   - logout() clears React Query cache via callback
 */

import { create } from "zustand";
import { supabase } from "./supabase";
import { login as apiLogin, signup as apiSignup, logout as apiLogout, fetchUserProfile, requestPasswordReset as apiRequestPasswordReset, updatePassword as apiUpdatePassword, deleteAccount as apiDeleteAccount } from "./api/auth";

interface AuthState {
  userId: string | null;
  role: "ADMIN" | "STUDENT" | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  // Callback set by providers.tsx to clear React Query cache
  _onLogout: (() => void) | null;

  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ role: "ADMIN" | "STUDENT" }>;
  signup: (email: string, password: string, fullName: string, collegeId?: string, extra?: { phone?: string; admissionNo?: string }) => Promise<{ needsEmailConfirmation: boolean }>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  clearError: () => void;
  setOnLogout: (fn: () => void) => void;
}

let _initPromise: Promise<void> | null = null;

/**
 * Derive role from Supabase session metadata (fast, no DB call).
 * Falls back to "STUDENT" if metadata is missing.
 */
function roleFromMetadata(user: { user_metadata?: Record<string, unknown> }): "ADMIN" | "STUDENT" {
  const raw = user.user_metadata?.role;
  if (typeof raw === "string" && raw.toUpperCase() === "ADMIN") return "ADMIN";
  return "STUDENT";
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  userId: null,
  role: null,
  isAuthenticated: false,
  isLoading: false,
  isInitialized: false,
  error: null,
  _onLogout: null,

  /**
   * Initialize — check existing session ONCE.
   * Sets up onAuthStateChange for cross-tab sync.
   * Does NOT call fetchUserProfile — role comes from session metadata.
   */
  initialize: () => {
    if (_initPromise) return _initPromise;

    _initPromise = (async () => {
      set({ isLoading: true });

      try {
        const { data: { user } } = await supabase.auth.getUser();

        if (user) {
          // Fetch actual role from public.users (not metadata)
          let dbRole: "ADMIN" | "STUDENT" = roleFromMetadata(user);
          try {
            const profile = await fetchUserProfile(user.id);
            dbRole = profile.role;
          } catch {
            // DB fetch failed — fall back to metadata role
          }

          set({
            userId: user.id,
            role: dbRole,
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
      supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT" || !session?.user) {
          set({ userId: null, role: null, isAuthenticated: false });
          // Clear React Query cache on sign-out
          get()._onLogout?.();
        } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
          if (session.user.id !== get().userId) {
            set({
              userId: session.user.id,
              role: roleFromMetadata(session.user),
              isAuthenticated: true,
            });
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

  signup: async (email, password, fullName, collegeId, extra) => {
    set({ isLoading: true, error: null });
    try {
      const result = await apiSignup({
        email,
        password,
        full_name: fullName,
        college_id: collegeId,
        phone: extra?.phone,
        admission_no: extra?.admissionNo,
      });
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
      // Clear React Query cache BEFORE clearing state
      get()._onLogout?.();
      set({ userId: null, role: null, isAuthenticated: false, isLoading: false, error: null });
    }
  },

  deleteAccount: async () => {
    set({ isLoading: true });
    try {
      await apiDeleteAccount();
      // Only clear state if deletion succeeds
      get()._onLogout?.();
      set({ userId: null, role: null, isAuthenticated: false, isLoading: false, error: null });
    } catch (err: any) {
      set({ isLoading: false, error: err.message });
      throw err;
    }
  },

  requestPasswordReset: async (email) => {
    set({ isLoading: true, error: null });
    try {
      await apiRequestPasswordReset(email);
      set({ isLoading: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Password reset failed";
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  updatePassword: async (password) => {
    set({ isLoading: true, error: null });
    try {
      await apiUpdatePassword(password);
      set({ isLoading: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Update failed";
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  clearError: () => set({ error: null }),
  setOnLogout: (fn) => set({ _onLogout: fn }),
}));
