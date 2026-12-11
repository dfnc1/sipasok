
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  apiFetch,
  ApiError,
  getStoredToken,
  setStoredToken,
  type LoginResponse,
  type UserPublic,
} from "@/lib/api";

interface AuthContextType {
  user: UserPublic | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<UserPublic>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const currentUser = await apiFetch<UserPublic>("/api/auth/me", {
        method: "GET",
        skipAuthRedirect: true,
      });

      setUser(currentUser);
    } catch (error) {
      setUser(null);

      // Hapus token hanya jika sesi memang tidak valid.
      if (error instanceof ApiError && error.status === 401) {
        setStoredToken(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      setLoading(true);

      try {
        const result = await apiFetch<LoginResponse>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            username,
            password,
          }),
          skipAuthRedirect: true,
        });

        setStoredToken(result.access_token);
        setUser(result.user);

        return result.user;
      } catch (error) {
        setStoredToken(null);
        setUser(null);
        throw error;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);

    if (typeof window !== "undefined") {
      window.location.replace("/login");
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth harus digunakan di dalam komponen AuthProvider."
    );
  }

  return context;
}
