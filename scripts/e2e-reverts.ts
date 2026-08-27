import hre from "hardhat";

/**
 * Re-checks every rejection the contract is supposed to make, reading the
 * actual revert reason rather than merely noting that something reverted.
 *
 * All of these are static calls: nothing is broadcast and no gas is spent.
 */

const REGISTRY = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS as string;
const TOKEN = process.env.NEXT_PUBLIC_STABLECOIN_ADDRESS as string;

let pass = 0;
let fail = 0;

/** Ethers buries a require-string in several different places by version. */
function reasonOf(e: any): string {
  const candidates = [
    e?.reason,
    e?.shortMessage,
    e?.revert?.args?.[0],
    e?.info?.error?.message,
    e?.error?.message,
    e?.data?.message,
    e?.message,
  ].filter(Boolean);

  for (const c of candidates) {
    const m = String(c).match(/reverted(?: with reason string)?:?\s*"?([^"\n]+)"?/i);
    if (m) return m[1].trim();
  }
  return String(candidates[0] ?? "unknown");
}

function check(label: string, ok: boolean, detail = "") {
  if (ok) {
    pass++;
    console.log(`  PASS  ${label}${detail ? ` — "${detail}"` : ""}`);
  } else {
    fail++;
    console.log(`  FAIL  ${label}${detail ? ` — "${detail}"` : ""}`);
  }
}

async function rejects(label: string, fn: () => Promise<any>, expected: RegExp) {
  try {
    await fn();
    check(label, false, "it was ACCEPTED");
  } catch (e: any) {
    const reason = reasonOf(e);
    check(label, expected.test(reason), reason);
  }
}

async function main() {
  const [payer] = await hre.ethers.getSigners();
  const registry = await hre.ethers.getContractAt("RecurRegistry", REGISTRY);
  const U = (n: number) => BigInt(Math.round(n * 1e6));

  const minPeriod = await registry.MIN_PERIOD();
  const future = BigInt(Math.floor(Date.now() / 1000) + 86400);
  const to = hre.ethers.Wallet.createRandom().address;
  const one = [{ recipient: to, bps: 10000 }];

  console.log(`Registry: ${REGISTRY}`);
  console.log(`MIN_PERIOD: ${minPeriod}s\n`);

  console.log("Malformed rules are refused");
  await rejects("period below the floor", () =>
    registry.createRule.staticCall(TOKEN, U(1), minPeriod - 1n, U(2), future, one),
    /period too short/i);
  await rejects("zero token address", () =>
    registry.createRule.staticCall(hre.ethers.ZeroAddress, U(1), minPeriod, U(2), future, one),
    /invalid token/i);
  await rejects("cap below one payment", () =>
    registry.createRule.staticCall(TOKEN, U(10), minPeriod, U(5), future, one),
    /cap below/i);
  await rejects("splits that miss 100%", () =>
    registry.createRule.staticCall(TOKEN, U(1), minPeriod, U(2), future, [{ recipient: to, bps: 9000 }]),
    /splits must sum/i);
  await rejects("expiry already passed", () =>
    registry.createRule.staticCall(TOKEN, U(1), minPeriod, U(2), 1n, one),
    /expiry must be in future/i);
  await rejects("zero amount", () =>
    registry.createRule.staticCall(TOKEN, 0n, minPeriod, U(2), future, one),
    /amount must be positive/i);
  await rejects("zero recipient", () =>
    registry.createRule.staticCall(TOKEN, U(1), minPeriod, U(2), future, [{ recipient: hre.ethers.ZeroAddress, bps: 10000 }]),
    /invalid recipient/i);
  await rejects("no recipients at all", () =>
    registry.createRule.staticCall(TOKEN, U(1), minPeriod, U(2), future, []),
    /invalid splits/i);

  const count = Number(await registry.nextRuleId());
  console.log(`\nExisting rules on this registry: ${count}`);

  // Rule 0 was closed by reaching its cap; rule 1 was cancelled.
  for (let id = 0; id < count; id++) {
    const r = await registry.getRule(id);
    console.log(
      `\nRule ${id} (active: ${r.active}, spent ${hre.ethers.formatUnits(r.spent, 6)}/${hre.ethers.formatUnits(r.totalCap, 6)})`
    );

    if (!r.active) {
      await rejects("  a closed rule cannot settle", () =>
        registry.execute.staticCall(id), /inactive/i);
      await rejects("  a closed rule cannot be cancelled again", () =>
        registry.cancel.staticCall(id), /already closed/i);
    } else {
      await rejects("  settling before it is due", () =>
        registry.execute.staticCall(id), /not due/i);
    }
  }

  console.log("\nOnly the payer may cancel");
  const stranger = hre.ethers.Wallet.createRandom().connect(hre.ethers.provider);
  // Use a rule that is still open if there is one, else rule 0.
  let target = 0;
  for (let id = 0; id < count; id++) {
    if ((await registry.getRule(id)).active) { target = id; break; }
  }
  await rejects(`  stranger cancelling rule ${target}`, () =>
    (registry.connect(stranger) as any).cancel.staticCall(target),
    /not creator|already closed/i);

  console.log("\nNon-existent rules");
  await rejects("  cancelling a rule that does not exist", () =>
    registry.cancel.staticCall(9999), /no such rule/i);

  console.log(`\n${pass} passed, ${fail} failed.`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
