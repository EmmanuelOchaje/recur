"use client";

import { useState } from "react";
import { useApp } from "@/lib/app-context";
import {
  createRule as createRuleOnChain,
  currentAccount,
  explorerTx,
  isConfigured,
} from "@/lib/chain";
import { useAccount } from "wagmi";
import { ConnectWallet } from "./ConnectWallet";
import { ForwardLedger } from "./ForwardLedger";
import { SpanHighlight } from "./SpanHighlight";
import { RuleRow } from "./RuleRow";
import { ImmutabilityDiff } from "./ImmutabilityDiff";
import { RuleReceipt } from "./RuleReceipt";
import type { ParseResult } from "@/lib/parse-result";
import { Frame, Doc, Dash, Caption } from "./doc/Document";
import { IconLedger, IconPen, IconRecipient, IconWarn } from "./doc/icons";
import { amount, shortAddr } from "@/lib/format";

interface RuleReviewCompleteProps {
  /** Only a successful read reaches this screen. */
  result: Extract<ParseResult, { status: "rule" }>;
  instruction: string;
  onBack: () => void;
  /** Clears the payment entirely. Used once a one-off has settled. */
  onDiscard?: () => void;
}

type ApprovalState =
  | "idle"
  | "connecting"
  | "approving"
  | "signing"
  | "confirming"
  | "success"
  | "error";

