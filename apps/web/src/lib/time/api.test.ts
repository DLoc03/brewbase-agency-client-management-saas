import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BACKFILL_MAX_BATCH,
  createProjectExpense,
  executeBackfill,
  listBackfillMissingPage,
  previewBackfill,
  createTimeEntry,
  deleteProjectExpense,
  generateDraftInvoice,
  getProjectProfitability,
  getUnbilledPreview,
  unbilledSelectionTotals,
  listProjectExpensesPage,
  updateProjectExpense,
  deleteTimeEntry,
  effectiveCapacityStatus,
  formatMinutes,
  getWeeklyCapacity,
  listMemberRates,
  listTimeEntriesPage,
  shiftWeek,
  updateMemberRate,
  updateTimeEntry,
} from "./api";

describe("Time entries API (FE-047)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists entries with filters and totals through the BFF", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: [{ id: 1, duration_minutes: 90 }],
        totals: { total_minutes: 90, billable_minutes: 90, non_billable_minutes: 0 },
        meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
      }),
    } as Response);

    const page = await listTimeEntriesPage({ project_id: 5, billable: true, page: 1, task_id: undefined });
    expect(page.totals?.total_minutes).toBe(90);
    expect(fetch).toHaveBeenCalledWith(
      "/api/time-entries?project_id=5&billable=true&page=1",
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) })
    );
  });

  it("creates a manual entry", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ data: { id: 2, duration_minutes: 60 } }),
    } as Response);

    const entry = await createTimeEntry({
      entry_type: "project",
      project_id: 5,
      task_id: null,
      internal_activity_key: null,
      internal_activity_category_id: null,
      client_id: null,
      lead_id: null,
      started_at: "2026-12-12T09:00:00.000Z",
      ended_at: "2026-12-12T10:00:00.000Z",
      billable: true,
      note: null,
    });
    expect(entry.id).toBe(2);
    expect(fetch).toHaveBeenCalledWith(
      "/api/time-entries",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("creates an internal entry without a project (Lat 2)", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ data: { id: 3, entry_type: "internal", duration_minutes: 1200 } }),
    } as Response);

    const entry = await createTimeEntry({
      entry_type: "internal",
      project_id: null,
      task_id: null,
      internal_activity_key: "accounting",
      internal_activity_category_id: null,
      client_id: 7,
      lead_id: null,
      started_at: "2026-12-22T01:00:00.000Z",
      ended_at: "2026-12-22T21:00:00.000Z",
      billable: false,
      note: "Month-end closing",
    });
    expect(entry.id).toBe(3);
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    expect(body).toMatchObject({
      entry_type: "internal",
      project_id: null,
      internal_activity_key: "accounting",
      billable: false,
    });
  });

  it("updates and deletes an entry", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: { id: 2, billable: false } }),
      } as Response)
      .mockResolvedValueOnce({ ok: true, status: 204, json: async () => null } as Response);

    await expect(updateTimeEntry(2, { billable: false })).resolves.toMatchObject({ billable: false });
    await deleteTimeEntry(2);
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/time-entries/2",
      expect.objectContaining({ method: "DELETE" })
    );
  });

  it("surfaces the billed-lock error code and field", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({
        error: { code: "TIME_ENTRY_BILLED_LOCKED", message: "Locked", details: { field: "id" } },
      }),
    } as Response);

    await expect(updateTimeEntry(2, { billable: false })).rejects.toMatchObject({
      code: "TIME_ENTRY_BILLED_LOCKED",
      status: 422,
      field: "id",
    });
  });

  it("formats exact minutes", () => {
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(150)).toBe("2h 30m");
  });
});

