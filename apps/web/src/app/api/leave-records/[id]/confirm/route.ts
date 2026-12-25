import { proxyToBackend } from "@/lib/bff/proxy";
import { NextRequest } from "next/server";

// Lat 4 (BI-104): thin BFF proxy; leave/schedule permissions and
// own-vs-team scope are enforced on the backend routes.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyToBackend(request, `leave-records/${id}/confirm`);
}
