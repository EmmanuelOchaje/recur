"use client";

import { Doc, Field, Dash, Barcode, Serial } from "./doc/Document";
import {
  IconAmount,
  IconCadence,
  IconRecipient,
  IconDate,
  IconCap,
  IconWarn,
  IconTx,
} from "./doc/icons";
import {
  amount,
  cadenceLabel,
  shortAddr,
  stampDate,
  stampYear,
  serialFrom,
} from "@/lib/format";

export interface ReceiptSplit {
  label?: string;
  recipient: string;
  bps: number;
}

interface RuleReceiptProps {
  token: string;
  amountPerPeriod: number;
  periodSeconds: number;
  totalCap: number;
  expiresAt: string;
  splits: ReceiptSplit[];
  /** Set once the rule is on-chain; switches the stub from pending to active. */
  txHash?: string;
  startsAt?: string;
  /** A single payment sent now, which is discarded rather than filed. */
  oneOff?: boolean;
}

/**
 * The rule as a printed receipt. This is the object the whole app is
 * arranged around: a stub, the terms, the permanence notice, a serial.
 */
export function RuleReceipt({
  token,
  amountPerPeriod,
  periodSeconds,
  totalCap,
  expiresAt,
  splits,
  txHash,
  startsAt,
  oneOff = false,
}: RuleReceiptProps) {
  const committed = Boolean(txHash);
  const start = startsAt ? new Date(startsAt) : new Date();
  const payments = amountPerPeriod > 0 ? Math.floor(totalCap / amountPerPeriod) : 0;

  const seed = `${token}${amountPerPeriod}${periodSeconds}${totalCap}${splits
    .map((s) => s.recipient)
    .join("")}`;
  const serial = serialFrom(txHash ?? seed);

  const primary = splits[0];
  const recipientLine =
    splits.length === 1
      ? shortAddr(primary?.recipient ?? "")
      : `${splits.length} RECIPIENTS`;
  const recipientSub =
    splits.length === 1
      ? (primary?.label ?? "UNLABELLED").toUpperCase()
      : splits
          .map((s) => `${(s.label ?? shortAddr(s.recipient)).toUpperCase()} ${(s.bps / 100).toFixed(0)}%`)
          .join(" · ");

  return (
    <Doc
      title={
        oneOff
          ? committed
            ? "PAYMENT SENT"
            : "PAYMENT PENDING"
          : committed
            ? "RULE ACTIVE"
            : "RULE PENDING"
      }
      subtitle={
        oneOff
          ? committed
            ? "SETTLED · DISCARDED · NOT FILED"
            : "ONE PAYMENT · SENT ON APPROVAL"
          : committed
            ? "COMMITTED ON-CHAIN · IRREVERSIBLE"
            : "AWAITING YOUR SIGNATURE"
      }
    >
      <div className="grid grid-cols-2 gap-x-5 gap-y-7">
        <Field
          icon={<IconAmount />}
          label="Amount"
          value={amount(amountPerPeriod, token)}
          sub="PER PAYMENT"
        />
        <Field
          icon={<IconCadence />}
          label={oneOff ? "Repeats" : "Cadence"}
          value={oneOff ? "NEVER" : cadenceLabel(periodSeconds)}
          sub={oneOff ? "SINGLE PAYMENT" : `FROM ${stampDate(start)}`}
        />
        <div className="col-span-2">
          <Field
            icon={<IconRecipient />}
            label="Recipient"
            value={recipientLine}
            sub={recipientSub}
            small
          />
        </div>
      </div>

      <Dash className="my-6" />

      <div className="grid grid-cols-2 gap-x-5 gap-y-7">
        <Field
          icon={<IconDate />}
          label={oneOff ? "Sent" : "First payment"}
          value={oneOff ? "NOW" : stampDate(start)}
          sub={oneOff ? `${stampDate(start)} ${stampYear(start)}` : stampYear(start)}
        />
        <Field
          icon={<IconCap />}
          label={oneOff ? "Total sent" : "Total cap"}
          value={amount(totalCap, token)}
          sub={
            oneOff
              ? "NOTHING FURTHER IS OWED"
              : `${payments} PAYMENT${payments === 1 ? "" : "S"} · EXPIRES ${stampDate(expiresAt)} ${stampYear(expiresAt)}`
          }
        />

        <div className="col-span-2 permanent">
          <IconWarn />
          <span>
            {oneOff
              ? "Sent once and discarded. There is no standing rule, and nothing to cancel."
              : "Amount, cadence, recipients and cap are permanent. Only cancellation remains available to you."}
          </span>
        </div>
      </div>

      <div className="flex items-end justify-between gap-5 mt-7">
        <Barcode seed={txHash ?? seed} />
        <Serial label={oneOff ? "Payment" : "Rule"} value={serial} />
      </div>

      {committed && (
        <div className="mt-5 pt-4 border-t border-dashed border-[var(--rule)]">
          <Field
            icon={<IconTx />}
            label="Transaction"
            value={
              <span className="text-[13px] tracking-[0.04em]">
                {shortAddr(txHash!)}
              </span>
            }
          />
        </div>
      )}
    </Doc>
  );
}
