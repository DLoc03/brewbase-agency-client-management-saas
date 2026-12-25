import { proxyToBackend } from "@/lib/bff/proxy";
import { NextRequest } from "next/server";

// Lat 4 (BI-104): thin BFF proxy; leave/schedule permissions and
// own-vs-team scope are enforced on the backend routes.
export async function GET(request: NextRequest) {
  return proxyToBackend(request, "bi/productivity/drill-down/capacity");
}
