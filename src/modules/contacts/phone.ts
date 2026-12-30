import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";
export function normalizePhone(
  value: string,
  country: CountryCode = "US",
): { phone: string; problem?: "phone" | "phone_country" } {
  const raw = value.trim();
  if (/^\+?[\d ().-]{7,27}$/.test(raw)) {
    const number = parsePhoneNumberFromString(raw, {
      defaultCountry: country,
      extract: false,
    });
    if (number?.isValid()) {
      if (number.country !== "US")
        return { phone: "", problem: "phone_country" };
      if (
        ["FIXED_LINE", "MOBILE", "FIXED_LINE_OR_MOBILE", "VOIP"].includes(
          number.getType() || "",
        )
      )
        return { phone: number.number };
    }
  }
  return { phone: "", problem: "phone" };
}
