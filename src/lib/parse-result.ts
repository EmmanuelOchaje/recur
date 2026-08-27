/**
 * The three outcomes of reading an instruction.
 *
 * The distinction that matters: a REFUSAL is the model working correctly —
 * it read the instruction, found something missing, and declined to guess.
 * An ERROR is our code failing; the instruction was never evaluated.
 *
 * Collapsing the two would let a crash masquerade as a principled stand,
 * which would hollow out the one claim the product rests on.
 */

export interface Split {
  label?: string;
  recipient: string;
  bps: number;
}

export interface Rule {
  token: string;
  amountPerPeriod: string;
  periodSeconds: number;
  totalCap: string;
  expiresAt: string;
  splits: Split[];
  /**
   * A single payment, sent now, that never recurs. It is executed once and
   * then discarded — never filed in the register, because there is nothing
   * standing left to enforce.
   */
  oneOff?: boolean;
}

export interface Span {
  field: string;
  start: number;
  end: number;
}

/** What the instruction lacked. Drives the refusal screen's primary action. */
export type MissingKind =
  | "contact"
  | "amount"
  | "interval"
  | "terminal"
  | "token"
  | "date"
  | "splits";

export type ParseResult =
  | { status: "rule"; rule: Rule; restated: string; spans: Span[] }
  | {
      status: "refused";
      reason: string;
      missing?: MissingKind;
      /** The specific thing named — a contact's name, for instance. */
      subject?: string;
    }
  | { status: "error"; message: string };

/** Narrowing helpers, so callers never test `status` by hand. */
export const isRule = (r: ParseResult): r is Extract<ParseResult, { status: "rule" }> =>
  r.status === "rule";

export const isRefusal = (
  r: ParseResult
): r is Extract<ParseResult, { status: "refused" }> => r.status === "refused";

export const isError = (
  r: ParseResult
): r is Extract<ParseResult, { status: "error" }> => r.status === "error";
