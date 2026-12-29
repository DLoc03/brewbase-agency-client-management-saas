import { proxyToBackend } from "@/lib/bff/proxy";
import { NextRequest } from "next/server";
type Ctx = { params: Promise<{ id: string; scopeChangeId: string }> };
export async function POST(request: NextRequest, ctx: Ctx) {
  const { id, scopeChangeId } = await ctx.params;
  return proxyToBackend(request, `projects/${id}/scope-changes/${scopeChangeId}/agree-off-portal`);
}
