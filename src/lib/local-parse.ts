/**
 * A deterministic, offline stand-in for the model.
 *
 * This exists so the app can be exercised end-to-end without an API key.
 * It is NOT the product: it recognises a narrow set of plainly-worded
 * instructions and refuses everything else. It must never be reached while
 * ANTHROPIC_API_KEY is set — see the guard in the parse route.
 *
 * It keeps the same discipline as the model: never fill a gap with a
 * default, and never invent an address.
 */

import type { MissingKind, ParseResult, Span, Split } from "./parse-result";

export interface LocalContact {
  label: string;
  address: string;
}

const SUPPORTED = ["USDC", "USDT", "DAI"];

const refuse = (
  reason: string,
  missing?: MissingKind,
  subject?: string
): ParseResult => ({ status: "refused", reason, missing, subject });

/* ------------------------------------------------------------------ */

interface Found<T> {
  value: T;
  start: number;
  end: number;
}

/** Amount and token, which must appear together: "200 USDC". */
function findAmount(text: string): Found<{ amount: string; token: string }> | null {
  const re = new RegExp(
    `([0-9][0-9,]*(?:\\.[0-9]+)?)\\s*(${SUPPORTED.join("|")})\\b`,
    "i"
  );
  const m = re.exec(text);
  if (!m) return null;
  return {
    value: {
      amount: m[1].replace(/,/g, ""),
      token: m[2].toUpperCase(),
    },
    start: m.index,
    end: m.index + m[0].length,
  };
}

// "everyday" is written as one word at least as often as two, and people say
// "a week" / "per week" as readily as "weekly". All of them mean the same.
const CADENCES: Array<[RegExp, number]> = [
  [/\b(daily|everyday|every\s+day|each\s+day|a\s+day|per\s+day)\b/i, 86400],
  [/\b(weekly|everyweek|every\s+week|each\s+week|a\s+week|per\s+week)\b/i, 604800],
  [/\b(fortnightly|biweekly|every\s+two\s+weeks|every\s+other\s+week)\b/i, 1209600],
  [
    /\b(monthly|everymonth|every\s+month|each\s+month|a\s+month|per\s+month)\b/i,
    2592000,
  ],
  [/\b(quarterly|every\s+quarter|per\s+quarter)\b/i, 7776000],
  [/\b(yearly|annually|every\s+year|each\s+year|a\s+year|per\s+year)\b/i, 31536000],
];

function findCadence(text: string): Found<number> | null {
  for (const [re, seconds] of CADENCES) {
    const m = re.exec(text);
    if (m) return { value: seconds, start: m.index, end: m.index + m[0].length };
  }
  const every = /\bevery\s+(\d+)\s+days?\b/i.exec(text);
  if (every) {
    return {
      value: parseInt(every[1], 10) * 86400,
      start: every.index,
      end: every.index + every[0].length,
    };
  }
  return null;
}

/** Words that mean "one payment, right now": "now", "once", "immediately". */
function findImmediate(text: string): Found<true> | null {
  const re =
    /\b(right\s+now|now|immediately|instantly|straight\s+away|at\s+once|one[-\s]?off|one\s+time|just\s+once|once\s+off|today)\b/i;
  const m = re.exec(text);
  if (!m) return null;
  // "once a week" is a cadence, not an instruction to pay once.
  if (/\bonce\s+(a|per|every)\b/i.test(text)) return null;
  return { value: true, start: m.index, end: m.index + m[0].length };
}

/** An explicit lifetime ceiling: "max 1200", "cap 1200", "stop after 1200". */
function findCap(text: string): Found<string> | null {
  const re =
    /\b(?:max(?:imum)?|cap(?:ped at)?|stop(?:ping)?\s+after|up\s+to|no\s+more\s+than|total\s+of)\s*([0-9][0-9,]*(?:\.[0-9]+)?)/i;
  const m = re.exec(text);
  if (!m) return null;
  return {
    value: m[1].replace(/,/g, ""),
    start: m.index,
    end: m.index + m[0].length,
  };
}

/** A duration: "for 12 months", "for one year". */
const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

function findDuration(text: string): Found<number> | null {
  const re = /\bfor\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(day|week|month|year)s?\b/i;
  const m = re.exec(text);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : WORD_NUMBERS[m[1].toLowerCase()];
  const unit = { day: 86400, week: 604800, month: 2592000, year: 31536000 }[
    m[2].toLowerCase() as "day" | "week" | "month" | "year"
  ];
  return { value: n * unit, start: m.index, end: m.index + m[0].length };
}

