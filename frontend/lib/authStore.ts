/**
 * lib/authStore.ts
 *
 * Zustand auth store — centralized auth state for the entire app.
 *
 * This store calls lib/api/auth.ts for all operations.
 * When backend is ready, only lib/api/auth.ts needs to change.
 *
 * Persisted to localStorage so session survives page refresh.
 * When backend is connected: replace localStorage with secure httpOnly
 * cookie handling (handled server-side with Next.js middleware).
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { login as apiLogin, logout as apiLogout, AuthUser } from "./api/auth";

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  login: (email: string, password: string) => Promise<{ role: "admin" | "student" }>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      /**
       * Login — calls auth service, stores user + token in state.
       * Returns the user role so the caller can redirect appropriately.
       */
      login: async (email: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const { user, token } = await apiLogin({ email, password });
          set({ user, token, isAuthenticated: true, isLoading: false });
          return { role: user.role };
        } catch (err) {
          const message = err instanceof Error ? err.message : "Login failed";
          set({ error: message, isLoading: false });
          throw err;
        }
      },

      /**
       * Logout — calls auth service, clears all state.
       * When backend is connected: apiLogout will invalidate the JWT on the server.
       */
      logout: async () => {
        const { token } = get();
        set({ isLoading: true });
        try {
          await apiLogout(token ?? undefined);
        } finally {
          // Always clear local state, even if server call fails
          set({ user: null, token: null, isAuthenticated: false, isLoading: false, error: null });
        }
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: "grove-auth", // localStorage key
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
      // NOTE for backend migration: When switching to httpOnly cookies,
      // remove the `persist` middleware and rely on server-side session
      // validation in Next.js middleware instead.
    }
  )
);
