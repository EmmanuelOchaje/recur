// Shared formatting for the document surfaces. The receipt, the ledger and
// the dashboard must all say a period the same way, or the paperwork lies.

const MONTHS = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

export function shortAddr(addr: string): string {
  if (!addr) return "—";
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

export function amount(n: number, token?: string): string {
  const s = n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return token ? `${s} ${token}` : s;
}

/** "MONTHLY", "WEEKLY", "EVERY 10 DAYS" — the stamped form. */
export function cadenceLabel(periodSeconds: number): string {
  const days = Math.round(periodSeconds / 86400);
  if (days === 1) return "DAILY";
  if (days === 7) return "WEEKLY";
  if (days === 14) return "FORTNIGHTLY";
  if (days >= 28 && days <= 31) return "MONTHLY";
  if (days >= 89 && days <= 92) return "QUARTERLY";
  if (days >= 364 && days <= 366) return "ANNUALLY";
  return `EVERY ${days} DAYS`;
}

/** "month", "week", "10 days" — the form that reads inside a sentence. */
export function cadenceNoun(periodSeconds: number): string {
  const days = Math.round(periodSeconds / 86400);
  if (days === 1) return "day";
  if (days === 7) return "week";
  if (days === 14) return "fortnight";
  if (days >= 28 && days <= 31) return "month";
  if (days >= 89 && days <= 92) return "quarter";
  if (days >= 364 && days <= 366) return "year";
  return `${days} days`;
}

export function stampDate(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return `${MONTHS[date.getMonth()]} ${String(date.getDate()).padStart(2, "0")}`;
}

export function stampYear(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return isNaN(date.getTime()) ? "—" : String(date.getFullYear());
}

export function longDate(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** Stable 3-digit serial derived from a rule's own terms. */
export function serialFrom(seed: string): string {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return String((s % 899) + 100);
}
