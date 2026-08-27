/**
 * The keeper.
 *
 * A blockchain has no timers: a rule can be due for hours and nothing will
 * happen until someone calls execute(). This process is that someone. It
 * polls the registry, finds rules that are due, and settles them.
 *
 * It holds no authority. execute() takes no arguments beyond a rule id and
 * has no access control, so this keeper cannot change an amount, a
 * recipient, a cadence or a cap — it can only ask the contract to do what
 * the signed rule already permits. If it stops, payments are delayed, never
 * lost, and anyone else (the recipient included) can call execute instead.
 */

import {
  createPublicClient,
  createWalletClient,
  http,
  defineChain,
  formatUnits,
  type Address,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import * as dotenv from "dotenv";
import { RECUR_REGISTRY_ABI } from "../src/lib/registry-abi";

// The app keeps its configuration in .env.local, not .env.
dotenv.config({ path: ".env.local" });

const RPC_URL = process.env.HSK_RPC_URL || process.env.NEXT_PUBLIC_RPC_URL || "";
const KEY = process.env.DEPLOYER_PRIVATE_KEY || "";
const REGISTRY = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "") as Address;
const TOKEN = (process.env.NEXT_PUBLIC_STABLECOIN_ADDRESS || "") as Address;
const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 133);
const INTERVAL = Number(process.env.KEEPER_INTERVAL_MS || 10_000);

function exit(message: string): never {
  console.error(`[keeper] ${message}`);
  process.exit(1);
}

if (!RPC_URL) exit("HSK_RPC_URL is not set in .env.local");
if (!/^0x[0-9a-fA-F]{64}$/.test(KEY))
  exit("DEPLOYER_PRIVATE_KEY is missing or not a 32-byte key");
if (!/^0x[a-fA-F0-9]{40}$/.test(REGISTRY))
  exit("NEXT_PUBLIC_CONTRACT_ADDRESS is not a valid address");

const chain = defineChain({
  id: CHAIN_ID,
  name: "HashKey Chain Testnet",
  nativeCurrency: { name: "HSK", symbol: "HSK", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
});

const account = privateKeyToAccount(KEY as `0x${string}`);
const publicClient = createPublicClient({ chain, transport: http(RPC_URL) });
const walletClient = createWalletClient({
  account,
  chain,
  transport: http(RPC_URL),
});

const ERC20 = [
  {
    name: "decimals",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
] as const;

/** This chain's base fee is exactly 1 gwei; price above it or the node rejects. */
async function fees() {
  const block = await publicClient.getBlock();
  const base = block.baseFeePerGas ?? 1_000_000_000n;
  const tip = 1_000_000_000n;
  return { maxFeePerGas: base * 2n + tip, maxPriorityFeePerGas: tip };
}

/** Rules currently being settled, so a slow tx isn't sent twice. */
const inFlight = new Set<number>();

let decimals = 6;
const fmt = (v: bigint) => formatUnits(v, decimals);
const stamp = () => new Date().toISOString().slice(11, 19);

async function settle(ruleId: number) {
  if (inFlight.has(ruleId)) return;
  inFlight.add(ruleId);

  try {
    // Simulating first means a rule that isn't really due costs no gas.
    const { request } = await publicClient.simulateContract({
      account,
      address: REGISTRY,
      abi: RECUR_REGISTRY_ABI,
      functionName: "execute",
      args: [BigInt(ruleId)],
    });

    const gas = await publicClient.estimateContractGas({
      account,
      address: REGISTRY,
      abi: RECUR_REGISTRY_ABI,
      functionName: "execute",
      args: [BigInt(ruleId)],
    });

    const hash = await walletClient.writeContract({
      ...request,
      gas: (gas * 125n) / 100n,
      ...(await fees()),
    } as any);

    console.log(`[${stamp()}] rule ${ruleId} → settling  ${hash}`);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });

    if (receipt.status === "success") {
      console.log(`[${stamp()}] rule ${ruleId} ✓ paid     gas ${receipt.gasUsed}`);
    } else {
      console.log(`[${stamp()}] rule ${ruleId} ✗ reverted on chain`);
    }
  } catch (err: any) {
    const reason =
      err?.shortMessage ?? err?.details ?? err?.message ?? String(err);
    // "not due" and "cap reached" are the contract working, not failures.
    if (/not due|inactive|cap reached|expired/i.test(reason)) return;
    console.error(`[${stamp()}] rule ${ruleId} ✗ ${reason.split("\n")[0]}`);
  } finally {
    inFlight.delete(ruleId);
  }
}

async function sweep() {
  const count = Number(
    await publicClient.readContract({
      address: REGISTRY,
      abi: RECUR_REGISTRY_ABI,
      functionName: "nextRuleId",
    })
  );

  if (count === 0) return;

  const now = BigInt(Math.floor(Date.now() / 1000));
  let due = 0;

  // Every rule is re-checked each sweep: a recurring rule falls due again
  // and again, so there is no "last id" to advance past.
  for (let id = 0; id < count; id++) {
    const rule: any = await publicClient.readContract({
      address: REGISTRY,
      abi: RECUR_REGISTRY_ABI,
      functionName: "getRule",
      args: [BigInt(id)],
    });

    if (!rule.active) continue;
    if (now < rule.nextDueAt) continue;
    if (now >= rule.expiresAt) continue;
    if (rule.spent + rule.amountPerPeriod > rule.totalCap) continue;

    due++;
    console.log(
      `[${stamp()}] rule ${id} due — ${fmt(rule.amountPerPeriod)} of ${fmt(
        rule.totalCap
      )} cap, ${fmt(rule.spent)} spent`
    );
    await settle(id);
  }

  if (due === 0) {
    process.stdout.write(`\r[${stamp()}] ${count} rule(s), none due   `);
  }
}

async function main() {
  console.log("Recur keeper");
  console.log(`  network  : ${chain.name} (${CHAIN_ID})`);
  console.log(`  registry : ${REGISTRY}`);
  console.log(`  keeper   : ${account.address}`);
  console.log(`  interval : ${INTERVAL}ms`);

  const balance = await publicClient.getBalance({ address: account.address });
  console.log(`  gas      : ${formatUnits(balance, 18)} HSK`);
  if (balance === 0n) exit("The keeper has no gas and cannot settle anything.");

  if (/^0x[a-fA-F0-9]{40}$/.test(TOKEN)) {
    try {
      decimals = Number(
        await publicClient.readContract({
          address: TOKEN,
          abi: ERC20,
          functionName: "decimals",
        })
      );
    } catch {
      // Fall back to 6; only affects how amounts are printed.
    }
  }

  console.log("---");

  // A crash in one sweep must not take the keeper down.
  for (;;) {
    try {
      await sweep();
    } catch (err: any) {
      console.error(
        `[${stamp()}] sweep failed: ${(err?.shortMessage ?? err?.message ?? err)
          .toString()
          .split("\n")[0]}`
      );
    }
    await new Promise((r) => setTimeout(r, INTERVAL));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