describe("Member rates + weekly capacity API (FE-048)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists member rates with currency through the BFF", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: [{ membership_id: 3, name: "Demo PM", cost_rate: 250000, billable_rate: null }],
        currency: "VND",
      }),
    } as Response);

    const res = await listMemberRates();
    expect(res.currency).toBe("VND");
    expect(res.data[0].cost_rate).toBe(250000);
    expect(fetch).toHaveBeenCalledWith(
      "/api/time/rates",
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) })
    );
  });

  it("updates a member rate, clearing with null", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ data: { membership_id: 3, cost_rate: null, weekly_capacity_minutes: 2400 } }),
    } as Response);

    const updated = await updateMemberRate(3, { cost_rate: null, weekly_capacity_minutes: 2400 });
    expect(updated.cost_rate).toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      "/api/time/rates/3",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ cost_rate: null, weekly_capacity_minutes: 2400 }),
      })
    );
  });

  it("surfaces 403 for non-Owner rate access", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: { code: "FORBIDDEN", message: "Forbidden" } }),
    } as Response);

    await expect(listMemberRates()).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("loads weekly capacity with and without a week anchor", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ membership_id: 3, status: "overloaded", utilization_percent: 120 }],
          week: { start: "2026-12-07", end: "2026-12-13", timezone: "Asia/Ho_Chi_Minh" },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: [], week: { start: "2026-12-14", end: "2026-12-20", timezone: "UTC" } }),
      } as Response);

    const current = await getWeeklyCapacity();
    expect(current.data[0].status).toBe("overloaded");
    expect(fetch).toHaveBeenNthCalledWith(1, "/api/time/capacity", expect.anything());

    await getWeeklyCapacity("2026-12-16");
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/time/capacity?week=2026-12-16", expect.anything());
  });

  it("shows overloaded whenever committed exceeds capacity (41h vs 40h week)", () => {
    const row = (committed: number, capacity: number, status: "available" | "busy" | "overloaded") =>
      effectiveCapacityStatus({
        committed_minutes: committed,
        weekly_capacity_minutes: capacity,
        status,
      });
    // RC-2 acceptance: 41h committed on a 40h week must not read busy.
    expect(row(2460, 2400, "busy")).toBe("overloaded");
    expect(row(2401, 2400, "busy")).toBe("overloaded");
    expect(row(60, 0, "busy")).toBe("overloaded");
    // At or under capacity the API status stands (busy from 80%).
    expect(row(2400, 2400, "busy")).toBe("busy");
    expect(row(1920, 2400, "busy")).toBe("busy");
    expect(row(1919, 2400, "available")).toBe("available");
    expect(row(0, 2400, "available")).toBe("available");
  });

  it("shifts week anchors by whole weeks across month ends", () => {
    expect(shiftWeek("2026-12-07", 1)).toBe("2026-12-14");
    expect(shiftWeek("2026-12-07", -1)).toBe("2026-11-30");
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
  });

  it("lists project expenses with filters and totals through the BFF", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: [{ id: 3, kind: "pass_through" }],
        totals: { pass_through_total: "120.00", internal_total: "0.00" },
        meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
      }),
    } as Response);

    const page = await listProjectExpensesPage(7, {
      kind: "pass_through",
      category: undefined,
      page: 1,
    });
    expect(page.totals?.pass_through_total).toBe("120.00");
    expect(fetch).toHaveBeenCalledWith(
      "/api/projects/7/expenses?kind=pass_through&page=1",
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) })
    );
  });

  it("creates an expense as multipart with receipt and markup", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ data: { id: 4, kind: "pass_through" } }),
    } as Response);

    const receipt = new File(["x"], "receipt.pdf", { type: "application/pdf" });
    const expense = await createProjectExpense(
      7,
      {
        kind: "pass_through",
        category: "domain",
        description: "Domain renewal",
        amount: 20,
        currency: "USD",
        converted_amount: 500000,
        markup_percent: 10,
        spent_on: "2026-12-12",
      },
      receipt
    );
    expect(expense.id).toBe(4);
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/projects/7/expenses");
    expect(init?.method).toBe("POST");
    const fd = init?.body as FormData;
    expect(fd.get("kind")).toBe("pass_through");
    expect(fd.get("converted_amount")).toBe("500000");
    expect(fd.get("markup_percent")).toBe("10");
    expect((fd.get("receipt") as File).name).toBe("receipt.pdf");
  });

  it("updates an expense via POST with _method=PATCH and deletes it", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: { id: 4, kind: "internal" } }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 204,
        json: async () => null,
      } as Response);

    await updateProjectExpense(7, 4, {
      kind: "internal",
      category: "other",
      description: "Taxi",
      amount: 100000,
      currency: "VND",
      spent_on: "2026-12-12",
    });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/projects/7/expenses/4");
    expect((init?.body as FormData).get("_method")).toBe("PATCH");
    expect((init?.body as FormData).get("converted_amount")).toBeNull();

    await deleteProjectExpense(7, 4);
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      "/api/projects/7/expenses/4",
      expect.objectContaining({ method: "DELETE" })
    );
  });

  it("loads profitability and keeps the hours-only PM payload intact", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          project: { id: 7, name: "Site" },
          currency: "VND",
          hours: { total_minutes: 600, by_member: [], by_task: [] },
        },
      }),
    } as Response);

    const result = await getProjectProfitability(7);
    expect(result.hours.total_minutes).toBe(600);
    expect(result.money).toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(
      "/api/projects/7/profitability",
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) })
    );
  });
});

