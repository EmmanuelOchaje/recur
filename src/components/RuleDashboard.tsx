"use client";

import { useState, useEffect } from "react";
import { useAccount } from "wagmi";
import { Frame, Doc, Field, Dash, Barcode, Serial, Caption } from "./doc/Document";
import {
  IconAmount,
  IconCadence,
  IconDate,
  IconCap,
  IconWarn,
  IconLedger,
} from "./doc/icons";
import { ConnectWallet } from "./ConnectWallet";
import { PaymentReceipt } from "./PaymentReceipt";
import { settledPayments } from "@/lib/payments";
import {
  rulesOf,
  cancelRule,
  currentAccount,
  isConfigured,
  tokenBalance,
  claimFaucet,
  explorerTx,
} from "@/lib/chain";
import {
  amount,
  cadenceLabel,
  shortAddr,
  stampDate,
  stampYear,
} from "@/lib/format";

interface Rule {
  id: number;
  token: string;
  amountPerPeriod: string;
  periodSeconds: number;
  totalCap: string;
  spent: string;
  nextDueAt: number;
  expiresAt: number;
  active: boolean;
  splits: Array<{
    label?: string;
    recipient: string;
    bps: number;
  }>;
}

interface RuleDashboardProps {
  onCreateNew?: () => void;
}

