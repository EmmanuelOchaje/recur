# Recur

Say the payment rule. Approve it once. The contract enforces it.

Built for the EAG Global Buildathon — Nigeria, 27 August 2026.
Deployed and verified on HSK Chain mainnet.

---

## The Problem

Onchain recurring payments exist. Spending caps exist. Several platforms sell them, and ERC-7715 standardises the permission grant.

They all share one interface: **a form.**

Pick a token. Pick an amount. Pick an interval. Pick a cap. Pick an expiry.

That works for a single recipient on a fixed schedule. It stops working the moment the rule has any shape to it:

> Split 500 USDC monthly between Ada 50%, Bello 30%, Chidi 20% — stop after 3000 total or 31 December, whichever comes first.

That is one instruction. As a form it is a bespoke UI: a repeater for recipients, a percentage validator that sums to 100, two competing terminal conditions, and a precedence rule between them. Somebody has to design that screen. Then somebody has to design the next screen for the next rule shape.

**Forms don't compose. Language does.**

## The Solution

Recur takes the sentence, produces a structured rule, and shows it to you before anything moves.

```
Recipients   Ada    0xAda…4f2    50%    250 USDC
             Bello  0x8be…1c7    30%    150 USDC
             Chidi  0xc41…9a0    20%    100 USDC

Schedule     every 30 days
Total cap    3000 USDC
Expiry       31 Dec 2026
Stops on     whichever comes first

Next payment 26 Sep 2026
Payments left 6 (capped by total, not expiry)
```

You approve once. The rule is written onchain. It executes on schedule until a terminal condition fires. You can cancel at any time. Nothing said afterwards can widen it.

---

## Core Principle

**The model proposes. The contract enforces.**

The language model never signs and never holds a key. It converts a sentence into a proposed rule. Every constraint that matters — recipients, splits, ceiling, expiry — is written into the contract at approval and is immutable afterwards.

| Layer | Trusted for | Never trusted for |
|---|---|---|
| Parsing agent | Reading intent, drafting a rule, restating it plainly | Signing, executing, holding keys, altering an approved rule |
| Human | Approving or rejecting the drafted rule | — |
| Contract | Custody, schedule, caps, splits, execution | Interpreting intent |

Ambiguity is refused, never guessed. `"send some money to my brother"` returns a refusal with a reason, not a transaction.

---

## What Recur Guarantees

- Payment can only reach the approved recipients, in the approved proportions.
- Cumulative spend can never exceed the cap.
- Nothing executes before its due time or after expiry.
- The creator can cancel unilaterally at any time.
- No later instruction can widen an approved rule. Only cancel it.

## What Recur Does Not Guarantee

- That the parse matched your intent. **This is why approval is mandatory** — you review the structured rule, not the sentence.
- That a recipient address belongs to who you think it does.
- That funds are present when a payment falls due. Insufficient balance reverts; the payment is missed, not queued.

---

## How It Works

```
sentence
   │
   ▼
parsing agent ──► structured rule ──► review screen
   │                                       │
 (no keys)                          approve │ reject
                                            ▼
                                   createRule() onchain
                                            │
                                            ▼
                              ┌──────────────────────────┐
                              │  RecurRegistry           │
                              │  • recipients + splits   │
                              │  • period, next due      │
                              │  • total cap, spent      │
                              │  • expiry                │
                              └──────────────────────────┘
                                            │
                       anyone may call execute() once due
                                            │
                        ┌───────────────────┴──────────────────┐
                        ▼                                      ▼
              due, active, under cap                  early / expired / over cap
                        │                                      │
              split and transfer                            revert
```

## Rule Lifecycle

```
DRAFTED → APPROVED → ACTIVE ──┬── EXECUTED (n times) ──┐
                              ├── CANCELLED            │
                              ├── EXPIRED              │
                              └── CAP_REACHED ◄────────┘
```

Terminal states never execute again.

---

## Architecture

```
HSK Chain Mainnet
└── RecurRegistry.sol
    ├── createRule()
    ├── execute()        ← permissionless
    ├── cancel()         ← creator only
    └── rulesOf()
         │
         ├── Parsing agent (TypeScript + Anthropic API)
         │   └── sentence → rule | refusal
         │
         ├── Executor (keeper loop)
         │   └── polls due rules, calls execute()
         │
         └── Next.js App Router UI
             ├── instruction input
             ├── rule review screen
             └── active rule dashboard
```

### Why `execute()` is permissionless

Anyone can call it. It succeeds only if the rule is active, due, unexpired and under cap — so there is nothing to gain from calling it and no harm if a stranger does.

This means a rule does not depend on Recur's own infrastructure. If our keeper stops, a recipient can call `execute()` themselves and still be paid. The schedule is a property of the contract, not of our uptime.

---

## Contract Interface

```solidity
struct Split {
    address recipient;
    uint16  bps;          // basis points, must sum to 10_000
}

struct Rule {
    address creator;
    address token;
    uint256 amountPerPeriod;
    uint256 periodSeconds;
    uint256 totalCap;
    uint256 spent;
    uint256 nextDueAt;
    uint256 expiresAt;
    bool    active;
}

function createRule(
    address token,
    uint256 amountPerPeriod,
    uint256 periodSeconds,
    uint256 totalCap,
    uint256 expiresAt,
    Split[] calldata splits
) external returns (uint256 ruleId);

function execute(uint256 ruleId) external;   // permissionless
function cancel(uint256 ruleId) external;    // creator only
function rulesOf(address creator) external view returns (uint256[] memory);
```

