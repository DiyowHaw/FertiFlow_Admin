import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/http";
import { getScans } from "@/lib/scans";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    return Response.json(await getScans());
  } catch (error) {
    return handleRouteError(error);
  }
}
