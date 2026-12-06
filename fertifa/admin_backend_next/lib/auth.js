import { getAdminAuth } from "./firebase-admin.js";
import { fail } from "./http.js";

export async function requireAdmin(request) {
  if (process.env.AUTH_DISABLED === "true") {
    return { ok: true, user: null };
  }

  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  if (!token) {
    return {
      ok: false,
      response: fail("Token tidak ditemukan. Silakan login ulang.", 401),
    };
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);

    if (process.env.REQUIRE_ADMIN_CLAIM !== "false" && decoded.admin !== true) {
      return {
        ok: false,
        response: fail("Akun ini tidak memiliki akses admin.", 403),
      };
    }

    return { ok: true, user: decoded };
  } catch {
    return {
      ok: false,
      response: fail(
        "Token tidak valid atau sudah kedaluwarsa. Silakan login ulang.",
        401
      ),
    };
  }
}
