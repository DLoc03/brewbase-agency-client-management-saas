import type {
  OperatingCost,
  OperatingCostInput,
  OperatingCostList,
  OperatingCostTemplate,
  OperatingTemplateInput,
} from "./types";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";

/** Lat 3 (BI-103) operating-cost ledger client; Owner-only API. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  expireSessionIfUnauthorized("staff", res.status, path);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(
      body?.error?.message || `Request failed (${res.status})`,
    ) as Error & { code?: string; status?: number };
    err.code = body?.error?.code;
    err.status = res.status;
    throw err;
  }
  return body as T;
}

function qs(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

export type OperatingCostParams = {
  from?: string;
  to?: string;
  category?: string;
  status?: string;
};

export async function listOperatingCosts(params: OperatingCostParams = {}) {
  const res = await request<{ data: OperatingCostList }>(
    `/api/operating-costs${qs(params)}`,
  );
  return res.data;
}

export async function createOperatingCost(input: OperatingCostInput) {
  const res = await request<{ data: OperatingCost }>("/api/operating-costs", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return res.data;
}

export async function updateOperatingCost(
  id: number,
  input: Partial<OperatingCostInput>,
) {
  const res = await request<{ data: OperatingCost }>(
    `/api/operating-costs/${id}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
  return res.data;
}

export async function cancelOperatingCost(id: number) {
  const res = await request<{ data: OperatingCost }>(
    `/api/operating-costs/${id}/cancel`,
    { method: "POST" },
  );
  return res.data;
}

export async function reactivateOperatingCost(id: number) {
  const res = await request<{ data: OperatingCost }>(
    `/api/operating-costs/${id}/reactivate`,
    { method: "POST" },
  );
  return res.data;
}

export async function listOperatingTemplates() {
  const res = await request<{
    data: { currency: string | null; rows: OperatingCostTemplate[] };
  }>("/api/operating-cost-templates");
  return res.data;
}

export async function createOperatingTemplate(input: OperatingTemplateInput) {
  const res = await request<{ data: OperatingCostTemplate }>(
    "/api/operating-cost-templates",
    { method: "POST", body: JSON.stringify(input) },
  );
  return res.data;
}

export async function updateOperatingTemplate(
  id: number,
  input: Partial<OperatingTemplateInput>,
) {
  const res = await request<{ data: OperatingCostTemplate }>(
    `/api/operating-cost-templates/${id}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
  return res.data;
}

export async function generateOperatingTemplate(id: number, until: string) {
  const res = await request<{
    data: { template_id: number; created: number; skipped: number; records: OperatingCost[] };
  }>(`/api/operating-cost-templates/${id}/generate`, {
    method: "POST",
    body: JSON.stringify({ until }),
  });
  return res.data;
}

export function operatingCostsExportUrl(
  params: OperatingCostParams & { locale: string },
): string {
  return `/api/operating-costs/export${qs(params)}`;
}
