import { fail, handleRouteError, readJson } from "@/lib/http";
import {
  createRegistration,
  validateRegistrationPayload,
} from "@/lib/registrations";

export const runtime = "nodejs";

/**
 * Endpoint publik untuk formulir registrasi akun pengguna.
 * Data disimpan ke collection `registrasi_pengguna` dengan password ter-hash.
 */
export async function POST(request) {
  try {
    const body = await readJson(request);
    const { errors, values } = await validateRegistrationPayload(body);

    if (Object.keys(errors).length > 0) {
      return fail("Data registrasi belum valid.", 422, { errors });
    }

    const registration = await createRegistration({
      ...values,
      // Pendaftaran publik selalu masuk sebagai "pending" dan harus
      // diverifikasi admin sebelum diaktifkan.
      status: "pending",
    });
    return Response.json(
      {
        message: "Registrasi akun berhasil dikirim",
        registration,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
