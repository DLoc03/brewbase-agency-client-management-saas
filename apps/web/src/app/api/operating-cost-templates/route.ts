import { proxyToBackend } from "@/lib/bff/proxy";
import { NextRequest } from "next/server";

// Lat 3 (BI-103): thin BFF proxy; operating money is Owner-only
// on the backend route (operating_costs.* — DEC-045).
export async function GET(request: NextRequest) {
  return proxyToBackend(request, "operating-cost-templates");
}
export async function POST(request: NextRequest) {
  return proxyToBackend(request, "operating-cost-templates");
}
