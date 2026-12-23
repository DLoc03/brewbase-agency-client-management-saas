/**
 * Shared currency / timezone constants — FE-029.
 *
 * This module is the single source of truth for the currency list and the
 * IANA timezone list used by the Workspace Settings screen (FE-029) AND the
 * Super Admin agency-creation form (FIX-053). Do NOT duplicate these lists
 * elsewhere; import from here.
 */

export interface CurrencyOption {
  code: string;
  label: string;
}

// ~20 common ISO 4217 codes, VND first (FE-029 / D6).
export const CURRENCIES: CurrencyOption[] = [
  { code: "VND", label: "VND — Vietnamese Dong" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "JPY", label: "JPY — Japanese Yen" },
  { code: "SGD", label: "SGD — Singapore Dollar" },
  { code: "AUD", label: "AUD — Australian Dollar" },
  { code: "CNY", label: "CNY — Chinese Yuan" },
  { code: "KRW", label: "KRW — South Korean Won" },
  { code: "THB", label: "THB — Thai Baht" },
  { code: "HKD", label: "HKD — Hong Kong Dollar" },
  { code: "CAD", label: "CAD — Canadian Dollar" },
  { code: "CHF", label: "CHF — Swiss Franc" },
  { code: "INR", label: "INR — Indian Rupee" },
  { code: "IDR", label: "IDR — Indonesian Rupiah" },
  { code: "MYR", label: "MYR — Malaysian Ringgit" },
  { code: "PHP", label: "PHP — Philippine Peso" },
  { code: "NZD", label: "NZD — New Zealand Dollar" },
  { code: "SEK", label: "SEK — Swedish Krona" },
  { code: "NOK", label: "NOK — Norwegian Krone" },
];

/**
 * Legacy IANA names that Intl.supportedValuesOf("timeZone") still
 * returns, mapped to the canonical names the backend accepts
 * (PHP timezone_identifiers_list()). Without this, e.g. the list
 * offers Asia/Saigon while the stored value Asia/Ho_Chi_Minh is not
 * an option at all, so the select silently falls back to the first
 * entry (Africa/Abidjan) and the Vietnam timezone cannot be picked.
 */
const TIMEZONE_ALIASES: Record<string, string> = {
  "Africa/Asmera": "Africa/Asmara",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Catamarca": "America/Argentina/Catamarca",
  "America/Coral_Harbour": "America/Atikokan",
  "America/Cordoba": "America/Argentina/Cordoba",
  "America/Godthab": "America/Nuuk",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Jujuy": "America/Argentina/Jujuy",
  "America/Louisville": "America/Kentucky/Louisville",
  "America/Mendoza": "America/Argentina/Mendoza",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "Pacific/Enderbury": "Pacific/Kanton",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Truk": "Pacific/Chuuk",
};

/** Canonical (backend-accepted) form of a timezone name. */
export function normalizeTimezone(timezone: string): string {
  return TIMEZONE_ALIASES[timezone] ?? timezone;
}

/**
 * Normalise a raw timezone list: legacy aliases become their
 * canonical names, duplicates collapse, UTC is always offered
 * (Intl omits it), and the current value is always present so a
 * select bound to it never falls back to the first option.
 */
export function normalizeTimezones(
  timezones: string[],
  current?: string | null
): string[] {
  const normalized = new Set(timezones.map(normalizeTimezone));
  normalized.add("UTC");
  if (current) normalized.add(normalizeTimezone(current));
  return Array.from(normalized).sort((a, b) => a.localeCompare(b));
}

export function getTimezones(current?: string | null): string[] {
  try {
    // Intl.supportedValuesOf is available in modern runtimes.
    const fn = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
    if (typeof fn === "function") {
      return normalizeTimezones(fn("timeZone"), current);
    }
  } catch {
    // fall through
  }
  return normalizeTimezones(
    ["UTC", "Asia/Ho_Chi_Minh", "America/New_York", "Europe/London"],
    current
  );
}
