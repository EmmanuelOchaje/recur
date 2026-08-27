# Recur — Quick Start

## 30-Second Setup

```bash
# 1. Install dependencies
npm install --legacy-peer-deps

# 2. Copy environment template
cp .env.example .env.local

# 3. Edit .env.local with:
# - ANTHROPIC_API_KEY=your-key
# - HSK_RPC_URL (or use localhost for testing)

# 4. Start frontend
npm run dev

# 5. Open http://localhost:3000
```

---

## The App

### Screen 1: Write a Rule
Single textarea, plain English:
```
Split 500 USDC monthly between Ada 50%, Bello 30%, Chidi 20%, cap 3000
```

### Screen 2: Review Everything
- Restatement in prose
- All future payments (forward ledger)
- Recipients and amounts
- What's permanent vs. changeable
- Approve button (requires wallet signature)

### Screen 3: Dashboard
- Active rules
- Cap progress
- Next payment countdown
- Execution history

---

## Test It

### Parse an instruction (no wallet needed)

```bash
curl -X POST http://localhost:3000/api/parse \
  -H "Content-Type: application/json" \
  -d '{
    "instruction": "Send 100 USDC to 0x742d35Cc6634C0532925a3b844Bc3e7A47D92ca1 every month",
    "contacts": []
  }'
```

Expected response:
```json
{
  "ok": true,
  "rule": {
    "token": "USDC",
    "amountPerPeriod": "100",
    "periodSeconds": 2592000,
    "totalCap": "...",
    "expiresAt": "...",
    "splits": [...]
  },
  "restated": "Every 30 days, pay 100 USDC to...",
  "spans": [...]
}
```

### Or test a refusal

```bash
curl -X POST http://localhost:3000/api/parse \
  -H "Content-Type: application/json" \
  -d '{
    "instruction": "Send some money to Alice",
    "contacts": []
  }'
```

Expected: `{"ok": false, "reason": "..."}`

---

## The Contract

Solidity, 170 lines, ready to deploy to HSK Chain:

```bash
# Compile (requires internet for Solidity compiler)
node node_modules/hardhat/internal/cli/bootstrap.js compile

# Deploy
npm run contract:deploy

# Copy deployed address to .env.local:
# NEXT_PUBLIC_CONTRACT_ADDRESS=0x...
```

---

## The Keeper

```bash
# Watch for due rules and execute them
npm run executor
```

Runs continuously, checks every 60 seconds, simulates before executing.

---

## Test Cases from PROMPT.md

### Should succeed:
```
Pay Ada 200 USDC every month until December, max 1200 total.
Split 500 USDC monthly between Ada 50%, Bello 30%, Chidi 20%, cap 3000, ends 31 Dec.
Send 50 USDC to Ada weekly for 10 weeks.
```

### Should refuse:
```
Pay Sam 200 USDC monthly, max 1200.        → Sam not in contacts
Pay Ada some money every month.            → vague amount
Pay Ada 200 USDC regularly, max 1000.      → vague interval
Pay Ada 200 USDC monthly.                  → no terminal condition
```

---

## Design

- **Institutional**: Cream background, deep green accent, no neon
- **Serif** (Crimson Text): Prose, restatement, headings
- **Monospace** (JetBrains Mono): Addresses, amounts, dates
- **Restrained motion**: Fades, no bounces, no glows

---

## Files to Know

- **Smart Contract**: `contracts/RecurRegistry.sol`
- **Parser API**: `src/app/api/parse/route.ts`
- **Main App**: `src/app/page.tsx`
- **Design**: `src/lib/colors.ts`, `tailwind.config.ts`
- **Docs**: Start with `README.md`, then `ARCHITECTURE.md`

---

## Troubleshooting

**"Failed to parse"** → Check `ANTHROPIC_API_KEY` in `.env.local`

**"Wallet won't connect"** → Check browser console, ensure MetaMask installed

**"Contract compile fails"** → Needs Solidity 0.8.24 compiler (requires internet)

**"Keeper won't run"** → Check contract address in `.env.local`

---

## What It Does

1. You write: "Split 500 USDC monthly between Ada 50%, Bello 30%, Chidi 20%, cap 3000"
2. Claude parses it
3. You review everything (restatement, forward ledger, recipients, immutability)
4. You sign (one transaction)
5. Rule is on-chain, immutable
6. Keeper executes every month
7. Nothing said afterwards can widen it

**That's Recur.**

---

## Demo (5 min)

1. Paste instruction (30s)
2. Review screen appears (20s)
3. Connect wallet (10s)
4. Sign approval (20s)
5. Rule on-chain (10s)
6. Show keeper executing (60s)

Done.

---

Start here: `npm run dev`
Then: `http://localhost:3000`
