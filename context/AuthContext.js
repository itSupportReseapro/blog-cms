"use client";

import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { loginUser } from "@/services/auth.service";
import { refreshStoredAuthToken } from "@/lib/authAxios";
import {
  COOKIE_ONLY_AUTH_TOKEN,
  clearAuthCookie,
  extractAppInfo,
  getAccessTokenFromCookies,
  getRefreshTokenFromCookies,
  getStoredAuthUser,
  getStoredAuthAppId,
  getStoredAuthAppKey,
  isCookieOnlyAuthToken,
  normalizeAccessToken,
  setAuthCookies,
} from "@/lib/authTokens";

const APP_KEY = process.env.NEXT_PUBLIC_APP_KEY || "dev_blog_cms";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [appId, setAppId] = useState(null);
  const [appKey, setAppKey] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function hydrateAuth() {
      try {
        const storedToken = normalizeAccessToken(getAccessTokenFromCookies());
        const storedRefreshToken = normalizeAccessToken(getRefreshTokenFromCookies());
        const storedUser = getStoredAuthUser(storedToken);

        if (storedToken) {
          if (mounted) {
            setToken(storedToken);
            if (storedUser) {
              setUser(storedUser);
              const extracted = extractAppInfo(storedUser, APP_KEY);
              const savedAppId = getStoredAuthAppId() || extracted.appId;
              const savedAppKey = getStoredAuthAppKey() || extracted.appKey || APP_KEY;
              setAppId(savedAppId ? Number(savedAppId) : null);
              setAppKey(savedAppKey || null);
            }
            setLoading(false);
          }
          return;
        }

        // If auth metadata is available but the access token is HttpOnly/cookie-only.
        if (storedUser) {
          if (mounted) {
            setToken(COOKIE_ONLY_AUTH_TOKEN);
            setUser(storedUser);
            const extracted = extractAppInfo(storedUser, APP_KEY);
            const savedAppId = getStoredAuthAppId() || extracted.appId;
            const savedAppKey = getStoredAuthAppKey() || extracted.appKey || APP_KEY;
            setAppId(savedAppId ? Number(savedAppId) : null);
            setAppKey(savedAppKey || null);
            setLoading(false);
          }
          return;
        }

        if (!storedRefreshToken) {
          if (mounted) {
            setToken(null);
            setUser(null);
            setLoading(false);
          }
          return;
        }

        const refreshedToken = await refreshStoredAuthToken();
        if (mounted) {
          const validToken = refreshedToken || COOKIE_ONLY_AUTH_TOKEN;
          setToken(validToken);
          const hydratedUser = getStoredAuthUser(validToken);
          if (hydratedUser) {
            setUser(hydratedUser);
            const extracted = extractAppInfo(hydratedUser, APP_KEY);
            setAppId(extracted.appId ? Number(extracted.appId) : null);
            setAppKey(extracted.appKey || null);
          }
        }
      } catch (error) {
        console.error("Auth hydration failed:", error);
        if (mounted) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    hydrateAuth();

    return () => {
      mounted = false;
    };
  }, []);

  // Listen for successful token refresh from authAxios interceptor
  useEffect(() => {
    const handleTokenRefresh = (event) => {
      const { token: newToken } = event.detail;
      setToken(newToken);
      const updatedUser = getStoredAuthUser(newToken);
      if (updatedUser) {
        setUser(updatedUser);
      }
    };

    window.addEventListener("tokenRefreshed", handleTokenRefresh);
    return () => window.removeEventListener("tokenRefreshed", handleTokenRefresh);
  }, []);

  const login = async (credentials) => {
    const data = await loginUser(credentials);
    
    const nextToken = normalizeAccessToken(
      data.token ?? data.accessToken ?? data.access_token ?? getAccessTokenFromCookies()
    );
    const nextRefreshToken = normalizeAccessToken(
      data.refreshToken ?? data.refresh_token ?? getRefreshTokenFromCookies()
    );
    const nextUser = data.user ?? null;

    if (!nextToken) {
      throw new Error("Login failed: access token cookie missing");
    }

    // Prefer explicit app context from login payload, then JWT apps.
    const extracted = extractAppInfo(nextUser, APP_KEY);
    const nextAppId = data.app_id || credentials?.app_id || extracted.appId;
    const nextAppKey = data.app_key || credentials?.app_key || extracted.appKey || APP_KEY;

    // Persist session details in cookies only.
    setAuthCookies({
      accessToken: nextToken,
      refreshToken: nextRefreshToken,
      user: nextUser,
      appId: nextAppId,
      appKey: nextAppKey,
    });

    setToken(nextToken);
    setUser(nextUser);
    setAppId(nextAppId);
    setAppKey(nextAppKey);

    return data;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setAppId(null);
    setAppKey(null);
    clearAuthCookie();
  };

  const updateUserContext = useCallback((newUser) => {
    setUser(newUser);
    if (newUser) {
      setAuthCookies({ user: newUser, appId, appKey });
    }
  }, [appId, appKey]);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      appId,
      appKey,
      isAuthenticated: Boolean(token),
      login,
      logout,
      updateUserContext,
    }),
    [user, token, loading, appId, appKey, updateUserContext]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
