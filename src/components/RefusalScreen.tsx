"use client";

import { Frame, Doc, Dash } from "./doc/Document";
import { IconWarn, IconPerson } from "./doc/icons";
import type { MissingKind } from "@/lib/parse-result";

interface RefusalScreenProps {
  /** The model's own words, shown as the headline. */
  reason: string;
  missing?: MissingKind;
  subject?: string;
  onRewrite: () => void;
  onAddContact?: (name: string) => void;
}

/**
 * Shown when the instruction was read and declined — never when our code
 * broke. The remedy line is keyed to what was actually missing.
 */
function remedy(missing: MissingKind | undefined, subject?: string): string {
  switch (missing) {
    case "contact":
      return subject
        ? `Add ${subject} to your contacts and the instruction will be read again.`
        : "Add the recipient to your contacts and the instruction will be read again.";
    case "amount":
      return "Name the amount and the token, and the instruction will be read again.";
    case "interval":
      return "Say how often the payment repeats, and the instruction will be read again.";
    case "terminal":
      return "Give it a cap or an end date, and the instruction will be read again.";
    case "token":
      return "Name a supported token — USDC, USDT or DAI — and the instruction will be read again.";
    case "date":
      return "Give a date that can be fixed to a calendar, and the instruction will be read again.";
    case "splits":
      return "Set shares that add up to 100%, and the instruction will be read again.";
    default:
      return "Say the missing part plainly and the instruction will be read again.";
  }
}

export function RefusalScreen({
  reason,
  missing,
  subject,
  onRewrite,
  onAddContact,
}: RefusalScreenProps) {
  // A named contact is the one refusal with a better remedy than rewriting.
  const canAddContact = missing === "contact" && Boolean(subject) && Boolean(onAddContact);

  return (
    <Frame words={["Recur", "RULE", "Refused"]}>
      <div className="max-w-xl mx-auto pt-8">
        <Doc title="NOT DRAFTED" subtitle="THE INSTRUCTION WAS READ AND DECLINED">
          <div className="permanent">
            <IconWarn />
            <span>Recur does not guess at money</span>
          </div>

          <p className="font-display text-[30px] leading-snug mt-5 text-[var(--ink)]">
            {reason}
          </p>

          <Dash className="my-6" />

          <p className="text-[13px] leading-relaxed text-[var(--ink-soft)]">
            Nothing was drafted and nothing was signed.{" "}
            {remedy(missing, subject)}
          </p>

          <div className="mt-7 space-y-3">
            {canAddContact ? (
              <>
                <button onClick={() => onAddContact!(subject!)} className="btn">
                  Add {subject} to contacts
                </button>
                <button onClick={onRewrite} className="btn btn-quiet">
                  Rewrite the instruction
                </button>
              </>
            ) : (
              <button onClick={onRewrite} className="btn">
                Rewrite the instruction
              </button>
            )}
          </div>
        </Doc>

        <p className="caption mt-6 text-center flex items-center justify-center gap-2">
          <IconPerson className="w-3 h-3" />
          A refusal is a result, not a failure
        </p>
      </div>
    </Frame>
  );
}
