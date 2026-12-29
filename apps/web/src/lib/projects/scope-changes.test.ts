import { describe, expect, it } from "vitest";
import {
  classificationError,
  formatDeltaDays,
  formatDeltaHours,
  minutesToHoursInput,
  parseHoursInput,
  sortScopeChanges,
  validationFieldOf,
} from "./scope-changes";

describe("scope change deltas", () => {
  it("keeps null (unchanged) apart from 0 (confirmed no change)", () => {
    expect(formatDeltaHours(null)).toBeNull();
    expect(formatDeltaHours(0)).toBe("0h");
    expect(formatDeltaHours(120)).toBe("+2h");
    expect(formatDeltaHours(-30)).toBe("-0.5h");
    expect(formatDeltaDays(null)).toBeNull();
    expect(formatDeltaDays(0)).toBe("0d");
    expect(formatDeltaDays(5)).toBe("+5d");
    expect(formatDeltaDays(-2)).toBe("-2d");
  });

  it("parses hours input to exact minutes", () => {
    expect(parseHoursInput("")).toBeNull();
    expect(parseHoursInput("0")).toBe(0);
    expect(parseHoursInput("1.5")).toBe(90);
    expect(parseHoursInput("-0,5")).toBe(-30);
    expect(parseHoursInput("abc")).toBeUndefined();
    expect(minutesToHoursInput(null)).toBe("");
    expect(minutesToHoursInput(90)).toBe("1.5");
  });

  it("sorts actionable first, closed last", () => {
    const rows = [
      { status: "cancelled" as const, created_at: "2026-12-29" },
      { status: "agreed" as const, created_at: "2026-12-28" },
      { status: "draft" as const, created_at: "2026-12-27" },
      { status: "pending_client" as const, created_at: "2026-12-26" },
      { status: "rejected" as const, created_at: "2026-12-29" },
    ];
    expect(sortScopeChanges(rows).map((r) => r.status)).toEqual([
      "pending_client",
      "draft",
      "agreed",
      "rejected",
      "cancelled",
    ]);
  });
});

describe("classification selection", () => {
  it("requires reasons, exactly one primary, other note, revision reason", () => {
    expect(classificationError([], false, "")?.key).toBe("errors.noReason");
    expect(
      classificationError(
        [{ reason_code: "client_change", is_primary: false, note: "" }],
        false,
        "",
      )?.key,
    ).toBe("errors.primaryRequired");
    expect(
      classificationError(
        [{ reason_code: "other", is_primary: true, note: " " }],
        false,
        "",
      ),
    ).toEqual({ key: "errors.otherNoteRequired", reason: "other" });
    expect(
      classificationError(
        [{ reason_code: "agency_error", is_primary: true, note: "" }],
        true,
        "",
      )?.key,
    ).toBe("errors.changeReasonRequired");
    expect(
      classificationError(
        [
          { reason_code: "client_change", is_primary: true, note: "" },
          { reason_code: "agency_error", is_primary: false, note: "" },
        ],
        false,
        "",
      ),
    ).toBeNull();
  });

  it("maps validation failures to the exact field", () => {
    expect(
      validationFieldOf({
        error: { code: "VALIDATION_FAILED", details: { note: ["required"] } },
      }),
    ).toBe("note");
    expect(validationFieldOf({ error: { code: "FORBIDDEN" } })).toBeNull();
    expect(validationFieldOf(null)).toBeNull();
  });
});