### Enforcement in `execute()`

```
require(r.active)
require(block.timestamp >= r.nextDueAt)
require(block.timestamp <  r.expiresAt)
require(r.spent + r.amountPerPeriod <= r.totalCap)

r.spent     += r.amountPerPeriod
r.nextDueAt += r.periodSeconds

for each split:
    transfer(r.token, split.recipient, amountPerPeriod * split.bps / 10_000)

if (r.spent == r.totalCap) r.active = false
```

Every guarantee above comes from those four checks. Splits are validated to sum to 10,000 bps at creation, so the loop cannot over- or under-pay.

---

## Parsing Contract

The agent returns exactly one of two shapes. No free text, no third option.

**Success**
```json
{
  "ok": true,
  "rule": {
    "token": "USDC",
    "amountPerPeriod": "500",
    "periodSeconds": 2592000,
    "totalCap": "3000",
    "expiresAt": "2026-12-31T23:59:59Z",
    "splits": [
      { "recipient": "0xAda...4f2", "bps": 5000 },
      { "recipient": "0x8be...1c7", "bps": 3000 },
      { "recipient": "0xc41...9a0", "bps": 2000 }
    ]
  },
  "restated": "Every 30 days, pay 500 USDC split 50/30/20 between Ada, Bello and Chidi. Stop after 3000 USDC total or on 31 Dec 2026, whichever comes first."
}
```

**Refusal**
```json
{ "ok": false, "reason": "Splits add up to 90%. Who receives the remaining 10%?" }
```

Missing field → refusal. Ambiguous field → refusal. Splits that don't total 100% → refusal. The agent never supplies a default for something you didn't say.

---

## Stack

| Layer | Choice |
|---|---|
| Contract | Solidity 0.8.x |
| Chain | HSK Chain mainnet |
| Tooling | Hardhat |
| Frontend | Next.js App Router |
| Language | TypeScript |
| Web3 | viem / wagmi |
| Parsing | Anthropic API |
| Settlement | Stablecoin (ERC-20) |

### Why a stablecoin

A recurring payment is denominated in value, not in tokens. "500 a month" has to mean the same thing in month six as in month one. Scheduling a fixed quantity of a volatile asset is not a payment instruction — it's a variable transfer. Recur settles in a stablecoin for the same reason payroll does everywhere else.

---

## Running Locally

```bash
npm install
cp .env.example .env
# RPC, deployer key, token address, ANTHROPIC_API_KEY
npx hardhat run scripts/deploy.ts --network hsk

npm run dev        # UI
npm run executor   # keeper loop
```

---

## Demo Flow

1. **Say it** — the compound instruction is typed in full.
2. **Parse** — the agent returns recipients, splits, cap, expiry, and the precedence between terminal conditions.
3. **Review** — every field shown. Nothing has moved.
4. **Approve** — one signature. The rule lands on HSK mainnet.
5. **Execute** — the keeper fires when due. Three transfers, correct proportions, dashboard updates.
6. **Refuse** — an execution that would breach the cap reverts onchain, live.

Step 6 is the point. The ceiling is not a UI restriction. It is the contract declining.

---

## Roadmap

**V1 — Compound standing rules**
Language parsing, approval gate, multi-recipient splits, caps, expiry, permissionless execution.

**V2 — Conditional rules**
Balance and price conditions, skip windows, pause and resume, per-recipient sub-caps, delegated approval thresholds.

**V3 — Rule infrastructure**
SDK for embedding rules in other applications, ERC-7715 permission grants, session-key rules for agent-held budgets, cross-chain rule reads, templates for payroll and subscriptions.

---

## Tracks

**EAG — AI x Ethereum & Agent Economy**
Natural language smart contract interaction, agent wallets, permissioned agent wallets, safe spending policies for AI agents.

**EAG — Real-World Ethereum Applications**
Stablecoin payments, PayFi, payroll and contribution flows, applications for emerging regions.

**EAG — Application Middleware & Open-Source Tooling**
The rule primitive is built to be embedded rather than owned. Any application needing bounded recurring payments can call the contract directly.

**HSK Chain — Payment / Stablecoins / AI Agents**
Built, deployed and verified on HSK Chain mainnet.

---

## Prior Art, Honestly

Onchain recurring payments and spending caps are not new. Halliday, BoomFi, Crossmint and Stripe all ship variants. Solana added allowances and recurring delegations natively in 2026. ERC-7715 standardises scoped, time-bounded permission grants.

Recur does not claim to have invented the primitive. What is missing across all of them is expressiveness: each exposes a fixed form, so each new rule shape needs a new screen.

Recur's contribution is the interface — a language front end that produces compound rules those forms cannot express, and a review step that keeps a language model from ever being the thing that authorises a payment.

---

## The Thesis

Every payment system eventually grows a standing instruction. Cheques got direct debit. Cards got recurring billing. It is what turns a rail into something a household or a business can run on.

Crypto has the rail and the caps. What it doesn't have is a way to state a rule that has any shape to it without someone first building a screen for that shape.

Say it once. Approve it once. It holds.

---

**Recur**
*An instruction that keeps its word.*
