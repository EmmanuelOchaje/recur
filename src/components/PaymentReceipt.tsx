"use client";

import { Doc, Field, Dash, Barcode, Serial } from "./doc/Document";
import { IconAmount, IconDate, IconRecipient, IconCap, IconTx } from "./doc/icons";
import { amount, longDate, shortAddr, stampDate, stampYear } from "@/lib/format";
import type { Payment } from "@/lib/payments";

/**
 * The receipt for one settled payment. Issued after a transaction succeeds —
 * one per payment, not one per rule.
 */
export function PaymentReceipt({
  payment,
  compact = false,
}: {
  payment: Payment;
  compact?: boolean;
}) {
  const serial = `${String(payment.ruleId).padStart(3, "0")}-${String(
    payment.index
  ).padStart(3, "0")}`;

  const progress =
    payment.totalCap > 0 ? (payment.cumulative / payment.totalCap) * 100 : 0;
  const remaining = payment.totalCap - payment.cumulative;

  return (
    <Doc
      title="PAYMENT SETTLED"
      subtitle={`SENT ${stampDate(payment.settledAt)} ${stampYear(payment.settledAt)} · IRREVERSIBLE`}
      className="receipt-printable"
    >
      <div className="grid grid-cols-2 gap-x-5 gap-y-7">
        <Field
          icon={<IconAmount />}
          label="Amount sent"
          value={amount(payment.amount, payment.token)}
          sub={`PAYMENT ${payment.index}`}
        />
        <Field
          icon={<IconDate />}
          label="Settled"
          value={stampDate(payment.settledAt)}
          sub={longDate(payment.settledAt)}
        />
      </div>

      {!compact && (
        <>
          <Dash className="my-6" />
          <div className="caption mb-3">Paid to</div>
          {payment.splits.map((split, i) => (
            <div
              key={i}
              className="flex items-baseline gap-4 py-[10px] border-b border-dashed border-[var(--rule)] text-[13px]"
            >
              <div className="w-24 font-bold text-[var(--ink)]">
                {split.label ?? "—"}
              </div>
              <div className="flex-1 text-[var(--ink-soft)]">
                {shortAddr(split.recipient)}
              </div>
              <div className="w-28 text-right font-bold">
                {amount((payment.amount * split.bps) / 10000, payment.token)}
              </div>
            </div>
          ))}
        </>
      )}

      <Dash className="my-6" />

      <div className="grid grid-cols-2 gap-x-5 gap-y-7">
        <Field
          icon={<IconCap />}
          label="Against cap"
          value={`${amount(payment.cumulative)} / ${amount(payment.totalCap, payment.token)}`}
          sub={`${amount(remaining, payment.token)} REMAINING`}
        />
        <Field
          icon={<IconTx />}
          label="Transaction"
          value={shortAddr(payment.txHash)}
          sub="RECORDED ON-CHAIN"
          small
        />
      </div>

      <div className="mt-5 h-[3px] bg-[var(--rule)]">
        <div
          className="h-full bg-[var(--accent)]"
          style={{ width: `${Math.min(progress, 100)}%` }}
        />
      </div>

      <div className="flex items-end justify-between gap-5 mt-7">
        <Barcode seed={payment.txHash} height={44} bars={38} />
        <Serial label="Receipt" value={serial} />
      </div>
    </Doc>
  );
}
