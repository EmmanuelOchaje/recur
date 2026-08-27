# Recur — Architecture

Technical documentation for the EAG Global Buildathon, Nigeria.

---

## 1. Design Constraint

One rule governs the whole system:

> **A language model may propose a payment rule. It may never authorise one.**

Everything below follows from that. The parsing agent is a translator with no keys, no signing authority, and no ability to alter a rule once approved. The contract is the only component that moves money, and it moves money only inside limits a human approved in a single explicit act.

This is not defence in depth. It is a single hard boundary, placed where the risk is.

---

## 2. System Overview

```
┌──────────────────────────────────────────────────────────────┐
│  CLIENT — Next.js App Router                                 │
│                                                              │
│   InstructionInput ──► RuleReview ──► RuleDashboard          │
│         │                  │                │                │
└─────────┼──────────────────┼────────────────┼────────────────┘
          │                  │                │
          ▼                  ▼                ▼
   ┌─────────────┐    ┌────────────┐   ┌─────────────┐
   │ /api/parse  │    │  wagmi     │   │  viem read  │
   │ (server)    │    │  writes    │   │             │
   └──────┬──────┘    └─────┬──────┘   └──────┬──────┘
          │                 │                 │
          ▼                 ▼                 ▼
   ┌─────────────┐    ┌──────────────────────────────┐
   │ Anthropic   │    │  RecurRegistry.sol           │
   │ API         │    │  HSK Chain mainnet           │
   │ (no keys)   │    │                              │
   └─────────────┘    └──────────────┬───────────────┘
                                     │
                              execute() when due
                                     │
                         ┌───────────┴────────────┐
                         │                        │
                  ┌──────────────┐        ┌───────────────┐
                  │ Recur keeper │        │ anyone else   │
                  │ (TS loop)    │        │ (recipient,   │
                  │              │        │  bot, judge)  │
                  └──────────────┘        └───────────────┘
```

Three trust zones, clearly separated:

| Zone | Holds keys | Can move funds | Failure impact |
|---|---|---|---|
| Parsing agent | No | No | Bad draft, caught at review |
| Client / user | User's own | Only by approving | User's own risk |
| Contract | Custody logic | Yes, within rule | — |
| Keeper | Gas key only | Only triggers valid executions | Payment delayed, never lost |

---

## 3. Contract — `RecurRegistry.sol`

### 3.1 Storage

```solidity
struct Split {
    address recipient;
    uint16  bps;              // basis points; all splits sum to 10_000
}

struct Rule {
    address creator;
    address token;            // ERC-20, stablecoin
    uint256 amountPerPeriod;  // total per cycle, before splitting
    uint256 periodSeconds;
    uint256 totalCap;         // lifetime ceiling
    uint256 spent;            // lifetime accrued
    uint256 nextDueAt;
    uint256 expiresAt;
    bool    active;
}

mapping(uint256 => Rule)      public rules;
mapping(uint256 => Split[])   public splitsOf;
mapping(address => uint256[]) public rulesByCreator;
uint256 public nextRuleId;
```

Funds are **not** held by the contract. The creator grants an ERC-20 allowance and tokens stay in their wallet until each execution pulls them. This means:

- no custody risk from a contract bug
- the creator keeps yield / usage of idle funds
- a drained wallet causes a revert, not a loss

### 3.2 `createRule`

```solidity
function createRule(
    address token,
    uint256 amountPerPeriod,
    uint256 periodSeconds,
    uint256 totalCap,
    uint256 expiresAt,
    Split[] calldata splits
) external returns (uint256 ruleId)
```

Validation at creation — all of it, so `execute()` stays cheap:

```
require(splits.length > 0 && splits.length <= MAX_SPLITS)
require(sum(splits[i].bps) == 10_000)
require(each splits[i].recipient != address(0))
require(amountPerPeriod > 0)
require(periodSeconds >= MIN_PERIOD)
require(totalCap >= amountPerPeriod)
require(expiresAt > block.timestamp)
```

`nextDueAt` is set to `block.timestamp` so the first payment is immediately due, making the demo legible. A `startAt` parameter is V2.

### 3.3 `execute` — permissionless

```solidity
function execute(uint256 ruleId) external {
    Rule storage r = rules[ruleId];

    require(r.active,                                   "inactive");
    require(block.timestamp >= r.nextDueAt,             "not due");
    require(block.timestamp <  r.expiresAt,             "expired");
    require(r.spent + r.amountPerPeriod <= r.totalCap,  "cap reached");

    r.spent     += r.amountPerPeriod;
    r.nextDueAt += r.periodSeconds;

    Split[] storage s = splitsOf[ruleId];
    uint256 distributed;
    for (uint256 i; i < s.length - 1; ++i) {
        uint256 cut = (r.amountPerPeriod * s[i].bps) / 10_000;
        distributed += cut;
        IERC20(r.token).safeTransferFrom(r.creator, s[i].recipient, cut);
    }
    // final recipient absorbs the rounding remainder
    IERC20(r.token).safeTransferFrom(
        r.creator, s[s.length - 1].recipient, r.amountPerPeriod - distributed
    );

    if (r.spent + r.amountPerPeriod > r.totalCap) r.active = false;

    emit Executed(ruleId, r.amountPerPeriod, r.spent, r.nextDueAt);
}
```

