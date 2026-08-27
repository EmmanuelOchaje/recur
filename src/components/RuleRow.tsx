"use client";

import { amount, cadenceNoun, longDate } from "@/lib/format";

interface Split {
  label?: string;
  recipient: string;
  bps: number;
}

interface RuleRowProps {
  token: string;
  amountPerPeriod: number;
  periodSeconds: number;
  totalCap: number;
  expiresAt: string;
  splits: Split[];
  /** Reports which field the reader is pointing at, so the source text can light up. */
  onHoverField?: (field?: string) => void;
}

/** A chip is a term of the rule set inline in the sentence. */
function Term({
  children,
  field,
  onHoverField,
}: {
  children: React.ReactNode;
  field: string;
  onHoverField?: (field?: string) => void;
}) {
  return (
    <span
      onMouseEnter={() => onHoverField?.(field)}
      onMouseLeave={() => onHoverField?.(undefined)}
      className="inline-block px-2 py-[2px] mx-[2px] bg-[rgba(31,77,61,0.08)] border-b border-[var(--accent)] font-mono text-[0.82em] font-bold tracking-[0.02em] text-[var(--accent)] cursor-default"
    >
      {children}
    </span>
  );
}

export function RuleRow({
  token,
  amountPerPeriod,
  periodSeconds,
  totalCap,
  expiresAt,
  splits,
  onHoverField,
}: RuleRowProps) {
  const splitText = splits
    .map((s) => `${s.label ?? "unnamed"} ${((s.bps / 10000) * 100).toFixed(0)}%`)
    .join(", ");

  return (
    <p className="font-display text-[19px] leading-[2] text-[var(--ink)]">
      Every{" "}
      <Term field="periodSeconds" onHoverField={onHoverField}>
        {cadenceNoun(periodSeconds)}
      </Term>
      , pay{" "}
      <Term field="amountPerPeriod" onHoverField={onHoverField}>
        {amount(amountPerPeriod, token)}
      </Term>
      {splits.length > 1 ? (
        <>
          , split{" "}
          <Term field="splits" onHoverField={onHoverField}>
            {splitText}
          </Term>
        </>
      ) : (
        <>
          {" "}
          to{" "}
          <Term field="splits" onHoverField={onHoverField}>
            {splits[0]?.label ?? splits[0]?.recipient}
          </Term>
        </>
      )}
      , until{" "}
      <Term field="totalCap" onHoverField={onHoverField}>
        {amount(totalCap, token)} in total
      </Term>{" "}
      or{" "}
      <Term field="expiresAt" onHoverField={onHoverField}>
        {longDate(expiresAt)}
      </Term>
      , whichever comes first.
    </p>
  );
}
