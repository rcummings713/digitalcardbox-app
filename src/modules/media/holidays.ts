const date = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day));

function weekday(year: number, month: number, dayOfWeek: number, occurrence: number) {
  const first = date(year, month, 1).getUTCDay();
  return date(year, month, 1 + (dayOfWeek - first + 7) % 7 + (occurrence - 1) * 7);
}

function easter(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - c % 4) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return date(year, Math.floor(n / 31), n % 31 + 1);
}

const fixed = {
  "New Year": [1, 1], "Valentine's Day": [2, 14], "St. Patrick's Day": [3, 17],
  "Fourth of July": [7, 4], Halloween: [10, 31], Christmas: [12, 25],
} as const;
const annual: Record<string, (year: number) => Date> = {
  Easter: easter,
  "Mother's Day": year => weekday(year, 5, 0, 2),
  "Father's Day": year => weekday(year, 6, 0, 3),
  Thanksgiving: year => weekday(year, 11, 4, 4),
};
// Gregorian dates for the United States storefront. Update from the annual
// civil/interfaith calendar before the end of the latest listed year.
const variable: Record<number, Record<string, [number, number]>> = {
  2026: { "Lunar New Year": [2, 17], Eid: [3, 20], Diwali: [11, 8], Hanukkah: [12, 4] },
  2027: { "Lunar New Year": [2, 6], Eid: [3, 9], Diwali: [10, 29], Hanukkah: [12, 24] },
};

export const holidayNames = new Set([...Object.keys(fixed), ...Object.keys(annual), ...Object.keys(variable[2027])]);
const featured = new Set(["Christmas", "New Year", "Valentine's Day", "Easter"]);

export function seasonalHolidays(today = new Date()) {
  const year = today.getFullYear();
  const midnight = date(year, today.getMonth() + 1, today.getDate()).getTime();
  const upcoming = [...holidayNames].flatMap(name => [year, year + 1].flatMap(y => {
    const fixedDate = fixed[name as keyof typeof fixed] ?? variable[y]?.[name];
    const day = fixedDate ? date(y, fixedDate[0], fixedDate[1]) : annual[name]?.(y);
    return day && +day >= midnight && +day - midnight <= 45 * 86400000 ? [{ name, day }] : [];
  })).sort((a, b) => +a.day - +b.day);
  return { upcoming, featured: upcoming.find(item => featured.has(item.name)) ?? upcoming[0] };
}
