import { proxyToBackend } from "@/lib/bff/proxy";
import { NextRequest } from "next/server";

// Lat 4 (BI-104): thin BFF proxy; leave/schedule permissions and
// own-vs-team scope are enforced on the backend routes.
export async function PUT(request: NextRequest) {
  return proxyToBackend(request, "work-schedules/agency");
}
export async function DELETE(request: NextRequest) {
  return proxyToBackend(request, "work-schedules/agency");
}
