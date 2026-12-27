// Days are "YYYY-MM-DD" strings in local time, so "today" always means
// today where you are, and daylight saving cannot shift a date.
const pad = (n, w = 2) => String(n).padStart(w, "0");
const toDay = (d) => `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parts = (day) => day.split("-").map(Number);

export const today = () => toDay(new Date());

export function shiftDay(n) {
  const d = new Date();
  return toDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

export function daysSince(day, now = today()) {
  const utc = (s) => {
    const [y, m, d] = parts(s);
    return Date.UTC(y, m - 1, d);
  };
  return Math.max(0, Math.round((utc(now) - utc(day)) / 864e5));
}

const count = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

export function ago(day, now) {
  if (!day) return "No date yet";
  const d = daysSince(day, now);
  if (d === 0) return "Today";
  if (d === 1) return "Yesterday";
  if (d < 14) return count(d, "day");
  if (d < 60) return count(Math.floor(d / 7), "week");
  if (d < 365) return count(Math.min(11, Math.floor(d / 30.44)), "month");
  const years = Math.floor(d / 365.25) || 1;
  const months = Math.min(11, Math.floor((d - years * 365.25) / 30.44));
  return months > 0 ? `${years} yr ${months} mo ago` : count(years, "year");
}

export function longDate(day) {
  const [y, m, d] = parts(day);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { dateStyle: "medium" });
}

// Place on the line, 0 (today) to 1 (a year or more). Logarithmic, so the
// difference between 2 days and 2 weeks is as visible as 2 and 12 months.
export const drift = (days) => Math.min(1, Math.log(1 + days) / Math.log(366));
