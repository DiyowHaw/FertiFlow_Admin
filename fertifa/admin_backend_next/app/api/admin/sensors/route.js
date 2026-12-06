import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/http";
import { ensureSensorsForUsers, formatSensors } from "@/lib/sensors";
import { getActiveUsers } from "@/lib/users";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const users = await getActiveUsers();
    const sensors = await ensureSensorsForUsers(users);
    return Response.json(formatSensors(users, sensors));
  } catch (error) {
    return handleRouteError(error);
  }
}
