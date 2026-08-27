# Recur — Project Setup

This document describes the current project structure and setup status.

## Project Structure

```
recur/
├── contracts/
│   └── RecurRegistry.sol          # Main smart contract
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── parse/
│   │   │       └── route.ts       # Parsing endpoint (Claude API)
│   │   ├── layout.tsx             # Root layout
│   │   ├── page.tsx               # Home page
│   │   └── globals.css            # Global styles
│   ├── components/
│   │   ├── InstructionInput.tsx   # User input screen
│   │   └── RuleReview.tsx         # Review & approval screen
├── scripts/
│   ├── deploy.ts                  # Contract deployment
│   └── executor.ts                # Keeper loop
├── hardhat.config.ts
├── tsconfig.json
├── next.config.js
├── package.json
└── .env.local                     # Configuration (local)
```

## Stack

- **Smart Contract**: Solidity 0.8.24 (RecurRegistry)
- **Backend**: Next.js 15 (App Router) + TypeScript
- **Frontend**: React 19
- **Blockchain**: HSK Chain (via viem/wagmi)
- **Parsing**: Anthropic Claude API (server-side)
- **Styling**: Tailwind CSS
- **Tooling**: Hardhat, Typechain

## Setup Steps

### 1. Install Dependencies
```bash
npm install --legacy-peer-deps
```

### 2. Environment Configuration
```bash
cp .env.example .env.local
# Fill in HSK RPC, deployer key, token address, Anthropic API key
```

### 3. Compile Smart Contract
```bash
npm run contract:compile
```

### 4. Deploy Contract (Localhost)
```bash
npx hardhat node        # In one terminal
npm run contract:deploy:local  # In another
```

### 5. Update Environment
After deployment, update `.env.local` with the contract address:
```
NEXT_PUBLIC_CONTRACT_ADDRESS=<deployed-address>
```

### 6. Run Frontend
```bash
npm run dev
# Opens http://localhost:3000
```

### 7. Run Keeper (optional, in another terminal)
```bash
npm run executor
```

## Current Status

✅ Project structure initialized
✅ Smart contract (`RecurRegistry.sol`) written
✅ Parsing API endpoint created (uses Claude Opus 4.1)
✅ UI screens scaffolded (InstructionInput, RuleReview)
✅ Configuration files setup
🔄 Dependencies installing (in progress)
⏭️ Next: Compile contract, deploy to testnet

## Key Components

### RecurRegistry Smart Contract
- `createRule()`: Create a new recurring payment rule
- `execute()`: Permissionless execution (anyone can trigger)
- `cancel()`: Creator-only cancellation
- `rulesOf()`: Query rules by creator
- Events: RuleCreated, Executed, Cancelled

### Parsing Endpoint (`/api/parse`)
- Takes natural language instruction
- Returns structured rule or refusal
- Server-side, no keys exposed to browser
- Validates output against schema

### UI Screens
1. **InstructionInput** — Natural language entry
2. **RuleReview** — Shows parsed rule, requires approval
3. **RuleDashboard** — (Planned) Active rules, history

## Security Principles

1. **Model proposes, contract enforces**
   - LLM has no keys, no signing authority
   - Every constraint is immutable after approval

2. **Validation at every layer**
   - Model refusals for ambiguity
   - Server-side schema validation
   - Contract re-validates all conditions

3. **Permissionless execution**
   - Anyone can call `execute()` if conditions met
   - Keeper is optional, never load-bearing
   - Recipient can self-execute if needed

## Common Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Build for production |
| `npm run contract:compile` | Compile Solidity contracts |
| `npm run contract:deploy:local` | Deploy to localhost |
| `npm run executor` | Start the keeper loop |

## Next Steps (Priority Order)

1. ✅ Initialize project structure
2. 🔄 Compile smart contract
3. ⏭️ Deploy to HSK testnet
4. ⏭️ Test parsing endpoint
5. ⏭️ Implement wallet connection (wagmi)
6. ⏭️ Build rule approval flow
7. ⏭️ Implement dashboard
8. ⏭️ Complete keeper executor
9. ⏭️ Add tests
10. ⏭️ Deploy to HSK mainnet

## Buildathon Timeline

**August 26**: Setup complete, first builds running
**August 27**: Testing and refinement (event day)

## Contacts & Resources

- **Buildathon**: EAG Global, Nigeria
- **Chain**: HSK Chain mainnet
- **API**: Anthropic Claude (via SDK)
- **Docs**: See README.md and ARCHITECTURE.md
