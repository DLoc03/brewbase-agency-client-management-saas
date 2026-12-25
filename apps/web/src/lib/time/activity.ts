/** Standard internal-activity keys (Lat 2, BI-102) — mirrors the API catalogue. */
export const STANDARD_INTERNAL_ACTIVITIES = [
  "sales",
  "client_care",
  "accounting",
  "administration",
  "training",
  "internal_meeting",
  "support",
  "other",
] as const;

/**
 * Display label for an internal entry's activity: custom category
 * name as stored, standard key through i18n (Time.internalActivities.*).
 */
export function internalActivityLabel(
  entry: {
    internal_activity_key: string | null;
    internal_activity_category: { name: string } | null;
  },
  translate: (key: string) => string
): string {
  if (entry.internal_activity_category) return entry.internal_activity_category.name;
  if (entry.internal_activity_key) {
    return translate(`internalActivities.${entry.internal_activity_key}`);
  }
  return "—";
}
