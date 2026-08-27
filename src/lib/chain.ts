"use client";

import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  parseUnits,
  formatUnits,
  defineChain,
  type Address,
  type Hex,
} from "viem";
import { RECUR_REGISTRY_ABI } from "./contracts";

/* ------------------------------------------------------------------ */
/* Network                                                             */
/* ------------------------------------------------------------------ */

export const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 133);
export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL ?? "https://testnet.hsk.xyz";

export const REGISTRY_ADDRESS = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ??
  "") as Address;
export const TOKEN_ADDRESS = (process.env.NEXT_PUBLIC_STABLECOIN_ADDRESS ??
  "") as Address;

export const hskTestnet = defineChain({
  id: CHAIN_ID,
  name: "HashKey Chain Testnet",
  nativeCurrency: { name: "HSK", symbol: "HSK", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: {
    default: { name: "HashKey Explorer", url: "https://testnet-explorer.hsk.xyz" },
  },
  testnet: true,
});

export const isConfigured = () =>
  /^0x[a-fA-F0-9]{40}$/.test(REGISTRY_ADDRESS) &&
  /^0x[a-fA-F0-9]{40}$/.test(TOKEN_ADDRESS);

/** Reads never need a wallet, so they go straight to the RPC. */
export const publicClient = createPublicClient({
  chain: hskTestnet,
  transport: http(RPC_URL),
});

function walletClient() {
  if (typeof window === "undefined" || !window.ethereum) {
    throw new Error("No wallet is available in this browser.");
  }
  return createWalletClient({
    chain: hskTestnet,
    transport: custom(window.ethereum as any),
  });
}

/** Puts the wallet on the right chain, adding it if it isn't known yet. */
export async function ensureChain(): Promise<void> {
  if (typeof window === "undefined" || !window.ethereum) {
    throw new Error("No wallet is available in this browser.");
  }
  const hex = `0x${CHAIN_ID.toString(16)}`;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: hex }],
    });
  } catch (err: any) {
    // 4902 = the wallet has never heard of this chain.
    if (err?.code === 4902 || err?.data?.originalError?.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: hex,
            chainName: hskTestnet.name,
            nativeCurrency: hskTestnet.nativeCurrency,
            rpcUrls: [RPC_URL],
            blockExplorerUrls: [hskTestnet.blockExplorers.default.url],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export async function currentAccount(): Promise<Address | null> {
  if (typeof window === "undefined" || !window.ethereum) return null;
  const accounts = (await window.ethereum.request({
    method: "eth_accounts",
  })) as string[];
  return (accounts?.[0] as Address) ?? null;
}


/**
 * HashKey's base fee sits at exactly 1 gwei, and a wallet's own estimate can
 * land at or under it — the node then rejects the broadcast outright. So we
 * price every transaction ourselves, with headroom over the current base fee.
 */
async function fees() {
  const block = await publicClient.getBlock();
  const base = block.baseFeePerGas ?? 1_000_000_000n;
  const tip = 1_000_000_000n; // 1 gwei priority
  return { maxFeePerGas: base * 2n + tip, maxPriorityFeePerGas: tip };
}

/** Estimated gas with 25% headroom, so a slight state change can't strand it. */
async function gasFor(params: any): Promise<bigint> {
  const est = await publicClient.estimateContractGas(params);
  return (est * 125n) / 100n;
}

/* ------------------------------------------------------------------ */
/* Token                                                               */
/* ------------------------------------------------------------------ */

const ERC20_ABI = [
  {
    name: "decimals",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
  {
    name: "symbol",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "string" }],
  },
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    name: "allowance",
    type: "function",
    stateMutability: "view",
    inputs: [{ type: "address" }, { type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    name: "approve",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ type: "address" }, { type: "uint256" }],
    outputs: [{ type: "bool" }],
  },
  {
    name: "faucet",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
] as const;

let cachedDecimals: number | null = null;

export async function tokenDecimals(): Promise<number> {
  if (cachedDecimals !== null) return cachedDecimals;
  cachedDecimals = Number(
    await publicClient.readContract({
      address: TOKEN_ADDRESS,
      abi: ERC20_ABI,
      functionName: "decimals",
    })
  );
  return cachedDecimals;
}

export async function tokenBalance(owner: Address): Promise<string> {
  const [raw, dec] = await Promise.all([
    publicClient.readContract({
      address: TOKEN_ADDRESS,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [owner],
    }),
    tokenDecimals(),
  ]);
  return formatUnits(raw as bigint, dec);
}

export async function allowance(owner: Address): Promise<bigint> {
  return (await publicClient.readContract({
    address: TOKEN_ADDRESS,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: [owner, REGISTRY_ADDRESS],
  })) as bigint;
}

export async function approve(owner: Address, amount: bigint): Promise<Hex> {
  const call = {
    account: owner,
    address: TOKEN_ADDRESS,
    abi: ERC20_ABI,
    functionName: "approve" as const,
    args: [REGISTRY_ADDRESS, amount] as const,
  };
  const hash = await walletClient().writeContract({
    ...call,
    chain: hskTestnet,
    gas: await gasFor(call),
    ...(await fees()),
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

/** Mints test tokens to the caller so a fresh wallet can try the app. */
export async function claimFaucet(owner: Address): Promise<Hex> {
  const call = {
    account: owner,
    address: TOKEN_ADDRESS,
    abi: ERC20_ABI,
    functionName: "faucet" as const,
  };
  const hash = await walletClient().writeContract({
    ...call,
    chain: hskTestnet,
    gas: await gasFor(call),
    ...(await fees()),
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

export interface OnChainSplit {
  recipient: Address;
  bps: number;
}

export interface OnChainRule {
  id: number;
  creator: Address;
  token: Address;
  amountPerPeriod: string;
  periodSeconds: number;
  totalCap: string;
  spent: string;
  nextDueAt: number;
  expiresAt: number;
  active: boolean;
  splits: OnChainSplit[];
}

/**
 * Creates the rule on chain. Approves first when the standing allowance
 * would not cover the rule's whole cap, so no later payment can stall.
 */
export async function createRule(params: {
  account: Address;
  amountPerPeriod: string;
  periodSeconds: number;
  totalCap: string;
  expiresAt: string;
  splits: Array<{ recipient: string; bps: number }>;
  onStage?: (stage: "approving" | "signing" | "confirming") => void;
}): Promise<{ hash: Hex; ruleId: number | null }> {
  if (!isConfigured()) {
    throw new Error(
      "No contract address is configured. Set NEXT_PUBLIC_CONTRACT_ADDRESS and NEXT_PUBLIC_STABLECOIN_ADDRESS."
    );
  }

  await ensureChain();
  const dec = await tokenDecimals();

  const amount = parseUnits(params.amountPerPeriod, dec);
  const cap = parseUnits(params.totalCap, dec);
  const expires = BigInt(Math.floor(new Date(params.expiresAt).getTime() / 1000));

  const current = await allowance(params.account);
  if (current < cap) {
    params.onStage?.("approving");
    await approve(params.account, cap);
  }

  params.onStage?.("signing");
  const call = {
    account: params.account,
    address: REGISTRY_ADDRESS,
    abi: RECUR_REGISTRY_ABI,
    functionName: "createRule" as const,
    args: [
      TOKEN_ADDRESS,
      amount,
      BigInt(params.periodSeconds),
      cap,
      expires,
      params.splits.map((s) => ({
        recipient: s.recipient as Address,
        bps: s.bps,
      })),
    ] as const,
  };

  // Simulating first turns a silent wallet failure into a readable reason.
  await publicClient.simulateContract(call as any);

  const hash = await walletClient().writeContract({
    ...(call as any),
    chain: hskTestnet,
    gas: await gasFor(call),
    ...(await fees()),
  });

  params.onStage?.("confirming");
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error("The transaction was mined but reverted.");
  }

  // The rule id is the registry's counter minus one after the write.
  let ruleId: number | null = null;
  try {
    const next = (await publicClient.readContract({
      address: REGISTRY_ADDRESS,
      abi: RECUR_REGISTRY_ABI,
      functionName: "nextRuleId",
    })) as bigint;
    ruleId = Number(next) - 1;
  } catch {
    // Reading it back is a convenience, not a requirement.
  }

  return { hash, ruleId };
}

/** Every rule this address has created, read from the chain. */
export async function rulesOf(creator: Address): Promise<OnChainRule[]> {
  if (!isConfigured()) return [];

  const ids = (await publicClient.readContract({
    address: REGISTRY_ADDRESS,
    abi: RECUR_REGISTRY_ABI,
    functionName: "rulesOf",
    args: [creator],
  })) as bigint[];

  if (ids.length === 0) return [];
  const dec = await tokenDecimals();

  return Promise.all(
    ids.map(async (id) => {
      const [rule, splits] = await Promise.all([
        publicClient.readContract({
          address: REGISTRY_ADDRESS,
          abi: RECUR_REGISTRY_ABI,
          functionName: "getRule",
          args: [id],
        }) as Promise<any>,
        publicClient.readContract({
          address: REGISTRY_ADDRESS,
          abi: RECUR_REGISTRY_ABI,
          functionName: "getSplits",
          args: [id],
        }) as Promise<any[]>,
      ]);

      return {
        id: Number(id),
        creator: rule.creator as Address,
        token: rule.token as Address,
        amountPerPeriod: formatUnits(rule.amountPerPeriod, dec),
        periodSeconds: Number(rule.periodSeconds),
        totalCap: formatUnits(rule.totalCap, dec),
        spent: formatUnits(rule.spent, dec),
        nextDueAt: Number(rule.nextDueAt),
        expiresAt: Number(rule.expiresAt),
        active: Boolean(rule.active),
        splits: splits.map((s: any) => ({
          recipient: s.recipient as Address,
          bps: Number(s.bps),
        })),
      };
    })
  );
}

export async function cancelRule(
  account: Address,
  ruleId: number
): Promise<Hex> {
  await ensureChain();
  const call = {
    account,
    address: REGISTRY_ADDRESS,
    abi: RECUR_REGISTRY_ABI,
    functionName: "cancel" as const,
    args: [BigInt(ruleId)] as const,
  };
  const hash = await walletClient().writeContract({
    ...call,
    chain: hskTestnet,
    gas: await gasFor(call),
    ...(await fees()),
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export const explorerTx = (hash: string) =>
  `${hskTestnet.blockExplorers.default.url}/tx/${hash}`;
