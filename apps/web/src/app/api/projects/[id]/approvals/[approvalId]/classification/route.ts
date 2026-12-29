import { proxyToBackend } from "@/lib/bff/proxy";
import { NextRequest } from "next/server";
type Ctx = { params: Promise<{ id: string; approvalId: string }> };
export async function GET(request: NextRequest, ctx: Ctx) {
  const { id, approvalId } = await ctx.params;
  return proxyToBackend(request, `projects/${id}/approvals/${approvalId}/classification`);
}
export async function POST(request: NextRequest, ctx: Ctx) {
  const { id, approvalId } = await ctx.params;
  return proxyToBackend(request, `projects/${id}/approvals/${approvalId}/classification`);
}
