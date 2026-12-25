import { proxyToBackend } from "@/lib/bff/proxy";
import { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  return proxyToBackend(request, "time-entries/internal-activities");
}

export async function POST(request: NextRequest) {
  return proxyToBackend(request, "time-entries/internal-activities");
}
