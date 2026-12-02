/**
 * SmartPay Unified Frontend API Client & Auth Attachment Helper
 * Guarantees Authorization: Bearer <token> is attached to every request,
 * syncs with localStorage and cookies, and prevents cross-role session leaks.
 */

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;

  // 1. Try localStorage
  const local = localStorage.getItem("smartpay_token");
  if (local && local.trim()) return local.trim();

  // 2. Try document.cookie
  const match = document.cookie.match(/(?:^|;\s*)(?:smartpay_token|token|auth_token)=([^;]+)/);
  if (match && match[1]) {
    const val = decodeURIComponent(match[1]);
    try {
      localStorage.setItem("smartpay_token", val);
    } catch {}
    return val;
  }

  return null;
}

export function setAuthToken(token: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("smartpay_token", token);
  } catch {}
  document.cookie = `smartpay_token=${encodeURIComponent(token)}; path=/; max-age=604800; SameSite=Lax`;
}

export function clearAuthToken(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("smartpay_token");
    localStorage.removeItem("token");
    localStorage.removeItem("auth_token");
    localStorage.removeItem("user");
  } catch {}
  document.cookie = "smartpay_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
  document.cookie = "token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
  document.cookie = "auth_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
}

/**
 * Returns current auth token if available, without auto-minting credentials.
 */
export async function ensureAuthToken(): Promise<string | null> {
  return getAuthToken();
}

/**
 * Universal fetch wrapper that attaches Authorization: Bearer <token> header
 * and includes credentials/cookies.
 */
export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});

  if (token && !headers.has("Authorization") && !headers.has("authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  // Set Content-Type only if body is a string and not FormData
  if (
    options.body &&
    typeof options.body === "string" &&
    !headers.has("Content-Type") &&
    !headers.has("content-type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(url, {
    ...options,
    headers,
    credentials: options.credentials || "include",
  });
}

/**
 * Typed JSON fetch helper using authFetch
 */
export async function authJsonFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await authFetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}
