import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { useLogin, useGetMe } from "@workspace/api-client-react";
import type { User } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

// Configure token getter immediately so initial queries (including /api/auth/me)
// send the Bearer token right away after a page reload.
setAuthTokenGetter(() => localStorage.getItem("token"));

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
  updateUser: (nextUser: User) => void;
  setSession: (newToken: string, newUser: User) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("token"));
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(localStorage.getItem("token")));

  const loginMutation = useLogin();
  const meQuery = useGetMe({
    query: {
      enabled: !!token,
      queryKey: ["getMe", token],
      retry: false,
    },
  });

  useEffect(() => {
    setAuthTokenGetter(() => token ?? localStorage.getItem("token"));
  }, [token]);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    if (meQuery.data) {
      setUser(meQuery.data);
      setIsLoading(false);
    } else if (meQuery.isError) {
      localStorage.removeItem("token");
      setToken(null);
      setUser(null);
      setIsLoading(false);
    }
  }, [meQuery.data, meQuery.isError, token]);

  const login = useCallback(async (username: string, password: string): Promise<User> => {
    const result = await loginMutation.mutateAsync({ data: { username, password } });
    const newToken = result.token;
    await queryClient.cancelQueries();
    queryClient.clear();
    localStorage.setItem("token", newToken);
    setAuthTokenGetter(() => newToken);
    setToken(newToken);
    setUser(result.user);
    setIsLoading(false);
    return result.user;
  }, [loginMutation, queryClient]);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
    setIsLoading(false);
    setAuthTokenGetter(() => null);
    void queryClient.cancelQueries();
    queryClient.clear();
  }, [queryClient]);

  const updateUser = useCallback((nextUser: User) => {
    setUser(nextUser);
    queryClient.setQueryData(["getMe", token], nextUser);
  }, [queryClient, token]);

  const setSession = useCallback((newToken: string, newUser: User) => {
    void queryClient.cancelQueries();
    queryClient.clear();
    localStorage.setItem("token", newToken);
    setAuthTokenGetter(() => newToken);
    setToken(newToken);
    setUser(newUser);
    setIsLoading(false);
    queryClient.setQueryData(["getMe", newToken], newUser);
  }, [queryClient]);

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, updateUser, setSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