export function RuleDashboard({ onCreateNew }: RuleDashboardProps) {
  const { address, isConnected } = useAccount();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "active" | "closed">("active");
  const [expanded, setExpanded] = useState<number | null>(null);

  const [chainError, setChainError] = useState<string | null>(null);
  const [balance, setBalance] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | "faucet" | null>(null);

  const load = async () => {
    if (!address || !isConnected) {
      setLoading(false);
      return;
    }
    if (!isConfigured()) {
      setChainError(
        "No contract address is configured for this build. Set NEXT_PUBLIC_CONTRACT_ADDRESS and NEXT_PUBLIC_STABLECOIN_ADDRESS, then restart."
      );
      setLoading(false);
      return;
    }

    setChainError(null);
    try {
      const account = (await currentAccount()) ?? (address as `0x${string}`);
      const [onChain, bal] = await Promise.all([
        rulesOf(account),
        tokenBalance(account).catch(() => null),
      ]);

      setRules(
        onChain.map((r) => ({
          id: r.id,
          token: "USDC",
          amountPerPeriod: r.amountPerPeriod,
          periodSeconds: r.periodSeconds,
          totalCap: r.totalCap,
          spent: r.spent,
          nextDueAt: r.nextDueAt,
          expiresAt: r.expiresAt,
          active: r.active,
          splits: r.splits.map((sp) => ({
            recipient: sp.recipient,
            bps: sp.bps,
          })),
        }))
      );
      if (bal !== null) setBalance(bal);
    } catch (err: any) {
      setChainError(err?.shortMessage ?? err?.message ?? String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, isConnected]);

  const handleCancel = async (ruleId: number) => {
    try {
      setBusy(ruleId);
      const account = (await currentAccount()) ?? (address as `0x${string}`);
      await cancelRule(account, ruleId);
      await load();
    } catch (err: any) {
      const raw = err?.shortMessage ?? err?.message ?? String(err);
      setChainError(
        /user rejected|denied/i.test(raw)
          ? "You rejected the cancellation in your wallet. The rule still stands."
          : raw
      );
    } finally {
      setBusy(null);
    }
  };

  const handleFaucet = async () => {
    try {
      setBusy("faucet");
      const account = (await currentAccount()) ?? (address as `0x${string}`);
      await claimFaucet(account);
      await load();
    } catch (err: any) {
      setChainError(err?.shortMessage ?? err?.message ?? String(err));
    } finally {
      setBusy(null);
    }
  };

  const filteredRules = rules.filter((rule) => {
    if (filter === "active") return rule.active;
    if (filter === "closed") return !rule.active;
    return true;
  });

  const activeRules = rules.filter((r) => r.active);
  const committed = activeRules.reduce(
    (sum, r) => sum + parseFloat(r.totalCap),
    0
  );
  const disbursed = activeRules.reduce(
    (sum, r) => sum + parseFloat(r.spent),
    0
  );
  const overall = committed > 0 ? (disbursed / committed) * 100 : 0;

  if (!isConnected) {
    return (
      <Frame words={["Recur", "REGISTER", "Sealed"]}>
        <div className="max-w-md mx-auto pt-8 space-y-6">
          <Doc title="REGISTER SEALED" subtitle="NO SIGNATORY IDENTIFIED">
            <p className="text-[13px] leading-relaxed text-[var(--ink-soft)]">
              The register lists rules committed by one signatory. Connect the
              wallet that signed them to read it.
            </p>
            <Dash className="my-6" />
            <ConnectWallet />
          </Doc>
        </div>
      </Frame>
    );
  }

  return (
    <Frame words={["Recur", "RULES", "Register"]}>
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-5">
          <div className="space-y-3">
            <h1 className="font-display text-[44px] leading-none tracking-tight text-[var(--accent)]">
              The register
            </h1>
            <Caption>
              {filteredRules.length} rule
              {filteredRules.length !== 1 ? "s" : ""} · Signatory{" "}
              {shortAddr(address ?? "")}
            </Caption>
          </div>
          <button onClick={onCreateNew} className="btn btn-inline">
            Draft a new rule
          </button>
        </header>

        {chainError && (
          <div className="permanent">
            <IconWarn />
            <span>{chainError}</span>
          </div>
        )}

        {/* Spendable balance — a rule can only pay what the payer holds. */}
        {balance !== null && (
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--rule)] pb-4">
            <div>
              <div className="caption">Spendable balance</div>
              <div className="field-value">{balance} USDC</div>
            </div>
            <button
              onClick={handleFaucet}
              disabled={busy === "faucet"}
              className="btn btn-quiet btn-inline"
            >
              {busy === "faucet" ? "Minting…" : "Get test USDC"}
            </button>
          </div>
        )}

        {activeRules.length > 0 && (
          <Doc
            title="STANDING TOTAL"
            subtitle="ACROSS EVERY ACTIVE RULE"
            serial={String(activeRules.length).padStart(3, "0")}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
              <Field
                icon={<IconCap />}
                label="Committed"
                value={amount(committed, "USDC")}
                sub="TOTAL OF ALL CAPS"
              />
              <Field
                icon={<IconAmount />}
                label="Disbursed"
                value={amount(disbursed, "USDC")}
                sub={`${overall.toFixed(1)}% OF CAPS`}
              />
              <Field
                icon={<IconLedger />}
                label="Remaining"
                value={amount(committed - disbursed, "USDC")}
                sub="STILL TO PAY"
              />
            </div>

            <div className="mt-6 h-[3px] bg-[var(--rule)]">
              <div
                className="h-full bg-[var(--accent)]"
                style={{ width: `${Math.min(overall, 100)}%` }}
              />
            </div>
          </Doc>
        )}

        <div className="flex gap-6">
          {(["all", "active", "closed"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`caption pb-1 border-b transition-colors ${
                filter === f
                  ? "text-[var(--accent)] border-[var(--accent)]"
                  : "border-transparent hover:text-[var(--ink)]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="caption py-12 text-center">Reading the register…</p>
        ) : filteredRules.length === 0 ? (
          <Doc title="NO ENTRIES" subtitle="NOTHING FILED UNDER THIS FILTER">
            <p className="text-[13px] leading-relaxed text-[var(--ink-soft)]">
              {filter === "active"
                ? "No rule is currently running."
                : "Nothing matches this filter."}
            </p>
            <Dash className="my-6" />
            <button onClick={onCreateNew} className="btn">
              Draft your first rule
            </button>
          </Doc>
        ) : (
          <div className="space-y-8 stagger">
            {filteredRules.map((rule) => {
              const spent = parseFloat(rule.spent);
              const cap = parseFloat(rule.totalCap);
              const per = parseFloat(rule.amountPerPeriod);
              const progress = cap > 0 ? (spent / cap) * 100 : 0;
              const remaining = per > 0 ? Math.ceil((cap - spent) / per) : 0;

              return (
                <div key={rule.id}>
                <Doc
                  title={rule.active ? "RULE ACTIVE" : "RULE CLOSED"}
                  subtitle={
                    rule.active
                      ? `NEXT PAYMENT ${stampDate(new Date(rule.nextDueAt * 1000))}`
                      : "NO FURTHER PAYMENTS"
                  }
                  serial={String(rule.id).padStart(3, "0")}
                >
                  <div className="grid grid-cols-2 gap-x-5 gap-y-7">
                    <Field
                      icon={<IconAmount />}
                      label="Amount"
                      value={amount(per, rule.token)}
                      sub="PER PAYMENT"
                    />
                    <Field
                      icon={<IconCadence />}
                      label="Cadence"
                      value={cadenceLabel(rule.periodSeconds)}
                      sub={`${remaining} PAYMENT${remaining === 1 ? "" : "S"} REMAINING`}
                    />
                  </div>

                  <Dash className="my-6" />

                  <div className="caption mb-3">Recipients</div>
                  {rule.splits.map((split, i) => (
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
                      <div className="w-16 text-right">
                        {((split.bps / 10000) * 100).toFixed(1)}%
                      </div>
                      <div className="w-28 text-right font-bold">
                        {amount((per * split.bps) / 10000, rule.token)}
                      </div>
                    </div>
                  ))}

                  <Dash className="my-6" />

                  <div className="grid grid-cols-2 gap-x-5 gap-y-7">
                    <Field
                      icon={<IconDate />}
                      label="Expires"
                      value={stampDate(new Date(rule.expiresAt * 1000))}
                      sub={stampYear(new Date(rule.expiresAt * 1000))}
                    />
                    <Field
                      icon={<IconCap />}
                      label="Against cap"
                      value={`${amount(spent)} / ${amount(cap, rule.token)}`}
                      sub={`${progress.toFixed(1)}% DISBURSED`}
                    />
                  </div>

                  <div className="mt-5 h-[3px] bg-[var(--rule)]">
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${Math.min(progress, 100)}%` }}
                    />
                  </div>

                  <div className="flex items-end justify-between gap-5 mt-7">
                    <Barcode seed={`rule-${rule.id}-${rule.totalCap}`} />
                    <Serial label="Rule" value={String(rule.id).padStart(3, "0")} />
                  </div>

                  {rule.active && (
                    <>
                      <Dash className="my-6" />
                      <div className="permanent mb-4">
                        <IconWarn />
                        <span>
                          Cancelling stops future payments. It cannot reclaim
                          what has already been sent.
                        </span>
                      </div>
                      <button
                        className="btn btn-quiet"
                        disabled={busy === rule.id}
                        onClick={() => handleCancel(rule.id)}
                      >
                        {busy === rule.id ? "Cancelling…" : "Cancel this rule"}
                      </button>
                    </>
                  )}
                </Doc>

                {/* One receipt per settled payment, newest first. */}
                {(() => {
                  const receipts = settledPayments(rule);
                  if (receipts.length === 0) {
                    return (
                      <p className="caption mt-5 text-center">
                        No payments settled yet · receipts appear here
                      </p>
                    );
                  }
                  const open = expanded === rule.id;
                  return (
                    <div className="mt-6">
                      <button
                        onClick={() => setExpanded(open ? null : rule.id)}
                        className="caption pb-1 border-b border-[var(--rule)] hover:text-[var(--accent)] transition-colors"
                      >
                        {open ? "Hide" : "Show"} {receipts.length} receipt
                        {receipts.length === 1 ? "" : "s"}
                      </button>

                      {open && (
                        <div className="mt-5 space-y-6">
                          {receipts.map((p) => (
                            <div key={p.txHash} className="space-y-3">
                              <PaymentReceipt payment={p} />
                              <button
                                onClick={() => window.print()}
                                className="btn btn-quiet btn-inline"
                              >
                                Print / save this receipt
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Frame>
  );
}
