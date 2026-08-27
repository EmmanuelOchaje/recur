"use client";

import { useMemo } from "react";
import { amount, stampDate, stampYear } from "@/lib/format";

interface Recipient {
  label?: string;
  recipient: string;
  bps: number;
}

interface ForwardLedgerProps {
  amountPerPeriod: number;
  periodSeconds: number;
  totalCap: number;
  expiresAt: string;
  splits: Recipient[];
  token: string;
}

export function ForwardLedger({
  amountPerPeriod,
  periodSeconds,
  totalCap,
  expiresAt,
  splits,
  token,
}: ForwardLedgerProps) {
  const payments = useMemo(() => {
    const rows = [];
    let nextDueAt = new Date();
    let spent = 0;
    const expiry = new Date(expiresAt);

    while (spent < totalCap && nextDueAt < expiry) {
      const due = Math.min(amountPerPeriod, totalCap - spent);
      const spentAfter = spent + due;

      rows.push({
        date: new Date(nextDueAt),
        amount: due,
        recipients: splits.map((s) => ({
          label: s.label ?? "—",
          amount: (due * s.bps) / 10000,
        })),
        spentAfter,
        isCapReached: spentAfter >= totalCap,
      });

      spent = spentAfter;
      nextDueAt = new Date(nextDueAt.getTime() + periodSeconds * 1000);
    }

    return rows;
  }, [amountPerPeriod, periodSeconds, totalCap, expiresAt, splits]);

  if (payments.length === 0) {
    return (
      <p className="caption py-6 text-center">
        No payments fall within this rule’s window
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[520px] text-[13px]">
        {/* Column headings, ledger-style */}
        <div className="flex gap-5 pb-2 border-b border-[var(--rule)]">
          <div className="w-24 caption">Due</div>
          <div className="w-20 caption text-right">Amount</div>
          <div className="flex-1 caption">Allocation</div>
          <div className="w-40 caption text-right">Cumulative</div>
        </div>

        {payments.map((payment, i) => {
          const progress = Math.min(1, payment.spentAfter / totalCap);
          return (
            <div key={i}>
              <div className="flex gap-5 py-[10px] border-b border-dashed border-[var(--rule)] items-baseline">
                <div className="w-24 text-[var(--ink-soft)]">
                  {stampDate(payment.date)}{" "}
                  <span className="opacity-60">
                    {stampYear(payment.date).slice(2)}
                  </span>
                </div>

                <div className="w-20 text-right font-bold text-[var(--ink)]">
                  {amount(payment.amount)}
                </div>

                <div className="flex-1 text-[var(--ink-soft)] truncate">
                  {payment.recipients
                    .map((r) => `${r.label} ${amount(r.amount)}`)
                    .join(" · ")}
                </div>

                <div className="w-40 text-right">
                  <span className="text-[var(--ink-soft)]">
                    {amount(payment.spentAfter)} / {amount(totalCap, token)}
                  </span>
                  <span
                    className="mt-1 block h-[2px] bg-[var(--rule)]"
                    aria-hidden
                  >
                    <span
                      className="block h-full bg-[var(--accent)]"
                      style={{ width: `${progress * 100}%` }}
                    />
                  </span>
                </div>
              </div>

              {payment.isCapReached && (
                <div className="flex items-center gap-4 py-3">
                  <div className="flex-1 dash" />
                  <div className="caption text-[var(--warn)]">
                    Cap reached · rule ends
                  </div>
                  <div className="flex-1 dash" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
