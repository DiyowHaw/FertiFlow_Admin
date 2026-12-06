import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError, readJson } from "@/lib/http";
import {
  createRegistration,
  getRegistrations,
  validateRegistrationPayload,
} from "@/lib/registrations";

export const runtime = "nodejs";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const registrations = await getRegistrations();
    return Response.json({ registrations });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await readJson(request);
    const { errors, values } = await validateRegistrationPayload(body);

    if (Object.keys(errors).length > 0) {
      return fail("Data registrasi belum valid.", 422, { errors });
    }

    const registration = await createRegistration(values);
    return Response.json(
      {
        message: "Registrasi akun berhasil disimpan",
        registration,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
