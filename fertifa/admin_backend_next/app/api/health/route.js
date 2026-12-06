import { isFirebaseConfigured } from "@/lib/firebase-admin";

const isTrue = (value) =>
  String(value || "").trim().toLowerCase() === "true";

export async function GET() {
  return Response.json({
    ok: true,
    service: "fertiflow-admin-api",
    runtime: "nextjs",
    firebaseConfigured: isFirebaseConfigured(),
    email: {
      enabled: isTrue(process.env.EMAIL_ENABLED),
      dryRun: isTrue(process.env.EMAIL_DRY_RUN),
      fromConfigured: Boolean(String(process.env.EMAIL_FROM || "").trim()),
      smtpConfigured: Boolean(
        String(process.env.SMTP_HOST || "").trim() &&
          String(process.env.SMTP_USER || "").trim() &&
          String(process.env.SMTP_PASS || "").trim()
      ),
    },
    time: new Date().toISOString(),
  });
}
