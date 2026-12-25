import { describe, expect, it } from "vitest";
import { operatingCostsExportUrl } from "./api";
import { OPERATING_CATEGORIES } from "./types";
import { biExportUrl } from "@/lib/bi/api";

describe("operating costs (Lat 3)", () => {
  it("keeps the six settled categories in order", () => {
    expect([...OPERATING_CATEGORIES]).toEqual([
      "premises",
      "software",
      "marketing",
      "equipment",
      "external_services",
      "other",
    ]);
  });

  it("builds ledger and operating-profit CSV urls with period + locale", () => {
    expect(
      operatingCostsExportUrl({
        from: "2026-12-01",
        to: "2026-12-31",
        status: "all",
        locale: "vi",
      }),
    ).toBe(
      "/api/operating-costs/export?from=2026-12-01&to=2026-12-31&status=all&locale=vi",
    );
    expect(
      biExportUrl("operating", {
        from: "2026-12-01",
        to: "2026-12-31",
        locale: "en",
      }),
    ).toBe("/api/bi/operating-profit/export?from=2026-12-01&to=2026-12-31&locale=en");
  });
});