describe("Time-to-billing API (FE-050)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const preview = {
    project_id: 7,
    client: { id: 3, name: "Client Co" },
    currency: "VND",
    time_groups: [
      {
        membership_id: 11,
        member_name: "An",
        billable_rate: "600000.00",
        minutes: 100,
        hours: "1.6667",
        amount: "1000000.00",
        entry_ids: [1, 2],
        entries: [
          { id: 1, task_id: null, task_title: null, started_at: "2026-12-01T02:00:00Z", duration_minutes: 60 },
          { id: 2, task_id: 5, task_title: "Design", started_at: "2026-12-02T02:00:00Z", duration_minutes: 40 },
        ],
      },
    ],
    missing_rate_entries: [
      { id: 9, membership_id: 12, member_name: "Binh", task_id: null, started_at: "2026-12-03T02:00:00Z", duration_minutes: 30 },
    ],
    expenses: [
      {
        id: 21,
        category: "domain" as const,
        description: "Domain",
        spent_on: "2026-12-01",
        converted_amount: "300000.00",
        markup_percent: "10.00",
        billable_amount: "330000.00",
      },
    ],
    totals: { time_amount: "1000000.00", expense_amount: "330000.00", total: "1330000.00" },
  };

  it("loads the unbilled preview through the BFF", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ data: preview }),
    } as Response);

    const result = await getUnbilledPreview(7);
    expect(result.totals.total).toBe("1330000.00");
    expect(fetch).toHaveBeenCalledWith(
      "/api/projects/7/unbilled",
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) })
    );
  });

  it("generates a draft invoice with the explicit selection", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ data: { id: 42 } }),
    } as Response);

    const result = await generateDraftInvoice(7, {
      time_entry_ids: [1, 2],
      expense_ids: [21],
      tax_rate: 8,
    });
    expect(result.id).toBe(42);
    expect(fetch).toHaveBeenCalledWith(
      "/api/projects/7/unbilled/invoice",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ time_entry_ids: [1, 2], expense_ids: [21], tax_rate: 8 }),
      })
    );
  });

  it("totals only the selected entries and expenses, exact minutes", () => {
    const all = unbilledSelectionTotals(preview, new Set([1, 2]), new Set([21]));
    expect(all).toEqual({ minutes: 100, timeAmount: 1000000, expenseAmount: 330000, total: 1330000 });

    const partial = unbilledSelectionTotals(preview, new Set([2]), new Set());
    expect(partial.minutes).toBe(40);
    expect(partial.timeAmount).toBe(400000);
    expect(partial.total).toBe(400000);

    const none = unbilledSelectionTotals(preview, new Set(), new Set());
    expect(none.total).toBe(0);
  });
});

describe("Backfill time entry costs API (FE-051)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists entries missing a snapshot with filters through the BFF", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: [{ id: 7, missing_reason: "recorded_before_rate" }],
        totals: { entries: 1, minutes: 90 },
        meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
        currency: "VND",
      }),
    } as Response);

    const page = await listBackfillMissingPage({
      membership_id: 3,
      status: "missing",
      from: "2026-12-01",
      to: "2026-12-14 23:59:59",
      page: 1,
      per_page: 15,
      task_id: undefined,
    });
    expect(page.totals?.entries).toBe(1);
    expect(page.currency).toBe("VND");
    expect(fetch).toHaveBeenCalledWith(
      "/api/time/backfill/missing?membership_id=3&status=missing&from=2026-12-01&to=2026-12-14+23%3A59%3A59&page=1&per_page=15",
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) })
    );
  });

  it("previews a selection with method and billable opt-in", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          method: "historical",
          include_billable: true,
          currency: "VND",
          records: [{ id: 7, eligible: true, estimated_cost: 150000 }],
          totals: { selected: 1, eligible: 1, ineligible: 0, minutes: 90, estimated_cost: 150000 },
        },
      }),
    } as Response);

    const preview = await previewBackfill({
      time_entry_ids: [7],
      method: "historical",
      include_billable: true,
    });
    expect(preview.totals.estimated_cost).toBe(150000);
    expect(fetch).toHaveBeenCalledWith(
      "/api/time/backfill/preview",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ time_entry_ids: [7], method: "historical", include_billable: true }),
      })
    );
  });

  it("executes with an optional reason and surfaces the error code", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          batch_id: "batch-1",
          method: "current",
          include_billable: false,
          currency: "VND",
          records: [{ id: 7, status: "success" }],
          totals: { selected: 1, succeeded: 1, failed: 0, cost_added: 150000 },
        },
      }),
    } as Response);

    const result = await executeBackfill({
      time_entry_ids: [7],
      method: "current",
      include_billable: false,
      reason: "Rates set late",
    });
    expect(result.totals.succeeded).toBe(1);
    expect(fetch).toHaveBeenCalledWith(
      "/api/time/backfill",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          time_entry_ids: [7],
          method: "current",
          include_billable: false,
          reason: "Rates set late",
        }),
      })
    );

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({
        error: { code: "CROSS_TENANT_REFERENCE", message: "Cross tenant" },
      }),
    } as Response);
    await expect(
      executeBackfill({ time_entry_ids: [999], method: "current" })
    ).rejects.toMatchObject({ code: "CROSS_TENANT_REFERENCE", status: 422 });
  });

  it("pins the backend batch cap", () => {
    expect(BACKFILL_MAX_BATCH).toBe(500);
  });
});
