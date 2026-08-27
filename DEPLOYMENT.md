# Recur — Deployment Guide

## Pre-Deployment Checklist

### Environment Setup
- [ ] `.env.local` configured with:
  - `HSK_RPC_URL` — HSK Chain mainnet RPC
  - `DEPLOYER_PRIVATE_KEY` — Account with HSK for gas
  - `STABLECOIN_ADDRESS` — USDC/USDT address on HSK
  - `ANTHROPIC_API_KEY` — Claude API key for parsing

### Contract Compilation & Deployment
- [ ] Solidity compiler available (0.8.24)
- [ ] `npm run contract:compile` succeeds
- [ ] Contract deployed to HSK Chain
- [ ] `NEXT_PUBLIC_CONTRACT_ADDRESS` updated in `.env.local`
- [ ] Contract verified on HSK explorer

### Frontend
- [ ] `npm run dev` starts successfully
- [ ] All routes accessible (instruction, review, contacts, dashboard)
- [ ] Wallet connection working (MetaMask or similar)

### API
- [ ] `/api/parse` endpoint responsive
- [ ] Test parsing with sample instructions
- [ ] Contacts system tested

### Keeper
- [ ] `npm run executor` starts without errors
- [ ] Connected to correct RPC
- [ ] Can read from contract

---

## Deployment Steps

### 1. Compile Smart Contract

```bash
# Requires Solidity compiler 0.8.24
node node_modules/hardhat/internal/cli/bootstrap.js compile

# Output: artifacts in hardhat/artifacts/
```

### 2. Deploy to HSK Chain

```bash
# Set in .env.local:
# HSK_RPC_URL=https://rpc.hsk.chain
# DEPLOYER_PRIVATE_KEY=0x...

npm run contract:deploy
```

Expected output:
```
Deploying RecurRegistry...
RecurRegistry deployed to: 0x...
```

**Copy the address to `.env.local`:**
```
NEXT_PUBLIC_CONTRACT_ADDRESS=0x...
```

### 3. Start Frontend Dev Server

```bash
npm run dev
```

Access at `http://localhost:3000`

### 4. Test Parsing API

```bash
curl -X POST http://localhost:3000/api/parse \
  -H "Content-Type: application/json" \
  -d '{
    "instruction": "Send 100 USDC to 0x123... every month until December",
    "contacts": [
      { "label": "Alice", "address": "0x123..." }
    ]
  }'
```

Expected: JSON response with `ok: true` and parsed rule, or `ok: false` with reason.

### 5. Start Keeper Executor

```bash
npm run executor
```

The keeper will:
- Poll RecurRegistry for due rules every 60 seconds
- Simulate execution before sending
- Execute transactions for active, due, unexpired rules under cap
- Log all actions and errors

---

## Architecture at Deployment

```
┌─────────────────────────────────────────────────────────┐
│  Frontend (Next.js 15 + React 19 + TypeScript)          │
│  - InstructionInput → RuleReview → RuleDashboard        │
│  - Contacts management                                   │
│  - Wallet integration (wagmi)                            │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│  API (Next.js Route Handlers)                           │
│  - /api/parse (Claude parsing + validation)             │
│  - Server-side contacts enforcement                      │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│  Smart Contract (HSK Chain Mainnet)                      │
│  - RecurRegistry.sol (170 lines)                         │
│  - createRule(), execute(), cancel()                    │
│  - Rules stored on-chain, immutable after approval       │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│  Keeper Executor (TypeScript loop)                       │
│  - Polls for due rules                                   │
│  - Simulates before executing                            │
│  - Sends transactions when safe                          │
└─────────────────────────────────────────────────────────┘
```

---

## Monitoring

### Frontend Health
- `http://localhost:3000` — Check if page loads
- Browser console for errors
- Network tab for API calls

### API Health
- Parse endpoint latency (target: <5s)
- Validation failures logged
- Contact enforcement working

### Contract Health
- Events in block explorer
- RuleCreated, Executed, Cancelled
- Check rule state: `getRule(ruleId)`

### Keeper Health
- Check logs for execution attempts
- Verify transactions appear on-chain
- Monitor gas usage

---

## Troubleshooting

### Parsing fails with "Invalid response format"
- Check Anthropic API key in `.env.local`
- Verify model availability (`claude-opus-4-1-20250805`)
- Check system prompt in `src/app/api/parse/route.ts`

### Contract deployment fails
- Ensure deployer account has HSK for gas
- Check RPC URL is correct
- Verify Solidity 0.8.24 compiler available

### Wallet connection fails
- Check browser console for wagmi errors
- Verify wagmi config in `src/lib/wagmi.ts`
- Ensure wallet (MetaMask) is installed

### Keeper never executes
- Check contract address in `.env.local`
- Verify RPC can reach HSK Chain
- Check rule is actually due (nextDueAt <= now)
- Monitor logs for simulation failures

---

## Production Considerations

### Before Mainnet
1. **Security audit** — Contract should be audited before real funds
2. **Rate limiting** — Add to `/api/parse` endpoint
3. **Error handling** — Graceful failures for unavailable services
4. **Monitoring** — Set up alerts for executor failures
5. **Backup executor** — Multiple keeper instances for high availability
6. **Permission system** — Access control for admin endpoints

### Scalability
- Executor polling can be replaced with event listeners
- Keeper can be distributed (multiple instances)
- Database can cache rules to reduce RPC calls

### Security
- Private keys in secure vault (not `.env`)
- Contract has reentrancy guards
- Parser validates all user input
- Review screen is mandatory gate before approval

---

## Demo Flow (for buildathon)

1. **User enters instruction** — "Split 500 USDC monthly between Ada 50%, Bello 30%, Chidi 20%, cap 3000"

2. **Parser processes** — Claude converts to structured rule
   - Validates amount, interval, recipients, splits, cap
   - Returns restatement + structured fields + spans

3. **Review screen shows** — Everything the contract will do
   - Original instruction
   - Restatement in prose
   - Forward ledger (all future payments)
   - Recipients table
   - Immutability diff

4. **User connects wallet** — MetaMask or similar

5. **User approves** — Signs `createRule()` transaction
   - Rule written to HSK Chain
   - Immutable after this point

6. **Keeper watches** — When rule is due, executes payment
   - Splits 500 USDC to 3 recipients
   - Updates dashboard
   - Repeats every 30 days

7. **Dashboard shows** — Active rules + execution history
   - Cap depletion
   - Next payment countdown
   - Past executions from events

---

## Success Metrics

✅ **Parser works** — Handles test cases from PROMPT.md
✅ **Review screen is clear** — Non-technical users understand what will happen
✅ **Approval is explicit** — Requires signature, no defaults
✅ **Contract enforces limits** — Cap is real, expiry is real
✅ **Execution is permissionless** — Anyone can trigger if conditions met
✅ **Keeper is optional** — Recipients can execute themselves if needed

---

## Support

- Smart contract code: `contracts/RecurRegistry.sol`
- API endpoint: `src/app/api/parse/route.ts`
- Frontend components: `src/components/`
- Architecture details: `ARCHITECTURE.md`
- Design spec: `UI.md`
- Parsing spec: `PROMPT.md`

**Status**: Ready for deployment to HSK Chain testnet → mainnet
