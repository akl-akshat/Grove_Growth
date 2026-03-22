/**
 * lib/authStore.ts
 *
 * Zustand auth store — Supabase session-based.
 *
 * Uses Supabase onAuthStateChange to automatically sync auth state.
 * No localStorage persistence needed — Supabase handles session storage.
 */

import { create } from "zustand";
import { login as apiLogin, signup as apiSignup, logout as apiLogout, getMe, AuthUser } from "./api/auth";
import { supabase } from "./supabase";

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  // Actions
  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ role: "admin" | "student" }>;
  signup: (email: string, password: string, fullName: string, collegeId?: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isInitialized: false,
  error: null,

  /**
   * Initialize — check if there's an existing Supabase session.
   * Call this once in the root layout.
   */
  initialize: async () => {
    if (get().isInitialized) return;
    set({ isLoading: true });

    try {
      const user = await getMe();
      set({
        user,
        isAuthenticated: !!user,
        isLoading: false,
        isInitialized: true,
      });
    } catch {
      set({ user: null, isAuthenticated: false, isLoading: false, isInitialized: true });
    }

    // Listen for auth state changes (sign in/out from other tabs, token refresh)
    supabase.auth.onAuthStateChange(async (event) => {
      if (event === "SIGNED_OUT") {
        set({ user: null, isAuthenticated: false });
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        const user = await getMe();
        set({ user, isAuthenticated: !!user });
      }
    });
  },

  /**
   * Login — calls Supabase auth, returns role for redirect.
   */
  login: async (email: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const { user } = await apiLogin({ email, password });
      set({ user, isAuthenticated: true, isLoading: false });
      return { role: user.role };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Login failed";
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  /**
   * Signup — creates user, backend trigger creates profile.
   */
  signup: async (email: string, password: string, fullName: string, collegeId?: string) => {
    set({ isLoading: true, error: null });
    try {
      const { user } = await apiSignup({ email, password, full_name: fullName, college_id: collegeId });
      set({ user, isAuthenticated: !!user.id, isLoading: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Signup failed";
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  /**
   * Logout — signs out of Supabase, clears all state.
   */
  logout: async () => {
    set({ isLoading: true });
    try {
      await apiLogout();
    } finally {
      set({ user: null, isAuthenticated: false, isLoading: false, error: null });
    }
  },

  clearError: () => set({ error: null }),
}));
