import axios from "axios";
import {
  clearAuthCookie,
  COOKIE_ONLY_AUTH_TOKEN,
  getAccessTokenFromCookies,
  getRefreshTokenFromCookies,
  isCookieOnlyAuthToken,
  normalizeAccessToken,
  pickRefreshTokenString,
  pickTokenString,
  setAuthCookies,
} from "@/lib/authTokens";

const APP_ENV = process.env.NEXT_PUBLIC_ENV || "development";

const AUTH_BASE_MAP = {
  development: process.env.NEXT_PUBLIC_DEV_PDP_AUTH_API || process.env.NEXT_PUBLIC_DEV_AUTH_API,
  test: process.env.NEXT_PUBLIC_TEST_PDP_AUTH_API || process.env.NEXT_PUBLIC_TEST_AUTH_API,
  production: process.env.NEXT_PUBLIC_PROD_PDP_AUTH_API || process.env.NEXT_PUBLIC_PROD_AUTH_API,
};

const AUTH_REFRESH_MAP = {
  development: process.env.NEXT_PUBLIC_DEV_AUTH_REFRESH_URL,
  test: process.env.NEXT_PUBLIC_TEST_AUTH_REFRESH_URL,
  production: process.env.NEXT_PUBLIC_PROD_AUTH_REFRESH_URL,
};

const resolvedAuthBase =
  AUTH_BASE_MAP[APP_ENV] ||
  process.env.NEXT_PUBLIC_AUTH_BASE_URL ||
  "";

const authClient = axios.create({
  baseURL: String(resolvedAuthBase).replace(/\/$/, ""),
  withCredentials: true,
});

let refreshPromise = null;

function getRefreshUrl() {
  return (
    AUTH_REFRESH_MAP[APP_ENV] ||
    `${String(resolvedAuthBase).replace(/\/$/, "")}/auth/refresh`
  );
}

function getRefreshUrlCandidates() {
  const baseUrl = String(resolvedAuthBase).replace(/\/$/, "");
  const candidates = [
    getRefreshUrl(),
    `${baseUrl}/auth/refresh`,
    `${baseUrl}/refresh`,
  ].filter(Boolean);

  return Array.from(new Set(candidates));
}

function parseRefreshTokens(payload, fallbackRefreshToken = null) {
  const nestedPayload =
    payload?.data && typeof payload.data === "object" ? payload.data : payload || {};

  return {
    accessToken: pickTokenString(nestedPayload, payload),
    refreshToken:
      pickRefreshTokenString(
        nestedPayload,
        payload,
        nestedPayload?.refreshToken,
        nestedPayload?.refresh_token,
        payload?.refreshToken,
        payload?.refresh_token
      ) || fallbackRefreshToken,
  };
}

export async function refreshStoredAuthToken() {
  if (typeof window === "undefined") {
    throw new Error("Token refresh is only available in the browser");
  }

  const storedRefreshToken = getRefreshTokenFromCookies();

  if (!storedRefreshToken) {
    throw new Error("Refresh token cookie missing or not readable");
  }

  if (!refreshPromise) {
    const refreshPayloadBody = {
      refreshToken: storedRefreshToken,
      refresh_token: storedRefreshToken,
    };

    refreshPromise = (async () => {
      let lastError = null;

      for (const url of getRefreshUrlCandidates()) {
        try {
          const response = await axios.post(url, refreshPayloadBody, {
            withCredentials: true,
          });
          return response.data;
        } catch (error) {
          const status = error?.response?.status;
          lastError = error;

          if (status !== 404 && status !== 405) {
            throw error;
          }
        }
      }

      throw lastError || new Error("Token refresh failed");
    })().finally(() => {
      refreshPromise = null;
    });
  }

  const refreshPayload = await refreshPromise;
  const { accessToken, refreshToken } = parseRefreshTokens(refreshPayload, storedRefreshToken);
  const normalizedAccessToken = normalizeAccessToken(accessToken || getAccessTokenFromCookies());
  const nextRefreshToken = refreshToken || storedRefreshToken;

  if (!normalizedAccessToken) {
    window.dispatchEvent(
      new CustomEvent("tokenRefreshed", {
        detail: {
          token: COOKIE_ONLY_AUTH_TOKEN,
          refreshToken: nextRefreshToken || "",
        },
      })
    );
    return COOKIE_ONLY_AUTH_TOKEN;
  }

  if (!isCookieOnlyAuthToken(normalizedAccessToken)) {
    setAuthCookies({
      accessToken: normalizedAccessToken,
      refreshToken: nextRefreshToken,
    });
  }

  window.dispatchEvent(
    new CustomEvent("tokenRefreshed", {
      detail: {
        token: normalizedAccessToken,
        refreshToken: nextRefreshToken,
      },
    })
  );

  return normalizedAccessToken;
}

function isRefreshOrLogout(url = "") {
  return (
    url.includes("/auth/refresh") ||
    url.includes("/refresh") ||
    url.includes("/auth/logout") ||
    url.includes("/logout")
  );
}

authClient.interceptors.request.use((config) => {
  if (typeof window !== "undefined" && !isRefreshOrLogout(config.url || "")) {
    const token = normalizeAccessToken(getAccessTokenFromCookies());

    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  }

  return config;
});

authClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const responseMessage = String(error?.response?.data?.message || "").toLowerCase();
    const isTokenMessage =
      responseMessage.includes("access token") ||
      responseMessage.includes("token expired") ||
      responseMessage.includes("token invalid");
    const shouldAttemptRefresh = status === 401 || status === 403 || isTokenMessage;

    if (
      typeof window === "undefined" ||
      !originalRequest ||
      originalRequest._retry ||
      !shouldAttemptRefresh ||
      isRefreshOrLogout(originalRequest.url || "")
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const newAccessToken = await refreshStoredAuthToken();
      if (!isCookieOnlyAuthToken(newAccessToken)) {
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      }
      return authClient(originalRequest);
    } catch (refreshError) {
      clearAuthCookie();
      return Promise.reject(refreshError);
    }
  }
);

export default authClient;
