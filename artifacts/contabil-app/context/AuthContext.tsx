import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";
import { setBaseUrl, setAuthTokenGetter } from "@workspace/api-client-react";

const DOMAIN = process.env.EXPO_PUBLIC_DOMAIN ?? "";
setBaseUrl(`https://${DOMAIN}`);

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  email: string | null;
  role: "admin" | "accountant" | "client";
  companyId: number | null;
}

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const TOKEN_KEY = "@contafacil/token";
const USER_KEY = "@contafacil/user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let currentToken: string | null = null;

    setAuthTokenGetter(() => currentToken);

    AsyncStorage.multiGet([TOKEN_KEY, USER_KEY]).then(([t, u]) => {
      const storedToken = t[1];
      const storedUser = u[1];
      if (storedToken && storedUser) {
        currentToken = storedToken;
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
        setAuthTokenGetter(() => currentToken);
      }
      setIsLoading(false);
    });
  }, []);

  const login = async (username: string, password: string) => {
    const response = await fetch(`https://${DOMAIN}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error ?? "Login failed");
    }
    const data = await response.json();
    const { token: newToken, user: newUser } = data;

    await AsyncStorage.multiSet([
      [TOKEN_KEY, newToken],
      [USER_KEY, JSON.stringify(newUser)],
    ]);

    setToken(newToken);
    setUser(newUser);
    setAuthTokenGetter(() => newToken);
  };

  const logout = async () => {
    await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
    setToken(null);
    setUser(null);
    setAuthTokenGetter(() => null);
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