**Why the last recipient absorbs the remainder.** Integer division strands wei. Paying `amountPerPeriod - distributed` to the final split guarantees the sum transferred equals `amountPerPeriod` exactly, every cycle, for any split configuration. Without this, 100 USDC split three ways leaks dust and `spent` stops matching reality.

**Why `nextDueAt += periodSeconds` rather than `= now + period`.** Schedule drift. If a keeper fires four hours late every month, the anniversary walks forward. Adding a fixed period keeps the schedule anchored to the original start.

**Why deactivation is checked forward.** A rule is closed when the *next* payment would breach the cap, not when the current one hits it. This prevents a permanently active rule that can never execute.

### 3.4 `cancel`

```solidity
function cancel(uint256 ruleId) external {
    require(msg.sender == rules[ruleId].creator, "not creator");
    rules[ruleId].active = false;
    emit Cancelled(ruleId);
}
```

Unilateral, immediate, no counterparty consent. The creator can also revoke the ERC-20 allowance as a second, independent kill switch that does not depend on this contract at all.

### 3.5 Events

```solidity
event RuleCreated(uint256 indexed ruleId, address indexed creator, address token,
                  uint256 amountPerPeriod, uint256 periodSeconds,
                  uint256 totalCap, uint256 expiresAt);
event Executed  (uint256 indexed ruleId, uint256 amount, uint256 spent, uint256 nextDueAt);
event Cancelled (uint256 indexed ruleId);
```

The dashboard is built from events, not from polling storage.

---

## 4. Parsing Layer

### 4.1 Placement

Parsing runs in a Next.js **route handler**, server-side. The Anthropic key never reaches the browser. The route has no access to any signing key — it returns JSON to the client and nothing else.

### 4.2 Contract with the model

The model is instructed to return exactly one of two shapes, no prose, no markdown fences:

```jsonc
// success
{ "ok": true, "rule": { … }, "restated": "plain-English restatement" }

// refusal
{ "ok": false, "reason": "one short sentence naming what is missing or ambiguous" }
```

### 4.3 Refusal rules

The model must refuse rather than infer whenever:

- a recipient is named but no address is resolvable
- splits do not sum to 100%
- the amount, interval, or currency is absent
- there is no terminal condition (neither cap nor expiry)
- a relative date is unresolvable ("soon", "later this year")
- two conditions conflict without a stated precedence

A default is never supplied for something the user did not say. This is the property that makes the review step meaningful — if the model silently filled gaps, the human would be approving the model's guesses without knowing which fields were guessed.

### 4.4 Server-side validation

Model output is untrusted input. Before it is shown to the user:

```
zod schema parse
addresses checksummed and non-zero
bps are integers, count matches recipients, sum === 10_000
amountPerPeriod > 0, totalCap >= amountPerPeriod
expiresAt in the future
periodSeconds >= MIN_PERIOD
```

Any failure is surfaced as a refusal. The client never renders an unvalidated rule.

### 4.5 Restatement

`restated` is the model's own plain-English readback, shown above the structured fields. It exists to catch parses that are *valid but wrong* — a rule can pass every schema check and still not be what the user meant. Two representations of the same rule make a mismatch visible.

---

## 5. Keeper

A TypeScript loop:

```
every N seconds:
  for each active rule:
    if nextDueAt <= now and not expired and under cap:
      simulate execute(ruleId)
      if simulation succeeds: send
      else: log reason, skip
```

Simulate before sending so a predictably-reverting call never burns gas.

**The keeper is not load-bearing.** `execute()` is permissionless, so if the keeper is down a recipient can call it themselves and be paid on time. Recur's uptime is a convenience, not a dependency — which is the direct answer to "what happens when your server dies."

---

## 6. Frontend

### 6.1 Screens

**InstructionInput** — a single textarea, an example instruction, and a parse button. No fields. The absence of a form is the argument the product is making, so the UI has to make it visibly.

**RuleReview** — the decision point of the entire application. Shows:
- the restatement in plain language, prominent
- every structured field, including derived ones (per-recipient amounts, payments remaining, next payment date, which terminal condition fires first)
- approve and reject, with approve requiring the wallet signature

Nothing is pre-approved, nothing is defaulted, and rejecting is as easy as approving.

