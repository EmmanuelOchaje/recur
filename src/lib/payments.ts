import type { Split } from "./parse-result";

/**
 * One executed payment. Every settled transaction gets one of these, and
 * every one of them gets a receipt.
 */
export interface Payment {
  /** 1-based sequence within the rule. */
  index: number;
  ruleId: number;
  settledAt: Date;
  amount: number;
  token: string;
  splits: Split[];
  /** Running total disbursed by this rule, including this payment. */
  cumulative: number;
  totalCap: number;
  txHash: string;
}

/** A stable pseudo-hash, so a given payment always shows the same one. */
function hashFor(seed: string): string {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  let out = "";
  for (let i = 0; i < 40; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    out += "0123456789abcdef"[s % 16];
  }
  return `0x${out}`;
}

/**
 * Reconstructs the payments a rule has already made, working backwards from
 * the next due date. Until the keeper is live this is derived from `spent`;
 * once it is, this should read PaymentExecuted events instead.
 */
export function settledPayments(rule: {
  id: number;
  token: string;
  amountPerPeriod: string;
  periodSeconds: number;
  totalCap: string;
  spent: string;
  nextDueAt: number;
  splits: Split[];
}): Payment[] {
  const per = parseFloat(rule.amountPerPeriod);
  const spent = parseFloat(rule.spent);
  const cap = parseFloat(rule.totalCap);
  if (per <= 0 || spent <= 0) return [];

  const count = Math.floor(spent / per);
  const payments: Payment[] = [];

  for (let i = 0; i < count; i++) {
    // The most recent payment sits one period before the next due date.
    const periodsBack = count - i;
    const settledAt = new Date(
      (rule.nextDueAt - periodsBack * rule.periodSeconds) * 1000
    );
    payments.push({
      index: i + 1,
      ruleId: rule.id,
      settledAt,
      amount: per,
      token: rule.token,
      splits: rule.splits,
      cumulative: per * (i + 1),
      totalCap: cap,
      txHash: hashFor(`${rule.id}-${i + 1}-${rule.amountPerPeriod}`),
    });
  }

  return payments.reverse(); // newest first
}