export function RuleReviewComplete({
  result,
  instruction,
  onBack,
  onDiscard,
}: RuleReviewCompleteProps) {
  const { isConnected } = useAccount();
  const { setScreen } = useApp();
  const [approvalState, setApprovalState] = useState<ApprovalState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | undefined>();
  const [hoveredField, setHoveredField] = useState<string>();

  const handleApprove = async () => {
    if (!isConnected) return;

    setError(null);

    if (!isConfigured()) {
      setError(
        "No contract address is configured for this build. Set NEXT_PUBLIC_CONTRACT_ADDRESS and NEXT_PUBLIC_STABLECOIN_ADDRESS, then restart."
      );
      setApprovalState("error");
      return;
    }

    try {
      const account = await currentAccount();
      if (!account) throw new Error("No wallet account is connected.");

      setApprovalState("signing");

      const { hash } = await createRuleOnChain({
        account,
        amountPerPeriod: result.rule.amountPerPeriod,
        periodSeconds: result.rule.periodSeconds,
        totalCap: result.rule.totalCap,
        expiresAt: result.rule.expiresAt,
        splits: result.rule.splits.map((sp) => ({
          recipient: sp.recipient,
          bps: sp.bps,
        })),
        onStage: (stage) => setApprovalState(stage as ApprovalState),
      });

      setTxHash(hash);
      setApprovalState("success");
    } catch (err: any) {
      // A wallet rejection is a decision, not a fault worth shouting about.
      const raw = err?.shortMessage ?? err?.message ?? String(err);
      setError(
        /user rejected|denied/i.test(raw)
          ? "You rejected the transaction in your wallet. Nothing was sent."
          : raw
      );
      setApprovalState("error");
    }
  };

  const rule = result.rule;
  const amountPerPeriod = parseFloat(rule.amountPerPeriod);
  const totalCap = parseFloat(rule.totalCap);
  const committed = approvalState === "success";
  // A one-off is a payment, not a standing rule. It is sent, it settles, and
  // then it is discarded — never filed in the register.
  const oneOff = rule.oneOff === true;

  return (
    <Frame words={["Recur", oneOff ? "ONCE" : "RULE", committed ? "Receipt" : "Review"]}>
      <div className="max-w-5xl mx-auto space-y-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-display text-[44px] leading-none tracking-tight text-[var(--accent)]">
            {committed
              ? oneOff
                ? "Payment receipt"
                : "Rule receipt"
              : oneOff
                ? "Send this payment"
                : "Before you sign"}
          </h1>
          <Caption>
            {committed
              ? oneOff
                ? "Sent · Discarded · Keep this receipt"
                : "Committed · Keep this receipt"
              : oneOff
                ? "One payment · Sent now · Nothing is filed"
                : "Read every line · Nothing here can be edited later"}
          </Caption>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] gap-10 items-start">
          {/* ---------------- Left: the reading ---------------- */}
          <div className="space-y-8 stagger">
            <Doc title="AS WRITTEN" subtitle="YOUR INSTRUCTION, UNALTERED">
              <SpanHighlight
                instruction={instruction}
                spans={result.spans}
                hoveredField={hoveredField}
              />

              <Dash className="my-6" />

              <div className="field-label">
                <IconPen />
                As Recur understands it
              </div>
              <p className="font-display text-[22px] leading-relaxed mt-3 text-[var(--ink)]">
                {result.restated}
              </p>

              <Dash className="my-6" />

              <RuleRow
                token={rule.token}
                amountPerPeriod={amountPerPeriod}
                periodSeconds={rule.periodSeconds}
                totalCap={totalCap}
                expiresAt={rule.expiresAt}
                splits={rule.splits}
                onHoverField={setHoveredField}
              />
            </Doc>

            <Doc title="RECIPIENTS" subtitle="SPLITS FIXED AT SIGNING">
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] border-collapse min-w-[460px]">
                  <thead>
                    <tr className="border-b border-[var(--rule)]">
                      <th className="caption text-left py-2 pr-4">Name</th>
                      <th className="caption text-left py-2 pr-4">Address</th>
                      <th className="caption text-right py-2 pr-4">Share</th>
                      <th className="caption text-right py-2">Per cycle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rule.splits.map((split, i) => (
                      <tr
                        key={i}
                        className="border-b border-dashed border-[var(--rule)]"
                        onMouseEnter={() => setHoveredField("splits")}
                        onMouseLeave={() => setHoveredField(undefined)}
                      >
                        <td className="py-3 pr-4 font-bold">
                          {split.label ?? "—"}
                        </td>
                        <td className="py-3 pr-4 text-[var(--ink-soft)]">
                          {shortAddr(split.recipient)}
                        </td>
                        <td className="py-3 pr-4 text-right">
                          {((split.bps / 10000) * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 text-right font-bold">
                          {amount(
                            (amountPerPeriod * split.bps) / 10000,
                            rule.token
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Doc>

            {!oneOff && (
            <Doc title="FORWARD LEDGER" subtitle="EVERY PAYMENT THIS RULE WILL MAKE">
              <div className="field-label mb-4">
                <IconLedger />
                Scheduled to the cap
              </div>
              <ForwardLedger
                amountPerPeriod={amountPerPeriod}
                periodSeconds={rule.periodSeconds}
                totalCap={totalCap}
                expiresAt={rule.expiresAt}
                splits={rule.splits}
                token={rule.token}
              />
            </Doc>
            )}

            {!oneOff && <ImmutabilityDiff />}

            {oneOff && (
              <Doc title="NOT A RULE" subtitle="THIS PAYMENT LEAVES NO STANDING ORDER">
                <p className="text-[13px] leading-relaxed text-[var(--ink-soft)]">
                  This is a single payment, sent as soon as you approve it.
                  It does not repeat, it creates no standing order, and once
                  it settles it is discarded rather than filed — the register
                  will not list it. The receipt below is the only record you
                  keep, so save it if you need one.
                </p>
                <Dash className="my-6" />
                <div className="permanent">
                  <IconWarn />
                  <span>
                    Sending is irreversible. There is no rule to cancel
                    afterwards, because none is created.
                  </span>
                </div>
              </Doc>
            )}
          </div>

          {/* ---------------- Right: the receipt and the act ---------------- */}
          <div className="lg:sticky lg:top-8 space-y-6">
            <RuleReceipt
              token={rule.token}
              amountPerPeriod={amountPerPeriod}
              periodSeconds={rule.periodSeconds}
              totalCap={totalCap}
              expiresAt={rule.expiresAt}
              splits={rule.splits}
              txHash={txHash}
              oneOff={oneOff}
            />

            {!committed ? (
              <div className="space-y-4">
                {!isConnected ? (
                  <ConnectWallet onConnected={() => setApprovalState("idle")} />
                ) : (
                  <>
                    <button
                      onClick={handleApprove}
                      disabled={
                        approvalState !== "idle" && approvalState !== "error"
                      }
                      className="btn"
                    >
                      {approvalState === "idle" &&
                        (oneOff ? "Send this payment now" : "Sign & Commit Rule")}
                      {approvalState === "approving" &&
                        "Approving the token allowance…"}
                      {approvalState === "signing" && "Awaiting signature…"}
                      {approvalState === "confirming" &&
                        (oneOff ? "Sending…" : "Confirming on-chain…")}
                      {approvalState === "error" && "Try again"}
                    </button>

                    {error && (
                      <div className="permanent">
                        <IconWarn />
                        <span>{error}</span>
                      </div>
                    )}

                    <button
                      onClick={onBack}
                      disabled={
                        approvalState !== "idle" && approvalState !== "error"
                      }
                      className="btn btn-quiet"
                    >
                      Back & rewrite
                    </button>
                  </>
                )}

                <p className="caption text-center leading-relaxed">
                  {oneOff
                    ? "One signature. One payment. Nothing is kept afterwards."
                    : "One signature. No later instruction can widen this rule."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="field-label">
                  <IconRecipient />
                  {oneOff ? "Sent and discarded" : "Committed"}
                </div>
                <p className="text-[13px] leading-relaxed text-[var(--ink-soft)]">
                  {oneOff
                    ? "The payment has settled. Nothing was filed in the register — this receipt is the only record, so print or save it now if you want to keep it."
                    : "The rule is on-chain and will execute on schedule without further action from you. Cancellation is the only change that remains possible."}
                </p>
                <button
                  onClick={() => (oneOff ? (onDiscard ?? onBack)() : setScreen("dashboard"))}
                  className="btn"
                >
                  {oneOff ? "Done" : "Open the register"}
                </button>
                <button
                  onClick={() => window.print()}
                  className="btn btn-quiet"
                >
                  Print / save this receipt
                </button>
                {txHash && (
                  <a
                    href={explorerTx(txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="caption block text-center underline underline-offset-4 hover:text-[var(--accent)]"
                  >
                    View on the block explorer
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </Frame>
  );
}
