export { RECUR_REGISTRY_ABI } from "./registry-abi";

export interface Split {
  recipient: `0x${string}`;
  bps: number;
}

export interface CreateRuleParams {
  token: `0x${string}`;
  amountPerPeriod: bigint;
  periodSeconds: number;
  totalCap: bigint;
  expiresAt: number;
  splits: Split[];
}

export function validateRule(params: CreateRuleParams): string | null {
  if (!params.token || !params.token.startsWith("0x")) {
    return "Invalid token address";
  }

  if (params.amountPerPeriod <= 0n) {
    return "Amount must be positive";
  }

  if (params.periodSeconds < 86400) {
    return "Period must be at least 1 day";
  }

  if (params.totalCap < params.amountPerPeriod) {
    return "Total cap must be at least the amount per period";
  }

  if (params.expiresAt <= Math.floor(Date.now() / 1000)) {
    return "Expiry must be in the future";
  }

  if (!params.splits || params.splits.length === 0) {
    return "At least one recipient required";
  }

  const totalBps = params.splits.reduce((sum, s) => sum + s.bps, 0);
  if (totalBps !== 10000) {
    return `Splits must sum to 10,000 bps (100%), got ${totalBps}`;
  }

  for (const split of params.splits) {
    if (!split.recipient || !split.recipient.startsWith("0x")) {
      return "Invalid recipient address";
    }
    if (split.bps <= 0 || split.bps > 10000) {
      return "Basis points must be between 1 and 10,000";
    }
  }

  return null;
}
