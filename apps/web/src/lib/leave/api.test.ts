import { describe, expect, it } from "vitest";
import { leaveRecordsExportUrl } from "./api";
import { LEAVE_TYPES } from "./types";

describe("leave & capacity (Lat 4)", () => {
  it("keeps the three settled record types in order", () => {
    expect([...LEAVE_TYPES]).toEqual([
      "annual_leave",
      "unpaid_leave",
      "makeup_work",
    ]);
  });

  it("builds the leave CSV url with filters + locale", () => {
    expect(
      leaveRecordsExportUrl({
        from: "2026-12-01",
        to: "2026-12-31",
        status: "confirmed",
        locale: "vi",
      }),
    ).toBe(
      "/api/leave-records/export?from=2026-12-01&to=2026-12-31&status=confirmed&locale=vi",
    );
  });
});