**RuleDashboard** — active rules with a cap progress bar, next due countdown, execution history from events, and a cancel control.

### 6.2 Design workflow — VibeCurb

The frontend is built under [VibeCurb](https://github.com/Yu-369/VibeCurb) design constraints rather than freehand agent generation.

VibeCurb injects strict design protocols into the coding agent's context, forcing it to audit and extract design signals — typography, colour, spacing, layout, atmosphere — and pass a quality gate before generating any code. It exists because unconstrained models produce the statistical average of the websites they were trained on.

For this project that matters more than usual. A three-minute demo is judged substantially on whether the interface reads as considered or as generated, and a payment-approval screen in particular has to look like something a person would trust with money.

Skills used:

| Skill | Applied to |
|---|---|
| `awwwards-hero` | Landing and instruction input — typographic scale, tight palette |
| `pixel-perfect` | RuleReview — dense field layout, real hierarchy between restatement and structured data |
| `awwwards-motion` | Cap progress, execution transitions, refusal state |
| `visual-redesign` | Dashboard pass once functionality is complete |

Installed into the agent context via:

```bash
npx vibecurb-cli add pixel-perfect
npx vibecurb-cli add awwwards-hero
```

The constraint that matters most for this build is hierarchy on RuleReview. That screen carries a restatement, eight-plus structured fields, derived values, and two competing actions. Generated-by-default UI flattens all of that into uniform cards. It has to read at a glance which parts are the money, which are the limits, and which is the irreversible action.

### 6.3 State

No global store. Server component for reads, `useState` for the parse→review flow, wagmi hooks for writes. The rule under review is deliberately kept in local component state — it is a draft, and there is no correct reason for a draft payment authorisation to persist across navigation.

---

## 7. Threat Model

| Vector | Mitigation |
|---|---|
| Prompt injection into the instruction | The model only drafts; a human approves; the contract enforces. Injected text can at worst produce a draft that looks wrong at review. |
| Model hallucinates a recipient address | Refusal rules require a resolvable address; server validation checksums it; the review screen displays it in full. |
| Model silently widens a rule | Impossible after approval — rule fields are immutable onchain. No update path exists, only cancel. |
| Compromised keeper | Can only call `execute()`, which enforces every constraint itself. Worst case is early-as-permitted execution, never over-cap or off-schedule. |
| Contract drains the wallet | It cannot. Only `amountPerPeriod` per period, to fixed recipients, under a lifetime cap, and the allowance is revocable independently. |
| Rounding leakage on splits | Final recipient absorbs the remainder; transferred total always equals `amountPerPeriod`. |
| Reentrancy | `nonReentrant`; state written before transfers; `safeTransferFrom` via OpenZeppelin. |
| Schedule drift | `nextDueAt += periodSeconds`, anchored to origin rather than to execution time. |

---

## 8. Known Limits

Stated plainly, because they will be asked about.

- **Insufficient balance means a missed payment, not a queued one.** V1 has no retry or dunning logic.
- **A rule cannot be edited.** Changing anything means cancel and recreate. This is deliberate — an editable rule reintroduces the widening attack the whole design exists to prevent — but it is friction.
- **Splits are fixed percentages.** No conditional recipients, no per-recipient sub-caps in V1.
- **The parse is only as good as the review.** If a user approves without reading, none of the safety properties above help them. The restatement is a mitigation, not a guarantee.
- **Gas is paid by whoever calls `execute()`.** For the keeper that is us; for a self-executing recipient it is them. Paymaster sponsorship is V2.

---

## 9. Prior Art

Onchain recurring payments and spending caps are established. Halliday, BoomFi, Crossmint and Stripe ship variants; Solana added allowances and recurring delegations natively in 2026; ERC-7715 standardises scoped, time-bounded permission grants.

Recur does not claim the primitive. Every one of those exposes a fixed form, so every new rule shape requires a new screen. Recur's contribution is the interface: a language front end that expresses compound rules those forms cannot, plus a review boundary that keeps a language model from ever being the thing that authorises a payment.

---

## 10. Roadmap

**V1 — Compound standing rules**
Parsing, approval gate, multi-recipient splits, caps, expiry, permissionless execution.

**V2 — Conditional rules**
`startAt`, balance and price conditions, skip windows, pause/resume, per-recipient sub-caps, retry policy, paymaster-sponsored gas.

**V3 — Rule infrastructure**
Embeddable SDK, ERC-7715 permission grants, session-key rules for agent-held budgets, cross-chain rule reads, payroll and subscription templates.

---

## 11. Deployment

| | |
|---|---|
| Chain | HSK Chain mainnet |
| Contract | `RecurRegistry.sol` |
| Address | _filled at deploy_ |
| Verified | _explorer link_ |
| Token | Stablecoin ERC-20 (address at deploy) |