/** An explicit end date: "until March 31, 2027", "until 31 December". */
function findUntilDate(text: string): Found<Date> | null {
  const re =
    /\b(?:until|through|ending|till|til|up\s+to)\s+(?:the\s+)?([A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?,?\s*\d{0,4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?[A-Za-z]+\s*\d{0,4}|\d{4}-\d{2}-\d{2})/i;
  const m = re.exec(text);
  if (!m) return null;

  // "September 1st" and "1st of September" both have to reach Date() as
  // something it can read.
  let raw = m[1].trim().replace(/(\d{1,2})(st|nd|rd|th)\b/i, "$1").replace(/\bof\s+/i, "");
  // A date with no year means the next occurrence of it.
  if (!/\d{4}/.test(raw)) raw = `${raw} ${new Date().getFullYear()}`;

  const parsed = new Date(raw);
  if (isNaN(parsed.getTime())) return null;
  if (parsed.getTime() <= Date.now()) parsed.setFullYear(parsed.getFullYear() + 1);

  return { value: parsed, start: m.index, end: m.index + m[0].length };
}

/** Recipients, from the contact book or written out as 0x addresses. */
function findRecipients(
  text: string,
  contacts: LocalContact[]
): { splits: Split[]; unknownName?: string } {
  const splits: Split[] = [];

  // Contacts first — a name we hold beats a bare address in readability.
  for (const c of contacts) {
    const re = new RegExp(`\\b${c.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const m = re.exec(text);
    if (m) {
      const pct = new RegExp(
        `\\b${c.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b\\s*(\\d{1,3})\\s*%`,
        "i"
      ).exec(text);
      splits.push({
        label: c.label,
        recipient: c.address,
        bps: pct ? parseInt(pct[1], 10) * 100 : 0,
      });
    }
  }

  for (const addr of text.match(/0x[a-fA-F0-9]{40}/g) ?? []) {
    if (splits.some((s) => s.recipient.toLowerCase() === addr.toLowerCase())) continue;
    splits.push({ label: undefined, recipient: addr, bps: 0 });
  }

  // Nothing resolved. A word standing where a recipient belongs is almost
  // certainly a person we have no address for — say whose, so the screen can
  // offer to file them. Names are matched regardless of case: people write
  // "pay emmanuel" as readily as "Pay Emmanuel".
  if (splits.length === 0) {
    const stop = new Set(
      [
        ...SUPPORTED,
        "pay", "pays", "send", "sends", "split", "splits", "transfer",
        "every", "each", "stop", "stopping", "until", "till", "through",
        "max", "maximum", "cap", "capped", "total", "for", "the", "a", "an",
        "and", "to", "between", "of", "up", "no", "more", "than", "my",
        "daily", "weekly", "monthly", "quarterly", "yearly", "annually",
        "fortnightly", "biweekly", "day", "week", "month", "quarter", "year",
        "days", "weeks", "months", "quarters", "years",
        "january", "february", "march", "april", "may", "june", "july",
        "august", "september", "october", "november", "december",
      ].map((w) => w.toLowerCase())
    );

    // Prefer the word sitting right after a payment verb or preposition.
    const positional =
      /\b(?:pay|send|transfer|to|for)\s+([A-Za-z][A-Za-z'’\-]{1,20})\b/i.exec(
        text
      );
    let candidate: string | undefined;
    if (positional && !stop.has(positional[1].toLowerCase())) {
      candidate = positional[1];
    } else {
      candidate = (text.match(/\b[A-Za-z][A-Za-z'’\-]{1,20}\b/g) ?? []).find(
        (w) => !stop.has(w.toLowerCase())
      );
    }

    if (candidate) return { splits: [], unknownName: candidate };
  }

  return { splits };
}

/* ------------------------------------------------------------------ */

export function localParse(
  instruction: string,
  contacts: LocalContact[]
): ParseResult {
  const text = instruction.trim();
  if (!text) return refuse("No instruction was given", "amount");

  /* --- Recipients --- */
  const { splits, unknownName } = findRecipients(text, contacts);

  if (unknownName) {
    return refuse(`I don't have an address for ${unknownName}`, "contact", unknownName);
  }
  if (splits.length === 0) {
    return refuse("I couldn't tell who is being paid", "contact");
  }

  /* --- Shares --- */
  const stated = splits.filter((s) => s.bps > 0);
  if (splits.length === 1) {
    splits[0].bps = 10000;
  } else if (stated.length === splits.length) {
    const total = splits.reduce((sum, s) => sum + s.bps, 0);
    if (total !== 10000) {
      return refuse("The shares don't add up to 100%", "splits");
    }
  } else {
    // Several recipients with no shares stated. Splitting evenly would be
    // a guess about money, so it is refused instead.
    return refuse(
      "Several people are named but the shares between them weren't given",
      "splits"
    );
  }

  /* --- Amount and token --- */
  const amount = findAmount(text);
  if (!amount) {
    // Digits inside a date are not an amount — blank them before deciding
    // whether a number was offered at all.
    const withoutDates = text
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
      .replace(/\b\d{1,2}(st|nd|rd|th)?\b(?=\s*,?\s*\d{4})/gi, " ")
      .replace(/\b\d{4}\b/g, " ")
      .replace(
        /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b/gi,
        " "
      );
    const anyNumber = /\d/.test(withoutDates);
    const foreignToken = /\b(eth|btc|usd|dollars?|naira|ngn|pounds?|eur)\b/i.exec(text);
    if (foreignToken) {
      return refuse(
        `${foreignToken[0].toUpperCase()} isn't a token I can pay in`,
        "token"
      );
    }
    return refuse(
      anyNumber ? "No token was named alongside the amount" : "No amount was given",
      anyNumber ? "token" : "amount"
    );
  }

  /* --- One-off, or recurring? --- */
  const cadence = findCadence(text);
  const immediate = findImmediate(text);

  // "Send emmanuel 20 USDC now" is a single payment, not a rule. It needs no
  // interval and no terminal condition: it is its own terminal condition.
  if (!cadence && immediate) {
    const perOnce = parseFloat(amount.value.amount);
    if (perOnce <= 0) {
      return refuse("The amount must be greater than zero", "amount");
    }

    const who =
      splits.length === 1
        ? splits[0].label ?? `${splits[0].recipient.slice(0, 6)}…`
        : splits
            .map((s) => `${s.label ?? s.recipient.slice(0, 6) + "…"} (${(perOnce * s.bps) / 10000})`)
            .join(", ");

    return {
      status: "rule",
      rule: {
        token: amount.value.token,
        amountPerPeriod: String(perOnce),
        // The contract still wants a period; a one-off simply never reaches
        // a second one, because the cap equals a single payment.
        periodSeconds: 86400,
        totalCap: String(perOnce),
        expiresAt: new Date(Date.now() + 86400 * 1000).toISOString(),
        splits,
        oneOff: true,
      },
      restated: `Send ${perOnce} ${amount.value.token} to ${who} now, once. Nothing repeats and nothing is filed.`,
      spans: [
        { field: "amountPerPeriod", start: amount.start, end: amount.end },
        { field: "expiresAt", start: immediate.start, end: immediate.end },
      ],
    };
  }

  if (!cadence) return refuse("No repeating interval was given", "interval");

  /* --- Terminal condition --- */
  const cap = findCap(text);
  const duration = findDuration(text);
  const until = findUntilDate(text);

  if (!cap && !duration && !until) {
    return refuse("This rule has no way to stop", "terminal");
  }

  const perPeriod = parseFloat(amount.value.amount);
  if (perPeriod <= 0) return refuse("The amount must be greater than zero", "amount");

  const now = Date.now();
  let expiresAt: Date;
  let totalCap: string;

  if (cap) {
    totalCap = cap.value;
    if (parseFloat(totalCap) < perPeriod) {
      return refuse("The cap is smaller than a single payment", "terminal");
    }
    if (until) {
      expiresAt = until.value;
    } else {
      // No date given: derive one past the last payment the cap allows.
      const periods = Math.ceil(parseFloat(totalCap) / perPeriod);
      expiresAt = new Date(now + (periods + 1) * cadence.value * 1000);
    }
  } else {
    expiresAt = until
      ? until.value
      : new Date(now + duration!.value * 1000);
    // No cap given: derive it from how many payments fit before the end.
    const periods = Math.max(
      1,
      Math.floor((expiresAt.getTime() - now) / (cadence.value * 1000))
    );
    totalCap = String(perPeriod * periods);
  }

  /* --- Spans, so the review screen can light up the source text --- */
  const spans: Span[] = [
    { field: "amountPerPeriod", start: amount.start, end: amount.end },
    { field: "periodSeconds", start: cadence.start, end: cadence.end },
  ];
  if (cap) spans.push({ field: "totalCap", start: cap.start, end: cap.end });
  if (until) spans.push({ field: "expiresAt", start: until.start, end: until.end });
  else if (duration)
    spans.push({ field: "expiresAt", start: duration.start, end: duration.end });

  /* --- Restatement --- */
  const who =
    splits.length === 1
      ? splits[0].label ?? `${splits[0].recipient.slice(0, 6)}…`
      : splits
          .map(
            (s) =>
              `${s.label ?? s.recipient.slice(0, 6) + "…"} (${
                (perPeriod * s.bps) / 10000
              })`
          )
          .join(", ");

  const everyWhat =
    { 86400: "day", 604800: "week", 1209600: "fortnight", 2592000: "month",
      7776000: "quarter", 31536000: "year" }[cadence.value] ??
    `${Math.round(cadence.value / 86400)} days`;

  const restated =
    `Every ${everyWhat}, pay ${perPeriod} ${amount.value.token} to ${who}. ` +
    `Stops after ${totalCap} ${amount.value.token} in total, or on ` +
    `${expiresAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}, ` +
    `whichever comes first.`;

  return {
    status: "rule",
    rule: {
      token: amount.value.token,
      amountPerPeriod: String(perPeriod),
      periodSeconds: cadence.value,
      totalCap,
      expiresAt: expiresAt.toISOString(),
      splits,
    },
    restated,
    spans,
  };
}
