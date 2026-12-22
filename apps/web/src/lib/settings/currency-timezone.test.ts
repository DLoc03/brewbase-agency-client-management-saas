import { describe, expect, it } from "vitest";
import {
  getTimezones,
  normalizeTimezone,
  normalizeTimezones,
} from "./currency-timezone";

describe("normalizeTimezone", () => {
  it("maps legacy Intl aliases to the canonical backend names", () => {
    expect(normalizeTimezone("Asia/Saigon")).toBe("Asia/Ho_Chi_Minh");
    expect(normalizeTimezone("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(normalizeTimezone("Asia/Rangoon")).toBe("Asia/Yangon");
    expect(normalizeTimezone("Europe/Kiev")).toBe("Europe/Kyiv");
  });

  it("leaves canonical names untouched", () => {
    expect(normalizeTimezone("Asia/Ho_Chi_Minh")).toBe("Asia/Ho_Chi_Minh");
    expect(normalizeTimezone("UTC")).toBe("UTC");
  });
});

describe("normalizeTimezones", () => {
  it("replaces aliases, dedupes and always offers UTC", () => {
    const list = normalizeTimezones([
      "Africa/Abidjan",
      "Asia/Saigon",
      "Asia/Ho_Chi_Minh",
    ]);
    expect(list).toContain("Asia/Ho_Chi_Minh");
    expect(list).not.toContain("Asia/Saigon");
    expect(list.filter((tz) => tz === "Asia/Ho_Chi_Minh")).toHaveLength(1);
    expect(list).toContain("UTC");
  });

  it("always includes the current value, normalised", () => {
    expect(normalizeTimezones(["UTC"], "Asia/Saigon")).toContain(
      "Asia/Ho_Chi_Minh"
    );
    expect(normalizeTimezones(["UTC"], "Custom/Zone")).toContain(
      "Custom/Zone"
    );
  });
});

describe("getTimezones", () => {
  it("offers Asia/Ho_Chi_Minh (not Asia/Saigon) and UTC", () => {
    const list = getTimezones("Asia/Ho_Chi_Minh");
    expect(list).toContain("Asia/Ho_Chi_Minh");
    expect(list).not.toContain("Asia/Saigon");
    expect(list).toContain("UTC");
  });
});
