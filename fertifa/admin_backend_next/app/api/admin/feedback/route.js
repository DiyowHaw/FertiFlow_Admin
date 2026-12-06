import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/http";
import { getFeedbackMessages } from "@/lib/feedback";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const messages = await getFeedbackMessages();
    return Response.json({ messages });
  } catch (error) {
    return handleRouteError(error);
  }
}
