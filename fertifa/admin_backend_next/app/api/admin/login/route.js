import { getAdminAuth } from "@/lib/firebase-admin";
import { fail, handleRouteError, readJson } from "@/lib/http";

export async function POST(request) {
  try {
    const { email, password } = await readJson(request);

    if (!email || !password) {
      return fail("Email dan kata sandi wajib diisi.", 422, {
        errors: {
          email: ["Email wajib diisi."],
          password: ["Kata sandi wajib diisi."],
        },
      });
    }

    const apiKey =
      process.env.FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!apiKey) {
      return fail(
        "FIREBASE_API_KEY belum diset di .env.local. Ambil Web API key dari Firebase Console.",
        500
      );
    }

    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(email).trim(),
          password: String(password),
          returnSecureToken: true,
        }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const code = data?.error?.message || "";
      if (
        code.includes("EMAIL_NOT_FOUND") ||
        code.includes("INVALID_PASSWORD") ||
        code.includes("INVALID_LOGIN_CREDENTIALS")
      ) {
        return fail("Email atau password salah.", 422);
      }
      if (code.includes("USER_DISABLED")) {
        return fail("Akun ini dinonaktifkan oleh admin.", 403);
      }
      if (code.includes("TOO_MANY_ATTEMPTS")) {
        return fail("Terlalu banyak percobaan login. Coba lagi nanti.", 429);
      }
      if (code.includes("PASSWORD_LOGIN_DISABLED")) {
        return fail(
          "Login email/password belum diaktifkan di Firebase Console (Authentication > Sign-in method).",
          500
        );
      }
      return fail("Gagal masuk. Periksa kembali email dan kata sandi.", 422);
    }

    const decoded = await getAdminAuth().verifyIdToken(data.idToken);

    if (process.env.REQUIRE_ADMIN_CLAIM !== "false" && decoded.admin !== true) {
      return fail(
        "Akun ini tidak memiliki akses admin. Jalankan `npm run seed` atau set custom claim admin.",
        403
      );
    }

    return Response.json({
      message: "Login berhasil",
      token: data.idToken,
      refreshToken: data.refreshToken,
      expiresIn: Number(data.expiresIn) || 3600,
      user: {
        uid: decoded.uid,
        email: decoded.email,
        name: "Admin FertiFlow",
      },
    });
  } catch (error) {
    const message = String(error?.message || "");
    if (
      error?.code === 8 ||
      message.includes("RESOURCE_EXHAUSTED") ||
      message.toLowerCase().includes("quota exceeded")
    ) {
      return fail(
        "Kuota Firebase Firestore habis. Periksa quota Firebase Console lalu coba lagi.",
        503
      );
    }
    return handleRouteError(error);
  }
}
