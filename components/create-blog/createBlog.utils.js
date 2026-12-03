import {
  decodeJwtPayload,
  getAccessTokenFromCookies,
  getStoredAuthUser,
  resolveUserDisplayName,
} from "@/lib/authTokens";

export const getSelectedLabel = (dropdownState, field, value) => {
  if (!value) {
    return "";
  }

  const match = dropdownState[field]?.options?.find(
    (option) => String(option.value) === String(value)
  );

  return match?.label || value;
};

export const resolveAuthorName = () => {
  if (typeof window === "undefined") {
    return "Unknown author";
  }

  try {
    // 1. Try normalized auth user from auth cookies/token
    const storedUser = getStoredAuthUser();
    if (storedUser) {
      const name = resolveUserDisplayName(storedUser, storedUser.email);
      if (name && name.trim() && !name.toLowerCase().includes("unknown")) {
        return name.trim();
      }
    }

    // 2. Try token decoding & email username fallback
    const token = getAccessTokenFromCookies();
    if (token) {
      const decoded = decodeJwtPayload(token);
      if (decoded) {
        const name = resolveUserDisplayName(decoded, decoded.email);
        if (name && name.trim() && !name.toLowerCase().includes("unknown")) {
          return name.trim();
        }
        if (decoded.email && decoded.email.includes("@")) {
          return decoded.email.split("@")[0].trim();
        }
        if (decoded.username || decoded.user_name || decoded.sub) {
          return String(decoded.username || decoded.user_name || decoded.sub).trim();
        }
      }
    }

    return "Unknown author";
  } catch {
    return "Unknown author";
  }
};

export const toSlug = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

export const estimateReadTime = (html) => {
  const plainText = String(html || "").replace(/<[^>]+>/g, " ").trim();
  const words = plainText ? plainText.split(/\s+/).length : 0;
  return Math.max(1, Math.ceil(words / 200));
};

export const extractFileName = (path) => {
  if (!path) {
    return "";
  }

  const normalized = String(path).split("?")[0];
  const parts = normalized.split("/");
  return parts[parts.length - 1] || normalized;
};

/**
 * Converts a Date or date string to ISO 8601 with timezone offset (e.g., 2026-09-15T18:30:00+05:30)
 */
export const toIsoWithTimezone = (dateOrString, forcedOffset = "+05:30") => {
  if (!dateOrString) return null;

  if (typeof dateOrString === "string") {
    const trimmed = dateOrString.trim();

    // Preserve the instant for ISO values that already specify a timezone,
    // including Date#toISOString() values with fractional seconds.
    if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
      const zonedDate = new Date(trimmed);
      return Number.isNaN(zonedDate.getTime()) ? null : zonedDate.toISOString();
    }

    // datetime-local format (e.g. 2026-09-15T18:30 or 2026-09-15T18:30:00)
    const localMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2}))?$/);
    if (localMatch) {
      const sec = localMatch[2] || "00";
      return `${localMatch[1]}:${sec}${forcedOffset}`;
    }
  }

  const date = new Date(dateOrString);
  if (Number.isNaN(date.getTime())) return null;

  const pad = (num) => String(num).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${forcedOffset}`;
};

/**
 * Formats an ISO string or Date for HTML datetime-local input (YYYY-MM-DDTHH:mm)
 */
export const toDateTimeLocalValue = (dateOrString) => {
  if (!dateOrString) return "";

  if (typeof dateOrString === "string") {
    const match = dateOrString.trim().match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
    if (match) {
      return match[1];
    }
  }

  const date = new Date(dateOrString);
  if (Number.isNaN(date.getTime())) return "";

  const pad = (num) => String(num).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

/**
 * Formats an ISO string for human display in Indian Standard Time (Asia/Kolkata)
 */
export const parseDateTimeAsUtc = (dateOrString) => {
  if (!dateOrString) return new Date(NaN);
  const value = String(dateOrString).trim();
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  return new Date(hasTimezone ? value : `${value}Z`);
};

export const formatDisplayDateTime = (dateOrString) => {
  if (!dateOrString) return "-";
  const date = parseDateTimeAsUtc(dateOrString);
  if (Number.isNaN(date.getTime())) return String(dateOrString);

  return `${date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
    hour12: true,
  })} IST`;
};

const SCHEDULED_LOCAL_TIME_KEY = "blogCmsScheduledLocalTimes";

export const saveScheduledLocalTime = (blogId, localDateTime) => {
  if (!blogId || !localDateTime || typeof window === "undefined") return;
  try {
    const saved = JSON.parse(window.localStorage.getItem(SCHEDULED_LOCAL_TIME_KEY) || "{}");
    saved[String(blogId)] = localDateTime;
    window.localStorage.setItem(SCHEDULED_LOCAL_TIME_KEY, JSON.stringify(saved));
  } catch (error) {
    console.warn("Could not save the local scheduled display time:", error);
  }
};

export const getScheduledLocalTime = (blogId) => {
  if (!blogId || typeof window === "undefined") return "";
  try {
    const saved = JSON.parse(window.localStorage.getItem(SCHEDULED_LOCAL_TIME_KEY) || "{}");
    return saved[String(blogId)] || "";
  } catch {
    return "";
  }
};
