import { portalProxyToBackend } from "@/lib/bff/portal-proxy";
import { NextRequest } from "next/server";
type Ctx = { params: Promise<{ projectId: string; scopeChangeId: string }> };
export async function POST(request: NextRequest, ctx: Ctx) {
  const { projectId, scopeChangeId } = await ctx.params;
  return portalProxyToBackend(request, `portal/projects/${projectId}/scope-changes/${scopeChangeId}/respond`);
}
