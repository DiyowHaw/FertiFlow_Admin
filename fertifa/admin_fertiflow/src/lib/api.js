export const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api"
).replace(/\/$/, "");

export const SESSION_EXPIRED_EVENT = "admin:session-expired";

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export function getAdminToken() {
  return localStorage.getItem("admin_token");
}

export function clearAdminSession() {
  localStorage.removeItem("admin_token");
  localStorage.removeItem("admin_data");
}

export async function apiFetch(path, options = {}) {
  const token = getAdminToken();
  const headers = new Headers(options.headers || {});

  headers.set("Accept", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(
      "Tidak dapat terhubung ke server API. Pastikan backend Next.js sedang berjalan.",
      0
    );
  }

  // Token kedaluwarsa / tidak valid: hapus sesi dan beri tahu App supaya
  // menampilkan halaman login tanpa reload paksa (StrictMode aman).
  if (response.status === 401 && token) {
    clearAdminSession();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
    throw new ApiError("Sesi berakhir. Silakan masuk kembali.", 401);
  }

  return response;
}
