import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError, readJson } from "@/lib/http";
import { getLandMap } from "@/lib/lands";
import {
  createUserRecord,
  formatUser,
  getActiveUserDocs,
  validateUserPayload,
} from "@/lib/users";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const [docs, landMap] = await Promise.all([
      getActiveUserDocs(),
      getLandMap(),
    ]);
    return Response.json({
      users: docs.map((doc) => formatUser(doc, landMap.get(doc.id))),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await readJson(request);
    const { errors, values } = await validateUserPayload(body);

    if (Object.keys(errors).length > 0) {
      return fail("Data pengguna belum valid.", 422, { errors });
    }

    const result = await createUserRecord(values);

    return Response.json(
      {
        message: "Pengguna berhasil ditambahkan",
        user: result.user,
        invitation: result.invitation,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
